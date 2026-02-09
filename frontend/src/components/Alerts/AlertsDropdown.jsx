import React, { useState, useEffect, useRef } from 'react';
import api from '../../api/axios';

const AlertsDropdown = () => {
    const [isOpen, setIsOpen] = useState(false);
    const [alerts, setAlerts] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const dropdownRef = useRef(null);

    useEffect(() => {
        fetchAlerts();
        fetchUnreadCount();
    }, []);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const fetchAlerts = async () => {
        try {
            const response = await api.get('/alerts?limit=20');
            setAlerts(response.data);
        } catch (error) {
            console.error('Failed to fetch alerts:', error);
        }
    };

    const fetchUnreadCount = async () => {
        try {
            const response = await api.get('/alerts/unread-count');
            setUnreadCount(response.data.unread_count);
        } catch (error) {
            console.error('Failed to fetch unread count:', error);
        }
    };

    const handleMarkAllRead = async () => {
        try {
            await api.patch('/alerts/mark-all-read');
            setUnreadCount(0);
            setAlerts(alerts.map(a => ({ ...a, is_read: true })));
        } catch (error) {
            console.error('Failed to mark all read:', error);
        }
    };

    const handleDismiss = async (alertId) => {
        try {
            await api.patch(`/alerts/${alertId}/dismiss`);
            setAlerts(alerts.filter(a => a.id !== alertId));
            if (unreadCount > 0) setUnreadCount(prev => prev - 1);
        } catch (error) {
            console.error('Failed to dismiss alert:', error);
        }
    };

    const getSeverityIcon = (severity) => {
        const icons = {
            critical: '🚨',
            high: '⚠️',
            medium: 'ℹ️',
            low: '📝'
        };
        return icons[severity] || 'ℹ️';
    };

    const formatTime = (dateStr) => {
        const date = new Date(dateStr);
        const now = new Date();
        const diff = now - date;
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const days = Math.floor(hours / 24);

        if (days > 0) return `${days}d ago`;
        if (hours > 0) return `${hours}h ago`;
        return 'Just now';
    };

    return (
        <div className="alerts-dropdown" ref={dropdownRef}>
            <button
                className="alerts-trigger"
                onClick={() => setIsOpen(!isOpen)}
            >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                {unreadCount > 0 && (
                    <span className="alerts-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>
                )}
            </button>

            {isOpen && (
                <div className="alerts-panel animate-fade-in">
                    <div className="alerts-header">
                        <h4 style={{ fontSize: '0.9375rem' }}>Notifications</h4>
                        {unreadCount > 0 && (
                            <button
                                className="btn btn-sm btn-secondary"
                                onClick={handleMarkAllRead}
                            >
                                Mark all read
                            </button>
                        )}
                    </div>

                    <div className="alerts-list">
                        {alerts.length === 0 ? (
                            <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                                No notifications
                            </div>
                        ) : (
                            alerts.map(alert => (
                                <div
                                    key={alert.id}
                                    className={`alert-item ${!alert.is_read ? 'unread' : ''}`}
                                >
                                    <div className={`alert-icon ${alert.severity}`}>
                                        {getSeverityIcon(alert.severity)}
                                    </div>
                                    <div className="alert-content">
                                        <div className="alert-title">{alert.title}</div>
                                        <div className="alert-message">{alert.message}</div>
                                        <div className="alert-time">{formatTime(alert.created_at)}</div>
                                    </div>
                                    <button
                                        className="btn btn-icon btn-secondary btn-sm"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            handleDismiss(alert.id);
                                        }}
                                        title="Dismiss"
                                    >
                                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                            <line x1="18" y1="6" x2="6" y2="18" />
                                            <line x1="6" y1="6" x2="18" y2="18" />
                                        </svg>
                                    </button>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default AlertsDropdown;
