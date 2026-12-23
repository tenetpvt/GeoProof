from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from datetime import datetime, timedelta
from typing import Optional, List

from database import get_db
import models
from routers.auth import get_current_user

router = APIRouter(
    prefix="/inspections",
    tags=["inspections"],
    responses={404: {"description": "Not found"}},
)


def compute_priority_score(plot, violation_count: int, days_since_inspection: int, start_date: datetime, bills: List[models.UtilityBill]) -> dict:
    """
    Compute a priority score (0-100) for inspection scheduling.
    Higher = more urgent.
    """
    score = 0
    reasons = []

    # 1. Status factor (0-25)
    if plot.status == models.PlotStatus.VIOLATION:
        score += 25
        reasons.append("Active violation status")
    elif plot.status == models.PlotStatus.UNDERUTILIZED:
        score += 12
        reasons.append("Underutilized land")

    # 2. Days since last inspection (0-25)
    if days_since_inspection > 180:
        score += 25
        reasons.append(f"No inspection in {days_since_inspection} days")
    elif days_since_inspection > 90:
        score += 18
        reasons.append(f"Inspection overdue ({days_since_inspection} days)")
    elif days_since_inspection > 30:
        score += 8
        reasons.append(f"Last inspected {days_since_inspection} days ago")

    # 3. Violation history (0-25)
    if violation_count >= 3:
        score += 25
        reasons.append(f"Multiple violations ({violation_count})")
    elif violation_count >= 1:
        score += 15
        reasons.append(f"{violation_count} violation(s) on record")

    # 4. Financial compliance (0-15)
    dues_pending = 0
    if not plot.lease_paid:
        dues_pending += 1
        reasons.append("Lease payment pending")
    if not plot.water_charges_paid:
        dues_pending += 1
        reasons.append("Water charges pending")
    if not plot.other_dues_clear:
        dues_pending += 1
        reasons.append("Other dues pending")
    score += min(15, dues_pending * 5)

    # 5. Electricity Consumption Anomaly (0-35) - Critical Indicator
    # Check for sudden drop in consumption (e.g. shutdown)

    if bills and len(bills) >= 6:
        recent_3 = bills[:3]
        older = bills[3:]
        
        avg_recent = sum(b.consumption_kwh for b in recent_3) / len(recent_3)
        avg_old = sum(b.consumption_kwh for b in older) / len(older)
        
        # If recent consumption is less than 30% of historical average
        if avg_old > 0 and avg_recent < (avg_old * 0.3):
            score += 35
            drop_pct = int(((avg_old - avg_recent) / avg_old) * 100)
            # Embed details in string for frontend parsing (format: "Reason | Tooltip")
            reasons.insert(0, f"⚡ Power drop detected (-{drop_pct}%)|Avg: {int(avg_old)} → {int(avg_recent)} kWh")
        # If consumption is extremely low (household level) for industry
        elif avg_recent < 200: 
            score += 20
            reasons.insert(0, f"⚡ Abnormal low power ({int(avg_recent)} kWh)|Industry avg: >2000 kWh")

    # Determine urgency
    if score >= 70:
        urgency = "critical"
    elif score >= 50:
        urgency = "high"
    elif score >= 30:
        urgency = "medium"
    else:
        urgency = "low"

    # Suggest inspection date based on urgency
    if urgency == "critical":
        suggested_date = start_date + timedelta(days=1)
    elif urgency == "high":
        suggested_date = start_date + timedelta(days=3)
    elif urgency == "medium":
        suggested_date = start_date + timedelta(days=7)
    else:
        suggested_date = start_date + timedelta(days=14)

    return {
        "priority_score": min(100, score),
        "urgency": urgency,
        "reasons": reasons,
        "suggested_date": suggested_date.strftime("%Y-%m-%d")
    }


@router.get("/schedule")
async def get_inspection_schedule(
    area: Optional[str] = None,
    urgency: Optional[str] = None,
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """
    Generate a priority-ranked inspection schedule for all plots.
    Returns plots sorted by inspection priority (highest first).
    """
    query = db.query(models.Plot)

    if area:
        query = query.filter(models.Plot.industrial_area == area)

    plots = query.all()
    now = datetime.utcnow()

    # Bulk fetch violation counts to prevent N+1 query problem
    violation_counts = dict(
        db.query(models.Violation.plot_id, func.count(models.Violation.id))
        .group_by(models.Violation.plot_id)
        .all()
    )

    # Bulk fetch utility bills to prevent N+1 query problem
    all_bills = db.query(models.UtilityBill).order_by(models.UtilityBill.billing_month.desc()).all()
    bills_by_plot = {}
    for b in all_bills:
        if b.plot_id not in bills_by_plot:
            bills_by_plot[b.plot_id] = []
        bills_by_plot[b.plot_id].append(b)

    schedule = []
    for plot in plots:
        # Get pre-computed violation count
        violation_count = violation_counts.get(plot.id, 0)

        # Days since last inspection
        if plot.last_inspection_date:
            days_since = (now - plot.last_inspection_date).days
        else:
            days_since = 999  # Never inspected

        priority = compute_priority_score(plot, violation_count, days_since, now, bills_by_plot.get(plot.id, []))

        if urgency and priority["urgency"] != urgency:
            continue

        schedule.append({
            "plot_id": plot.plot_id,
            "plot_db_id": plot.id,
            "industry_name": plot.industry_name,
            "industry_type": plot.industry_type,
            "industrial_area": plot.industrial_area,
            "sector": plot.sector,
            "status": plot.status.value,
            "center_lat": plot.center_lat,
            "center_lng": plot.center_lng,
            "allotted_area_sqm": plot.allotted_area_sqm,
            "last_inspection_date": plot.last_inspection_date.strftime("%Y-%m-%d") if plot.last_inspection_date else None,
            "days_since_inspection": days_since if days_since < 999 else None,
            "violation_count": violation_count,
            "lease_paid": plot.lease_paid,
            "water_charges_paid": plot.water_charges_paid,
            "other_dues_clear": plot.other_dues_clear,
            **priority
        })

    # Sort by priority score descending
    schedule.sort(key=lambda x: x["priority_score"], reverse=True)

    # Summary stats
    total = len(schedule)
    critical = sum(1 for s in schedule if s["urgency"] == "critical")
    high = sum(1 for s in schedule if s["urgency"] == "high")
    medium = sum(1 for s in schedule if s["urgency"] == "medium")
    low = sum(1 for s in schedule if s["urgency"] == "low")

    return {
        "schedule": schedule[:limit],
        "summary": {
            "total": total,
            "critical": critical,
            "high": high,
            "medium": medium,
            "low": low
        }
    }
