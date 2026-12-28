import React, { useState, useEffect, useMemo } from 'react';
import { List, Calendar, RefreshCw, AlertTriangle, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import Sidebar from '../components/Sidebar/Sidebar';
import AlertsDropdown from '../components/Alerts/AlertsDropdown';
import api from '../api/axios';
import DroneDispatchModal from '../components/DroneDispatch/DroneDispatchModal';

const InspectionScheduler = () => {
    const { hasRole } = useAuth();
    const canEdit = hasRole(['admin', 'analyst']);
    const [schedule, setSchedule] = useState([]);
    const [summary, setSummary] = useState({});
    const [loading, setLoading] = useState(true);
    const [filterArea, setFilterArea] = useState('');
    const [filterUrgency, setFilterUrgency] = useState('');
    const [viewMode, setViewMode] = useState('list');
    const [selectedPlot, setSelectedPlot] = useState(null);
    const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);

    const fetchSchedule = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (filterArea) params.append('area', filterArea);
            if (filterUrgency) params.append('urgency', filterUrgency);
            const res = await api.get(`/inspections/schedule?${params}`);
            setSchedule(res.data.schedule);
            setSummary(res.data.summary);
        } catch (err) {
            console.error('Failed to fetch schedule:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSchedule();
    }, [filterArea, filterUrgency]);

    const areas = useMemo(() => Array.from(new Set(schedule.map(s => s.industrial_area))).sort(), [schedule]);

    const calendarGrouped = useMemo(() => {
        const groups = {};
        schedule.forEach(item => {
            if (!groups[item.suggested_date]) groups[item.suggested_date] = [];
            groups[item.suggested_date].push(item);
        });
        return Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
    }, [schedule]);

    const urgencyMeta = {
        critical: { badge: 'badge-danger', led: 'red', color: 'var(--led-red)' },
        high: { badge: 'badge-warning', led: 'amber', color: 'var(--led-amber)' },
        medium: { badge: 'badge-info', led: 'blue', color: 'var(--led-blue)' },
        low: { badge: 'badge-success', led: 'green', color: 'var(--led-green)' },
    };

    const handleDispatch = (item) => {
        setSelectedPlot({ ...item, id: item.plot_db_id });
        setIsDispatchModalOpen(true);
    };

    return (
        <div className="app-layout">
            <Sidebar />
            <div className="main-content">
                <header className="header">
                    <div className="header-left">
                        <span className="hardware-screw" />
                        <h1 className="header-title">CH_05 // Audit Targets</h1>
                    </div>
                    <div className="header-right">
                        <div className="insp-view-toggle">
                            <button className={`toggle-btn ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')}>
                                <List size={13} /> LIST
                            </button>
                            <button className={`toggle-btn ${viewMode === 'calendar' ? 'active' : ''}`} onClick={() => setViewMode('calendar')}>
                                <Calendar size={13} /> CAL
                            </button>
                        </div>
                        <AlertsDropdown />
                    </div>
                </header>

                <div className="page-scroll">
                    {(summary.critical > 0 || summary.high > 0) && (
                        <div className="insp-alert-banner">
                            <AlertTriangle size={18} />
                            <div className="insp-alert-text">
                                <strong>{(summary.critical || 0) + (summary.high || 0)} parcels require priority inspection</strong>
                                <span>{summary.critical || 0} critical · {summary.high || 0} high priority (includes CSPDCL power-drop anomalies)</span>
                            </div>
                            <button className="btn btn-danger btn-sm" onClick={() => { setFilterUrgency('critical'); setViewMode('list'); }}>
                                Filter Critical
                            </button>
                        </div>
                    )}

                    <div className="stat-grid-4">
                        <div className="stat-bed">
                            <div className="stat-bed-label"><span className="led accent" /> Total Targets</div>
                            <div className="stat-bed-value">{(summary.total || 0).toLocaleString()}</div>
                        </div>
                        <div className="stat-bed">
                            <div className="stat-bed-label"><span className="led red" /> Critical</div>
                            <div className="stat-bed-value" style={{ color: 'var(--led-red)' }}>{(summary.critical || 0).toLocaleString()}</div>
                        </div>
                        <div className="stat-bed">
                            <div className="stat-bed-label"><span className="led amber" /> High Priority</div>
                            <div className="stat-bed-value" style={{ color: 'var(--led-amber)' }}>{(summary.high || 0).toLocaleString()}</div>
                        </div>
                        <div className="stat-bed">
                            <div className="stat-bed-label"><span className="led green" /> Low / Routine</div>
                            <div className="stat-bed-value" style={{ color: 'var(--led-green)' }}>{(summary.low || 0).toLocaleString()}</div>
                        </div>
                    </div>

                    <div className="insp-filters">
                        <div className="filter-group">
                            <label>Industrial Area</label>
                            <select value={filterArea} onChange={e => setFilterArea(e.target.value)}>
                                <option value="">All Areas</option>
                                {areas.map(a => <option key={a} value={a}>{a}</option>)}
                            </select>
                        </div>
                        <div className="filter-group">
                            <label>Urgency</label>
                            <select value={filterUrgency} onChange={e => setFilterUrgency(e.target.value)}>
                                <option value="">All Levels</option>
                                <option value="critical">Critical</option>
                                <option value="high">High</option>
                                <option value="medium">Medium</option>
                                <option value="low">Low</option>
                            </select>
                        </div>
                        <button className="btn btn-secondary" onClick={fetchSchedule}>
                            <RefreshCw size={13} /> Refresh
                        </button>
                    </div>

                    {loading ? (
                        <div className="loader"><div className="spinner" /><span>Computing priorities...</span></div>
                    ) : viewMode === 'list' ? (
                        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                            <div className="table-container">
                                <table className="insp-table">
                                    <thead>
                                        <tr>
                                            <th>#</th>
                                            <th>Plot ID</th>
                                            <th>Industrial Area</th>
                                            <th>Score</th>
                                            <th>Urgency</th>
                                            <th>Suggested</th>
                                            <th>Signals</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {schedule.map((item, idx) => {
                                            const meta = urgencyMeta[item.urgency] || urgencyMeta.low;
                                            return (
                                                <tr key={item.plot_id}>
                                                    <td className="mono" style={{ color: 'var(--text-muted)' }}>{idx + 1}</td>
                                                    <td>
                                                        <div className="plot-code">{item.plot_id}</div>
                                                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{item.industry_name}</div>
                                                    </td>
                                                    <td>{item.industrial_area}</td>
                                                    <td>
                                                        <div className="priority-bar-container">
                                                            <div className="priority-bar" style={{ width: `${item.priority_score * 0.6}px`, background: meta.color }} />
                                                            <span className="priority-number">{item.priority_score}</span>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span className={`badge ${meta.badge}`}>
                                                            <span className={`led ${meta.led}`} />
                                                            {item.urgency}
                                                        </span>
                                                    </td>
                                                    <td className="mono" style={{ fontSize: 11, whiteSpace: 'nowrap' }}>{item.suggested_date}</td>
                                                    <td>
                                                        <div className="reason-tags">
                                                            {item.reasons.slice(0, 2).map((r, j) => {
                                                                const [text, tip] = r.split('|');
                                                                return (
                                                                    <span key={j} className={`reason-tag ${text.includes('⚡') || text.toLowerCase().includes('power') ? 'electricity' : ''}`} title={tip || text}>
                                                                        {text}
                                                                    </span>
                                                                );
                                                            })}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <button className="btn btn-primary btn-sm" onClick={() => handleDispatch(item)}>
                                                            <Send size={11} /> UAV
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    ) : (
                        <div className="insp-calendar">
                            {calendarGrouped.map(([date, items]) => {
                                const d = new Date(`${date}T00:00:00`);
                                return (
                                    <div key={date} className="cal-day-group">
                                        <div className="cal-day-header">
                                            <div className="cal-day-badge">
                                                <span className="cal-day-name">{d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()}</span>
                                                <span className="cal-day-num">{d.getDate()}</span>
                                                <span className="cal-month">{d.toLocaleDateString('en-US', { month: 'short' })}</span>
                                            </div>
                                            <span className="micro-label">{items.length} Target{items.length !== 1 ? 's' : ''}</span>
                                        </div>
                                        <div className="cal-items">
                                            {items.map(item => {
                                                const meta = urgencyMeta[item.urgency] || urgencyMeta.low;
                                                return (
                                                    <div key={item.plot_id} className="cal-item" style={{ borderLeftColor: meta.color }}>
                                                        <div className="cal-item-top">
                                                            <span className="plot-code">{item.plot_id}</span>
                                                            <span className={`badge ${meta.badge}`}>{item.priority_score}</span>
                                                        </div>
                                                        <div className="cal-item-industry">{item.industry_name}</div>
                                                        <div className="cal-item-meta">
                                                            {item.industry_name?.toLowerCase().startsWith((item.industrial_area || '').toLowerCase())
                                                                ? item.sector
                                                                : `${item.industrial_area} · ${item.sector}`}
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            <DroneDispatchModal
                isOpen={isDispatchModalOpen}
                onClose={() => setIsDispatchModalOpen(false)}
                plot={selectedPlot}
                sandboxMode={!canEdit}
                onDispatched={() => { if (canEdit) fetchSchedule(); }}
            />
        </div>
    );
};

export default InspectionScheduler;
