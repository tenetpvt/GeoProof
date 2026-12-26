from fastapi import APIRouter, HTTPException, Depends, Request, UploadFile, File
from pydantic import BaseModel
from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta

from database import get_db
import models
from utils.gemini import (
    analyze_plot_risk, draft_legal_notice, chat_with_data,
    extract_deed_data, detect_anomalies, generate_recommendations
)
from utils.rate_limit import enforce_rate_limit
from auth import get_optional_user, require_role

MAX_DEED_BYTES = 5 * 1024 * 1024
ALLOWED_DEED_TYPES = {"image/png", "image/jpeg", "image/webp", "application/pdf"}

router = APIRouter(
    prefix="/ai",
    tags=["ai"],
    responses={404: {"description": "Not found"}},
)

class PlotData(BaseModel):
    plot_id: str
    status: str = "compliant"
    industry_name: str = "Industrial Unit"
    industry_type: Optional[str] = None
    industrial_area: Optional[str] = None
    sector: Optional[str] = None
    allotted_area_sqm: float = 0.0
    used_area_sqm: float = 0.0
    utilization_percentage: float = 0.0
    lease_paid: bool = True
    water_charges_paid: bool = True
    other_dues_clear: bool = True
    last_inspection_date: Optional[str] = None
    allotment_date: Optional[str] = None

class ChatRequest(BaseModel):
    query: str
    plot_id: Optional[str] = None
    context: Optional[Dict[str, Any]] = None
    history: List[Dict[str, str]] = []


def _get_plot_violations(db: Session, plot_db_id: int) -> list:
    """Fetch violations for a plot as list of dicts."""
    violations = db.query(models.Violation).filter(
        models.Violation.plot_id == plot_db_id
    ).order_by(models.Violation.detected_date.desc()).all()

    results = []
    for v in violations:
        vtype = v.violation_type.value if v.violation_type else "unknown"
        if v.affected_area_sqm and v.affected_area_sqm > 250:
            severity = "critical"
        elif vtype in ("encroachment", "unauthorized_construction"):
            severity = "high"
        else:
            severity = "medium"

        results.append({
            "violation_type": vtype,
            "description": v.description or "",
            "severity": severity,
            "resolution_status": "resolved" if v.is_resolved else "unresolved",
            "affected_area_sqm": v.affected_area_sqm or 0,
            "detected_date": str(v.detected_date) if v.detected_date else "N/A",
            "encroachment_boundary": v.encroachment_boundary
        })
    return results


def _get_plot_verifications(db: Session, plot_db_id: int) -> list:
    """Fetch field verifications for a plot by joining DroneDispatch."""
    rows = (
        db.query(models.FieldVerification, models.DroneDispatch)
        .join(models.DroneDispatch, models.FieldVerification.dispatch_id == models.DroneDispatch.id)
        .filter(models.DroneDispatch.plot_id == plot_db_id)
        .order_by(models.FieldVerification.created_at.desc())
        .limit(5)
        .all()
    )

    return [{
        "verdict": fv.result.value if fv.result else "pending",
        "scheduled_date": str(dispatch.scheduled_date) if dispatch.scheduled_date else str(fv.created_at),
        "findings": fv.findings or "",
        "status": dispatch.status.value if dispatch.status else "unknown",
        "encroachment_area_sqm": fv.encroachment_area_sqm,
        "unauthorized_structures": fv.unauthorized_structures,
    } for fv, dispatch in rows]


def _get_area_stats(db: Session, industrial_area: str) -> dict:
    """Get aggregate stats for an industrial area."""
    plots = db.query(models.Plot).filter(
        models.Plot.industrial_area == industrial_area
    ).all()
    
    if not plots:
        return {}
    
    total = len(plots)
    violation_count = sum(1 for p in plots if p.status == models.PlotStatus.VIOLATION)
    
    utilizations = []
    for p in plots:
        if p.allotted_area_sqm and p.allotted_area_sqm > 0:
            used = p.actual_used_area_sqm or 0
            utilizations.append((used / p.allotted_area_sqm) * 100)
    
    days_since_inspection = []
    now = datetime.utcnow()
    for p in plots:
        if p.last_inspection_date:
            days = (now - p.last_inspection_date).days
            days_since_inspection.append(days)
    
    return {
        "total_plots": total,
        "violation_rate": (violation_count / total * 100) if total > 0 else 0,
        "avg_utilization": sum(utilizations) / len(utilizations) if utilizations else 0,
        "avg_days_since_inspection": sum(days_since_inspection) / len(days_since_inspection) if days_since_inspection else 999
    }


def _find_plot(db: Session, plot_id: str):
    """Find a plot by plot_id string."""
    return db.query(models.Plot).filter(models.Plot.plot_id == plot_id).first()


def _get_latest_satellite_scan(db: Session, plot_db_id: int) -> Optional[dict]:
    scan = (
        db.query(models.SatelliteScan)
        .filter(models.SatelliteScan.plot_id == plot_db_id)
        .order_by(models.SatelliteScan.scanned_at.desc())
        .first()
    )
    if not scan:
        return None
    return {
        "id": scan.id,
        "acquisition_date": scan.acquisition_date,
        "reality_score": scan.reality_score,
        "verdict": scan.verdict,
        "confidence": scan.confidence,
        "built_up_pct": scan.built_up_pct,
        "baseline_built_pct": scan.baseline_built_pct,
        "vegetation_pct": scan.vegetation_pct,
        "baseline_ndvi": scan.baseline_ndvi,
        "recent_ndvi": scan.recent_ndvi,
        "baseline_ndbi": scan.baseline_ndbi,
        "recent_ndbi": scan.recent_ndbi,
        "perimeter_built_delta": scan.perimeter_built_delta,
    }


