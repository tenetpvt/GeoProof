from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional
from datetime import datetime

from database import get_db
import models
import schemas
from auth import get_current_user, require_role

router = APIRouter(prefix="/violations", tags=["Violations"])

@router.get("/", response_model=List[schemas.ViolationResponse])
async def list_violations(
    violation_type: Optional[schemas.ViolationType] = None,
    is_resolved: Optional[bool] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """List all violations with optional filters"""
    query = db.query(models.Violation)
    
    if violation_type:
        query = query.filter(models.Violation.violation_type == violation_type.value)
    if is_resolved is not None:
        query = query.filter(models.Violation.is_resolved == is_resolved)
    
    return query.order_by(models.Violation.detected_date.desc()).offset(skip).limit(limit).all()

@router.get("/{violation_id}", response_model=schemas.ViolationResponse)
async def get_violation(
    violation_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get single violation details"""
    violation = db.query(models.Violation).filter(models.Violation.id == violation_id).first()
    if not violation:
        raise HTTPException(status_code=404, detail="Violation not found")
    return violation

@router.post("/", response_model=schemas.ViolationResponse)
async def create_violation(
    violation: schemas.ViolationCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "analyst"]))
):
    """Create a new violation (manual flagging)"""
    # Verify plot exists
    plot = db.query(models.Plot).filter(models.Plot.id == violation.plot_id).first()
    if not plot:
        raise HTTPException(status_code=404, detail="Plot not found")
    
    db_violation = models.Violation(**violation.dict())
    db.add(db_violation)
    
    # Update plot status and encroachment geometry
    plot.status = models.PlotStatus.VIOLATION
    plot.drone_verification_required = True
    if violation.encroachment_boundary:
        plot.encroachment_coordinates = violation.encroachment_boundary
    plot.updated_at = datetime.utcnow()
    
    # Create alert
    alert = models.Alert(
        plot_id=plot.id,
        title=f"New Violation: {violation.violation_type.value.replace('_', ' ').title()}",
        message=f"Violation detected on plot {plot.plot_id}: {violation.description}",
        severity=models.AlertSeverity.HIGH,
        alert_type="violation"
    )
    db.add(alert)
    
    db.commit()
    db.refresh(db_violation)
    return db_violation

@router.patch("/{violation_id}", response_model=schemas.ViolationResponse)
async def update_violation(
    violation_id: int,
    violation_update: schemas.ViolationUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "analyst"]))
):
    """Update violation details"""
    db_violation = db.query(models.Violation).filter(models.Violation.id == violation_id).first()
    if not db_violation:
        raise HTTPException(status_code=404, detail="Violation not found")
    
    update_data = violation_update.dict(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_violation, field, value)
    
    if violation_update.is_resolved:
        db_violation.resolved_date = datetime.utcnow()
        
        # Check if plot has any other unresolved violations
        other_violations = db.query(models.Violation).filter(
            models.Violation.plot_id == db_violation.plot_id,
            models.Violation.id != db_violation.id,
            models.Violation.is_resolved == False
        ).count()
        
        if other_violations == 0:
            plot = db.query(models.Plot).filter(models.Plot.id == db_violation.plot_id).first()
            if plot:
                plot.status = models.PlotStatus.COMPLIANT
                plot.updated_at = datetime.utcnow()
    
    db.commit()
    db.refresh(db_violation)
    return db_violation

@router.delete("/{violation_id}")
async def delete_violation(
    violation_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Delete a violation (admin only)"""
    db_violation = db.query(models.Violation).filter(models.Violation.id == violation_id).first()
    if not db_violation:
        raise HTTPException(status_code=404, detail="Violation not found")
    
    db.delete(db_violation)
    db.commit()
    return {"message": "Violation deleted"}
