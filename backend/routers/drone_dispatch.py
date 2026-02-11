from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session, joinedload
from typing import List, Optional
from datetime import datetime
import json

from database import get_db
import models
import schemas
from auth import get_current_user, require_role

router = APIRouter(prefix="/drone", tags=["Drone Dispatch"])


@router.post("/dispatch", response_model=schemas.DroneDispatchResponse)
async def create_dispatch(
    dispatch: schemas.DroneDispatchCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "analyst"]))
):
    """Schedule a drone survey for a plot"""
    plot = db.query(models.Plot).filter(models.Plot.id == dispatch.plot_id).first()
    if not plot:
        raise HTTPException(status_code=404, detail="Plot not found")
    
    # Create dispatch
    db_dispatch = models.DroneDispatch(
        plot_id=dispatch.plot_id,
        scheduled_by=current_user.id,
        scheduled_date=dispatch.scheduled_date,
        priority=dispatch.priority,
        survey_type=dispatch.survey_type,
        notes=dispatch.notes
    )
    db.add(db_dispatch)
    
    # Mark plot as drone required
    plot.drone_verification_required = True
    plot.updated_at = datetime.utcnow()
    
    # Create alert
    alert = models.Alert(
        plot_id=plot.id,
        title=f"Drone Survey Scheduled: {plot.plot_id}",
        message=f"A {dispatch.survey_type.value} drone survey has been scheduled for {plot.plot_id} on {dispatch.scheduled_date.strftime('%Y-%m-%d %H:%M')}",
        severity=models.AlertSeverity.MEDIUM,
        alert_type="drone_dispatch"
    )
    db.add(alert)
    
    db.commit()
    db.refresh(db_dispatch)
    
    return _dispatch_to_response(db_dispatch, plot)


