import React, { useState, useEffect } from 'react';
import api from '../../api/axios';

const AlertsBanner = () => {
    const [alerts, setAlerts] = useState([]);
    const [isPaused, setIsPaused] = useState(false);

    useEffect(() => {
        fetchAlerts();
        // Refresh alerts every 30 seconds
        const interval = setInterval(fetchAlerts, 30000);
        return () => clearInterval(interval);
    }, []);

    const fetchAlerts = async () => {
        try {
            const response = await api.get('/alerts');
            // Get unread alerts with highest priority
            const recentAlerts = response.data
                .filter(a => !a.is_read)
                .sort((a, b) => {
                    const priority = { critical: 0, high: 1, medium: 2, low: 3 };
                    return priority[a.priority] - priority[b.priority];
                })
                .slice(0, 10);
            setAlerts(recentAlerts);
        } catch (error) {
            console.error('Failed to fetch alerts:', error);
        }
    };

    if (alerts.length === 0) {
        return null;
    }

    const getAlertIcon = (type) => {
        switch (type) {
            case 'violation':
                return '🚨';
            case 'drone_survey':
                return '🚁';
            case 'boundary_change':
                return '📐';
            case 'compliance_update':
                return '📋';
            default:
                return '⚠️';
        }
    };

    const getPriorityClass = (priority) => {
        switch (priority) {
            case 'critical':
                return 'priority-critical';
            case 'high':
                return 'priority-high';
            case 'medium':
                return 'priority-medium';
            default:
                return 'priority-low';
        }
    };

    return (
        <div
            className="alerts-banner"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
        >
            <div className="alerts-banner-label">
                <span className="pulse-dot"></span>
                LIVE ALERTS
            </div>
            <div className="alerts-ticker-wrapper">
                <div
                    className={`alerts-ticker ${isPaused ? 'paused' : ''}`}
                    style={{ '--alert-count': alerts.length }}
                >
                    {[...alerts, ...alerts].map((alert, index) => (
                        <div
                            key={`${alert.id}-${index}`}
                            className={`ticker-item ${getPriorityClass(alert.priority)}`}
                        >
                            <span className="ticker-icon">{getAlertIcon(alert.alert_type)}</span>
                            <span className="ticker-message">{alert.message}</span>
                            <span className="ticker-time">
                                {new Date(alert.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </span>
                        </div>
                    ))}
                </div>
            </div>
            <div className="alerts-banner-count">
                {alerts.length} active
            </div>
        </div>
    );
};

export default AlertsBanner;
