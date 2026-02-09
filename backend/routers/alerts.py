from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from typing import List, Optional

from database import get_db
import models
import schemas
from auth import get_current_user, require_role

router = APIRouter(prefix="/alerts", tags=["Alerts"])

@router.get("/", response_model=List[schemas.AlertResponse])
async def list_alerts(
    severity: Optional[schemas.AlertSeverity] = None,
    alert_type: Optional[str] = None,
    is_read: Optional[bool] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """List all alerts with optional filters"""
    query = db.query(models.Alert).filter(models.Alert.is_dismissed == False)
    
    if severity:
        query = query.filter(models.Alert.severity == severity.value)
    if alert_type:
        query = query.filter(models.Alert.alert_type == alert_type)
    if is_read is not None:
        query = query.filter(models.Alert.is_read == is_read)
    
    return query.order_by(models.Alert.created_at.desc()).offset(skip).limit(limit).all()

@router.get("/unread-count")
async def get_unread_count(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get count of unread alerts"""
    count = db.query(models.Alert).filter(
        models.Alert.is_read == False,
        models.Alert.is_dismissed == False
    ).count()
    return {"unread_count": count}

@router.post("/", response_model=schemas.AlertResponse)
async def create_alert(
    alert: schemas.AlertCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "analyst"]))
):
    """Create a new alert"""
    db_alert = models.Alert(**alert.dict())
    db.add(db_alert)
    db.commit()
    db.refresh(db_alert)
    return db_alert

@router.patch("/{alert_id}/read")
async def mark_alert_read(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Mark an alert as read"""
    db_alert = db.query(models.Alert).filter(models.Alert.id == alert_id).first()
    if not db_alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    
    db_alert.is_read = True
    db.commit()
    return {"message": "Alert marked as read"}

@router.patch("/mark-all-read")
async def mark_all_alerts_read(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Mark all alerts as read"""
    db.query(models.Alert).filter(models.Alert.is_read == False).update({"is_read": True})
    db.commit()
    return {"message": "All alerts marked as read"}

@router.patch("/{alert_id}/dismiss")
async def dismiss_alert(
    alert_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Dismiss an alert"""
    db_alert = db.query(models.Alert).filter(models.Alert.id == alert_id).first()
    if not db_alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    
    db_alert.is_dismissed = True
    db_alert.is_read = True
    db.commit()
    return {"message": "Alert dismissed"}