@router.get("/queue", response_model=List[schemas.DroneDispatchResponse])
async def get_verification_queue(
    status: Optional[str] = None,
    priority: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get prioritized verification queue"""
    query = db.query(models.DroneDispatch).options(joinedload(models.DroneDispatch.plot))
    
    if status:
        query = query.filter(models.DroneDispatch.status == status)
    if priority:
        query = query.filter(models.DroneDispatch.priority == priority)
    
    # Priority ordering: critical > high > medium > low
    priority_order = {
        'critical': 0, 'high': 1, 'medium': 2, 'low': 3
    }
    
    dispatches = query.order_by(
        models.DroneDispatch.created_at.desc()
    ).offset(skip).limit(limit).all()
    
    # Sort by priority in Python
    dispatches.sort(key=lambda d: priority_order.get(d.priority, 2))
    
    return [_dispatch_to_response(d, d.plot) for d in dispatches]


@router.get("/queue/stats")
async def get_queue_stats(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get verification queue statistics"""
    total = db.query(models.DroneDispatch).count()
    scheduled = db.query(models.DroneDispatch).filter(
        models.DroneDispatch.status == models.DroneDispatchStatus.SCHEDULED
    ).count()
    in_progress = db.query(models.DroneDispatch).filter(
        models.DroneDispatch.status == models.DroneDispatchStatus.IN_PROGRESS
    ).count()
    completed = db.query(models.DroneDispatch).filter(
        models.DroneDispatch.status == models.DroneDispatchStatus.COMPLETED
    ).count()
    
    return {
        "total": total,
        "scheduled": scheduled,
        "in_progress": in_progress,
        "completed": completed,
        "pending": scheduled + in_progress
    }


@router.get("/{dispatch_id}")
async def get_dispatch(
    dispatch_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get dispatch details with verification if available"""
    dispatch = db.query(models.DroneDispatch).options(
        joinedload(models.DroneDispatch.plot),
        joinedload(models.DroneDispatch.verification)
    ).filter(models.DroneDispatch.id == dispatch_id).first()
    
    if not dispatch:
        raise HTTPException(status_code=404, detail="Dispatch not found")
    
    result = _dispatch_to_response(dispatch, dispatch.plot)
    result_dict = result.dict() if hasattr(result, 'dict') else result.__dict__
    
    # Add verification data
    if dispatch.verification:
        v = dispatch.verification
        result_dict["verification"] = {
            "id": v.id,
            "verified_by": v.verified_by,
            "result": v.result.value if v.result else None,
            "findings": v.findings,
            "boundary_deviation_pct": v.boundary_deviation_pct,
            "unauthorized_structures": v.unauthorized_structures,
            "encroachment_area_sqm": v.encroachment_area_sqm,
            "created_at": v.created_at.isoformat() if v.created_at else None
        }
    
    return result_dict


@router.patch("/{dispatch_id}/status")
async def update_dispatch_status(
    dispatch_id: int,
    status: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "analyst"]))
):
    """Update dispatch status"""
    dispatch = db.query(models.DroneDispatch).filter(
        models.DroneDispatch.id == dispatch_id
    ).first()
    
    if not dispatch:
        raise HTTPException(status_code=404, detail="Dispatch not found")
    
    dispatch.status = status
    if status == "completed":
        dispatch.completed_at = datetime.utcnow()
    elif status == "in_progress":
        dispatch.completed_at = None
    
    db.commit()
    db.refresh(dispatch)
    
    return {"message": f"Dispatch status updated to {status}", "id": dispatch.id}


@router.post("/{dispatch_id}/verify")
async def submit_verification(
    dispatch_id: int,
    verification: schemas.FieldVerificationCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "analyst"]))
):
    """Submit field verification results"""
    dispatch = db.query(models.DroneDispatch).options(
        joinedload(models.DroneDispatch.plot)
    ).filter(models.DroneDispatch.id == dispatch_id).first()
    
    if not dispatch:
        raise HTTPException(status_code=404, detail="Dispatch not found")
    
    if dispatch.verification:
        raise HTTPException(status_code=400, detail="Verification already exists for this dispatch")
    
    # Create verification
    db_verification = models.FieldVerification(
        dispatch_id=dispatch_id,
        verified_by=current_user.id,
        result=verification.result,
        findings=verification.findings,
        photos=json.dumps(verification.photos) if verification.photos else None,
        boundary_deviation_pct=verification.boundary_deviation_pct,
        unauthorized_structures=verification.unauthorized_structures,
        encroachment_area_sqm=verification.encroachment_area_sqm
    )
    db.add(db_verification)
    
    # Update dispatch status
    dispatch.status = models.DroneDispatchStatus.COMPLETED
    dispatch.completed_at = datetime.utcnow()
    
    # Update plot based on verification result
    plot = dispatch.plot
    if verification.result == schemas.VerificationResult.CONFIRMED:
        plot.status = models.PlotStatus.VIOLATION
        # Create violation record
        violation = models.Violation(
            plot_id=plot.id,
            violation_type=models.ViolationType.ENCROACHMENT,
            description=f"Drone verification confirmed: {verification.findings}",
            detected_by="drone_verification",
            affected_area_sqm=verification.encroachment_area_sqm
        )
        db.add(violation)
        
        alert = models.Alert(
            plot_id=plot.id,
            title=f"Violation Confirmed: {plot.plot_id}",
            message=f"Drone verification confirmed violation at {plot.plot_id}: {verification.findings}",
            severity=models.AlertSeverity.HIGH,
            alert_type="violation_confirmed"
        )
        db.add(alert)
        
    elif verification.result == schemas.VerificationResult.DISMISSED:
        plot.drone_verification_required = False
        if plot.status != models.PlotStatus.VIOLATION:
            plot.status = models.PlotStatus.COMPLIANT
        
        alert = models.Alert(
            plot_id=plot.id,
            title=f"Verification Clear: {plot.plot_id}",
            message=f"Drone verification dismissed concerns at {plot.plot_id}",
            severity=models.AlertSeverity.LOW,
            alert_type="verification_clear"
        )
        db.add(alert)
        
    elif verification.result == schemas.VerificationResult.ESCALATED:
        plot.status = models.PlotStatus.VIOLATION
        
        alert = models.Alert(
            plot_id=plot.id,
            title=f"⚠️ Escalated: {plot.plot_id}",
            message=f"Drone verification escalated for {plot.plot_id}: {verification.findings}",
            severity=models.AlertSeverity.CRITICAL,
            alert_type="verification_escalated"
        )
        db.add(alert)
    
    plot.last_inspection_date = datetime.utcnow()
    plot.updated_at = datetime.utcnow()
    
    db.commit()
    db.refresh(db_verification)
    
    return {
        "message": f"Verification submitted: {verification.result.value}",
        "verification_id": db_verification.id,
        "plot_status": plot.status.value
    }


@router.get("/plot/{plot_id}/history")
async def get_plot_dispatch_history(
    plot_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get full lifecycle history for a plot"""
    plot = db.query(models.Plot).filter(models.Plot.id == plot_id).first()
    if not plot:
        raise HTTPException(status_code=404, detail="Plot not found")
    
    dispatches = db.query(models.DroneDispatch).options(
        joinedload(models.DroneDispatch.verification)
    ).filter(
        models.DroneDispatch.plot_id == plot_id
    ).order_by(models.DroneDispatch.created_at.desc()).all()
    
    history = []
    for d in dispatches:
        entry = {
            "dispatch_id": d.id,
            "scheduled_date": d.scheduled_date.isoformat(),
            "priority": d.priority,
            "survey_type": d.survey_type.value,
            "status": d.status.value,
            "created_at": d.created_at.isoformat(),
            "completed_at": d.completed_at.isoformat() if d.completed_at else None,
            "verification": None
        }
        if d.verification:
            entry["verification"] = {
                "result": d.verification.result.value,
                "findings": d.verification.findings,
                "boundary_deviation_pct": d.verification.boundary_deviation_pct,
                "unauthorized_structures": d.verification.unauthorized_structures,
                "encroachment_area_sqm": d.verification.encroachment_area_sqm,
                "created_at": d.verification.created_at.isoformat()
            }
        history.append(entry)
    
    # Determine lifecycle stage
    active_dispatch = next((d for d in dispatches if d.status.value in ['scheduled', 'in_progress']), None)
    latest_completed = next((d for d in dispatches if d.status.value == 'completed'), None)
    
    lifecycle_stage = "detected"
    if plot.drone_verification_required and not active_dispatch and not latest_completed:
        lifecycle_stage = "flagged"
    elif active_dispatch and active_dispatch.status.value == "scheduled":
        lifecycle_stage = "dispatched"
    elif active_dispatch and active_dispatch.status.value == "in_progress":
        lifecycle_stage = "in_progress"
    elif latest_completed and latest_completed.verification:
        result = latest_completed.verification.result.value
        lifecycle_stage = "resolved" if result == "dismissed" else "escalated" if result == "escalated" else "verified"
    elif latest_completed:
        lifecycle_stage = "verified"
    
    return {
        "plot_id": plot.plot_id,
        "lifecycle_stage": lifecycle_stage,
        "dispatches": history,
        "total_dispatches": len(dispatches)
    }


def _dispatch_to_response(dispatch, plot):
    """Convert dispatch model to response with plot info"""
    return schemas.DroneDispatchResponse(
        id=dispatch.id,
        plot_id=dispatch.plot_id,
        scheduled_by=dispatch.scheduled_by,
        scheduled_date=dispatch.scheduled_date,
        priority=dispatch.priority,
        survey_type=dispatch.survey_type,
        status=dispatch.status,
        notes=dispatch.notes,
        created_at=dispatch.created_at,
        completed_at=dispatch.completed_at,
        plot_name=plot.industry_name if plot else None,
        plot_code=plot.plot_id if plot else None,
        industrial_area=plot.industrial_area if plot else None
    )
