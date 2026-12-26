"""
Seed data for CSIDC Land Monitoring System.
Loads real CSIDC plot boundaries and attributes from frontend/public/data/csidc_plots.geojson
into the backend database alongside demo users, violations, alerts, drone dispatches, and utility bills.
"""
import hashlib
import json
import math
import os
from datetime import datetime, timedelta
from pathlib import Path

from database import SessionLocal, engine
import models
from auth import get_password_hash

GEOJSON_PATH = (
    Path(__file__).resolve().parent.parent
    / "frontend"
    / "public"
    / "data"
    / "csidc_plots.geojson"
)

VIOLATION_DESCRIPTIONS = {
    models.ViolationType.ENCROACHMENT: "Satellite boundary overlay indicates usage extending beyond allotted plot limits.",
    models.ViolationType.UNAUTHORIZED_CONSTRUCTION: "Unapproved structural footprint detected outside sanctioned layout plan.",
    models.ViolationType.BOUNDARY_VIOLATION: "Perimeter setback encroachment detected along adjacent green-belt/road margin.",
    models.ViolationType.FINANCIAL_NON_COMPLIANCE: "Lease/water dues overdue beyond permissible compliance window.",
}


def _det_float(key: str, salt: str = "") -> float:
    """Deterministic float in [0, 1) from string key."""
    digest = hashlib.sha256(f"{key}:{salt}".encode("utf-8")).digest()
    val = int.from_bytes(digest[:8], "big")
    return val / float(1 << 64)


def _det_int(key: str, low: int, high: int, salt: str = "") -> int:
    """Deterministic integer in [low, high]."""
    return low + int(_det_float(key, salt) * (high - low + 1))


def _extract_ring(geometry: dict) -> list:
    """Extract the largest exterior [lng, lat] ring from Polygon or MultiPolygon."""
    if not geometry:
        return []
    gtype = geometry.get("type")
    coords = geometry.get("coordinates") or []

    candidates = []
    if gtype == "MultiPolygon":
        for poly in coords:
            if poly and poly[0]:
                candidates.append(poly[0])
    elif gtype == "Polygon":
        if coords and coords[0]:
            candidates.append(coords[0])

    if not candidates:
        return []

    largest = max(candidates, key=len)
    ring = [[round(float(pt[0]), 7), round(float(pt[1]), 7)] for pt in largest if len(pt) >= 2]
    if ring and ring[0] != ring[-1]:
        ring.append(ring[0])
    return ring


def _ring_centroid_and_area(ring: list) -> tuple:
    """Return (center_lat, center_lng, approx_area_sqm) for a [lng, lat] ring."""
    if not ring:
        return 21.2514, 81.6296, 1500.0

    pts = ring[:-1] if len(ring) > 1 and ring[0] == ring[-1] else ring
    n = len(pts)
    if n == 0:
        return 21.2514, 81.6296, 1500.0

    center_lng = sum(p[0] for p in pts) / n
    center_lat = sum(p[1] for p in pts) / n

    # Planar shoelace area in meters around centroid
    lat_m = 111000.0
    lng_m = 111000.0 * max(math.cos(math.radians(center_lat)), 0.1)
    area = 0.0
    for i in range(n):
        x1 = (pts[i][0] - center_lng) * lng_m
        y1 = (pts[i][1] - center_lat) * lat_m
        x2 = (pts[(i + 1) % n][0] - center_lng) * lng_m
        y2 = (pts[(i + 1) % n][1] - center_lat) * lat_m
        area += (x1 * y2) - (x2 * y1)
    area_sqm = abs(area) / 2.0
    return round(center_lat, 7), round(center_lng, 7), round(max(area_sqm, 100.0), 2)


def generate_encroachment_coords(ring: list, center_lat: float, center_lng: float) -> str | None:
    """Generate an AI-detected encroachment polygon scaled +25% from centroid."""
    if not ring:
        return None
    enc = []
    for lng, lat in ring:
        nlng = center_lng + (lng - center_lng) * 1.25
        nlat = center_lat + (lat - center_lat) * 1.25
        enc.append([round(nlng, 7), round(nlat, 7)])
    return json.dumps(enc)


