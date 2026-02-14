"""
Seed data for CSIDC Land Monitoring Demo
Raipur-area industrial zones only (~50 plots)
"""
import json
import math
import random
from datetime import datetime, timedelta
from database import SessionLocal, engine
import models
from auth import get_password_hash

# Raipur-area Industrial Areas with approximate coordinates
INDUSTRIAL_AREAS = {
    "Siltara": {
        "center": [81.5944, 21.3149],
        "sectors": ["A", "B", "C"]
    },
    "Urla": {
        "center": [81.6412, 21.2511],
        "sectors": ["Phase-1", "Phase-2"]
    },
    "Borai": {
        "center": [81.7145, 21.2890],
        "sectors": ["Main", "Extension"]
    },
    "Rawabhata": {
        "center": [81.6823, 21.3456],
        "sectors": ["Sector-1", "Sector-2"]
    },
    "Raipur Bypass": {
        "center": [81.7206, 21.2879],
        "sectors": ["Vidhan Sabha Road"]
    }
}

INDUSTRY_TYPES = [
    "Steel Manufacturing", "Cement Production", "Food Processing",
    "Textile Manufacturing", "Chemical Production", "Electronics Assembly",
    "Auto Components", "Pharmaceuticals", "Plastics Manufacturing",
    "Paper & Pulp", "Engineering Works", "Fabrication"
]

INDUSTRY_NAMES = [
    "Chhattisgarh Steel Works", "Raipur Cement Industries", "Siltara Food Processing",
    "Naya Raipur Textiles", "CG Chemicals Pvt Ltd", "Tech Electronics India",
    "Pharma Solutions CG", "Plastipack Industries",
    "Central India Paper Mills", "Precision Engineering Works", "Metal Fabricators Ltd",
    "Agro Processing Unit", "Mineral Processing Plant", "Heavy Industries Corp",
    "Light Engineering Works", "Polymer Industries", "Glass Manufacturing Unit",
    "Ceramic Products Ltd", "Wood Processing Unit", "Ferro Alloys Plant",
    "Power Equipment Mfg", "Industrial Gases Plant", "Paint Manufacturing Co",
    "Rubber Products Ltd", "Foundry Works", "Machine Tools Factory",
    "Electrical Equipment Co", "Packaging Industries", "Solar Panel Manufacturing"
]


def generate_polygon_coords(center_lat, center_lng, area_sqm):
    """
    Generate a realistic irregular polygon (5-6 vertices) sized proportionally 
    to the plot's allotted area in sqm.
    
    1 degree lat ≈ 111,000m, 1 degree lng ≈ 111,000m * cos(lat)
    """
    # Calculate approximate radius in degrees from area
    # side = sqrt(area), radius ≈ side / 2
    side_meters = math.sqrt(area_sqm)
    radius_meters = side_meters / 2.0

    # Convert to degrees
    lat_per_meter = 1.0 / 111000.0
    lng_per_meter = 1.0 / (111000.0 * math.cos(math.radians(center_lat)))

    num_vertices = random.randint(5, 7)
    coords = []
    angle_step = 2 * math.pi / num_vertices

    for i in range(num_vertices):
        angle = angle_step * i + random.uniform(-0.3, 0.3)  # slight randomness
        # Vary the radius 70%-130% for irregularity
        r = radius_meters * random.uniform(0.7, 1.3)
        dlat = r * math.cos(angle) * lat_per_meter
        dlng = r * math.sin(angle) * lng_per_meter
        coords.append([round(center_lng + dlng, 7), round(center_lat + dlat, 7)])

    # Close the polygon
    coords.append(coords[0])
    # Close the polygon
    coords.append(coords[0])
    return json.dumps(coords)


def generate_encroachment_coords(original_coords_json):
    """
    Generate an 'AI Detected' encroachment polygon that is slightly larger
    than the original polygon (simulating boundary violation).
    """
    try:
        coords = json.loads(original_coords_json)
        # Calculate centroid
        sum_lng = sum(c[0] for c in coords[:-1])
        sum_lat = sum(c[1] for c in coords[:-1])
        n = len(coords) - 1
        center_updated_lng = sum_lng / n
        center_updated_lat = sum_lat / n 

        center_updated_lat = sum_lat / n 

        # Scale vertices from centroid by 1.25 (25% encroachment) for better visibility
        encroachment_coords = []
        for lng, lat in coords:
            # Vector from center
            vlng = lng - center_updated_lng
            vlat = lat - center_updated_lat
            # Scale
            nlng = center_updated_lng + vlng * 1.25
            nlat = center_updated_lat + vlat * 1.25
            encroachment_coords.append([round(nlng, 7), round(nlat, 7)])
            
        return json.dumps(encroachment_coords)
    except:
        return None


