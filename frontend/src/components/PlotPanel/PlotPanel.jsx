import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import ImageComparison from '../ImageComparison/ImageComparison';
import DroneDispatchModal from '../DroneDispatch/DroneDispatchModal';
import AIAnalyst from '../AIAnalyst/AIAnalyst';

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

    const formatCurrency = (val) => {
        if (!val || val === 0) return 'N/A';
        return '₹' + Number(val).toLocaleString('en-IN');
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
                                    {status === 'ALLOTTED' ? 'Plot is Allotted' : status === 'AVAILABLE' ? 'Plot is Available' : 'Plot is Unavailable'}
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
