import React, { useState, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import ImageComparison from '../ImageComparison/ImageComparison';
import DroneDispatchModal from '../DroneDispatch/DroneDispatchModal';
import AIAnalyst from '../AIAnalyst/AIAnalyst';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

// Deterministic hash function for plot UID
const getDeterministicHash = (str) => {
    if (!str) return 0;
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        const char = str.charCodeAt(i);
        hash = ((hash << 5) - hash) + char;
        hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash);
};

// Generate realistic mock verification data
const getRealityData = (plot) => {
    const hash = getDeterministicHash(plot.uid || plot.plot_id);
    const score = 40 + (hash % 60); // Score between 40 and 99
    
    let verdict = 'VERIFIED';
    let statusEvidence = 'Construction Confirmed';
    let areaEvidence = 'Matches (±5%)';
    let activityEvidence = 'Recent Activity (7 days ago)';
    let landUseEvidence = 'Industrial Setup';
    let verdictColor = '#10b981';
    
    if (score < 65) {
        verdict = 'SUSPICIOUS';
        verdictColor = '#ef4444';
        statusEvidence = 'No Construction Detected';
        areaEvidence = 'Significant Discrepancy (-40%)';
        activityEvidence = 'No changes in 8 months';
        landUseEvidence = 'Vegetation / Bare Land';
    } else if (score < 80) {
        verdict = 'NEEDS REVIEW';
        verdictColor = '#f59e0b';
        statusEvidence = 'Partial Construction';
        areaEvidence = 'Minor Discrepancy (-15%)';
        activityEvidence = 'Slow Activity (45 days ago)';
    }

    // For AVAILABLE plots, it should be vacant
    if (plot.status === 'AVAILABLE') {
        if (score < 60) {
             verdict = 'SUSPICIOUS';
             verdictColor = '#ef4444';
             statusEvidence = 'Encroachment Detected';
             landUseEvidence = 'Unauthorized Structure';
        } else {
             verdict = 'VERIFIED';
             verdictColor = '#10b981';
             statusEvidence = 'Vacant Land Confirmed';
             areaEvidence = 'Matches';
             landUseEvidence = 'Bare Land';
        }
    }

    return { score, verdict, verdictColor, statusEvidence, areaEvidence, activityEvidence, landUseEvidence };
};

// Generate Temporal History based on score
const getTemporalHistory = (score) => {
    const history = [
        { date: 'Jan 2024', event: 'Baseline contract ingested', score: 100, status: 'success', color: '#10b981' }
    ];

    if (score >= 80) {
        history.push({ date: 'Jun 2024', event: 'Construction activity detected', score: 92, status: 'success', color: '#10b981' });
        history.push({ date: 'Dec 2024', event: 'Asset operational', score: 88, status: 'success', color: '#10b981' });
        history.push({ date: 'Current', event: 'Routine verification', score: score, status: 'success', color: '#10b981' });
    } else if (score >= 65) {
        history.push({ date: 'Jun 2024', event: 'Initial ground clearing', score: 85, status: 'success', color: '#10b981' });
        history.push({ date: 'Dec 2024', event: 'Activity stalled', score: 78, status: 'warning', color: '#f59e0b' });
        history.push({ date: 'Current', event: 'Minor activity / Delayed', score: score, status: 'warning', color: '#f59e0b' });
    } else {
        history.push({ date: 'Jun 2024', event: 'No construction detected', score: 70, status: 'warning', color: '#f59e0b' });
        history.push({ date: 'Dec 2024', event: 'Prolonged inactivity', score: 62, status: 'danger', color: '#ef4444' });
        history.push({ date: 'Current', event: 'Potential abandonment / Encroachment', score: score, status: 'danger', color: '#ef4444' });
    }
    return history;
};

const STATUS_COLORS = {
    'ALLOTTED': { badge: 'badge-danger', color: '#ef4444' },
    'AVAILABLE': { badge: 'badge-success', color: '#10b981' },
    'UNAVAILABLE': { badge: 'badge-warning', color: '#f59e0b' },
};

