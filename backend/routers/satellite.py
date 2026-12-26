import json
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from sqlalchemy.orm import Session

import models
from auth import get_optional_user
from database import get_db
from utils.rate_limit import enforce_rate_limit
from utils.satellite import (
    analyze_plot_satellite,
    get_plot_imagery,
    get_wayback_releases,
    is_cdse_configured,
)

router = APIRouter(prefix="/satellite", tags=["Satellite"])


def _resolve_plot(db: Session, plot_ref: str) -> models.Plot:
    plot = db.query(models.Plot).filter(models.Plot.plot_id == plot_ref).first()
    if not plot and plot_ref.isdigit():
        plot = db.query(models.Plot).filter(models.Plot.id == int(plot_ref)).first()
    if not plot:
        raise HTTPException(status_code=404, detail="Plot not found")
    return plot


def _serialize_scan(scan: models.SatelliteScan, plot: models.Plot) -> dict:
    return {
        "scanned": True,
        "id": scan.id,
        "plot_id": plot.plot_id,
        "plot_db_id": plot.id,
        "source": scan.source,
        "acquisition_date": scan.acquisition_date,
        "cloud_cover_pct": scan.cloud_cover_pct,
        "baseline_ndvi": scan.baseline_ndvi,
        "recent_ndvi": scan.recent_ndvi,
        "baseline_ndbi": scan.baseline_ndbi,
        "recent_ndbi": scan.recent_ndbi,
        "baseline_built_pct": scan.baseline_built_pct,
        "built_up_pct": scan.built_up_pct,
        "vegetation_pct": scan.vegetation_pct,
        "perimeter_built_delta": scan.perimeter_built_delta,
        "reality_score": scan.reality_score,
        "verdict": scan.verdict,
        "confidence": scan.confidence,
        "findings": json.loads(scan.findings_json) if scan.findings_json else [],
        "timeseries": json.loads(scan.timeseries_json) if scan.timeseries_json else [],
        "wayback_before_date": scan.wayback_before_date,
        "wayback_after_date": scan.wayback_after_date,
        "scanned_at": scan.scanned_at.isoformat() if scan.scanned_at else None,
    }


@router.get("/status")
async def satellite_status():
    """Return satellite provider configuration and Esri Wayback release metadata."""
    wayback = get_wayback_releases()
    return {
        "cdse_configured": is_cdse_configured(),
        "provider": "Copernicus Data Space Ecosystem (Sentinel-2 L2A)",
        "historical_provider": "Esri World Imagery Wayback",
        "wayback": {
            "before": wayback["before"],
            "after": wayback["after"],
        },
    }


@router.get("/scan/{plot_ref}")
async def get_cached_scan(
    plot_ref: str,
    db: Session = Depends(get_db)
):
    """Fetch the latest saved Sentinel-2 satellite scan for a plot, if available."""
    plot = _resolve_plot(db, plot_ref)
    latest = (
        db.query(models.SatelliteScan)
        .filter(models.SatelliteScan.plot_id == plot.id)
        .order_by(models.SatelliteScan.scanned_at.desc())
        .first()
    )
    if not latest:
        wayback = get_wayback_releases()
        return {
            "scanned": False,
            "plot_id": plot.plot_id,
            "cdse_configured": is_cdse_configured(),
            "wayback_before_date": wayback["before"]["date"],
            "wayback_after_date": wayback["after"]["date"],
        }
    return _serialize_scan(latest, plot)


@router.post("/scan/{plot_ref}")
async def run_satellite_scan(
    request: Request,
    plot_ref: str,
    auto_flag: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: Optional[models.User] = Depends(get_optional_user),
):
    """Run live Copernicus Sentinel-2 spectral & change-detection scan for a plot."""
    if not current_user:
        enforce_rate_limit(request, "satellite_scan", per_minute=6, daily_cap=150)

    plot = _resolve_plot(db, plot_ref)
    unresolved = (
        db.query(models.Violation)
        .filter(models.Violation.plot_id == plot.id, models.Violation.is_resolved == False)
        .count()
    )

    try:
        result = analyze_plot_satellite(plot, unresolved_violations=unresolved)
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    scan = models.SatelliteScan(
        plot_id=plot.id,
        source=result["source"],
        acquisition_date=result["acquisition_date"],
        cloud_cover_pct=result["cloud_cover_pct"],
        baseline_ndvi=result["baseline_ndvi"],
        recent_ndvi=result["recent_ndvi"],
        baseline_ndbi=result["baseline_ndbi"],
        recent_ndbi=result["recent_ndbi"],
        baseline_built_pct=result["baseline_built_pct"],
        built_up_pct=result["built_up_pct"],
        vegetation_pct=result["vegetation_pct"],
        perimeter_built_delta=result["perimeter_built_delta"],
        reality_score=result["reality_score"],
        verdict=result["verdict"],
        confidence=result["confidence"],
        findings_json=json.dumps(result["findings"]),
        timeseries_json=json.dumps(result["timeseries"]),
        wayback_before_date=result["wayback_before_date"],
        wayback_after_date=result["wayback_after_date"],
        scanned_at=datetime.utcnow(),
    )
    db.add(scan)

    is_operator = bool(current_user and current_user.role.value in ("admin", "analyst"))

    # Update estimated actual used area on the plot only for signed-in operators
    if is_operator and plot.allotted_area_sqm:
        plot.actual_used_area_sqm = round(plot.allotted_area_sqm * (result["built_up_pct"] / 100.0), 2)
        plot.updated_at = datetime.utcnow()

    # Optional automatic flagging strictly for authenticated admin/analyst operators
    if auto_flag and result["verdict"] == "SUSPICIOUS" and is_operator:
        plot.status = models.PlotStatus.VIOLATION
        plot.drone_verification_required = True
        db.add(
            models.Alert(
                plot_id=plot.id,
                title=f"Sentinel-2 Anomaly: {plot.plot_id}",
                message=f"Live Sentinel-2 scan flagged {plot.plot_id} (Reality Score {result['reality_score']}/100, Built-up {result['built_up_pct']}%).",
                severity=models.AlertSeverity.HIGH,
                alert_type="encroachment",
            )
        )

    db.commit()
    db.refresh(scan)
    return _serialize_scan(scan, plot)


@router.get("/imagery/{plot_ref}")
async def get_satellite_imagery(
    request: Request,
    plot_ref: str,
    mode: str = Query(
        "wayback_after",
        pattern="^(wayback_before|wayback_after|sentinel_rgb|sentinel_ndvi|sentinel_ndbi)$",
    ),
    db: Session = Depends(get_db),
    current_user: Optional[models.User] = Depends(get_optional_user),
):
    """Serve cropped plot satellite imagery (Esri Wayback historical or live Sentinel-2)."""
    if not current_user and mode.startswith("sentinel_"):
        enforce_rate_limit(request, "satellite_imagery", per_minute=20, daily_cap=300)

    plot = _resolve_plot(db, plot_ref)
    try:
        img_bytes, mime = get_plot_imagery(plot, mode=mode)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc))

    return Response(
        content=img_bytes,
        media_type=mime,
        headers={"Cache-Control": "public, max-age=3600"},
    )
