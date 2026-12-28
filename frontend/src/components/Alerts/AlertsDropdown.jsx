import React, { useState, useEffect, useRef } from 'react';
import { Bell, X, CheckCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';

const AlertsDropdown = () => {
    const { hasRole } = useAuth();
    const canManageAlerts = hasRole(['admin', 'analyst']);
    const [isOpen, setIsOpen] = useState(false);
    const [alerts, setAlerts] = useState([]);
    const [unreadCount, setUnreadCount] = useState(null);
    const [countError, setCountError] = useState(false);
    const dropdownRef = useRef(null);

    useEffect(() => {
        fetchAlerts();
        fetchUnreadCount();
        const interval = setInterval(fetchUnreadCount, 45000);
        return () => clearInterval(interval);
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
            setCountError(false);
        } catch (error) {
            console.error('Failed to fetch unread count:', error);
            setCountError(true);
        }
    };

    const handleToggle = () => {
        if (!isOpen) fetchAlerts();
        setIsOpen(prev => !prev);
    };

    const handleMarkAllRead = async () => {
        try {
            await api.patch('/alerts/mark-all-read');
            setUnreadCount(0);
            setAlerts(prev => prev.map(a => ({ ...a, is_read: true })));
        } catch (error) {
            console.error('Failed to mark all read:', error);
        }
    };

    const handleDismiss = async (alertId) => {
        try {
            await api.patch(`/alerts/${alertId}/dismiss`);
            const target = alerts.find(a => a.id === alertId);
            setAlerts(prev => prev.filter(a => a.id !== alertId));
            if (target && !target.is_read && unreadCount > 0) {
                setUnreadCount(prev => prev - 1);
            }
        } catch (error) {
            console.error('Failed to dismiss alert:', error);
        }
    };

    const getLedClass = (severity) => {
        if (severity === 'critical' || severity === 'high') return 'red';
        if (severity === 'medium') return 'amber';
        return 'green';
    };

    const formatTime = (dateStr) => {
        const date = new Date(dateStr);
        const diff = Date.now() - date.getTime();
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const days = Math.floor(hours / 24);
        if (days > 0) return `${days}D AGO`;
        if (hours > 0) return `${hours}H AGO`;
        return 'NOW';
    };

    const hasAlerts = unreadCount !== null && unreadCount > 0;
    const pillLedClass = unreadCount === null ? '' : hasAlerts ? 'red pulse' : 'green';
    const pillLabel = unreadCount === null
        ? (countError ? 'ALERTS —' : 'SYNCING...')
        : hasAlerts
        ? `${unreadCount} ALERTS`
        : 'NOMINAL';

    return (
        <div className="alerts-dropdown" ref={dropdownRef}>
            <button
                type="button"
                className={`alert-pill-btn ${hasAlerts ? 'has-alerts' : ''}`}
                onClick={handleToggle}
                aria-label="Open alerts"
            >
                <span
                    className={`led ${pillLedClass}`}
                    style={unreadCount === null ? { background: 'var(--text-muted)' } : undefined}
                />
                <Bell size={13} />
                <span>{pillLabel}</span>
            </button>

            {isOpen && (
                <div className="alerts-panel">
                    <div className="alerts-header">
                        <span className="micro-label" style={{ color: 'var(--text-primary)' }}>
                            {unreadCount !== null
                                ? `Signal Log · ${unreadCount} Unread / ${alerts.length} Shown`
                                : `Signal Log (${alerts.length})`}
                        </span>
                        {canManageAlerts && unreadCount > 0 && (
                            <button className="btn btn-sm btn-secondary" onClick={handleMarkAllRead}>
                                <CheckCheck size={13} />
                                Ack All
                            </button>
                        )}
                    </div>

                    <div className="alerts-list">
                        {alerts.length === 0 ? (
                            <div className="empty-log">
                                <span className="micro-label">No Active Alerts</span>
                            </div>
                        ) : (
                            alerts.map(alert => (
                                <div key={alert.id} className={`alert-item ${!alert.is_read ? 'unread' : ''}`}>
                                    <span className={`led ${getLedClass(alert.severity)}`} style={{ marginTop: 5 }} />
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div className="alert-title">{alert.title}</div>
                                        <div className="alert-message">{alert.message}</div>
                                        <div className="alert-time">{formatTime(alert.created_at)} · {(alert.severity || 'info').toUpperCase()}</div>
                                    </div>
                                    {canManageAlerts && (
                                        <button
                                            className="btn btn-ghost btn-icon btn-sm"
                                            onClick={() => handleDismiss(alert.id)}
                                            title="Dismiss alert"
                                        >
                                            <X size={13} />
                                        </button>
                                    )}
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