def seed_database():
    """Seed database with demo data (Raipur area only, ≤60 plots)"""
    models.Base.metadata.create_all(bind=engine)
    db = SessionLocal()

    try:
        # Clear existing data (order matters for FK constraints)
        db.query(models.FieldVerification).delete()
        db.query(models.DroneDispatch).delete()
        db.query(models.Alert).delete()
        db.query(models.Violation).delete()
        db.query(models.Report).delete()
        db.query(models.Plot).delete()
        db.query(models.User).delete()
        db.commit()

        # Create demo users
        users = [
            models.User(
                username="admin",
                email="admin@csidc.gov.in",
                hashed_password=get_password_hash("admin123"),
                role=models.UserRole.ADMIN
            ),
            models.User(
                username="analyst",
                email="analyst@csidc.gov.in",
                hashed_password=get_password_hash("analyst123"),
                role=models.UserRole.ANALYST
            ),
            models.User(
                username="viewer",
                email="viewer@csidc.gov.in",
                hashed_password=get_password_hash("viewer123"),
                role=models.UserRole.VIEWER
            )
        ]
        for user in users:
            db.add(user)
        db.commit()
        print("✓ Created demo users")

        # Create plots (≤60 total)
        plot_counter = 0
        all_plots = []

        for area_name, area_data in INDUSTRIAL_AREAS.items():
            center = area_data["center"]

            for sector in area_data["sectors"]:
                # 5-7 plots per sector → 4 areas × ~2.5 sectors × ~6 plots ≈ 55 plots
                num_plots = random.randint(5, 7)

                for i in range(num_plots):
                    plot_counter += 1

                    # Randomize position within area (tighter spread for realism)
                    lat_offset = random.uniform(-0.012, 0.012)
                    lng_offset = random.uniform(-0.012, 0.012)
                    plot_lat = center[1] + lat_offset
                    plot_lng = center[0] + lng_offset

                    # Determine status with realistic distribution
                    status_rand = random.random()
                    if status_rand < 0.60:
                        status = models.PlotStatus.COMPLIANT
                    elif status_rand < 0.82:
                        status = models.PlotStatus.VIOLATION
                    else:
                        status = models.PlotStatus.UNDERUTILIZED

                    # Financial compliance
                    lease_paid = random.random() > 0.15
                    water_paid = random.random() > 0.1
                    dues_clear = random.random() > 0.12

                    # Allotted area (1000-8000 sqm for industrial plots)
                    allotted_area = random.uniform(1000, 8000)
                    if status == models.PlotStatus.UNDERUTILIZED:
                        used_area = allotted_area * random.uniform(0.05, 0.30)
                    elif status == models.PlotStatus.VIOLATION:
                        # Violations may over-use or under-use
                        used_area = allotted_area * random.uniform(0.8, 1.25)
                    else:
                        used_area = allotted_area * random.uniform(0.6, 1.0)

                    # Drone required for violations and some underutilized
                    drone_required = (
                        status == models.PlotStatus.VIOLATION or
                        (status == models.PlotStatus.UNDERUTILIZED and random.random() > 0.5)
                    )

                    # Generate encroachment if violation
                    encroachment_data = None
                    coords_json = generate_polygon_coords(plot_lat, plot_lng, allotted_area)
                    
                    if status == models.PlotStatus.VIOLATION:
                         # Always generate encroachment for VIOLATION plots to ensure visibility
                         encroachment_data = generate_encroachment_coords(coords_json)


                    plot = models.Plot(
                        plot_id=f"{area_name[:3].upper()}-{sector}-{str(i+1).zfill(3)}",
                        industry_name=random.choice(INDUSTRY_NAMES),
                        industry_type=random.choice(INDUSTRY_TYPES),
                        industrial_area=area_name,
                        sector=sector,
                        coordinates=coords_json,
                        encroachment_coordinates=encroachment_data,
                        center_lat=plot_lat,
                        center_lng=plot_lng,
                        allotted_area_sqm=round(allotted_area, 2),
                        actual_used_area_sqm=round(used_area, 2),
                        allotment_date=datetime.now() - timedelta(days=random.randint(365, 3650)),
                        status=status,
                        drone_verification_required=drone_required,
                        lease_paid=lease_paid,
                        water_charges_paid=water_paid,
                        other_dues_clear=dues_clear,
                        last_inspection_date=datetime.now() - timedelta(days=random.randint(30, 365))
                    )
                    db.add(plot)
                    all_plots.append(plot)

        db.commit()
        print(f"✓ Created {plot_counter} demo plots")

        # Create violations for plots with violation status
        violation_count = 0
        violation_types = list(models.ViolationType)

        for plot in all_plots:
            if plot.status == models.PlotStatus.VIOLATION:
                num_violations = random.randint(1, 2)
                for _ in range(num_violations):
                    violation = models.Violation(
                        plot_id=plot.id,
                        violation_type=random.choice(violation_types),
                        description="Detected via satellite imagery analysis. Requires verification.",
                        detected_by=random.choice(["satellite", "manual", "system"]),
                        detected_date=datetime.now() - timedelta(days=random.randint(1, 180)),
                        affected_area_sqm=random.uniform(10, 500) if random.random() > 0.3 else None,
                        is_resolved=random.random() > 0.7
                    )
                    if violation.is_resolved:
                        violation.resolved_date = datetime.now() - timedelta(days=random.randint(1, 30))
                        violation.resolution_notes = "Violation addressed. Verified by field inspection."

                    db.add(violation)
                    violation_count += 1

        db.commit()
        print(f"✓ Created {violation_count} demo violations")

        # Create some alerts
        alert_messages = [
            ("Encroachment Detected", "Boundary violation detected in {plot_id}. Immediate action required.", "encroachment", models.AlertSeverity.HIGH),
            ("Plot Underutilized", "Plot {plot_id} shows minimal activity. Consider follow-up.", "unused_plot", models.AlertSeverity.MEDIUM),
            ("Financial Non-Compliance", "Outstanding dues detected for {plot_id}.", "financial", models.AlertSeverity.MEDIUM),
            ("Satellite Analysis Complete", "Monthly satellite analysis completed for {area}.", "system", models.AlertSeverity.LOW),
        ]

        alert_count = 0
        for plot in random.sample(all_plots, min(15, len(all_plots))):
            msg_template = random.choice(alert_messages)
            alert = models.Alert(
                plot_id=plot.id if msg_template[2] != "system" else None,
                title=msg_template[0],
                message=msg_template[1].format(plot_id=plot.plot_id, area=plot.industrial_area),
                severity=msg_template[3],
                alert_type=msg_template[2],
                is_read=random.random() > 0.6,
                created_at=datetime.now() - timedelta(days=random.randint(0, 30))
            )
            db.add(alert)
            alert_count += 1

        db.commit()
        print(f"✓ Created {alert_count} demo alerts")

        # Seed Utility Bills (CSPDCL electricity simulation)
        print("\n⚡ Seeding electricity consumption data...")
        
        # Industry type -> typical monthly kWh range
        industry_consumption = {
            "Steel Manufacturing": (4000, 7000),
            "Cement Production": (3500, 6000),
            "Food Processing": (1500, 3000),
            "Textile Manufacturing": (2000, 4000),
            "Chemical Production": (3000, 5500),
            "Electronics Assembly": (1500, 3000),
            "Auto Components": (2500, 4500),
            "Pharmaceuticals": (2000, 3500),
            "Plastics Manufacturing": (2500, 4500),
            "Paper & Pulp": (3000, 5000),
            "Engineering Works": (2000, 4000),
            "Fabrication": (2500, 4500),
        }
        
        # Pick ~8 plots that will show suspicious consumption drops
        suspicious_plots = random.sample(all_plots, min(8, len(all_plots)))
        suspicious_ids = {p.id for p in suspicious_plots}
        
        bill_count = 0
        rate_per_kwh = 7.5  # INR per kWh (industrial rate)
        
        for plot in all_plots:
            # Get base consumption for this industry type
            base_range = industry_consumption.get(plot.industry_type, (2000, 4000))
            base_kwh = random.uniform(*base_range)
            consumer_num = f"CSPDCL-{plot.industrial_area[:3].upper()}-{random.randint(100000, 999999)}"
            meter_num = f"MTR-{random.randint(10000, 99999)}"
            
            for month_offset in range(12, 0, -1):
                billing_month = datetime.now().replace(day=1) - timedelta(days=30 * month_offset)
                billing_month = billing_month.replace(day=1)
                
                # Normal variation: ±15%
                variation = random.uniform(0.85, 1.15)
                kwh = base_kwh * variation
                
                # Suspicious plots: dramatic drop in last 2-3 months
                if plot.id in suspicious_ids and month_offset <= random.choice([2, 3]):
                    kwh = random.uniform(40, 180)  # Household-level consumption
                
                bill = models.UtilityBill(
                    plot_id=plot.id,
                    billing_month=billing_month,
                    consumption_kwh=round(kwh, 1),
                    bill_amount=round(kwh * rate_per_kwh, 2),
                    provider="CSPDCL",
                    consumer_number=consumer_num,
                    meter_number=meter_num,
                )
                db.add(bill)
                bill_count += 1
        
        db.commit()
        print(f"✓ Created {bill_count} utility bill records (12 months × {len(all_plots)} plots)")
        print(f"  ⚠ {len(suspicious_ids)} plots have suspicious consumption drops")

        print("\n" + "="*50)
        print("🎉 Database seeding complete!")
        print("="*50)
        print(f"\nTotal plots: {plot_counter}")
        print("\nDemo Credentials:")
        print("  Admin:   admin / admin123")
        print("  Analyst: analyst / analyst123")
        print("  Viewer:  viewer / viewer123")
        print("="*50)

    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise
    finally:
        db.close()

if __name__ == "__main__":
    # Create tables
    models.Base.metadata.create_all(bind=engine)
    print("✓ Database tables created")

    # Seed data
    seed_database()
