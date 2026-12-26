from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.orm import Session, joinedload
from typing import Optional
from datetime import datetime
from io import BytesIO
from xml.sax.saxutils import escape as xml_escape
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image
from reportlab.lib.enums import TA_CENTER, TA_LEFT

from database import get_db
import models
import schemas
from auth import get_current_user, get_optional_user, require_role
from utils.rate_limit import enforce_rate_limit

router = APIRouter(prefix="/reports", tags=["Reports"])

def create_compliance_report(plots, db):
    """Generate compliance report PDF"""
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=50, leftMargin=50, topMargin=50, bottomMargin=50)
    styles = getSampleStyleSheet()
    story = []
    
    # Title
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=18,
        alignment=TA_CENTER,
        spaceAfter=30
    )
    story.append(Paragraph("CSIDC Land Monitoring - Compliance Report", title_style))
    story.append(Paragraph(f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')}", styles['Normal']))
    story.append(Spacer(1, 20))
    
    # Summary stats
    total = len(plots)
    compliant = sum(1 for p in plots if p.status.value == 'compliant')
    violations = sum(1 for p in plots if p.status.value == 'violation')
    underutilized = sum(1 for p in plots if p.status.value == 'underutilized')
    
    summary_data = [
        ['Metric', 'Count'],
        ['Total Plots', str(total)],
        ['Compliant', str(compliant)],
        ['Violations', str(violations)],
        ['Underutilized', str(underutilized)]
    ]
    
    summary_table = Table(summary_data, colWidths=[3*inch, 2*inch])
    summary_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#1a365d')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 12),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
        ('BACKGROUND', (0, 1), (-1, -1), colors.HexColor('#f7fafc')),
        ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#e2e8f0'))
    ]))
    story.append(summary_table)
    story.append(Spacer(1, 30))
    
    # Plot details
    story.append(Paragraph("Plot-wise Details", styles['Heading2']))
    if len(plots) > 50:
        story.append(Paragraph(f"<i>Showing first 50 of {len(plots)} matching plots.</i>", styles['Normal']))
    story.append(Spacer(1, 10))
    
    plot_data = [['Plot ID', 'Industry', 'Area', 'Status', 'Drone Req.']]
    for plot in plots[:50]:
        ind = plot.industry_name or ''
        plot_data.append([
            plot.plot_id,
            ind[:20] + '...' if len(ind) > 20 else ind,
            plot.industrial_area or '',
            plot.status.value.upper(),
            'Yes' if plot.drone_verification_required else 'No'
        ])
    
    plot_table = Table(plot_data, colWidths=[1.2*inch, 1.5*inch, 1*inch, 1*inch, 0.8*inch])
    plot_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2d3748')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
        ('BACKGROUND', (0, 1), (-1, -1), colors.white),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.HexColor('#cbd5e0')),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f7fafc')])
    ]))
    story.append(plot_table)
    
    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()

def create_violation_report(violations, db):
    """Generate violation summary PDF"""
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=50, leftMargin=50, topMargin=50, bottomMargin=50)
    styles = getSampleStyleSheet()
    story = []
    
    # Title
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=18,
        alignment=TA_CENTER,
        spaceAfter=30
    )
    story.append(Paragraph("CSIDC Land Monitoring - Violation Summary", title_style))
    story.append(Paragraph(f"Generated: {datetime.now().strftime('%Y-%m-%d %H:%M')}", styles['Normal']))
    story.append(Spacer(1, 20))
    
    # Stats by type
    type_counts = {}
    for v in violations:
        vtype = v.violation_type.value
        type_counts[vtype] = type_counts.get(vtype, 0) + 1
    
    type_data = [['Violation Type', 'Count']]
    for vtype, count in type_counts.items():
        type_data.append([vtype.replace('_', ' ').title(), str(count)])
    
    type_table = Table(type_data, colWidths=[3*inch, 1.5*inch])
    type_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#c53030')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('GRID', (0, 0), (-1, -1), 1, colors.HexColor('#feb2b2'))
    ]))
    story.append(type_table)
    story.append(Spacer(1, 30))
    
    # Violation details
    story.append(Paragraph("Detailed Violations", styles['Heading2']))
    if len(violations) > 30:
        story.append(Paragraph(f"<i>Showing first 30 of {len(violations)} matching violations.</i>", styles['Normal']))
    story.append(Spacer(1, 10))
    
    for v in violations[:30]:
        plot_code = xml_escape(v.plot.plot_id if v.plot else "Unknown")
        vtype_label = xml_escape(v.violation_type.value.replace('_', ' ').title())
        desc_safe = xml_escape(v.description or "")
        
        story.append(Paragraph(f"<b>Plot:</b> {plot_code} | <b>Type:</b> {vtype_label}", styles['Normal']))
        story.append(Paragraph(f"<b>Description:</b> {desc_safe}", styles['Normal']))
        story.append(Paragraph(f"<b>Detected:</b> {v.detected_date.strftime('%Y-%m-%d')} | <b>Resolved:</b> {'Yes' if v.is_resolved else 'No'}", styles['Normal']))
        story.append(Spacer(1, 15))
    
    doc.build(story)
    buffer.seek(0)
    return buffer.getvalue()

