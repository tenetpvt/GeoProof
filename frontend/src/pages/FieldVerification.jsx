import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import Sidebar from '../components/Sidebar/Sidebar';
import AlertsBanner from '../components/AlertsBanner/AlertsBanner';
import VerificationPanel from '../components/DroneDispatch/VerificationPanel';
import api from '../api/axios';

const FieldVerification = () => {
    const { user } = useAuth();
    const [queue, setQueue] = useState([]);
    const [stats, setStats] = useState({ total: 0, scheduled: 0, in_progress: 0, completed: 0, pending: 0 });
    const [loading, setLoading] = useState(true);
    const [filterStatus, setFilterStatus] = useState('');
    const [filterPriority, setFilterPriority] = useState('');
    const [selectedDispatch, setSelectedDispatch] = useState(null);
    const [showVerification, setShowVerification] = useState(false);

    const fetchQueue = useCallback(async () => {
        try {
            const params = {};
            if (filterStatus) params.status = filterStatus;
            if (filterPriority) params.priority = filterPriority;

            const [queueRes, statsRes] = await Promise.all([
                api.get('/drone/queue', { params }),
                api.get('/drone/queue/stats')
            ]);
            setQueue(queueRes.data);
            setStats(statsRes.data);
        } catch (err) {
            console.error('Failed to fetch queue:', err);
        } finally {
            setLoading(false);
        }
    }, [filterStatus, filterPriority]);

    useEffect(() => {
        fetchQueue();
    }, [fetchQueue]);

    const handleRowClick = async (dispatch) => {
        try {
            const res = await api.get(`/drone/${dispatch.id}`);
            setSelectedDispatch(res.data);
            setShowVerification(true);
        } catch {
            setSelectedDispatch(dispatch);
            setShowVerification(true);
        }
    };

    const getPriorityColor = (priority) => {
        const colors = { critical: '#ef4444', high: '#f59e0b', medium: '#3b82f6', low: '#10b981' };
        return colors[priority] || '#6b7280';
    };

    const getStatusIcon = (status) => {
        const icons = { scheduled: '📅', in_progress: '🚁', completed: '✅', cancelled: '❌' };
        return icons[status] || '❓';
    };

    const canEdit = user?.role === 'admin' || user?.role === 'analyst';

    return (
        <div className="app-layout">
            <Sidebar user={user} />
            <main className="main-content">
                <AlertsBanner />

                <div className="verification-page">
                    {/* Page Header */}
                    <div className="page-header">
                        <div>
                            <h1 className="page-title">🚁 Field Verification Queue</h1>
                            <p className="page-subtitle">Drone dispatch management and field verification workflow</p>
                        </div>
                    </div>

                    {/* Stats Cards */}
                    <div className="verification-stats">
                        <div className="vstat-card">
                            <div className="vstat-number" style={{ color: '#f59e0b' }}>{stats.pending}</div>
                            <div className="vstat-label">Pending</div>
                            <div className="vstat-icon">⏳</div>
                        </div>
                        <div className="vstat-card">
                            <div className="vstat-number" style={{ color: '#3b82f6' }}>{stats.scheduled}</div>
                            <div className="vstat-label">Scheduled</div>
                            <div className="vstat-icon">📅</div>
                        </div>
                        <div className="vstat-card">
                            <div className="vstat-number" style={{ color: '#8b5cf6' }}>{stats.in_progress}</div>
                            <div className="vstat-label">In Progress</div>
                            <div className="vstat-icon">🚁</div>
                        </div>
                        <div className="vstat-card">
                            <div className="vstat-number" style={{ color: '#10b981' }}>{stats.completed}</div>
                            <div className="vstat-label">Completed</div>
                            <div className="vstat-icon">✅</div>
                        </div>
                    </div>

                    {/* Filters */}
                    <div className="verification-filters">
                        <div className="filter-group">
                            <label>Status</label>
                            <select
                                className="input-field"
                                value={filterStatus}
                                onChange={e => setFilterStatus(e.target.value)}
                            >
                                <option value="">All Statuses</option>
                                <option value="scheduled">Scheduled</option>
                                <option value="in_progress">In Progress</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                            </select>
                        </div>
                        <div className="filter-group">
                            <label>Priority</label>
                            <select
                                className="input-field"
                                value={filterPriority}
                                onChange={e => setFilterPriority(e.target.value)}
                            >
                                <option value="">All Priorities</option>
                                <option value="critical">Critical</option>
                                <option value="high">High</option>
                                <option value="medium">Medium</option>
                                <option value="low">Low</option>
                            </select>
                        </div>
                        <button className="btn btn-secondary" onClick={fetchQueue}>
                            🔄 Refresh
                        </button>
                    </div>

                    {/* Queue Table */}
                    <div className="verification-table-container">
                        {loading ? (
                            <div className="loader" style={{ padding: '60px 0' }}>
                                <div className="spinner"></div>
                            </div>
                        ) : queue.length === 0 ? (
                            <div className="empty-queue">
                                <div className="empty-queue-icon">🚁</div>
                                <h3>No dispatches found</h3>
                                <p>Schedule drone surveys from plot details to see them here</p>
                            </div>
                        ) : (
                            <table className="verification-table">
                                <thead>
                                    <tr>
                                        <th>Plot</th>
                                        <th>Industry</th>
                                        <th>Area</th>
                                        <th>Priority</th>
                                        <th>Survey</th>
                                        <th>Scheduled</th>
                                        <th>Status</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {queue.map(dispatch => (
                                        <tr
                                            key={dispatch.id}
                                            className={`queue-row priority-row-${dispatch.priority}`}
                                            onClick={() => handleRowClick(dispatch)}
                                        >
                                            <td>
                                                <span className="plot-code">{dispatch.plot_code}</span>
                                            </td>
                                            <td>{dispatch.plot_name}</td>
                                            <td>{dispatch.industrial_area}</td>
                                            <td>
                                                <span
                                                    className="priority-badge"
                                                    style={{
                                                        background: getPriorityColor(dispatch.priority) + '20',
                                                        color: getPriorityColor(dispatch.priority),
                                                        borderColor: getPriorityColor(dispatch.priority)
                                                    }}
                                                >
                                                    {dispatch.priority}
                                                </span>
                                            </td>
                                            <td>{dispatch.survey_type}</td>
                                            <td>{new Date(dispatch.scheduled_date).toLocaleDateString()}</td>
                                            <td>
                                                <span className={`status-badge status-${dispatch.status}`}>
                                                    {getStatusIcon(dispatch.status)} {dispatch.status.replace('_', ' ')}
                                                </span>
                                            </td>
                                            <td>
                                                {canEdit && dispatch.status !== 'completed' && dispatch.status !== 'cancelled' && (
                                                    <button
                                                        className="btn btn-sm btn-primary"
                                                        onClick={e => { e.stopPropagation(); handleRowClick(dispatch); }}
                                                    >
                                                        {dispatch.status === 'scheduled' ? 'Start' : 'Verify'}
                                                    </button>
                                                )}
                                                {dispatch.status === 'completed' && (
                                                    <span className="completed-badge">✅ Done</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        )}
                    </div>
                </div>

                {/* Verification Panel */}
                {showVerification && selectedDispatch && (
                    <VerificationPanel
                        dispatch={selectedDispatch}
                        isOpen={showVerification}
                        onClose={() => { setShowVerification(false); setSelectedDispatch(null); }}
                        onVerified={() => { fetchQueue(); }}
                    />
                )}
            </main>
        </div>
    );
};

export default FieldVerification;