@router.post("/analyze")
async def analyze_plot(
    request: Request,
    data: PlotData,
    db: Session = Depends(get_db),
    current_user: Optional[models.User] = Depends(get_optional_user),
):
    """Get an enriched risk summary from Gemini with violation, verification, and satellite context."""
    if not current_user:
        enforce_rate_limit(request, "ai", per_minute=6, daily_cap=150)

    plot = _find_plot(db, data.plot_id)
    
    violations = []
    verifications = []
    sat_scan = None
    if plot:
        violations = _get_plot_violations(db, plot.id)
        verifications = _get_plot_verifications(db, plot.id)
        sat_scan = _get_latest_satellite_scan(db, plot.id)
    
    result = analyze_plot_risk(data.dict(), violations, verifications, sat_scan)
    return {"summary": result}


@router.post("/draft-notice")
async def draft_notice(
    request: Request,
    data: PlotData,
    current_user: Optional[models.User] = Depends(get_optional_user),
):
    """Draft a formal legal notice."""
    if not current_user:
        enforce_rate_limit(request, "ai", per_minute=6, daily_cap=150)

    result = draft_legal_notice(data.dict())
    return {"notice": result}


@router.post("/chat")
async def chat(
    http_request: Request,
    request: ChatRequest,
    db: Session = Depends(get_db),
    current_user: Optional[models.User] = Depends(get_optional_user),
):
    """Chat with enriched plot data context."""
    if not current_user:
        enforce_rate_limit(http_request, "ai", per_minute=6, daily_cap=150)

    violations = None
    sat_scan = None
    context = request.context or {}
    
    # If plot_id provided, fetch full context from DB
    if request.plot_id:
        plot = _find_plot(db, request.plot_id)
        if plot:
            violations = _get_plot_violations(db, plot.id)
            sat_scan = _get_latest_satellite_scan(db, plot.id)
            # Enrich context with DB data
            context.update({
                "plot_id": plot.plot_id,
                "industry_name": plot.industry_name,
                "industry_type": plot.industry_type,
                "industrial_area": plot.industrial_area,
                "sector": plot.sector,
                "status": plot.status.value if plot.status else "unknown",
                "allotted_area_sqm": plot.allotted_area_sqm,
                "used_area_sqm": plot.actual_used_area_sqm or 0,
                "utilization_percentage": round(((plot.actual_used_area_sqm or 0) / plot.allotted_area_sqm * 100), 1) if plot.allotted_area_sqm else 0,
                "lease_paid": plot.lease_paid,
                "water_charges_paid": plot.water_charges_paid,
                "other_dues_clear": plot.other_dues_clear,
                "last_inspection_date": str(plot.last_inspection_date) if plot.last_inspection_date else None,
            })
    
    result = chat_with_data(request.history, request.query, context, violations, sat_scan)
    return {"response": result}


@router.post("/anomalies")
async def detect_plot_anomalies(
    request: Request,
    data: PlotData,
    db: Session = Depends(get_db),
    current_user: Optional[models.User] = Depends(get_optional_user),
):
    """AI-powered anomaly detection for a plot."""
    if not current_user:
        enforce_rate_limit(request, "ai", per_minute=6, daily_cap=150)

    plot = _find_plot(db, data.plot_id)
    
    violations = []
    area_stats = {}
    sat_scan = None
    if plot:
        violations = _get_plot_violations(db, plot.id)
        area_stats = _get_area_stats(db, plot.industrial_area)
        sat_scan = _get_latest_satellite_scan(db, plot.id)
    
    result = detect_anomalies(data.dict(), violations, area_stats, sat_scan)
    return result


@router.post("/recommend")
async def get_recommendations(
    request: Request,
    data: PlotData,
    db: Session = Depends(get_db),
    current_user: Optional[models.User] = Depends(get_optional_user),
):
    """AI-generated action recommendations for a plot."""
    if not current_user:
        enforce_rate_limit(request, "ai", per_minute=6, daily_cap=150)

    plot = _find_plot(db, data.plot_id)
    
    violations = []
    verifications = []
    sat_scan = None
    if plot:
        violations = _get_plot_violations(db, plot.id)
        verifications = _get_plot_verifications(db, plot.id)
        sat_scan = _get_latest_satellite_scan(db, plot.id)
    
    result = generate_recommendations(data.dict(), violations, verifications, sat_scan)
    return result


@router.post("/extract-deed")
async def extract_deed(
    file: UploadFile = File(...),
    current_user: models.User = Depends(require_role(["admin", "analyst"])),
):
    """Extract data from an uploaded lease deed image/PDF (operators only, max 5 MB)."""
    if file.content_type not in ALLOWED_DEED_TYPES:
        raise HTTPException(status_code=400, detail="Unsupported file type. Use PNG, JPEG, WEBP, or PDF.")
    content = await file.read(MAX_DEED_BYTES + 1)
    if len(content) > MAX_DEED_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds 5 MB limit.")
    result = extract_deed_data(content, file.content_type)
    return {"extracted_data": result}