@router.post("/generate/compliance")
async def generate_compliance_report(
    request: Request,
    industrial_area: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: Optional[models.User] = Depends(get_optional_user)
):
    """Generate compliance report PDF (records history only for signed-in operators)."""
    if not current_user:
        enforce_rate_limit(request, "reports", per_minute=5, daily_cap=100)

    query = db.query(models.Plot)
    if industrial_area:
        query = query.filter(models.Plot.industrial_area == industrial_area)
    if status:
        query = query.filter(models.Plot.status == status)
    
    plots = query.all()
    if not plots:
        raise HTTPException(status_code=404, detail="No plots found with given filters")
    
    pdf_content = create_compliance_report(plots, db)
    
    if current_user and current_user.role.value in ("admin", "analyst"):
        report = models.Report(
            report_type="compliance",
            title=f"Compliance Report - {datetime.now().strftime('%Y%m%d_%H%M')}",
            generated_by=current_user.id
        )
        db.add(report)
        db.commit()
    
    return Response(
        content=pdf_content,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=compliance_report_{datetime.now().strftime('%Y%m%d')}.pdf"}
    )

@router.post("/generate/violations")
async def generate_violation_report(
    request: Request,
    industrial_area: Optional[str] = None,
    is_resolved: Optional[bool] = None,
    db: Session = Depends(get_db),
    current_user: Optional[models.User] = Depends(get_optional_user)
):
    """Generate violation summary report PDF (records history only for signed-in operators)."""
    if not current_user:
        enforce_rate_limit(request, "reports", per_minute=5, daily_cap=100)

    query = db.query(models.Violation).options(joinedload(models.Violation.plot))
    
    # Filter by industrial area through plot relationship
    if industrial_area:
        plot_ids = db.query(models.Plot.id).filter(
            models.Plot.industrial_area == industrial_area
        ).all()
        plot_id_list = [p[0] for p in plot_ids]
        query = query.filter(models.Violation.plot_id.in_(plot_id_list))
    
    if is_resolved is not None:
        query = query.filter(models.Violation.is_resolved == is_resolved)
    
    violations = query.all()
    if not violations:
        raise HTTPException(status_code=404, detail="No violations found")
    
    pdf_content = create_violation_report(violations, db)
    
    if current_user and current_user.role.value in ("admin", "analyst"):
        report = models.Report(
            report_type="violation_summary",
            title=f"Violation Report - {datetime.now().strftime('%Y%m%d_%H%M')}",
            generated_by=current_user.id
        )
        db.add(report)
        db.commit()
    
    return Response(
        content=pdf_content,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=violation_report_{datetime.now().strftime('%Y%m%d')}.pdf"}
    )

@router.get("/history", response_model=list[schemas.ReportResponse])
async def get_report_history(
    db: Session = Depends(get_db)
):
    """Get history of generated reports"""
    return db.query(models.Report).order_by(models.Report.created_at.desc()).limit(50).all()
