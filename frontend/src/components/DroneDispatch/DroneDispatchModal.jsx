import React, { useState } from 'react';
import api from '../../api/axios';

const DroneDispatchModal = ({ isOpen, onClose, plot, onDispatched, sandboxMode = false }) => {
    const [formData, setFormData] = useState({
        survey_type: 'detailed',
        priority: 'medium',
        scheduled_date: '',
        scheduled_time: '10:00',
        notes: ''
    });
    const [dispatching, setDispatching] = useState(false);
    const [simulating, setSimulating] = useState(false);
    const [simProgress, setSimProgress] = useState(0);
    const [simSteps, setSimSteps] = useState([]);
    const [error, setError] = useState(null);

    if (!isOpen || !plot) return null;

    // Set default date to tomorrow
    const getDefaultDate = () => {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        return tomorrow.toISOString().split('T')[0];
    };

    const surveyTypes = [
        { value: 'quick', label: 'Quick Flyover', time: '~10 MIN', desc: 'Visual perimeter sweep' },
        { value: 'detailed', label: 'Detailed Survey', time: '~30 MIN', desc: 'Orthomosaic + bounds check' },
        { value: 'full_3d', label: 'Full 3D Mapping', time: '~2 HRS', desc: 'Volumetric & roof survey' }
    ];

    const priorities = [
        { value: 'low', label: 'LOW', color: 'var(--led-green)' },
        { value: 'medium', label: 'MED', color: 'var(--led-blue)' },
        { value: 'high', label: 'HIGH', color: 'var(--led-amber)' },
        { value: 'critical', label: 'CRIT', color: 'var(--led-red)' }
    ];

    const simulationSteps = [
        { text: 'Initializing drone systems...', icon: '🔧' },
        { text: 'Pre-flight check complete', icon: '✅' },
        { text: 'Drone dispatched to location', icon: '🚁' },
        { text: 'Reaching plot coordinates...', icon: '📍' },
        { text: 'Capturing aerial imagery', icon: '📸' },
        { text: 'Processing captured data', icon: '⚙️' },
        { text: 'Survey data uploaded', icon: '☁️' },
        { text: 'Dispatch complete!', icon: '✅' }
    ];

    const handleDispatch = async () => {
        if (!formData.scheduled_date) {
            setFormData(prev => ({ ...prev, scheduled_date: getDefaultDate() }));
        }

        setDispatching(true);
        setError(null);

        try {
            if (!sandboxMode) {
                const scheduledDateTime = `${formData.scheduled_date || getDefaultDate()}T${formData.scheduled_time}:00`;

                let targetPlotId = plot.id;
                if (!targetPlotId && plot.plot_id) {
                    const lookup = await api.get(`/plots/by-code/${encodeURIComponent(plot.plot_id)}`);
                    targetPlotId = lookup.data.id;
                }
                if (!targetPlotId) {
                    throw new Error('Plot record not found in backend database.');
                }

                await api.post('/drone/dispatch', {
                    plot_id: targetPlotId,
                    scheduled_date: scheduledDateTime,
                    priority: formData.priority,
                    survey_type: formData.survey_type,
                    notes: formData.notes || null
                });
            }

            // Start simulation
            setSimulating(true);
            setSimProgress(0);
            setSimSteps([]);

            for (let i = 0; i < simulationSteps.length; i++) {
                await new Promise(resolve => setTimeout(resolve, 800));
                setSimSteps(prev => [...prev, simulationSteps[i]]);
                setSimProgress(((i + 1) / simulationSteps.length) * 100);
            }

            await new Promise(resolve => setTimeout(resolve, 1000));

            if (onDispatched) onDispatched();

            setTimeout(() => {
                setSimulating(false);
                setDispatching(false);
                onClose();
            }, 500);

        } catch (err) {
            setError(err.response?.data?.detail || 'Failed to dispatch drone');
            setDispatching(false);
            setSimulating(false);
        }
    };

    return (
        <div className="notification-modal-overlay" onClick={!simulating ? onClose : undefined}>
            <div className="drone-dispatch-modal" onClick={e => e.stopPropagation()}>
                {/* Header */}
                <div className="modal-header">
                    <h2>🚁 {simulating ? 'Drone Survey in Progress' : 'Schedule Drone Survey'}</h2>
                    {!simulating && (
                        <button className="modal-close" onClick={onClose}>✕</button>
                    )}
                </div>

                {/* Plot Info */}
                <div className="dispatch-plot-info">
                    <div className="dispatch-plot-id">{plot.plot_id}</div>
                    <div className="dispatch-plot-name">{plot.industry_name}</div>
                    <div className="dispatch-plot-area">{plot.industrial_area}</div>
                    {sandboxMode && (
                        <div className="badge badge-info" style={{ marginTop: 6 }}>
                            Sandbox preview — not saved to database
                        </div>
                    )}
                </div>

                {error && (
                    <div className="notification-message error">{error}</div>
                )}

                {simulating ? (
                    /* Simulation View */
                    <div className="dispatch-simulation">
                        <div className="sim-progress-bar">
                            <div
                                className="sim-progress-fill"
                                style={{ width: `${simProgress}%` }}
                            ></div>
                        </div>
                        <div className="sim-progress-text">{Math.round(simProgress)}%</div>

                        <div className="sim-steps">
                            {simSteps.map((step, i) => (
                                <div key={i} className="sim-step">
                                    <span className="sim-step-icon">{step.icon}</span>
                                    <span className="sim-step-text">{step.text}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                ) : (
                    /* Form View */
                    <div className="modal-content">
                        {/* Survey Type */}
                        <div className="settings-section">
                            <h3>📡 Survey Type</h3>
                            <div className="survey-type-grid">
                                {surveyTypes.map(type => (
                                    <label
                                        key={type.value}
                                        className={`survey-type-card ${formData.survey_type === type.value ? 'selected' : ''}`}
                                    >
                                        <input
                                            type="radio"
                                            name="survey_type"
                                            value={type.value}
                                            checked={formData.survey_type === type.value}
                                            onChange={e => setFormData(prev => ({ ...prev, survey_type: e.target.value }))}
                                        />
                                        <div className="survey-type-label">{type.label}</div>
                                        <div className="survey-type-time">{type.time}</div>
                                        <div className="survey-type-desc">{type.desc}</div>
                                    </label>
                                ))}
                            </div>
                        </div>

                        {/* Priority */}
                        <div className="settings-section">
                            <h3>⚡ Priority</h3>
                            <div className="priority-options">
                                {priorities.map(p => (
                                    <button
                                        key={p.value}
                                        className={`priority-btn ${formData.priority === p.value ? 'selected' : ''}`}
                                        style={formData.priority === p.value ? {
                                            background: p.color + '20',
                                            borderColor: p.color,
                                            color: p.color
                                        } : {}}
                                        onClick={() => setFormData(prev => ({ ...prev, priority: p.value }))}
                                    >
                                        {p.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Schedule */}
                        <div className="settings-section">
                            <h3>📅 Schedule</h3>
                            <div style={{ display: 'flex', gap: '12px' }}>
                                <div style={{ flex: 1 }}>
                                    <label className="input-label">Date</label>
                                    <input
                                        type="date"
                                        className="input-field"
                                        value={formData.scheduled_date || getDefaultDate()}
                                        onChange={e => setFormData(prev => ({ ...prev, scheduled_date: e.target.value }))}
                                    />
                                </div>
                                <div style={{ flex: 1 }}>
                                    <label className="input-label">Time</label>
                                    <input
                                        type="time"
                                        className="input-field"
                                        value={formData.scheduled_time}
                                        onChange={e => setFormData(prev => ({ ...prev, scheduled_time: e.target.value }))}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Notes */}
                        <div className="settings-section">
                            <h3>📝 Notes (Optional)</h3>
                            <textarea
                                className="input-field"
                                placeholder="Special instructions for the drone operator..."
                                rows={3}
                                value={formData.notes}
                                onChange={e => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                                style={{ resize: 'vertical' }}
                            ></textarea>
                        </div>
                    </div>
                )}

                {/* Footer */}
                {!simulating && (
                    <div className="modal-footer">
                        <button className="btn btn-secondary" onClick={onClose}>Cancel</button>
                        <button
                            className="btn btn-primary"
                            onClick={handleDispatch}
                            disabled={dispatching}
                        >
                            {dispatching ? 'Dispatching...' : sandboxMode ? '▶ Simulate Dispatch' : '🚁 Dispatch Drone'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default DroneDispatchModal;
