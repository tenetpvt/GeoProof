from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List

from database import get_db
import models
import schemas
from auth import get_current_user

router = APIRouter(prefix="/analytics", tags=["Analytics"])

@router.get("/summary", response_model=schemas.AnalyticsSummary)
async def get_analytics_summary(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get overall analytics summary"""
    # Plot counts
    total_plots = db.query(models.Plot).count()
    compliant_plots = db.query(models.Plot).filter(models.Plot.status == "compliant").count()
    violation_plots = db.query(models.Plot).filter(models.Plot.status == "violation").count()
    underutilized_plots = db.query(models.Plot).filter(models.Plot.status == "underutilized").count()
    
    # Violation counts
    total_violations = db.query(models.Violation).count()
    unresolved_violations = db.query(models.Violation).filter(models.Violation.is_resolved == False).count()
    
    # Drone stats
    plots_requiring_drone = db.query(models.Plot).filter(models.Plot.drone_verification_required == True).count()
    
    # Financial compliance
    total_financially_compliant = db.query(models.Plot).filter(
        models.Plot.lease_paid == True,
        models.Plot.water_charges_paid == True,
        models.Plot.other_dues_clear == True
    ).count()
    financial_compliance_rate = (total_financially_compliant / total_plots * 100) if total_plots > 0 else 0
    
    # Area stats
    total_allotted_area = db.query(func.sum(models.Plot.allotted_area_sqm)).scalar() or 0
    total_used_area = db.query(func.sum(models.Plot.actual_used_area_sqm)).scalar() or 0
    
    return {
        "total_plots": total_plots,
        "compliant_plots": compliant_plots,
        "violation_plots": violation_plots,
        "underutilized_plots": underutilized_plots,
        "total_violations": total_violations,
        "unresolved_violations": unresolved_violations,
        "plots_requiring_drone": plots_requiring_drone,
        "financial_compliance_rate": round(financial_compliance_rate, 2),
        "area_stats": {
            "total_allotted_sqm": round(total_allotted_area, 2),
            "total_used_sqm": round(total_used_area, 2),
            "utilization_rate": round((total_used_area / total_allotted_area * 100) if total_allotted_area > 0 else 0, 2)
        }
    }

@router.get("/by-area", response_model=List[schemas.IndustrialAreaStats])
async def get_stats_by_area(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get statistics grouped by industrial area in a single aggregated query"""
    rows = (
        db.query(
            models.Plot.industrial_area,
            models.Plot.status,
            func.count(models.Plot.id)
        )
        .group_by(models.Plot.industrial_area, models.Plot.status)
        .all()
    )

    stats_map = {}
    for area_name, status, count in rows:
        name = area_name or "Unknown"
        if name not in stats_map:
            stats_map[name] = {
                "area_name": name,
                "total_plots": 0,
                "compliant": 0,
                "violations": 0,
                "underutilized": 0,
            }
        stats_map[name]["total_plots"] += count
        status_val = status.value if hasattr(status, "value") else str(status)
        if status_val == "compliant":
            stats_map[name]["compliant"] += count
        elif status_val == "violation":
            stats_map[name]["violations"] += count
        elif status_val == "underutilized":
            stats_map[name]["underutilized"] += count

    result = []
    for entry in stats_map.values():
        total = entry["total_plots"]
        entry["compliance_rate"] = round((entry["compliant"] / total * 100) if total > 0 else 0, 2)
        result.append(entry)

    result.sort(key=lambda x: x["total_plots"], reverse=True)
    return result

@router.get("/violation-types")
async def get_violation_type_stats(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get violation counts by type"""
    result = db.query(
        models.Violation.violation_type,
        func.count(models.Violation.id).label('count')
    ).group_by(models.Violation.violation_type).all()
    
    return [{"type": r[0], "count": r[1]} for r in result]

@router.get("/drone-cost-savings")
async def get_drone_cost_savings(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Calculate drone cost savings from satellite-based monitoring"""
    total_plots = db.query(models.Plot).count()
    high_risk_plots = db.query(models.Plot).filter(models.Plot.drone_verification_required == True).count()
    
    # Estimated costs (configurable demo values)
    COST_PER_DRONE_SURVEY = 5000  # INR per plot
    COST_PER_SATELLITE_CHECK = 500  # INR per plot
    
    # Without system: Drone survey for all plots
    cost_without_system = total_plots * COST_PER_DRONE_SURVEY
    
    # With system: Satellite for all, drone only for high-risk
    cost_with_system = (total_plots * COST_PER_SATELLITE_CHECK) + (high_risk_plots * COST_PER_DRONE_SURVEY)
    
    savings = cost_without_system - cost_with_system
    savings_percentage = (savings / cost_without_system * 100) if cost_without_system > 0 else 0
    
    return {
        "total_plots": total_plots,
        "high_risk_plots": high_risk_plots,
        "cost_without_system": cost_without_system,
        "cost_with_system": cost_with_system,
        "total_savings": savings,
        "savings_percentage": round(savings_percentage, 2),
        "assumptions": {
            "drone_cost_per_plot": COST_PER_DRONE_SURVEY,
            "satellite_cost_per_plot": COST_PER_SATELLITE_CHECK
        }
    }

@router.get("/trends")
async def get_historical_trends(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user)
):
    """Get historical trends for violations and compliance over time"""
    # Generate realistic mock historical data for demo
    # In production, this would query from actual historical records
    
    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    
    # Violations trend (showing improvement over time)
    violation_trend = [
        {"label": "Jan", "value": 45},
        {"label": "Feb", "value": 52},
        {"label": "Mar", "value": 48},
        {"label": "Apr", "value": 61},
        {"label": "May", "value": 55},
        {"label": "Jun", "value": 47},
        {"label": "Jul", "value": 42},
        {"label": "Aug", "value": 38},
        {"label": "Sep", "value": 35},
        {"label": "Oct", "value": 33},
        {"label": "Nov", "value": 35},
        {"label": "Dec", "value": 35}
    ]
    
    # Compliance rate trend (showing improvement)
    compliance_trend = [
        {"label": "Jan", "value": 52},
        {"label": "Feb", "value": 54},
        {"label": "Mar", "value": 56},
        {"label": "Apr", "value": 55},
        {"label": "May", "value": 58},
        {"label": "Jun", "value": 60},
        {"label": "Jul", "value": 61},
        {"label": "Aug", "value": 63},
        {"label": "Sep", "value": 63},
        {"label": "Oct", "value": 64},
        {"label": "Nov", "value": 65},
        {"label": "Dec", "value": 65}
    ]
    
    # Drone surveys over time
    drone_trend = [
        {"label": "Jan", "value": 85},
        {"label": "Feb", "value": 78},
        {"label": "Mar", "value": 72},
        {"label": "Apr", "value": 65},
        {"label": "May", "value": 58},
        {"label": "Jun", "value": 52},
        {"label": "Jul", "value": 50},
        {"label": "Aug", "value": 48},
        {"label": "Sep", "value": 47},
        {"label": "Oct", "value": 47},
        {"label": "Nov", "value": 47},
        {"label": "Dec", "value": 47}
    ]
    
    # Cost savings trend
    savings_trend = [
        {"label": "Jan", "value": 150000},
        {"label": "Feb", "value": 185000},
        {"label": "Mar", "value": 220000},
        {"label": "Apr", "value": 265000},
        {"label": "May", "value": 310000},
        {"label": "Jun", "value": 355000},
        {"label": "Jul", "value": 390000},
        {"label": "Aug", "value": 420000},
        {"label": "Sep", "value": 445000},
        {"label": "Oct", "value": 465000},
        {"label": "Nov", "value": 485000},
        {"label": "Dec", "value": 500000}
    ]
    
    return {
        "violations": violation_trend,
        "compliance": compliance_trend,
        "drone_surveys": drone_trend,
        "cost_savings": savings_trend
    }

