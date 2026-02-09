from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel, EmailStr
from typing import List, Optional
from datetime import datetime
import logging

from database import get_db
import models
from auth import get_current_user

router = APIRouter(prefix="/notifications", tags=["Notifications"])

# In-memory storage for demo (would use database in production)
notification_preferences = {}
notification_log = []

class NotificationPreferences(BaseModel):
    email_enabled: bool = True
    sms_enabled: bool = False
    email_address: Optional[str] = None
    phone_number: Optional[str] = None
    notify_violations: bool = True
    notify_boundary_changes: bool = True
    notify_drone_surveys: bool = True
    notify_compliance_updates: bool = False
    min_priority: str = "medium"  # low, medium, high, critical

class NotificationLog(BaseModel):
    id: int
    type: str  # email or sms
    recipient: str
    subject: str
    message: str
    status: str  # sent, failed, pending
    created_at: datetime

class SendNotificationRequest(BaseModel):
    alert_type: str
    plot_id: str
    message: str
    priority: str = "high"

@router.get("/preferences")
async def get_notification_preferences(
    current_user: models.User = Depends(get_current_user)
):
    """Get notification preferences for current user"""
    user_prefs = notification_preferences.get(current_user.id, {
        "email_enabled": True,
        "sms_enabled": False,
        "email_address": current_user.email,
        "phone_number": None,
        "notify_violations": True,
        "notify_boundary_changes": True,
        "notify_drone_surveys": True,
        "notify_compliance_updates": False,
        "min_priority": "medium"
    })
    return user_prefs

@router.post("/preferences")
async def update_notification_preferences(
    prefs: NotificationPreferences,
    current_user: models.User = Depends(get_current_user)
):
    """Update notification preferences for current user"""
    notification_preferences[current_user.id] = prefs.dict()
    return {"message": "Preferences updated successfully", "preferences": prefs}

@router.get("/log", response_model=List[dict])
async def get_notification_log(
    limit: int = 20,
    current_user: models.User = Depends(get_current_user)
):
    """Get recent notification log for current user"""
    user_logs = [log for log in notification_log if log.get("user_id") == current_user.id]
    return sorted(user_logs, key=lambda x: x["created_at"], reverse=True)[:limit]

@router.post("/send")
async def send_notification(
    request: SendNotificationRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Send email/SMS notification for a violation or alert.
    In demo mode, this simulates sending without actually dispatching.
    """
    prefs = notification_preferences.get(current_user.id, {
        "email_enabled": True,
        "sms_enabled": False,
        "email_address": current_user.email,
        "phone_number": None
    })
    
    results = []
    
    # Simulate Email Notification
    if prefs.get("email_enabled") and prefs.get("email_address"):
        email_log = {
            "id": len(notification_log) + 1,
            "user_id": current_user.id,
            "type": "email",
            "recipient": prefs["email_address"],
            "subject": f"🚨 CSIDC Alert: {request.alert_type.replace('_', ' ').title()} - {request.plot_id}",
            "message": request.message,
            "status": "sent",
            "priority": request.priority,
            "created_at": datetime.now().isoformat()
        }
        notification_log.append(email_log)
        results.append({
            "type": "email",
            "status": "sent",
            "recipient": prefs["email_address"],
            "message": f"Email notification sent to {prefs['email_address']}"
        })
        logging.info(f"[DEMO] Email sent to {prefs['email_address']}: {request.message}")
    
    # Simulate SMS Notification
    if prefs.get("sms_enabled") and prefs.get("phone_number"):
        sms_log = {
            "id": len(notification_log) + 1,
            "user_id": current_user.id,
            "type": "sms",
            "recipient": prefs["phone_number"],
            "subject": f"CSIDC Alert: {request.plot_id}",
            "message": request.message[:160],  # SMS character limit
            "status": "sent",
            "priority": request.priority,
            "created_at": datetime.now().isoformat()
        }
        notification_log.append(sms_log)
        results.append({
            "type": "sms",
            "status": "sent",
            "recipient": prefs["phone_number"],
            "message": f"SMS notification sent to {prefs['phone_number']}"
        })
        logging.info(f"[DEMO] SMS sent to {prefs['phone_number']}: {request.message[:50]}...")
    
    if not results:
        return {
            "status": "no_notifications",
            "message": "No notification channels enabled or configured",
            "results": []
        }
    
    return {
        "status": "success",
        "message": f"Sent {len(results)} notification(s)",
        "results": results
    }

@router.post("/test")
async def test_notification(
    current_user: models.User = Depends(get_current_user)
):
    """Send a test notification to verify configuration"""
    prefs = notification_preferences.get(current_user.id, {
        "email_enabled": True,
        "email_address": current_user.email
    })
    
    test_results = []
    
    if prefs.get("email_enabled") and prefs.get("email_address"):
        test_log = {
            "id": len(notification_log) + 1,
            "user_id": current_user.id,
            "type": "email",
            "recipient": prefs["email_address"],
            "subject": "CSIDC Test Notification",
            "message": "This is a test notification from CSIDC Land Monitoring System. If you received this, your email notifications are configured correctly.",
            "status": "sent",
            "priority": "low",
            "created_at": datetime.now().isoformat()
        }
        notification_log.append(test_log)
        test_results.append({"type": "email", "status": "sent", "recipient": prefs["email_address"]})
    
    if prefs.get("sms_enabled") and prefs.get("phone_number"):
        test_log = {
            "id": len(notification_log) + 1,
            "user_id": current_user.id,
            "type": "sms",
            "recipient": prefs["phone_number"],
            "subject": "CSIDC Test",
            "message": "CSIDC Test: SMS notifications configured.",
            "status": "sent",
            "priority": "low",
            "created_at": datetime.now().isoformat()
        }
        notification_log.append(test_log)
        test_results.append({"type": "sms", "status": "sent", "recipient": prefs["phone_number"]})
    
    return {
        "status": "success" if test_results else "no_channels",
        "message": "Test notification(s) sent" if test_results else "No notification channels configured",
        "results": test_results
    }
