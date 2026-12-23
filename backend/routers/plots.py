from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime
import json
import math

from database import get_db
import models
import schemas
from auth import get_current_user, require_role

router = APIRouter(prefix="/plots", tags=["Plots"])


def _generate_box_polygon(center_lat: float, center_lng: float, area_sqm: float) -> str:
    """Build a rectangular polygon around center coordinates sized to area_sqm."""
    side_m = math.sqrt(max(area_sqm or 1000.0, 100.0))
    half_lat = (side_m / 2.0) / 111000.0
    cos_lat = max(math.cos(math.radians(center_lat)), 0.1)
    half_lng = (side_m / 2.0) / (111000.0 * cos_lat)
    coords = [
        [round(center_lng - half_lng, 7), round(center_lat - half_lat, 7)],
        [round(center_lng + half_lng, 7), round(center_lat - half_lat, 7)],
        [round(center_lng + half_lng, 7), round(center_lat + half_lat, 7)],
        [round(center_lng - half_lng, 7), round(center_lat + half_lat, 7)],
        [round(center_lng - half_lng, 7), round(center_lat - half_lat, 7)],
    ]
    return json.dumps(coords)

@router.get("/", response_model=List[schemas.PlotListResponse])
async def list_plots(
    status: Optional[schemas.PlotStatus] = None,
    industrial_area: Optional[str] = None,
    drone_required: Optional[bool] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """List all plots with optional filters"""
    query = db.query(models.Plot)
    
    if status:
        query = query.filter(models.Plot.status == status.value)
    if industrial_area:
        query = query.filter(models.Plot.industrial_area == industrial_area)
    if drone_required is not None:
        query = query.filter(models.Plot.drone_verification_required == drone_required)
    
    return query.offset(skip).limit(limit).all()

@router.get("/index", response_model=List[schemas.PlotSummaryIndex])
async def get_plots_index(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Lightweight index of all plots (without polygon geometry) for map lookup."""
    return db.query(models.Plot).all()

@router.get("/areas", response_model=List[str])
async def get_industrial_areas(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get list of all industrial areas"""
    areas = db.query(models.Plot.industrial_area).distinct().order_by(models.Plot.industrial_area).all()
    return [area[0] for area in areas if area[0]]

@router.get("/by-code/{plot_code}", response_model=schemas.PlotResponse)
async def get_plot_by_code(
    plot_code: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get single plot details by string plot_id (e.g., IA-1407)."""
    plot = db.query(models.Plot).filter(models.Plot.plot_id == plot_code).first()
    if not plot:
        raise HTTPException(status_code=404, detail="Plot not found")
    return plot

@router.get("/{plot_id}", response_model=schemas.PlotResponse)
async def get_plot(
    plot_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get single plot details"""
    plot = db.query(models.Plot).filter(models.Plot.id == plot_id).first()
    if not plot:
        raise HTTPException(status_code=404, detail="Plot not found")
    return plot

@router.post("/", response_model=schemas.PlotResponse)
async def create_plot(
    plot: schemas.PlotCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Create a new plot (admin only)"""
    if db.query(models.Plot).filter(models.Plot.plot_id == plot.plot_id).first():
        raise HTTPException(status_code=400, detail="Plot ID already exists")
    
    plot_data = plot.dict()
    if not plot_data.get("coordinates"):
        plot_data["coordinates"] = _generate_box_polygon(
            plot_data["center_lat"], plot_data["center_lng"], plot_data["allotted_area_sqm"]
        )
    if not plot_data.get("allotment_date"):
        plot_data["allotment_date"] = datetime.utcnow()
    if plot_data.get("status"):
        plot_data["status"] = models.PlotStatus(plot_data["status"].value)
    else:
        plot_data["status"] = models.PlotStatus.COMPLIANT

    db_plot = models.Plot(
        **plot_data,
        drone_verification_required=(plot_data["status"] == models.PlotStatus.VIOLATION)
    )
    db.add(db_plot)
    db.commit()
    db.refresh(db_plot)
    return db_plot

@router.patch("/{plot_id}", response_model=schemas.PlotResponse)
async def update_plot(
    plot_id: int,
    plot_update: schemas.PlotUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "analyst"]))
):
    """Update plot details"""
    db_plot = db.query(models.Plot).filter(models.Plot.id == plot_id).first()
    if not db_plot:
        raise HTTPException(status_code=404, detail="Plot not found")
    
    update_data = plot_update.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_plot, field, value)
    
    db_plot.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(db_plot)
    return db_plot

@router.post("/{plot_id}/flag-violation", response_model=schemas.PlotResponse)
async def flag_violation(
    plot_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "analyst"]))
):
    """Manually flag a plot as having a violation"""
    db_plot = db.query(models.Plot).filter(models.Plot.id == plot_id).first()
    if not db_plot:
        raise HTTPException(status_code=404, detail="Plot not found")
    
    db_plot.status = models.PlotStatus.VIOLATION
    db_plot.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(db_plot)
    return db_plot

@router.post("/{plot_id}/mark-drone-required", response_model=schemas.PlotResponse)
async def mark_drone_required(
    plot_id: int,
    required: bool = True,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "analyst"]))
):
    """Mark plot for drone verification"""
    db_plot = db.query(models.Plot).filter(models.Plot.id == plot_id).first()
    if not db_plot:
        raise HTTPException(status_code=404, detail="Plot not found")
    
    db_plot.drone_verification_required = required
    db_plot.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(db_plot)
    return db_plot

@router.get("/{plot_id}/violations", response_model=List[schemas.ViolationResponse])
async def get_plot_violations(
    plot_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get all violations for a plot"""
    plot = db.query(models.Plot).filter(models.Plot.id == plot_id).first()
    if not plot:
        raise HTTPException(status_code=404, detail="Plot not found")
    return plot.violations
