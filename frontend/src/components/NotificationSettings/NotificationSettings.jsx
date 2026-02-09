import React, { useState, useEffect } from 'react';
import api from '../../api/axios';

const NotificationSettings = ({ isOpen, onClose }) => {
    const [preferences, setPreferences] = useState({
        email_enabled: true,
        sms_enabled: false,
        email_address: '',
        phone_number: '',
        notify_violations: true,
        notify_boundary_changes: true,
        notify_drone_surveys: true,
        notify_compliance_updates: false,
        min_priority: 'medium'
    });
    const [notificationLog, setNotificationLog] = useState([]);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState(false);
    const [activeTab, setActiveTab] = useState('settings');
    const [message, setMessage] = useState(null);

    useEffect(() => {
        if (isOpen) {
            fetchPreferences();
            fetchNotificationLog();
        }
    }, [isOpen]);

    const fetchPreferences = async () => {
        try {
            setLoading(true);
            const response = await api.get('/notifications/preferences');
            setPreferences(response.data);
        } catch (error) {
            console.error('Failed to fetch preferences:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchNotificationLog = async () => {
        try {
            const response = await api.get('/notifications/log');
            setNotificationLog(response.data);
        } catch (error) {
            console.error('Failed to fetch log:', error);
        }
    };

    const handleSave = async () => {
        try {
            setSaving(true);
            await api.post('/notifications/preferences', preferences);
            setMessage({ type: 'success', text: 'Preferences saved successfully!' });
            setTimeout(() => setMessage(null), 3000);
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to save preferences' });
        } finally {
            setSaving(false);
        }
    };

    const handleTestNotification = async () => {
        try {
            setTesting(true);
            const response = await api.post('/notifications/test');
            if (response.data.status === 'success') {
                setMessage({ type: 'success', text: 'Test notification sent! Check your email/phone.' });
            } else {
                setMessage({ type: 'warning', text: response.data.message });
            }
            fetchNotificationLog();
            setTimeout(() => setMessage(null), 5000);
        } catch (error) {
            setMessage({ type: 'error', text: 'Failed to send test notification' });
        } finally {
            setTesting(false);
        }
    };

    const handleChange = (field, value) => {
        setPreferences(prev => ({ ...prev, [field]: value }));
    };

    if (!isOpen) return null;

    return (
        <div className="notification-modal-overlay" onClick={onClose}>
            <div className="notification-modal" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                    <h2>📧 Notification Settings</h2>
                    <button className="modal-close" onClick={onClose}>✕</button>
                </div>

                {message && (
                    <div className={`notification-message ${message.type}`}>
                        {message.type === 'success' && '✓ '}
                        {message.type === 'error' && '✕ '}
                        {message.type === 'warning' && '⚠ '}
                        {message.text}
                    </div>
                )}

                <div className="modal-tabs">
                    <button
                        className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
                        onClick={() => setActiveTab('settings')}
                    >
                        ⚙️ Settings
                    </button>
                    <button
                        className={`tab-btn ${activeTab === 'log' ? 'active' : ''}`}
                        onClick={() => setActiveTab('log')}
                    >
                        📋 History ({notificationLog.length})
                    </button>
                </div>

                <div className="modal-content">
                    {activeTab === 'settings' && (
                        <div className="settings-content">
                            {/* Email Settings */}
                            <div className="settings-section">
                                <h3>📧 Email Notifications</h3>
                                <div className="setting-row">
                                    <label className="toggle-label">
                                        <input
                                            type="checkbox"
                                            checked={preferences.email_enabled}
                                            onChange={(e) => handleChange('email_enabled', e.target.checked)}
                                        />
                                        <span className="toggle-slider"></span>
                                        Enable Email Notifications
                                    </label>
                                </div>
                                {preferences.email_enabled && (
                                    <div className="setting-row">
                                        <label>Email Address</label>
                                        <input
                                            type="email"
                                            className="input-field"
                                            value={preferences.email_address || ''}
                                            onChange={(e) => handleChange('email_address', e.target.value)}
                                            placeholder="your@email.com"
                                        />
                                    </div>
                                )}
                            </div>

                            {/* SMS Settings */}
                            <div className="settings-section">
                                <h3>📱 SMS Notifications</h3>
                                <div className="setting-row">
                                    <label className="toggle-label">
                                        <input
                                            type="checkbox"
                                            checked={preferences.sms_enabled}
                                            onChange={(e) => handleChange('sms_enabled', e.target.checked)}
                                        />
                                        <span className="toggle-slider"></span>
                                        Enable SMS Notifications
                                    </label>
                                </div>
                                {preferences.sms_enabled && (
                                    <div className="setting-row">
                                        <label>Phone Number</label>
                                        <input
                                            type="tel"
                                            className="input-field"
                                            value={preferences.phone_number || ''}
                                            onChange={(e) => handleChange('phone_number', e.target.value)}
                                            placeholder="+91 9876543210"
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Alert Types */}
                            <div className="settings-section">
                                <h3>🔔 Alert Types</h3>
                                <div className="setting-row">
                                    <label className="toggle-label">
                                        <input
                                            type="checkbox"
                                            checked={preferences.notify_violations}
                                            onChange={(e) => handleChange('notify_violations', e.target.checked)}
                                        />
                                        <span className="toggle-slider"></span>
                                        🚨 New Violations
                                    </label>
                                </div>
                                <div className="setting-row">
                                    <label className="toggle-label">
                                        <input
                                            type="checkbox"
                                            checked={preferences.notify_boundary_changes}
                                            onChange={(e) => handleChange('notify_boundary_changes', e.target.checked)}
                                        />
                                        <span className="toggle-slider"></span>
                                        📐 Boundary Changes
                                    </label>
                                </div>
                                <div className="setting-row">
                                    <label className="toggle-label">
                                        <input
                                            type="checkbox"
                                            checked={preferences.notify_drone_surveys}
                                            onChange={(e) => handleChange('notify_drone_surveys', e.target.checked)}
                                        />
                                        <span className="toggle-slider"></span>
                                        🚁 Drone Survey Results
                                    </label>
                                </div>
                                <div className="setting-row">
                                    <label className="toggle-label">
                                        <input
                                            type="checkbox"
                                            checked={preferences.notify_compliance_updates}
                                            onChange={(e) => handleChange('notify_compliance_updates', e.target.checked)}
                                        />
                                        <span className="toggle-slider"></span>
                                        ✓ Compliance Updates
                                    </label>
                                </div>
                            </div>

                            {/* Priority */}
                            <div className="settings-section">
                                <h3>⚡ Minimum Priority</h3>
                                <select
                                    className="input-field"
                                    value={preferences.min_priority}
                                    onChange={(e) => handleChange('min_priority', e.target.value)}
                                >
                                    <option value="low">Low - All alerts</option>
                                    <option value="medium">Medium - Important only</option>
                                    <option value="high">High - Urgent only</option>
                                    <option value="critical">Critical - Emergencies only</option>
                                </select>
                            </div>
                        </div>
                    )}

                    {activeTab === 'log' && (
                        <div className="log-content">
                            {notificationLog.length === 0 ? (
                                <div className="empty-log">
                                    <span className="empty-icon">📭</span>
                                    <p>No notifications sent yet</p>
                                </div>
                            ) : (
                                <div className="log-list">
                                    {notificationLog.map((log, index) => (
                                        <div key={index} className={`log-item ${log.type}`}>
                                            <div className="log-icon">
                                                {log.type === 'email' ? '📧' : '📱'}
                                            </div>
                                            <div className="log-details">
                                                <div className="log-subject">{log.subject}</div>
                                                <div className="log-recipient">{log.recipient}</div>
                                                <div className="log-time">
                                                    {new Date(log.created_at).toLocaleString()}
                                                </div>
                                            </div>
                                            <div className={`log-status ${log.status}`}>
                                                {log.status === 'sent' ? '✓ Sent' : '✕ Failed'}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                <div className="modal-footer">
                    <button
                        className="btn btn-secondary"
                        onClick={handleTestNotification}
                        disabled={testing || (!preferences.email_enabled && !preferences.sms_enabled)}
                    >
                        {testing ? 'Sending...' : '🔔 Send Test'}
                    </button>
                    <button
                        className="btn btn-primary"
                        onClick={handleSave}
                        disabled={saving}
                    >
                        {saving ? 'Saving...' : '💾 Save Settings'}
                    </button>
                </div>
            </div>
        </div>
    );
};

export default NotificationSettings;
