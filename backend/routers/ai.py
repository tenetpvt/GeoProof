from fastapi import APIRouter, HTTPException, Depends, UploadFile, File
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
from routers.auth import get_current_user

router = APIRouter(
    prefix="/ai",
    tags=["ai"],
    responses={404: {"description": "Not found"}},
)

class PlotData(BaseModel):
    plot_id: str
    status: str
    industry_name: str
    industry_type: Optional[str] = None
    industrial_area: Optional[str] = None
    sector: Optional[str] = None
    allotted_area_sqm: float
    used_area_sqm: float
    utilization_percentage: float
    lease_paid: bool
    water_charges_paid: bool
    other_dues_clear: bool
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
    
    return [{
        "violation_type": v.violation_type.value if v.violation_type else "unknown",
        "description": v.description or "",
        "severity": v.severity.value if v.severity else "unknown",
        "resolution_status": v.resolution_status.value if v.resolution_status else "unresolved",
        "affected_area_sqm": v.affected_area_sqm or 0,
        "detected_date": str(v.detected_date) if v.detected_date else "N/A",
        "encroachment_boundary": v.encroachment_boundary
    } for v in violations]


def _get_plot_verifications(db: Session, plot_db_id: int) -> list:
    """Fetch field verifications for a plot."""
    verifications = db.query(models.FieldVerification).filter(
        models.FieldVerification.plot_id == plot_db_id
    ).order_by(models.FieldVerification.scheduled_date.desc()).limit(5).all()
    
    return [{
        "verdict": v.verdict or "pending",
        "scheduled_date": str(v.scheduled_date) if v.scheduled_date else "N/A",
        "findings": v.findings or "",
        "status": v.status.value if v.status else "unknown"
    } for v in verifications]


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


@router.post("/analyze")
async def analyze_plot(data: PlotData, db: Session = Depends(get_db)):
    """Get an enriched risk summary from Gemini with violation + verification context."""
    plot = _find_plot(db, data.plot_id)
    
    violations = []
    verifications = []
    if plot:
        violations = _get_plot_violations(db, plot.id)
        verifications = _get_plot_verifications(db, plot.id)
    
    result = analyze_plot_risk(data.dict(), violations, verifications)
    return {"summary": result}


@router.post("/draft-notice")
async def draft_notice(data: PlotData):
    """Draft a formal legal notice."""
    result = draft_legal_notice(data.dict())
    return {"notice": result}


@router.post("/chat")
async def chat(request: ChatRequest, db: Session = Depends(get_db)):
    """Chat with enriched plot data context."""
    violations = None
    context = request.context or {}
    
    # If plot_id provided, fetch full context from DB
    if request.plot_id:
        plot = _find_plot(db, request.plot_id)
        if plot:
            violations = _get_plot_violations(db, plot.id)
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
    
    result = chat_with_data(request.history, request.query, context, violations)
    return {"response": result}


@router.post("/anomalies")
async def detect_plot_anomalies(data: PlotData, db: Session = Depends(get_db)):
    """AI-powered anomaly detection for a plot."""
    plot = _find_plot(db, data.plot_id)
    
    violations = []
    area_stats = {}
    if plot:
        violations = _get_plot_violations(db, plot.id)
        area_stats = _get_area_stats(db, plot.industrial_area)
    
    result = detect_anomalies(data.dict(), violations, area_stats)
    return result


@router.post("/recommend")
async def get_recommendations(data: PlotData, db: Session = Depends(get_db)):
    """AI-generated action recommendations for a plot."""
    plot = _find_plot(db, data.plot_id)
    
    violations = []
    verifications = []
    if plot:
        violations = _get_plot_violations(db, plot.id)
        verifications = _get_plot_verifications(db, plot.id)
    
    result = generate_recommendations(data.dict(), violations, verifications)
    return result


@router.post("/extract-deed")
async def extract_deed(file: UploadFile = File(...)):
    """Extract data from an uploaded lease deed image/PDF."""
    content = await file.read()
    result = extract_deed_data(content, file.content_type)
    return {"extracted_data": result}
