from sqlalchemy import Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, Enum as SQLEnum
from sqlalchemy.orm import relationship
from database import Base
from datetime import datetime
import enum

class UserRole(str, enum.Enum):
    ADMIN = "admin"
    ANALYST = "analyst"
    VIEWER = "viewer"

class PlotStatus(str, enum.Enum):
    COMPLIANT = "compliant"
    VIOLATION = "violation"
    UNDERUTILIZED = "underutilized"

class ViolationType(str, enum.Enum):
    ENCROACHMENT = "encroachment"
    UNAUTHORIZED_CONSTRUCTION = "unauthorized_construction"
    BOUNDARY_VIOLATION = "boundary_violation"
    FINANCIAL_NON_COMPLIANCE = "financial_non_compliance"

class AlertSeverity(str, enum.Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"

# User Model
class User(Base):
    __tablename__ = "users"
    
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True)
    email = Column(String(100), unique=True, index=True)
    hashed_password = Column(String(255))
    role = Column(SQLEnum(UserRole), default=UserRole.VIEWER)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)

# Plot Model
class Plot(Base):
    __tablename__ = "plots"
    
    id = Column(Integer, primary_key=True, index=True)
    plot_id = Column(String(50), unique=True, index=True)  # e.g., "SILTARA-A-001"
    industry_name = Column(String(200))
    industry_type = Column(String(100))
    
    # Location
    industrial_area = Column(String(100))  # e.g., "Siltara", "Urla", "Bhilai"
    sector = Column(String(50))
    
    # Coordinates (GeoJSON polygon stored as text for simplicity)
    coordinates = Column(Text)  # JSON array of [lng, lat] pairs
    encroachment_coordinates = Column(Text, nullable=True)  # AI-detected boundary
    center_lat = Column(Float)
    center_lng = Column(Float)
    
    # Allotment Details
    allotted_area_sqm = Column(Float)
    actual_used_area_sqm = Column(Float, nullable=True)
    allotment_date = Column(DateTime)
    
    # Status
    status = Column(SQLEnum(PlotStatus), default=PlotStatus.COMPLIANT)
    last_inspection_date = Column(DateTime, nullable=True)
    drone_verification_required = Column(Boolean, default=False)
    
    # Financial
    lease_paid = Column(Boolean, default=True)
    water_charges_paid = Column(Boolean, default=True)
    other_dues_clear = Column(Boolean, default=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    violations = relationship("Violation", back_populates="plot")
    alerts = relationship("Alert", back_populates="plot")
    drone_dispatches = relationship("DroneDispatch", back_populates="plot")

# Violation Model
class Violation(Base):
    __tablename__ = "violations"
    
    id = Column(Integer, primary_key=True, index=True)
    plot_id = Column(Integer, ForeignKey("plots.id"))
    
    violation_type = Column(SQLEnum(ViolationType))
    description = Column(Text)
    
    # Detection Details
    detected_date = Column(DateTime, default=datetime.utcnow)
    detected_by = Column(String(50))  # "satellite", "manual", "system"
    
    # Area affected (for encroachment)
    affected_area_sqm = Column(Float, nullable=True)
    
    # Encroachment boundary polygon (JSON array of [lng, lat] pairs)
    encroachment_boundary = Column(Text, nullable=True)
    
    # Images
    before_image_url = Column(String(500), nullable=True)
    after_image_url = Column(String(500), nullable=True)
    
    # Resolution
    is_resolved = Column(Boolean, default=False)
    resolved_date = Column(DateTime, nullable=True)
    resolution_notes = Column(Text, nullable=True)
    
    # Relationship
    plot = relationship("Plot", back_populates="violations")

# Alert Model
class Alert(Base):
    __tablename__ = "alerts"
    
    id = Column(Integer, primary_key=True, index=True)
    plot_id = Column(Integer, ForeignKey("plots.id"), nullable=True)
    
    title = Column(String(200))
    message = Column(Text)
    severity = Column(SQLEnum(AlertSeverity), default=AlertSeverity.MEDIUM)
    
    # Alert Type
    alert_type = Column(String(50))  # "encroachment", "unused_plot", "financial", "system"
    
    # Status
    is_read = Column(Boolean, default=False)
    is_dismissed = Column(Boolean, default=False)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationship
    plot = relationship("Plot", back_populates="alerts")

# Report Model (for tracking generated reports)
class Report(Base):
    __tablename__ = "reports"
    
    id = Column(Integer, primary_key=True, index=True)
    report_type = Column(String(50))  # "compliance", "violation_summary", "analytics"
    title = Column(String(200))
    generated_by = Column(Integer, ForeignKey("users.id"))
    file_path = Column(String(500), nullable=True)
    
    # Filters used
    filters = Column(Text, nullable=True)  # JSON
    
    created_at = Column(DateTime, default=datetime.utcnow)

# Drone Dispatch Enums
class DroneDispatchStatus(str, enum.Enum):
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"

class SurveyType(str, enum.Enum):
    QUICK = "quick"
    DETAILED = "detailed"
    FULL_3D = "full_3d"

class VerificationResult(str, enum.Enum):
    CONFIRMED = "confirmed"
    DISMISSED = "dismissed"
    ESCALATED = "escalated"

# Drone Dispatch Model
class DroneDispatch(Base):
    __tablename__ = "drone_dispatches"
    
    id = Column(Integer, primary_key=True, index=True)
    plot_id = Column(Integer, ForeignKey("plots.id"))
    scheduled_by = Column(Integer, ForeignKey("users.id"))
    
    # Scheduling
    scheduled_date = Column(DateTime)
    priority = Column(String(20), default="medium")  # low, medium, high, critical
    survey_type = Column(SQLEnum(SurveyType), default=SurveyType.DETAILED)
    status = Column(SQLEnum(DroneDispatchStatus), default=DroneDispatchStatus.SCHEDULED)
    
    notes = Column(Text, nullable=True)
    
    # Timestamps
    created_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)
    
    # Relationships
    plot = relationship("Plot", back_populates="drone_dispatches")
    verification = relationship("FieldVerification", back_populates="dispatch", uselist=False)