def seed_database():
    """Seed database with demo users and real CSIDC GeoJSON plots."""
    models.Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # Clear existing data in FK order
        db.query(models.SatelliteScan).delete()
        db.query(models.UtilityBill).delete()
        db.query(models.FieldVerification).delete()
        db.query(models.DroneDispatch).delete()
        db.query(models.Alert).delete()
        db.query(models.Violation).delete()
        db.query(models.Report).delete()
        db.query(models.Plot).delete()
        db.query(models.User).delete()
        db.commit()

        # 1. Seeded users (require explicit ADMIN_PASSWORD when targeting Postgres/prod)
        is_prod_db = bool(os.getenv("DATABASE_URL"))
        admin_pw = os.getenv("ADMIN_PASSWORD", "").strip()
        analyst_pw = os.getenv("ANALYST_PASSWORD", "").strip()
        viewer_pw = os.getenv("VIEWER_PASSWORD", "").strip()
        if is_prod_db and not admin_pw:
            raise RuntimeError("ADMIN_PASSWORD env var is required when seeding a production DATABASE_URL.")

        users = [
            models.User(
                username="admin",
                email="admin@csidc.gov.in",
                hashed_password=get_password_hash(admin_pw or "admin123"),
                role=models.UserRole.ADMIN,
            ),
            models.User(
                username="analyst",
                email="analyst@csidc.gov.in",
                hashed_password=get_password_hash(analyst_pw or "analyst123"),
                role=models.UserRole.ANALYST,
            ),
            models.User(
                username="viewer",
                email="viewer@csidc.gov.in",
                hashed_password=get_password_hash(viewer_pw or "viewer123"),
                role=models.UserRole.VIEWER,
            ),
        ]
        db.add_all(users)
        db.commit()
        admin_user = db.query(models.User).filter(models.User.username == "admin").first()
        analyst_user = db.query(models.User).filter(models.User.username == "analyst").first()
        print("✓ Created demo users")

        if not GEOJSON_PATH.exists():
            raise FileNotFoundError(f"GeoJSON file not found at {GEOJSON_PATH}")

        with open(GEOJSON_PATH, "r", encoding="utf-8") as f:
            geojson = json.load(f)

        features = geojson.get("features", [])
        seen_ids = set()
        plot_objects = []
        now = datetime.utcnow()

        for idx, feature in enumerate(features):
            props = feature.get("properties") or {}
            raw_uid = props.get("uid")
            plot_id = str(raw_uid).strip() if raw_uid else f"CSIDC-UNMAPPED-{idx:04d}"
            if plot_id in seen_ids:
                plot_id = f"{plot_id}-{idx}"
            seen_ids.add(plot_id)

            ring = _extract_ring(feature.get("geometry"))
            center_lat, center_lng, calc_area = _ring_centroid_and_area(ring)
            raw_area = props.get("total_area")
            allotted_area = float(raw_area) if raw_area and float(raw_area) > 0 else calc_area

            industrial_area = (
                props.get("industrial")
                or props.get("industri_1")
                or props.get("location")
                or props.get("district")
                or "CSIDC Industrial Area"
            )
            industrial_area = str(industrial_area).strip()

            sector = str(props.get("sector_inf") or props.get("district") or "General").strip()
            plot_no = props.get("plotno_inf") or props.get("uniqueplot")
            industry_name = (
                f"{industrial_area} — Plot {plot_no}"
                if plot_no
                else f"{industrial_area} ({plot_id})"
            )
            industry_type = str(props.get("plot_type") or "INDUSTRIAL PURPOSE").strip()
            csidc_status = str(
                props.get("status_inf") or props.get("status_from_csidc") or "UNAVAILABLE"
            ).strip().upper()

            r_status = _det_float(plot_id, "status")
            if csidc_status == "AVAILABLE":
                status = (
                    models.PlotStatus.VIOLATION
                    if r_status < 0.08
                    else models.PlotStatus.COMPLIANT
                )
            elif csidc_status == "ALLOTTED":
                if r_status < 0.60:
                    status = models.PlotStatus.COMPLIANT
                elif r_status < 0.82:
                    status = models.PlotStatus.VIOLATION
                else:
                    status = models.PlotStatus.UNDERUTILIZED
            else:
                if r_status < 0.70:
                    status = models.PlotStatus.COMPLIANT
                elif r_status < 0.85:
                    status = models.PlotStatus.VIOLATION
                else:
                    status = models.PlotStatus.UNDERUTILIZED

            lease_paid = _det_float(plot_id, "lease") > 0.14
            water_paid = _det_float(plot_id, "water") > 0.10
            dues_clear = _det_float(plot_id, "dues") > 0.12

            if csidc_status == "AVAILABLE" and status == models.PlotStatus.COMPLIANT:
                used_area = 0.0
            elif status == models.PlotStatus.UNDERUTILIZED:
                used_area = allotted_area * (0.08 + _det_float(plot_id, "used") * 0.25)
            elif status == models.PlotStatus.VIOLATION:
                used_area = allotted_area * (0.85 + _det_float(plot_id, "used") * 0.40)
            else:
                used_area = allotted_area * (0.60 + _det_float(plot_id, "used") * 0.35)

            drone_required = status == models.PlotStatus.VIOLATION or (
                status == models.PlotStatus.UNDERUTILIZED
                and _det_float(plot_id, "drone") > 0.5
            )

            encroachment_data = (
                generate_encroachment_coords(ring, center_lat, center_lng)
                if status == models.PlotStatus.VIOLATION
                else None
            )

            plot_objects.append(
                models.Plot(
                    plot_id=plot_id,
                    industry_name=industry_name[:200],
                    industry_type=industry_type[:100],
                    industrial_area=industrial_area[:100],
                    sector=sector[:50],
                    coordinates=json.dumps(ring),
                    encroachment_coordinates=encroachment_data,
                    center_lat=center_lat,
                    center_lng=center_lng,
                    allotted_area_sqm=round(allotted_area, 2),
                    actual_used_area_sqm=round(used_area, 2),
                    allotment_date=now - timedelta(days=_det_int(plot_id, 365, 3650, "allot")),
                    status=status,
                    drone_verification_required=drone_required,
                    lease_paid=lease_paid,
                    water_charges_paid=water_paid,
                    other_dues_clear=dues_clear,
                    last_inspection_date=now - timedelta(days=_det_int(plot_id, 20, 365, "insp")),
                )
            )

        db.bulk_save_objects(plot_objects)
        db.commit()

        saved_plots = db.query(models.Plot).all()
        print(f"✓ Seeded {len(saved_plots)} real CSIDC plots from GeoJSON")

        # 2. Violations for VIOLATION plots
        violation_types = list(models.ViolationType)
        violation_objects = []
        violation_plots = [p for p in saved_plots if p.status == models.PlotStatus.VIOLATION]

        for plot in violation_plots:
            vtype = violation_types[_det_int(plot.plot_id, 0, len(violation_types) - 1, "vtype")]
            is_resolved = _det_float(plot.plot_id, "resolved") > 0.78
            detected_dt = now - timedelta(days=_det_int(plot.plot_id, 2, 180, "vdate"))
            affected = round(
                max(25.0, (plot.allotted_area_sqm or 1000.0) * (0.08 + _det_float(plot.plot_id, "varea") * 0.22)),
                2,
            )
            violation_objects.append(
                models.Violation(
                    plot_id=plot.id,
                    violation_type=vtype,
                    description=VIOLATION_DESCRIPTIONS[vtype],
                    detected_by="satellite" if _det_float(plot.plot_id, "vby") > 0.25 else "system",
                    detected_date=detected_dt,
                    affected_area_sqm=affected,
                    encroachment_boundary=plot.encroachment_coordinates
                    if vtype == models.ViolationType.ENCROACHMENT
                    else None,
                    is_resolved=is_resolved,
                    resolved_date=detected_dt + timedelta(days=14) if is_resolved else None,
                    resolution_notes="Verified and resolved during follow-up inspection."
                    if is_resolved
                    else None,
                )
            )

        db.bulk_save_objects(violation_objects)
        db.commit()
        print(f"✓ Created {len(violation_objects)} violation records")

        # 3. Alerts for top violation/underutilized plots
        alert_objects = []
        for idx, plot in enumerate(violation_plots[:18]):
            sev = models.AlertSeverity.CRITICAL if idx < 4 else models.AlertSeverity.HIGH
            alert_objects.append(
                models.Alert(
                    plot_id=plot.id,
                    title=f"Encroachment / Discrepancy: {plot.plot_id}",
                    message=f"Satellite compliance scan flagged {plot.plot_id} in {plot.industrial_area} for review.",
                    severity=sev,
                    alert_type="violation",
                    is_read=idx >= 10,
                    created_at=now - timedelta(hours=idx * 6),
                )
            )

        underutilized_plots = [p for p in saved_plots if p.status == models.PlotStatus.UNDERUTILIZED]
        for idx, plot in enumerate(underutilized_plots[:5]):
            alert_objects.append(
                models.Alert(
                    plot_id=plot.id,
                    title=f"Underutilized Plot: {plot.plot_id}",
                    message=f"{plot.plot_id} ({plot.industrial_area}) shows low utilization compared to allotted area.",
                    severity=models.AlertSeverity.MEDIUM,
                    alert_type="unused_plot",
                    is_read=False,
                    created_at=now - timedelta(days=idx + 1),
                )
            )

        db.bulk_save_objects(alert_objects)
        db.commit()
        print(f"✓ Created {len(alert_objects)} alerts")

        # 4. Sample Drone Dispatches & Field Verifications so UAV Operations has starter records
        if len(violation_plots) >= 4 and admin_user and analyst_user:
            dispatches = [
                models.DroneDispatch(
                    plot_id=violation_plots[0].id,
                    scheduled_by=admin_user.id,
                    scheduled_date=now + timedelta(days=1),
                    priority="critical",
                    survey_type=models.SurveyType.FULL_3D,
                    status=models.DroneDispatchStatus.SCHEDULED,
                    notes="Verify northern perimeter encroachment flagged by GeoProof.",
                ),
                models.DroneDispatch(
                    plot_id=violation_plots[1].id,
                    scheduled_by=analyst_user.id,
                    scheduled_date=now,
                    priority="high",
                    survey_type=models.SurveyType.DETAILED,
                    status=models.DroneDispatchStatus.IN_PROGRESS,
                    notes="UAV team en route for boundary orthomosaic capture.",
                ),
                models.DroneDispatch(
                    plot_id=violation_plots[2].id,
                    scheduled_by=admin_user.id,
                    scheduled_date=now - timedelta(days=3),
                    priority="high",
                    survey_type=models.SurveyType.DETAILED,
                    status=models.DroneDispatchStatus.COMPLETED,
                    notes="Routine verification of expansion shed.",
                    completed_at=now - timedelta(days=2),
                ),
                models.DroneDispatch(
                    plot_id=violation_plots[3].id,
                    scheduled_by=analyst_user.id,
                    scheduled_date=now - timedelta(days=5),
                    priority="medium",
                    survey_type=models.SurveyType.QUICK,
                    status=models.DroneDispatchStatus.COMPLETED,
                    notes="Follow-up on green-belt setback clearance.",
                    completed_at=now - timedelta(days=4),
                ),
            ]
            db.add_all(dispatches)
            db.commit()

            verifications = [
                models.FieldVerification(
                    dispatch_id=dispatches[2].id,
                    verified_by=analyst_user.id,
                    result=models.VerificationResult.CONFIRMED,
                    findings="Unauthorized storage shed confirmed extending 14% beyond allotted boundary.",
                    boundary_deviation_pct=14.2,
                    unauthorized_structures=True,
                    encroachment_area_sqm=round((violation_plots[2].allotted_area_sqm or 1500) * 0.14, 1),
                ),
                models.FieldVerification(
                    dispatch_id=dispatches[3].id,
                    verified_by=admin_user.id,
                    result=models.VerificationResult.DISMISSED,
                    findings="Boundary fencing matches official allotment map; temporary shadow caused false positive.",
                    boundary_deviation_pct=1.1,
                    unauthorized_structures=False,
                    encroachment_area_sqm=0.0,
                ),
            ]
            db.add_all(verifications)
            db.commit()
            print("✓ Created sample drone dispatches and field verifications")

        # 5. Utility Bills (CSPDCL electricity simulation on representative sample)
        sampled_plots = violation_plots[:150] + underutilized_plots[:100] + [
            p for p in saved_plots if p.status == models.PlotStatus.COMPLIANT
        ][:50]
        suspicious_ids = {p.id for p in sampled_plots[:12]}
        bill_objects = []
        rate_per_kwh = 7.5

        for plot in sampled_plots:
            base_kwh = 2200.0 + _det_float(plot.plot_id, "kwh") * 3500.0
            area_prefix = "".join(c for c in plot.industrial_area.upper() if c.isalpha())[:3] or "CSD"
            consumer_num = f"CSPDCL-{area_prefix}-{_det_int(plot.plot_id, 100000, 999999, 'cnum')}"
            meter_num = f"MTR-{_det_int(plot.plot_id, 10000, 99999, 'mnum')}"

            for month_offset in range(6, 0, -1):
                billing_month = (now.replace(day=1) - timedelta(days=30 * month_offset)).replace(day=1)
                variation = 0.85 + _det_float(plot.plot_id, f"m{month_offset}") * 0.30
                kwh = base_kwh * variation

                if plot.id in suspicious_ids and month_offset <= 2:
                    kwh = 45.0 + _det_float(plot.plot_id, f"drop{month_offset}") * 120.0

                bill_objects.append(
                    models.UtilityBill(
                        plot_id=plot.id,
                        billing_month=billing_month,
                        consumption_kwh=round(kwh, 1),
                        bill_amount=round(kwh * rate_per_kwh, 2),
                        provider="CSPDCL",
                        consumer_number=consumer_num,
                        meter_number=meter_num,
                    )
                )

        db.bulk_save_objects(bill_objects)
        db.commit()
        print(f"✓ Created {len(bill_objects)} utility bill records ({len(suspicious_ids)} with power-drop anomalies)")

        print("\n" + "=" * 50)
        print("🎉 Database seeding complete!")
        print("=" * 50)
        print(f"Total plots: {len(saved_plots)}")
        print("Demo Credentials: admin/admin123 | analyst/analyst123 | viewer/viewer123")
        print("=" * 50)

    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
