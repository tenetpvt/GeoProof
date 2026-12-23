from pydantic import BaseModel, EmailStr
from typing import Optional, List
from datetime import datetime
from enum import Enum

# Enums
class UserRole(str, Enum):
    ADMIN = "admin"
    ANALYST = "analyst"
    VIEWER = "viewer"

class PlotStatus(str, Enum):
    COMPLIANT = "compliant"
    VIOLATION = "violation"
    UNDERUTILIZED = "underutilized"

class ViolationType(str, Enum):
    ENCROACHMENT = "encroachment"
    UNAUTHORIZED_CONSTRUCTION = "unauthorized_construction"
    BOUNDARY_VIOLATION = "boundary_violation"
    FINANCIAL_NON_COMPLIANCE = "financial_non_compliance"

class AlertSeverity(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    CRITICAL = "critical"

# User Schemas
class UserBase(BaseModel):
    username: str
    email: EmailStr
    role: UserRole = UserRole.VIEWER

class UserCreate(UserBase):
    password: str

class UserResponse(UserBase):
    id: int
    is_active: bool
    created_at: datetime
    
    class Config:
        from_attributes = True

class Token(BaseModel):
    access_token: str
    token_type: str

class TokenData(BaseModel):
    username: Optional[str] = None
    role: Optional[str] = None

# Plot Schemas
class PlotBase(BaseModel):
    plot_id: str
    industry_name: str
    industry_type: str = "INDUSTRIAL PURPOSE"
    industrial_area: str = "CSIDC Industrial Area"
    sector: str = "General"
    coordinates: Optional[str] = None  # JSON string of polygon coordinates
    encroachment_coordinates: Optional[str] = None
    center_lat: float
    center_lng: float
    allotted_area_sqm: float
    allotment_date: Optional[datetime] = None

class PlotCreate(PlotBase):
    actual_used_area_sqm: Optional[float] = None
    status: Optional[PlotStatus] = PlotStatus.COMPLIANT
    lease_paid: bool = True
    water_charges_paid: bool = True
    other_dues_clear: bool = True

class PlotUpdate(BaseModel):
    industry_name: Optional[str] = None
    actual_used_area_sqm: Optional[float] = None
    status: Optional[PlotStatus] = None
    drone_verification_required: Optional[bool] = None
    lease_paid: Optional[bool] = None
    water_charges_paid: Optional[bool] = None
    other_dues_clear: Optional[bool] = None

class PlotResponse(PlotBase):
    id: int
    actual_used_area_sqm: Optional[float]
    status: PlotStatus
    last_inspection_date: Optional[datetime]
    drone_verification_required: bool
    lease_paid: bool
    water_charges_paid: bool
    other_dues_clear: bool
    created_at: datetime
    updated_at: datetime
    
    class Config:
        from_attributes = True

class PlotSummaryIndex(BaseModel):
    id: int
    plot_id: str
    industry_name: str
    industry_type: Optional[str] = None
    industrial_area: str
    sector: Optional[str] = None
    encroachment_coordinates: Optional[str] = None
    status: PlotStatus
    center_lat: float
    center_lng: float
    allotted_area_sqm: Optional[float] = None
    actual_used_area_sqm: Optional[float] = None
    allotment_date: Optional[datetime] = None
    last_inspection_date: Optional[datetime] = None
    drone_verification_required: bool
    lease_paid: bool
    water_charges_paid: bool
    other_dues_clear: bool

    class Config:
        from_attributes = True

class PlotListResponse(BaseModel):
    id: int
    plot_id: str
    industry_name: str
    industry_type: Optional[str] = None
    industrial_area: str
    sector: Optional[str] = None
    coordinates: Optional[str] = None
    encroachment_coordinates: Optional[str] = None
    status: PlotStatus
    center_lat: float
    center_lng: float
    allotted_area_sqm: Optional[float] = None
    actual_used_area_sqm: Optional[float] = None
    drone_verification_required: bool
    
    class Config:
        from_attributes = True

# Violation Schemas
class ViolationBase(BaseModel):
    violation_type: ViolationType
    description: str
    detected_by: str = "manual"
    affected_area_sqm: Optional[float] = None
    encroachment_boundary: Optional[str] = None  # JSON [[lng, lat], ...]

class ViolationCreate(ViolationBase):
    plot_id: int

class ViolationUpdate(BaseModel):
    description: Optional[str] = None
    is_resolved: Optional[bool] = None
    resolution_notes: Optional[str] = None

class ViolationResponse(ViolationBase):
    id: int
    plot_id: int
    detected_date: datetime
    before_image_url: Optional[str]
    after_image_url: Optional[str]
    is_resolved: bool
    resolved_date: Optional[datetime]
    resolution_notes: Optional[str]
    encroachment_boundary: Optional[str] = None
    
    class Config:
        from_attributes = True

# Alert Schemas
class AlertBase(BaseModel):
    title: str
    message: str
    severity: AlertSeverity = AlertSeverity.MEDIUM
    alert_type: str

class AlertCreate(AlertBase):
    plot_id: Optional[int] = None

class AlertResponse(AlertBase):
    id: int
    plot_id: Optional[int]
    is_read: bool
    is_dismissed: bool
    created_at: datetime
    
    class Config:
        from_attributes = True

# Analytics Schemas
class AnalyticsSummary(BaseModel):
    total_plots: int
    compliant_plots: int
    violation_plots: int
    underutilized_plots: int
    total_violations: int
    unresolved_violations: int
    plots_requiring_drone: int
    financial_compliance_rate: float
    area_stats: dict

class IndustrialAreaStats(BaseModel):
    area_name: str
    total_plots: int
    compliant: int
    violations: int
    underutilized: int
    compliance_rate: float

# Report Schemas
class ReportRequest(BaseModel):
    report_type: str  # "compliance", "violation_summary", "analytics"
    title: Optional[str] = None
    plot_ids: Optional[List[int]] = None
    industrial_area: Optional[str] = None
    date_from: Optional[datetime] = None
    date_to: Optional[datetime] = None

class ReportResponse(BaseModel):
    id: int
    report_type: str
    title: str
    file_path: Optional[str]
    created_at: datetime
    
    class Config:
        from_attributes = True

# Drone Dispatch Schemas
class DroneDispatchStatus(str, Enum):
    SCHEDULED = "scheduled"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    CANCELLED = "cancelled"

class SurveyType(str, Enum):
    QUICK = "quick"
    DETAILED = "detailed"
    FULL_3D = "full_3d"

class VerificationResult(str, Enum):
    CONFIRMED = "confirmed"
    DISMISSED = "dismissed"
    ESCALATED = "escalated"

class DroneDispatchCreate(BaseModel):
    plot_id: int
    scheduled_date: datetime
    priority: str = "medium"
    survey_type: SurveyType = SurveyType.DETAILED
    notes: Optional[str] = None

class DroneDispatchUpdate(BaseModel):
    status: Optional[DroneDispatchStatus] = None
    scheduled_date: Optional[datetime] = None
    priority: Optional[str] = None
    notes: Optional[str] = None

class DroneDispatchResponse(BaseModel):
    id: int
    plot_id: int
    scheduled_by: int
    scheduled_date: datetime
    priority: str
    survey_type: SurveyType
    status: DroneDispatchStatus
    notes: Optional[str]
    created_at: datetime
    completed_at: Optional[datetime]
    plot_name: Optional[str] = None
    plot_code: Optional[str] = None
    industrial_area: Optional[str] = None
    
    class Config:
        from_attributes = True

class FieldVerificationCreate(BaseModel):
    result: VerificationResult
    findings: str
    photos: Optional[List[str]] = None
    boundary_deviation_pct: Optional[float] = None
    unauthorized_structures: bool = False
    encroachment_area_sqm: Optional[float] = None

class FieldVerificationResponse(BaseModel):
    id: int
    dispatch_id: int
    verified_by: int
    result: VerificationResult
    findings: str
    photos: Optional[str]
    boundary_deviation_pct: Optional[float]
    unauthorized_structures: bool
    encroachment_area_sqm: Optional[float]
    created_at: datetime
    
    class Config:
        from_attributes = True