# Field Verification Model
class FieldVerification(Base):
    __tablename__ = "field_verifications"
    
    id = Column(Integer, primary_key=True, index=True)
    dispatch_id = Column(Integer, ForeignKey("drone_dispatches.id"))
    verified_by = Column(Integer, ForeignKey("users.id"))
    
    # Results
    result = Column(SQLEnum(VerificationResult))
    findings = Column(Text)
    photos = Column(Text, nullable=True)  # JSON array of photo URLs
    
    # Measurements
    boundary_deviation_pct = Column(Float, nullable=True)
    unauthorized_structures = Column(Boolean, default=False)
    encroachment_area_sqm = Column(Float, nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationship
    dispatch = relationship("DroneDispatch", back_populates="verification")


# Utility Bills (CSPDCL Electricity Integration)
class UtilityBill(Base):
    __tablename__ = "utility_bills"
    
    id = Column(Integer, primary_key=True, index=True)
    plot_id = Column(Integer, ForeignKey("plots.id"))
    
    # Billing period
    billing_month = Column(DateTime)  # First day of billing month
    
    # Consumption
    consumption_kwh = Column(Float)  # kWh consumed
    bill_amount = Column(Float)  # Amount in INR
    
    # Provider info
    provider = Column(String(50), default="CSPDCL")
    consumer_number = Column(String(50), nullable=True)
    meter_number = Column(String(50), nullable=True)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationship
    plot = relationship("Plot")


# Satellite Scan Results (Copernicus Sentinel-2 + Esri Wayback)
class SatelliteScan(Base):
    __tablename__ = "satellite_scans"

    id = Column(Integer, primary_key=True, index=True)
    plot_id = Column(Integer, ForeignKey("plots.id"), index=True)

    source = Column(String(50), default="sentinel-2-l2a")
    acquisition_date = Column(String(40), nullable=True)
    cloud_cover_pct = Column(Float, nullable=True)

    baseline_ndvi = Column(Float, nullable=True)
    recent_ndvi = Column(Float, nullable=True)
    baseline_ndbi = Column(Float, nullable=True)
    recent_ndbi = Column(Float, nullable=True)
    built_up_pct = Column(Float, nullable=True)
    vegetation_pct = Column(Float, nullable=True)
    baseline_built_pct = Column(Float, nullable=True)
    perimeter_built_delta = Column(Float, nullable=True)

    reality_score = Column(Integer, default=75)
    verdict = Column(String(30), default="VERIFIED")
    confidence = Column(Integer, default=85)

    findings_json = Column(Text, nullable=True)
    timeseries_json = Column(Text, nullable=True)
    wayback_before_date = Column(String(30), nullable=True)
    wayback_after_date = Column(String(30), nullable=True)

    scanned_at = Column(DateTime, default=datetime.utcnow)

    plot = relationship("Plot")


