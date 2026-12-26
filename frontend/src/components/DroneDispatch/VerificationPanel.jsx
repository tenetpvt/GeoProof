import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';

const VerificationPanel = ({ dispatch, isOpen, onClose, onVerified }) => {
    const { hasRole } = useAuth();
    const canVerify = hasRole(['admin', 'analyst']);
    const [formData, setFormData] = useState({
        result: '',
        findings: '',
        boundary_deviation_pct: '',
        unauthorized_structures: false,
        encroachment_area_sqm: ''
    });
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState(null);

    if (!isOpen || !dispatch) return null;

    const lifecycleStages = [
        { key: 'detected', label: 'DETECT', icon: '1' },
        { key: 'flagged', label: 'FLAG', icon: '2' },
        { key: 'dispatched', label: 'DISPATCH', icon: '3' },
        { key: 'verified', label: 'VERIFY', icon: '4' },
        { key: 'resolved', label: 'CLOSE', icon: '5' }
    ];

    const getCurrentStage = () => {
        const status = dispatch.status;
        if (status === 'completed' && dispatch.verification) return 4;
        if (status === 'completed') return 3;
        if (status === 'in_progress') return 2;
        if (status === 'scheduled') return 2;
        return 1;
    };

    const currentStage = getCurrentStage();

    const handleStartSurvey = async () => {
        try {
            await api.patch(`/drone/${dispatch.id}/status?status=in_progress`);
            if (onVerified) onVerified();
        } catch (err) {
            setError(err.response?.data?.detail || 'Failed to update status');
        }
    };

    const handleSubmit = async () => {
        if (!formData.result || !formData.findings) {
            setError('Please select a verdict and provide findings');
            return;
        }

        setSubmitting(true);
        setError(null);

        try {
            await api.post(`/drone/${dispatch.id}/verify`, {
                result: formData.result,
                findings: formData.findings,
                boundary_deviation_pct: formData.boundary_deviation_pct ? parseFloat(formData.boundary_deviation_pct) : null,
                unauthorized_structures: formData.unauthorized_structures,
                encroachment_area_sqm: formData.encroachment_area_sqm ? parseFloat(formData.encroachment_area_sqm) : null
            });

            if (onVerified) onVerified();
            setTimeout(onClose, 500);
        } catch (err) {
            setError(err.response?.data?.detail || 'Failed to submit verification');
        } finally {
            setSubmitting(false);
        }
    };

    const verdictOptions = [
        { value: 'confirmed', label: '🔴 Confirmed', desc: 'Violation verified — create violation record', color: '#ef4444' },
        { value: 'dismissed', label: '🟢 Dismissed', desc: 'No violation found — mark as clear', color: '#10b981' },
        { value: 'escalated', label: '🟠 Escalated', desc: 'Needs further investigation', color: '#f59e0b' }
    ];

    const isAlreadyVerified = dispatch.status === 'completed' && dispatch.verification;

    return (
        <div className="notification-modal-overlay" onClick={onClose}>
            <div className="verification-panel" onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div className="modal-header">
                    <h2>🔍 Field Verification</h2>
                    <button className="modal-close" onClick={onClose}>✕</button>
                </div>

                {/* Plot Info */}
                <div className="dispatch-plot-info">
                    <div className="dispatch-plot-id">{dispatch.plot_code}</div>
                    <div className="dispatch-plot-name">{dispatch.plot_name}</div>
                    <div className="dispatch-plot-area">{dispatch.industrial_area} • {dispatch.survey_type} survey</div>
                </div>

                {/* Lifecycle Tracker */}
                <div className="lifecycle-tracker">
                    <div className="lifecycle-label">Lifecycle Status</div>
                    <div className="lifecycle-stages">
                        {lifecycleStages.map((stage, i) => (
                            <div key={stage.key} className={`lifecycle-stage ${i < currentStage ? 'completed' : i === currentStage ? 'current' : ''}`}>
                                <div className="lifecycle-dot">
                                    {i < currentStage ? '✓' : stage.icon}
                                </div>
                                <div className="lifecycle-stage-label">{stage.label}</div>
                                {i < lifecycleStages.length - 1 && (
                                    <div className={`lifecycle-connector ${i < currentStage ? 'completed' : ''}`}></div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>

                {error && <div className="notification-message error">{error}</div>}

                <div className="modal-content">
                    {/* Dispatch Details */}
                    <div className="settings-section">
                        <h3>📋 Dispatch Details</h3>
                        <div className="verification-details-grid">
                            <div className="vd-item">
                                <span className="vd-label">Priority</span>
                                <span className={`priority-badge priority-${dispatch.priority}`}>{dispatch.priority}</span>
                            </div>
                            <div className="vd-item">
                                <span className="vd-label">Scheduled</span>
                                <span className="vd-value">{new Date(dispatch.scheduled_date).toLocaleDateString()}</span>
                            </div>
                            <div className="vd-item">
                                <span className="vd-label">Status</span>
                                <span className={`status-badge status-${dispatch.status}`}>{dispatch.status.replace('_', ' ')}</span>
                            </div>
                            <div className="vd-item">
                                <span className="vd-label">Survey Type</span>
                                <span className="vd-value">{dispatch.survey_type}</span>
                            </div>
                        </div>
                    </div>

                    {/* Actions based on status */}
                    {canVerify && dispatch.status === 'scheduled' && (
                        <div className="settings-section">
                            <button className="btn btn-primary" onClick={handleStartSurvey} style={{ width: '100%' }}>
                                🚁 Start Drone Survey
                            </button>
                        </div>
                    )}

                    {!canVerify && !isAlreadyVerified && (
                        <div className="settings-section">
                            <div className="badge badge-info" style={{ padding: '8px 10px', whiteSpace: 'normal' }}>
                                Read-only public view. Sign in as Operator to start surveys or submit field verdicts.
                            </div>
                        </div>
                    )}

                    {canVerify && (dispatch.status === 'in_progress' || dispatch.status === 'completed') && !isAlreadyVerified && (
                        <>
                            {/* Verdict */}
                            <div className="settings-section">
                                <h3>⚖️ Verdict</h3>
                                <div className="verdict-options">
                                    {verdictOptions.map(option => (
                                        <label
                                            key={option.value}
                                            className={`verdict-card ${formData.result === option.value ? 'selected' : ''}`}
                                            style={formData.result === option.value ? {
                                                borderColor: option.color,
                                                background: option.color + '12'
                                            } : {}}
                                        >
                                            <input
                                                type="radio"
                                                name="verdict"
                                                value={option.value}
                                                checked={formData.result === option.value}
                                                onChange={e => setFormData(prev => ({ ...prev, result: e.target.value }))}
                                            />
                                            <div className="verdict-label">{option.label}</div>
                                            <div className="verdict-desc">{option.desc}</div>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {/* Findings */}
                            <div className="settings-section">
                                <h3>📝 Findings</h3>
                                <textarea
                                    className="input-field"
                                    placeholder="Describe the field verification findings..."
                                    rows={4}
                                    value={formData.findings}
                                    onChange={e => setFormData(prev => ({ ...prev, findings: e.target.value }))}
                                    style={{ resize: 'vertical' }}
                                ></textarea>
                            </div>

                            {/* Measurements */}
                            <div className="settings-section">
                                <h3>📐 Measurements</h3>
                                <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                    <div style={{ flex: 1, minWidth: '140px' }}>
                                        <label className="input-label">Boundary Deviation (%)</label>
                                        <input
                                            type="number"
                                            className="input-field"
                                            placeholder="0"
                                            step="0.1"
                                            value={formData.boundary_deviation_pct}
                                            onChange={e => setFormData(prev => ({ ...prev, boundary_deviation_pct: e.target.value }))}
                                        />
                                    </div>
                                    <div style={{ flex: 1, minWidth: '140px' }}>
                                        <label className="input-label">Encroachment Area (sqm)</label>
                                        <input
                                            type="number"
                                            className="input-field"
                                            placeholder="0"
                                            step="0.1"
                                            value={formData.encroachment_area_sqm}
                                            onChange={e => setFormData(prev => ({ ...prev, encroachment_area_sqm: e.target.value }))}
                                        />
                                    </div>
                                </div>
                                <label className="toggle-container" style={{ marginTop: '12px' }}>
                                    <span className="toggle-label">Unauthorized Structures Found</span>
                                    <div className={`toggle-switch ${formData.unauthorized_structures ? 'on' : ''}`}
                                        onClick={() => setFormData(prev => ({ ...prev, unauthorized_structures: !prev.unauthorized_structures }))}
                                    >
                                        <div className="toggle-thumb"></div>
                                    </div>
                                </label>
                            </div>
                        </>
                    )}

                    {isAlreadyVerified && (
                        <div className="settings-section">
                            <h3>✅ Verification Complete</h3>
                            <div className="verification-result-display">
                                <div className={`verdict-result verdict-${dispatch.verification.result}`}>
                                    {dispatch.verification.result === 'confirmed' && '🔴 Violation Confirmed'}
                                    {dispatch.verification.result === 'dismissed' && '🟢 Dismissed — No Violation'}
                                    {dispatch.verification.result === 'escalated' && '🟠 Escalated for Further Review'}
                                </div>
                                <p className="verdict-findings">{dispatch.verification.findings}</p>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                {canVerify && !isAlreadyVerified && dispatch.status !== 'scheduled' && (
                    <div className="modal-footer">
                        <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
                        <button
                            className="btn btn-primary"
                            onClick={handleSubmit}
                            disabled={submitting || !formData.result}
                        >
                            {submitting ? 'Submitting...' : '📋 Submit Verification'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default VerificationPanel;
