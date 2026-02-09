"""
Seed data for CSIDC Land Monitoring Demo
Uses realistic data for Chhattisgarh industrial areas
"""
import json
import random
from datetime import datetime, timedelta
from database import SessionLocal, engine
import models
from auth import get_password_hash

# Chhattisgarh Industrial Areas with approximate coordinates
INDUSTRIAL_AREAS = {
    "Siltara": {
        "center": [81.5944, 21.3149],
        "sectors": ["A", "B", "C", "D"]
    },
    "Urla": {
        "center": [81.6412, 21.2511],
        "sectors": ["Phase-1", "Phase-2", "Extension"]
    },
    "Bhilai": {
        "center": [81.3833, 21.2167],
        "sectors": ["Industrial", "Engineering", "Steel"]
    },
    "Borai": {
        "center": [81.7145, 21.2890],
        "sectors": ["Main", "Extension"]
    },
    "Rawabhata": {
        "center": [81.6823, 21.3456],
        "sectors": ["Sector-1", "Sector-2"]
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
    "Bhilai Auto Components", "Pharma Solutions CG", "Plastipack Industries",
    "Central India Paper Mills", "Precision Engineering Works", "Metal Fabricators Ltd",
    "Agro Processing Unit", "Mineral Processing Plant", "Heavy Industries Corp",
    "Light Engineering Works", "Polymer Industries", "Glass Manufacturing Unit",
    "Ceramic Products Ltd", "Wood Processing Unit", "Ferro Alloys Plant",
    "Power Equipment Mfg", "Industrial Gases Plant", "Paint Manufacturing Co",
    "Rubber Products Ltd", "Foundry Works", "Machine Tools Factory",
    "Electrical Equipment Co", "Packaging Industries", "Solar Panel Manufacturing"
]

def generate_polygon_coords(center_lat, center_lng, size_variation=0.002):
    """Generate a simple rectangular polygon around center point"""
    offset = random.uniform(0.001, size_variation)
    return json.dumps([
        [center_lng - offset, center_lat - offset],
        [center_lng + offset, center_lat - offset],
        [center_lng + offset, center_lat + offset],
        [center_lng - offset, center_lat + offset],
        [center_lng - offset, center_lat - offset]  # Close polygon
    ])

def seed_database():
    """Seed database with demo data"""
    db = SessionLocal()
    
    try:
        # Clear existing data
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
        
        # Create plots
        plot_counter = 0
        all_plots = []
        
        for area_name, area_data in INDUSTRIAL_AREAS.items():
            center = area_data["center"]
            
            for sector in area_data["sectors"]:
                # Generate 8-15 plots per sector
                num_plots = random.randint(8, 15)
                
                for i in range(num_plots):
                    plot_counter += 1
                    
                    # Randomize position within area
                    lat_offset = random.uniform(-0.02, 0.02)
                    lng_offset = random.uniform(-0.02, 0.02)
                    plot_lat = center[1] + lat_offset
                    plot_lng = center[0] + lng_offset
                    
                    # Determine status with realistic distribution
                    status_rand = random.random()
                    if status_rand < 0.65:
                        status = models.PlotStatus.COMPLIANT
                    elif status_rand < 0.85:
                        status = models.PlotStatus.VIOLATION
                    else:
                        status = models.PlotStatus.UNDERUTILIZED
                    
                    # Financial compliance (some non-compliant)
                    finance_rand = random.random()
                    lease_paid = finance_rand > 0.15
                    water_paid = random.random() > 0.1
                    dues_clear = random.random() > 0.12
                    
                    # Allotted area
                    allotted_area = random.uniform(1000, 10000)
                    used_area = allotted_area * random.uniform(0.3, 1.1) if status != models.PlotStatus.UNDERUTILIZED else allotted_area * random.uniform(0, 0.3)
                    
                    # Drone required for violations and some underutilized
                    drone_required = status == models.PlotStatus.VIOLATION or (status == models.PlotStatus.UNDERUTILIZED and random.random() > 0.5)
                    
                    plot = models.Plot(
                        plot_id=f"{area_name[:3].upper()}-{sector}-{str(i+1).zfill(3)}",
                        industry_name=random.choice(INDUSTRY_NAMES),
                        industry_type=random.choice(INDUSTRY_TYPES),
                        industrial_area=area_name,
                        sector=sector,
                        coordinates=generate_polygon_coords(plot_lat, plot_lng),
                        center_lat=plot_lat,
                        center_lng=plot_lng,
                        allotted_area_sqm=allotted_area,
                        actual_used_area_sqm=used_area,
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
                # Create 1-3 violations per plot
                num_violations = random.randint(1, 3)
                for _ in range(num_violations):
                    violation = models.Violation(
                        plot_id=plot.id,
                        violation_type=random.choice(violation_types),
                        description=f"Detected via satellite imagery analysis. Requires verification.",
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
        for plot in random.sample(all_plots, min(20, len(all_plots))):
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
        
        print("\n" + "="*50)
        print("🎉 Database seeding complete!")
        print("="*50)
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