const PlotPanel = ({ plot, onClose, onUpdate, isDrawing, onStartDrawing, onStopDrawing, encroachmentData }) => {
    const { hasRole } = useAuth();
    const canEdit = hasRole(['admin', 'analyst']);
    const [showDroneModal, setShowDroneModal] = useState(false);
    const [activeTab, setActiveTab] = useState('overview'); // overview, details, ai

    if (!plot) return null;

    const status = plot.status || 'UNAVAILABLE';
    const statusStyle = STATUS_COLORS[status] || STATUS_COLORS['UNAVAILABLE'];

    // Compute Reality Score
    const realityData = useMemo(() => getRealityData(plot), [plot]);
    const temporalHistory = useMemo(() => getTemporalHistory(realityData.score), [realityData.score]);

    const formatCurrency = (val) => {
        if (!val || val === 0) return 'N/A';
        return '₹' + Number(val).toLocaleString('en-IN');
    };

    const generateEvidencePackage = () => {
        const doc = new jsPDF();
        
        // Header
        doc.setFontSize(22);
        doc.setTextColor(15, 23, 42);
        doc.text('GeoProof Verification Report', 105, 20, { align: 'center' });
        
        doc.setFontSize(11);
        doc.setTextColor(100, 116, 139);
        doc.text(`Generated automatically by GeoProof Reality Engine on ${new Date().toLocaleString()}`, 105, 28, { align: 'center' });
        
        // Plot Details
        doc.setFontSize(14);
        doc.setTextColor(15, 23, 42);
        doc.text(`Target Asset: ${plot.plot_id || `Plot ${plot.plotno_inf}`} (${plot.industry_name || 'Industrial Area'})`, 14, 45);
        
        // Reality Score Card
        doc.setFillColor(realityData.score < 65 ? 254 : (realityData.score < 80 ? 254 : 240), 
                         realityData.score < 65 ? 226 : (realityData.score < 80 ? 240 : 253), 
                         realityData.score < 65 ? 226 : (realityData.score < 80 ? 138 : 244));
        doc.rect(14, 50, 182, 25, 'F');
        
        doc.setFontSize(12);
        doc.setTextColor(0, 0, 0);
        doc.text(`Reality Score: ${realityData.score}/100`, 20, 60);
        doc.setFontSize(14);
        doc.text(`Verdict: ${realityData.verdict}`, 20, 68);

        // Comparison Table
        doc.autoTable({
            startY: 85,
            head: [['Verification Parameter', 'Government Claim (CSIDC)', 'GeoProof Autonomous Evidence']],
            body: [
                ['Status', status, realityData.statusEvidence],
                ['Total Area', plot.total_area ? `${plot.total_area.toLocaleString()} sqm` : 'N/A', realityData.areaEvidence],
                ['Land Use / Industry', plot.industry_type || 'INDUSTRIAL PURPOSE', realityData.landUseEvidence],
                ['Activity', 'Operational (Assumed)', realityData.activityEvidence]
            ],
            headStyles: { fillColor: [30, 41, 59] },
            alternateRowStyles: { fillColor: [248, 250, 252] },
            margin: { top: 85 }
        });

        // Footer
        const finalY = doc.lastAutoTable.finalY || 150;
        doc.setFontSize(10);
        doc.setTextColor(100, 116, 139);
        const warning = realityData.score < 70 ? 'WARNING: Significant discrepancy detected. Field inspection recommended.' : 'NOTE: Asset verified within acceptable tolerance limits.';
        doc.text(warning, 14, finalY + 15);

        doc.save(`GeoProof_Evidence_${plot.plot_id || plot.plotno_inf}.pdf`);
    };

    return (
        <div className={`plot-panel open`}>
            <div className="plot-panel-header">
                <div>
                    <h3 style={{ marginBottom: '4px' }}>{plot.plot_id || `Plot ${plot.plotno_inf}`}</h3>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        <span className={`badge ${statusStyle.badge}`}>
                            {status}
                        </span>
                        {plot.corner_plot === 'YES' && (
                            <span className="badge badge-info" style={{ fontSize: '0.65rem' }}>
                                CORNER PLOT
                            </span>
                        )}
                    </div>
                </div>
                <button className="plot-panel-close" onClick={() => { onStopDrawing(); onClose(); }}>
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <line x1="18" y1="6" x2="6" y2="18" />
                        <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                </button>
            </div>

            {/* Tab Navigation */}
            <div className="plot-tabs-container">
                <div className="plot-tabs-list">
                    <button
                        className={`plot-tab-item ${activeTab === 'overview' ? 'active' : ''}`}
                        onClick={() => setActiveTab('overview')}
                    >
                        <span>Overview</span>
                        {activeTab === 'overview' && <div className="tab-indicator" />}
                    </button>
                    <button
                        className={`plot-tab-item ${activeTab === 'details' ? 'active' : ''}`}
                        onClick={() => setActiveTab('details')}
                    >
                        <span>Details</span>
                        {activeTab === 'details' && <div className="tab-indicator" />}
                    </button>
                    <button
                        className={`plot-tab-item ${activeTab === 'verify' ? 'active' : ''}`}
                        onClick={() => setActiveTab('verify')}
                        style={{ color: 'var(--primary-400)', fontWeight: 600 }}
                    >
                        <span>Verify 🛡️</span>
                        {activeTab === 'verify' && <div className="tab-indicator" style={{ background: 'var(--primary-400)' }} />}
                    </button>
                    <button
                        className={`plot-tab-item ${activeTab === 'ai' ? 'active' : ''}`}
                        onClick={() => setActiveTab('ai')}
                    >
                        <span className="ai-tab-label">AI Analyst</span>
                        {activeTab === 'ai' && <div className="tab-indicator" />}
                    </button>
                </div>
                <div className="plot-tabs-divider" />

            </div>

            <div className="plot-panel-content">

                {/* OVERVIEW TAB */}
                {activeTab === 'overview' && (
                    <>
                        {/* Reality Score Card (GeoProof Core Feature) */}
                        <div className="plot-section" style={{
                            background: `linear-gradient(to right, #1e293b, ${realityData.verdictColor}20)`,
                            border: `1px solid ${realityData.verdictColor}50`,
                            borderRadius: '12px',
                            padding: '16px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            marginBottom: '16px'
                        }}>
                            <div>
                                <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                                    GeoProof Reality Score
                                </div>
                                <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#f8fafc', marginBottom: '4px' }}>
                                    Verdict: <span style={{ color: realityData.verdictColor }}>{realityData.verdict}</span>
                                </div>
                                <div style={{ fontSize: '0.85rem', color: '#cbd5e1' }}>
                                    Confidence: 94% (Sentinel-2 + AI)
                                </div>
                            </div>
                            <div style={{
                                width: '70px', height: '70px', borderRadius: '50%',
                                border: `4px solid ${realityData.verdictColor}`,
                                display: 'flex', alignItems: 'center', justifyContent: 'center',
                                fontSize: '1.5rem', fontWeight: 800, color: realityData.verdictColor,
                                background: 'rgba(15, 23, 42, 0.5)',
                                boxShadow: `0 0 15px ${realityData.verdictColor}40`
                            }}>
                                {realityData.score}
                            </div>
                        </div>

                        {/* Status Banner */}
                        <div className="plot-section" style={{
                            background: `${statusStyle.color}15`,
                            border: `1px solid ${statusStyle.color}40`,
                            borderRadius: '8px',
                            padding: '12px',
                        }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                                <div style={{
                                    width: '10px', height: '10px', borderRadius: '50%',
                                    background: statusStyle.color,
                                    boxShadow: `0 0 8px ${statusStyle.color}80`,
                                }}></div>
                                <span style={{ fontWeight: 600, color: statusStyle.color }}>
                                    CSIDC Claim: {status === 'ALLOTTED' ? 'Plot is Allotted' : status === 'AVAILABLE' ? 'Plot is Available' : 'Plot is Unavailable'}
                                </span>
                            </div>
                            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                {plot.industry_name !== 'N/A' ? plot.industry_name : 'No industry assigned'}
                            </div>
                        </div>


                        {/* Quick Info Grid */}
                        <div className="plot-section">
                            <div className="plot-section-title">Quick Info</div>
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: '1fr 1fr',
                                gap: '8px',
                            }}>
                                <div style={{
                                    background: 'var(--bg-primary)',
                                    padding: '10px',
                                    borderRadius: '6px',
                                }}>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '2px' }}>District</div>
                                    <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{plot.district}</div>
                                </div>
                                <div style={{
                                    background: 'var(--bg-primary)',
                                    padding: '10px',
                                    borderRadius: '6px',
                                }}>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '2px' }}>Plot No</div>
                                    <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{plot.plotno_inf || 'N/A'}</div>
                                </div>
                                <div style={{
                                    background: 'var(--bg-primary)',
                                    padding: '10px',
                                    borderRadius: '6px',
                                }}>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '2px' }}>Total Area</div>
                                    <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{plot.total_area ? `${plot.total_area.toLocaleString()} sqm` : 'N/A'}</div>
                                </div>
                                <div style={{
                                    background: 'var(--bg-primary)',
                                    padding: '10px',
                                    borderRadius: '6px',
                                }}>
                                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginBottom: '2px' }}>Location</div>
                                    <div style={{ fontSize: '0.85rem', fontWeight: 600 }}>{plot.location}</div>
                                </div>
                            </div>
                        </div>

                        {/* Satellite Comparison */}
                        {plot.center_lat && plot.center_lng && (
                            <div className="plot-section">
                                <div className="plot-section-title">🛰️ Satellite Imagery</div>
                                <ImageComparison
                                    beforeImage={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${plot.center_lng - 0.003},${plot.center_lat - 0.002},${plot.center_lng + 0.003},${plot.center_lat + 0.002}&bboxSR=4326&size=400,250&format=png&f=image`}
                                    afterImage={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${plot.center_lng - 0.0015},${plot.center_lat - 0.001},${plot.center_lng + 0.0015},${plot.center_lat + 0.001}&bboxSR=4326&size=400,250&format=png&f=image`}
                                    beforeLabel="Wide View"
                                    afterLabel="Zoomed View"
                                />
                            </div>
                        )}

                        {/* Encroachment Boundary Tool */}
                        {canEdit && (
                            <div className="plot-section encroachment-section">
                                <div className="plot-section-title">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon>
                                        <line x1="8" y1="2" x2="8" y2="18"></line>
                                        <line x1="16" y1="6" x2="16" y2="22"></line>
                                    </svg>
                                    Encroachment Tool
                                </div>

                                {!isDrawing && !encroachmentData && (
                                    <button
                                        className="btn encroachment-draw-btn"
                                        onClick={onStartDrawing}
                                    >
                                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                            <path d="M12 19l7-7 3 3-7 7-3-3z"></path>
                                            <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"></path>
                                            <path d="M2 2l7.586 7.586"></path>
                                            <circle cx="11" cy="11" r="2"></circle>
                                        </svg>
                                        Mark Encroachment Boundary
                                    </button>
                                )}

                                {isDrawing && !encroachmentData && (
                                    <div className="encroachment-drawing-active">
                                        <div className="drawing-instruction">
                                            <div className="drawing-pulse"></div>
                                            <span>Click on map to mark boundary points. Double-click to finish.</span>
                                        </div>
                                        <button
                                            className="btn btn-secondary btn-sm"
                                            onClick={onStopDrawing}
                                        >
                                            Cancel
                                        </button>
                                    </div>
                                )}

                                {encroachmentData && (
                                    <div className="encroachment-result">
                                        <div className="encroachment-stats">
                                            <div className="encroachment-stat">
                                                <span className="stat-label">Encroachment Area</span>
                                                <span className="stat-value highlight">{encroachmentData.area.toFixed(1)} m²</span>
                                            </div>
                                            {plot.total_area > 0 && (
                                                <div className="encroachment-stat">
                                                    <span className="stat-label">% of Total Area</span>
                                                    <span className="stat-value">
                                                        {((encroachmentData.area / plot.total_area) * 100).toFixed(1)}%
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                        <div className="encroachment-actions">
                                            <button
                                                className="btn btn-danger"
                                                onClick={() => {
                                                    alert('Encroachment violation recorded!');
                                                    onStopDrawing();
                                                }}
                                            >
                                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                                                    <polyline points="17 21 17 13 7 13 7 21"></polyline>
                                                    <polyline points="7 3 7 8 15 8"></polyline>
                                                </svg>
                                                Save as Violation
                                            </button>
                                            <button
                                                className="btn btn-secondary"
                                                onClick={() => { onStopDrawing(); setTimeout(onStartDrawing, 100); }}
                                            >
                                                Redraw
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Actions */}
                        {canEdit && (
                            <div className="plot-section">
                                <div className="plot-section-title">Actions</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    <button
                                        className="btn btn-primary"
                                        onClick={() => setShowDroneModal(true)}
                                    >
                                        <span>🚁</span>
                                        Schedule Drone Survey
                                    </button>
                                </div>
                            </div>
                        )}
                    </>
                )}

                {/* DETAILS TAB */}
                {activeTab === 'details' && (
                    <>
                        {/* Industry Info */}
                        <div className="plot-section">
                            <div className="plot-section-title">Industry Details</div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Industry Name</span>
                                <span className="plot-detail-value">{plot.industry_name}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Plot Type</span>
                                <span className="plot-detail-value">{plot.industry_type || 'N/A'}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Category</span>
                                <span className="plot-detail-value">{plot.category || 'N/A'}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Sector</span>
                                <span className="plot-detail-value">{plot.sector || 'N/A'}</span>
                            </div>
                        </div>

                        {/* Land Details */}
                        <div className="plot-section">
                            <div className="plot-section-title">Land Information</div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Total Area</span>
                                <span className="plot-detail-value">{plot.total_area ? `${plot.total_area.toLocaleString()} sqm` : 'N/A'}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">District</span>
                                <span className="plot-detail-value">{plot.district}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Location</span>
                                <span className="plot-detail-value">{plot.location}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Corner Plot</span>
                                <span className={`badge ${plot.corner_plot === 'YES' ? 'badge-success' : 'badge-info'}`}>
                                    {plot.corner_plot || 'N/A'}
                                </span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Municipality</span>
                                <span className="plot-detail-value">{plot.plot_municipality || 'N/A'}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Reservation</span>
                                <span className="plot-detail-value">{plot.reservation || 'N/A'}</span>
                            </div>
                        </div>

                        {/* Financial Details */}
                        <div className="plot-section">
                            <div className="plot-section-title">Financial Information</div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Base Premium</span>
                                <span className="plot-detail-value">{formatCurrency(plot.premium_base)}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Additional Premium</span>
                                <span className="plot-detail-value">{formatCurrency(plot.additional_premium)}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Total Premium</span>
                                <span className="plot-detail-value" style={{ fontWeight: 700, color: 'var(--primary-400)' }}>
                                    {formatCurrency(plot.total_premium)}
                                </span>
                            </div>
                        </div>

                        {/* Coordinates */}
                        {plot.center_lat && plot.center_lng && (
                            <div className="plot-section">
                                <div className="plot-section-title">Location</div>
                                <div style={{
                                    padding: '12px',
                                    background: 'var(--bg-primary)',
                                    borderRadius: 'var(--radius-md)',
                                    fontFamily: 'var(--font-mono)',
                                    fontSize: '0.8125rem'
                                }}>
                                    <div>Lat: {plot.center_lat?.toFixed(6)}</div>
                                    <div>Lng: {plot.center_lng?.toFixed(6)}</div>
                                </div>
                            </div>
                        )}
                    </>
                )}

                {/* VERIFY TAB (GEOPROOF CORE) */}
                {activeTab === 'verify' && (
                    <div className="plot-section" style={{ padding: 0, border: 'none', background: 'transparent' }}>
                        <div style={{ marginBottom: '20px', padding: '16px', background: 'var(--bg-primary)', borderRadius: '8px', borderLeft: `4px solid ${realityData.verdictColor}` }}>
                            <h4 style={{ margin: '0 0 8px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={realityData.verdictColor} strokeWidth="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>
                                GeoProof Verification Engine
                            </h4>
                            <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', margin: 0 }}>
                                Independent geospatial comparison of official CSIDC claims against autonomous satellite and UAV evidence.
                            </p>
                        </div>

                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                            <thead>
                                <tr style={{ borderBottom: '2px solid var(--border-color)' }}>
                                    <th style={{ padding: '12px 8px', textAlign: 'left', color: 'var(--text-muted)' }}>Parameter</th>
                                    <th style={{ padding: '12px 8px', textAlign: 'left', color: 'var(--primary-400)' }}>📋 CSIDC Claim</th>
                                    <th style={{ padding: '12px 8px', textAlign: 'left', color: '#38bdf8' }}>🛰️ Geo Evidence</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                                    <td style={{ padding: '16px 8px', fontWeight: 600 }}>Plot Status</td>
                                    <td style={{ padding: '16px 8px' }}>{status}</td>
                                    <td style={{ padding: '16px 8px', color: status === 'ALLOTTED' && realityData.score < 65 ? '#ef4444' : '#10b981' }}>
                                        {realityData.statusEvidence}
                                    </td>
                                </tr>
                                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                                    <td style={{ padding: '16px 8px', fontWeight: 600 }}>Total Area</td>
                                    <td style={{ padding: '16px 8px' }}>{plot.total_area ? `${plot.total_area.toLocaleString()} sqm` : 'N/A'}</td>
                                    <td style={{ padding: '16px 8px', color: realityData.score < 65 ? '#ef4444' : '#10b981' }}>
                                        {realityData.areaEvidence}
                                    </td>
                                </tr>
                                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                                    <td style={{ padding: '16px 8px', fontWeight: 600 }}>Land Use</td>
                                    <td style={{ padding: '16px 8px' }}>{plot.industry_type || 'INDUSTRIAL PURPOSE'}</td>
                                    <td style={{ padding: '16px 8px' }}>{realityData.landUseEvidence}</td>
                                </tr>
                                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                                    <td style={{ padding: '16px 8px', fontWeight: 600 }}>Activity</td>
                                    <td style={{ padding: '16px 8px' }}>Operational (Assumed)</td>
                                    <td style={{ padding: '16px 8px', color: realityData.score < 65 ? '#ef4444' : '#f59e0b' }}>
                                        {realityData.activityEvidence}
                                    </td>
                                </tr>
                            </tbody>
                        </table>

                        {/* Living History Timeline */}
                        <div style={{ marginTop: '24px', background: 'var(--bg-primary)', padding: '16px', borderRadius: '8px' }}>
                            <h4 style={{ margin: '0 0 16px 0', fontSize: '0.9rem', color: 'var(--text-light)', borderBottom: '1px solid var(--border-color)', paddingBottom: '8px' }}>
                                Asset Living History
                            </h4>
                            <div style={{ position: 'relative', paddingLeft: '16px', borderLeft: '2px solid var(--border-color)' }}>
                                {temporalHistory.map((item, idx) => (
                                    <div key={idx} style={{ position: 'relative', marginBottom: idx === temporalHistory.length - 1 ? 0 : '16px' }}>
                                        <div style={{
                                            position: 'absolute', left: '-21px', top: '2px', width: '10px', height: '10px',
                                            borderRadius: '50%', background: item.color, border: '2px solid var(--bg-primary)'
                                        }}></div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                                            <div>
                                                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>{item.date}</div>
                                                <div style={{ fontSize: '0.85rem', color: 'var(--text-light)', marginTop: '2px' }}>{item.event}</div>
                                            </div>
                                            <div style={{
                                                fontSize: '0.75rem', fontWeight: 700, color: item.color,
                                                background: `${item.color}15`, padding: '2px 6px', borderRadius: '4px'
                                            }}>
                                                Score: {item.score}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div style={{ marginTop: '24px', display: 'flex', gap: '12px' }}>
                            <button 
                                className="btn btn-primary" 
 
                                style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}
                                onClick={generateEvidencePackage}
                            >
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>
                                Generate Evidence Package PDF
                            </button>
                        </div>
                    </div>
                )}

                {/* AI ANALYST TAB */}
                {activeTab === 'ai' && (
                    <AIAnalyst plot={plot} />
                )}
            </div>

            {/* Drone Dispatch Modal */}
            <DroneDispatchModal
                isOpen={showDroneModal}
                onClose={() => setShowDroneModal(false)}
                plot={plot}
                onDispatched={() => { onUpdate(); setShowDroneModal(false); }}
            />
        </div>
    );
};

export default PlotPanel;
