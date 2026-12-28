import React, { useState } from 'react';
import { ShieldCheck, X, ClipboardList, Send, Scale, FileText, Ruler, CheckCircle2 } from 'lucide-react';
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
        { value: 'confirmed', label: 'Confirmed', led: 'red', desc: 'Violation verified — create violation record', color: 'var(--led-red)' },
        { value: 'dismissed', label: 'Dismissed', led: 'green', desc: 'No violation found — mark as clear', color: 'var(--led-green)' },
        { value: 'escalated', label: 'Escalated', led: 'amber', desc: 'Needs further investigation', color: 'var(--led-amber)' }
    ];

    const fmtEnum = (val) => (val ? String(val).replace(/_/g, ' ').toUpperCase() : '—');
    const isAlreadyVerified = dispatch.status === 'completed' && dispatch.verification;

    return (
        <div className="notification-modal-overlay" onClick={onClose}>
            <div className="verification-panel" onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div className="modal-header">
                    <h2 style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <ShieldCheck size={16} style={{ color: 'var(--accent)' }} />
                        Field Verification
                    </h2>
                    <button className="modal-close" onClick={onClose} aria-label="Close"><X size={15} /></button>
                </div>

                {/* Plot Info */}
                <div className="dispatch-plot-info">
                    <div className="dispatch-plot-id">{dispatch.plot_code}</div>
                    <div className="dispatch-plot-name">{dispatch.plot_name}</div>
                    <div className="dispatch-plot-area">{dispatch.industrial_area} · {fmtEnum(dispatch.survey_type)} SURVEY</div>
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
                        <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><ClipboardList size={13} /> Dispatch Details</h3>
                        <div className="verification-details-grid">
                            <div className="vd-item">
                                <span className="vd-label">Priority</span>
                                <span className={`priority-badge priority-${dispatch.priority}`}>{fmtEnum(dispatch.priority)}</span>
                            </div>
                            <div className="vd-item">
                                <span className="vd-label">Scheduled</span>
                                <span className="vd-value mono">{new Date(dispatch.scheduled_date).toLocaleDateString('en-IN')}</span>
                            </div>
                            <div className="vd-item">
                                <span className="vd-label">Status</span>
                                <span className={`status-badge status-${dispatch.status}`}>{fmtEnum(dispatch.status)}</span>
                            </div>
                            <div className="vd-item">
                                <span className="vd-label">Survey Type</span>
                                <span className="vd-value mono">{fmtEnum(dispatch.survey_type)}</span>
                            </div>
                        </div>
                    </div>

                    {/* Actions based on status */}
                    {canVerify && dispatch.status === 'scheduled' && (
                        <div className="settings-section">
                            <button className="btn btn-primary" onClick={handleStartSurvey} style={{ width: '100%' }}>
                                <Send size={13} />
                                Start Drone Survey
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
                                <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Scale size={13} /> Verdict</h3>
                                <div className="verdict-options">
                                    {verdictOptions.map(option => (
                                        <label
                                            key={option.value}
                                            className={`verdict-card ${formData.result === option.value ? 'selected' : ''}`}
                                            style={formData.result === option.value ? {
                                                borderColor: option.color,
                                                background: 'var(--bg-screen)'
                                            } : {}}
                                        >
                                            <input
                                                type="radio"
                                                name="verdict"
                                                value={option.value}
                                                checked={formData.result === option.value}
                                                onChange={e => setFormData(prev => ({ ...prev, result: e.target.value }))}
                                            />
                                            <div className="verdict-label" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                                <span className={`led ${option.led}`} />
                                                {option.label}
                                            </div>
                                            <div className="verdict-desc">{option.desc}</div>
                                        </label>
                                    ))}
                                </div>
                            </div>

                            {/* Findings */}
                            <div className="settings-section">
                                <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><FileText size={13} /> Findings</h3>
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
                                <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><Ruler size={13} /> Measurements</h3>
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
                            <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}><CheckCircle2 size={13} style={{ color: 'var(--led-green)' }} /> Verification Complete</h3>
                            <div className="verification-result-display">
                                <div className={`verdict-result verdict-${dispatch.verification.result}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                                    <span className={`led ${dispatch.verification.result === 'confirmed' ? 'red' : dispatch.verification.result === 'dismissed' ? 'green' : 'amber'}`} />
                                    {dispatch.verification.result === 'confirmed' && 'Violation Confirmed'}
                                    {dispatch.verification.result === 'dismissed' && 'Dismissed — No Violation'}
                                    {dispatch.verification.result === 'escalated' && 'Escalated for Further Review'}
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
                            {submitting ? 'Submitting...' : 'Submit Verification'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default VerificationPanel;
