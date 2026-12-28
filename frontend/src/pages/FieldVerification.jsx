import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Sidebar from '../components/Sidebar/Sidebar';
import AlertsDropdown from '../components/Alerts/AlertsDropdown';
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
                api.get('/drone/queue/stats'),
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
        } catch {
            setSelectedDispatch(dispatch);
        }
        setShowVerification(true);
    };

    const badgeForPriority = (p) => (p === 'critical' ? 'badge-danger' : p === 'high' ? 'badge-warning' : p === 'medium' ? 'badge-info' : 'badge-success');
    const badgeForStatus = (s) => (s === 'completed' ? 'badge-success' : s === 'in_progress' ? 'badge-accent' : s === 'scheduled' ? 'badge-info' : 'badge');

    return (
        <div className="app-layout">
            <Sidebar user={user} />
            <div className="main-content">
                <header className="header">
                    <div className="header-left">
                        <span className="hardware-screw" />
                        <h1 className="header-title">CH_04 // UAV Operations</h1>
                    </div>
                    <div className="header-right">
                        <AlertsDropdown />
                    </div>
                </header>

                <div className="page-scroll">
                    <div className="stat-grid-4">
                        <div className="stat-bed">
                            <div className="stat-bed-label"><span className="led amber" /> Pending</div>
                            <div className="stat-bed-value">{stats.pending}</div>
                        </div>
                        <div className="stat-bed">
                            <div className="stat-bed-label"><span className="led blue" /> Scheduled</div>
                            <div className="stat-bed-value">{stats.scheduled}</div>
                        </div>
                        <div className="stat-bed">
                            <div className="stat-bed-label"><span className="led accent pulse" /> In Progress</div>
                            <div className="stat-bed-value">{stats.in_progress}</div>
                        </div>
                        <div className="stat-bed">
                            <div className="stat-bed-label"><span className="led green" /> Completed</div>
                            <div className="stat-bed-value">{stats.completed}</div>
                        </div>
                    </div>

                    <div className="verification-filters">
                        <div className="filter-group">
                            <label>Status</label>
                            <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)}>
                                <option value="">All Statuses</option>
                                <option value="scheduled">Scheduled</option>
                                <option value="in_progress">In Progress</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                            </select>
                        </div>
                        <div className="filter-group">
                            <label>Priority</label>
                            <select value={filterPriority} onChange={e => setFilterPriority(e.target.value)}>
                                <option value="">All Priorities</option>
                                <option value="critical">Critical</option>
                                <option value="high">High</option>
                                <option value="medium">Medium</option>
                                <option value="low">Low</option>
                            </select>
                        </div>
                        <button className="btn btn-secondary" onClick={fetchQueue}>
                            <RefreshCw size={13} />
                            Refresh
                        </button>
                    </div>

                    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                        {loading ? (
                            <div className="loader"><div className="spinner" /><span>Loading UAV queue...</span></div>
                        ) : queue.length === 0 ? (
                            <div className="empty-queue">
                                <Send size={22} />
                                <div className="micro-label">No Active UAV Operations</div>
                                <span style={{ fontSize: 12 }}>Dispatch surveys from the Dashboard or Audit Targets.</span>
                            </div>
                        ) : (
                            <div className="table-container">
                                <table className="insp-table">
                                    <thead>
                                        <tr>
                                            <th>Parcel</th>
                                            <th>Industrial Area</th>
                                            <th>Survey</th>
                                            <th>Priority</th>
                                            <th>Scheduled</th>
                                            <th>Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {queue.map(d => (
                                            <tr key={d.id} onClick={() => handleRowClick(d)}>
                                                <td>
                                                    <div className="plot-code">{d.plot_code}</div>
                                                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{d.plot_name}</div>
                                                </td>
                                                <td>{d.industrial_area}</td>
                                                <td className="mono" style={{ fontSize: 11 }}>{d.survey_type?.replace(/_/g, ' ').toUpperCase()}</td>
                                                <td><span className={`badge ${badgeForPriority(d.priority)}`}>{d.priority}</span></td>
                                                <td className="mono" style={{ fontSize: 11 }}>{new Date(d.scheduled_date).toLocaleDateString('en-IN')}</td>
                                                <td><span className={`badge ${badgeForStatus(d.status)}`}>{d.status?.replace('_', ' ')}</span></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <VerificationPanel
                dispatch={selectedDispatch}
                isOpen={showVerification}
                onClose={() => setShowVerification(false)}
                onVerified={() => fetchQueue()}
            />
        </div>
    );
};

export default FieldVerification;
