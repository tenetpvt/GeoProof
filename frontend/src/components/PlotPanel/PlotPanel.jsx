import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import ImageComparison from '../ImageComparison/ImageComparison';
import RiskScoreGauge from '../RiskScoreGauge/RiskScoreGauge';
import DroneDispatchModal from '../DroneDispatch/DroneDispatchModal';
import AIAnalyst from '../AIAnalyst/AIAnalyst';
import api from '../../api/axios';

const PlotPanel = ({ plot, onClose, onUpdate, isDrawing, onStartDrawing, onStopDrawing, encroachmentData }) => {
    const { hasRole } = useAuth();
    const canEdit = hasRole(['admin', 'analyst']);
    const [showDroneModal, setShowDroneModal] = useState(false);
    const [activeTab, setActiveTab] = useState('overview'); // overview, details, ai
    const [isSaving, setIsSaving] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);

    if (!plot) return null;

    const statusColors = {
        compliant: 'badge-success',
        violation: 'badge-danger',
        underutilized: 'badge-warning'
    };

    const handleFlagViolation = async () => {
        try {
            await api.post(`/plots/${plot.id}/flag-violation`);
            onUpdate();
        } catch (error) {
            console.error('Failed to flag violation:', error);
        }
    };

    const handleSaveEncroachment = async () => {
        if (!encroachmentData) return;
        setIsSaving(true);
        setSaveSuccess(false);

        try {
            await api.post('/violations/', {
                plot_id: plot.id,
                violation_type: 'encroachment',
                description: `Encroachment detected via boundary marking tool. Affected area: ${encroachmentData.area.toFixed(1)} sqm (${((encroachmentData.area / plot.allotted_area_sqm) * 100).toFixed(1)}% of allotted area).`,
                detected_by: 'manual',
                affected_area_sqm: Math.round(encroachmentData.area * 100) / 100,
                encroachment_boundary: JSON.stringify(encroachmentData.coordinates)
            });
            setSaveSuccess(true);
            onStopDrawing();
            onUpdate();

            // Reset success message after 3s
            setTimeout(() => setSaveSuccess(false), 3000);
        } catch (error) {
            console.error('Failed to save encroachment:', error);
            alert('Failed to save encroachment violation. Please try again.');
        } finally {
            setIsSaving(false);
        }
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return 'N/A';
        return new Date(dateStr).toLocaleDateString('en-IN', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    };

    return (
        <div className={`plot-panel open`}>
            <div className="plot-panel-header">
                <div>
                    <h3 style={{ marginBottom: '4px' }}>{plot.plot_id}</h3>
                    <span className={`badge ${statusColors[plot.status]}`}>
                        {plot.status.toUpperCase()}
                    </span>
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
                        {/* Risk Score Gauge */}
                        <RiskScoreGauge plot={plot} />

                        {/* Satellite Comparison */}
                        <div className="plot-section">
                            <div className="plot-section-title">🛰️ Satellite Imagery</div>
                            <ImageComparison
                                beforeImage={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${plot.center_lng - 0.003},${plot.center_lat - 0.002},${plot.center_lng + 0.003},${plot.center_lat + 0.002}&bboxSR=4326&size=400,250&format=png&f=image`}
                                afterImage={`https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/export?bbox=${plot.center_lng - 0.0015},${plot.center_lat - 0.001},${plot.center_lng + 0.0015},${plot.center_lat + 0.001}&bboxSR=4326&size=400,250&format=png&f=image`}
                                beforeLabel="2020 Baseline"
                                afterLabel="Current 2024"
                            />
                        </div>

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

                                {!isDrawing && !encroachmentData && !saveSuccess && (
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
                                            <div className="encroachment-stat">
                                                <span className="stat-label">% of Allotted</span>
                                                <span className="stat-value">
                                                    {((encroachmentData.area / plot.allotted_area_sqm) * 100).toFixed(1)}%
                                                </span>
                                            </div>
                                            <div className="encroachment-stat">
                                                <span className="stat-label">Allotted Area</span>
                                                <span className="stat-value">{plot.allotted_area_sqm?.toLocaleString()} m²</span>
                                            </div>
                                        </div>
                                        <div className="encroachment-actions">
                                            <button
                                                className="btn btn-danger"
                                                onClick={handleSaveEncroachment}
                                                disabled={isSaving}
                                            >
                                                {isSaving ? (
                                                    <>
                                                        <span className="spinner-sm"></span>
                                                        Saving...
                                                    </>
                                                ) : (
                                                    <>
                                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                                                            <polyline points="17 21 17 13 7 13 7 21"></polyline>
                                                            <polyline points="7 3 7 8 15 8"></polyline>
                                                        </svg>
                                                        Save as Violation
                                                    </>
                                                )}
                                            </button>
                                            <button
                                                className="btn btn-secondary"
                                                onClick={() => { onStopDrawing(); setTimeout(onStartDrawing, 100); }}
                                                disabled={isSaving}
                                            >
                                                Redraw
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {saveSuccess && (
                                    <div className="encroachment-success">
                                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10b981" strokeWidth="2">
                                            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
                                            <polyline points="22 4 12 14.01 9 11.01"></polyline>
                                        </svg>
                                        Encroachment violation saved successfully!
                                    </div>
                                )}
                            </div>
                        )}

                        {/* Actions */}
                        {canEdit && (
                            <div className="plot-section">
                                <div className="plot-section-title">Actions</div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                    {plot.status !== 'violation' && (
                                        <button className="btn btn-danger" onClick={handleFlagViolation}>
                                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                                <path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" />
                                                <line x1="4" y1="22" x2="4" y2="15" />
                                            </svg>
                                            Flag Violation
                                        </button>
                                    )}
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
                            <div className="plot-section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                Industry Details
                                {canEdit && (
                                    <button
                                        className="btn btn-sm btn-secondary"
                                        style={{ fontSize: '0.75rem', padding: '4px 8px' }}
                                        onClick={() => alert("This functionality opens the upload modal for this plot.")}
                                    >
                                        📄 Auto-Fill
                                    </button>
                                )}
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Name</span>
                                <span className="plot-detail-value">{plot.industry_name}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Type</span>
                                <span className="plot-detail-value">{plot.industry_type || 'N/A'}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Area</span>
                                <span className="plot-detail-value">{plot.industrial_area}</span>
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
                                <span className="plot-detail-label">Allotted Area</span>
                                <span className="plot-detail-value">{plot.allotted_area_sqm?.toLocaleString()} sqm</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Used Area</span>
                                <span className="plot-detail-value">{plot.actual_used_area_sqm?.toLocaleString() || 'N/A'} sqm</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Utilization</span>
                                <span className="plot-detail-value">
                                    {plot.allotted_area_sqm && plot.actual_used_area_sqm
                                        ? `${((plot.actual_used_area_sqm / plot.allotted_area_sqm) * 100).toFixed(1)}%`
                                        : 'N/A'
                                    }
                                </span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Allotment Date</span>
                                <span className="plot-detail-value">{formatDate(plot.allotment_date)}</span>
                            </div>
                        </div>

                        {/* Financial Compliance */}
                        <div className="plot-section">
                            <div className="plot-section-title">Financial Status</div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Lease Paid</span>
                                <span className={`badge ${plot.lease_paid ? 'badge-success' : 'badge-danger'}`}>
                                    {plot.lease_paid ? 'Yes' : 'No'}
                                </span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Water Charges</span>
                                <span className={`badge ${plot.water_charges_paid ? 'badge-success' : 'badge-danger'}`}>
                                    {plot.water_charges_paid ? 'Paid' : 'Pending'}
                                </span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Other Dues</span>
                                <span className={`badge ${plot.other_dues_clear ? 'badge-success' : 'badge-danger'}`}>
                                    {plot.other_dues_clear ? 'Clear' : 'Pending'}
                                </span>
                            </div>
                        </div>

                        {/* Verification Status */}
                        <div className="plot-section">
                            <div className="plot-section-title">Verification</div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Last Inspection</span>
                                <span className="plot-detail-value">{formatDate(plot.last_inspection_date)}</span>
                            </div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Drone Required</span>
                                <span className={`badge ${plot.drone_verification_required ? 'badge-warning' : 'badge-info'}`}>
                                    {plot.drone_verification_required ? 'Yes' : 'No'}
                                </span>
                            </div>
                        </div>

                        {/* Coordinates */}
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
                    </>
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
