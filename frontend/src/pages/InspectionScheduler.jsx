import React, { useState, useEffect, useMemo } from 'react';
import Sidebar from '../components/Sidebar/Sidebar';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import DroneDispatchModal from '../components/DroneDispatch/DroneDispatchModal';

const InspectionScheduler = () => {
    const { user } = useAuth();
    const [schedule, setSchedule] = useState([]);
    const [summary, setSummary] = useState({});
    const [loading, setLoading] = useState(true);
    const [filterArea, setFilterArea] = useState('');
    const [filterUrgency, setFilterUrgency] = useState('');
    const [viewMode, setViewMode] = useState('calendar'); // 'list' or 'calendar'

    // Dispatch Modal State
    const [selectedPlot, setSelectedPlot] = useState(null);
    const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);

    const handleDispatch = (item) => {
        setSelectedPlot({
            ...item,
            id: item.plot_db_id // Map for modal
        });
        setIsDispatchModalOpen(true);
    };

    useEffect(() => {
        fetchSchedule();
    }, []);

    const fetchSchedule = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (filterArea) params.append('area', filterArea);
            if (filterUrgency) params.append('urgency', filterUrgency);
            const response = await api.get(`/inspections/schedule?${params}`);
            setSchedule(response.data.schedule);
            setSummary(response.data.summary);
        } catch (error) {
            console.error('Failed to fetch schedule:', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchSchedule();
    }, [filterArea, filterUrgency]);

    const areas = useMemo(() => {
        const set = new Set(schedule.map(s => s.industrial_area));
        return Array.from(set).sort();
    }, [schedule]);

    const urgencyConfig = {
        critical: { color: '#ef4444', bg: 'rgba(239,68,68,0.12)', icon: '🔴', label: 'Critical' },
        high: { color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', icon: '🟠', label: 'High' },
        medium: { color: '#3b82f6', bg: 'rgba(59,130,246,0.12)', icon: '🔵', label: 'Medium' },
        low: { color: '#10b981', bg: 'rgba(16,185,129,0.12)', icon: '🟢', label: 'Low' },
    };

    // Calendar view: group by suggested date
    const calendarGrouped = useMemo(() => {
        const groups = {};
        schedule.forEach(item => {
            const date = item.suggested_date;
            if (!groups[date]) groups[date] = [];
            groups[date].push(item);
        });
        return Object.entries(groups).sort((a, b) => a[0].localeCompare(b[0]));
    }, [schedule]);

    const renderContent = () => {
        if (!user) {
            return (
                <div className="app-layout">
                    <Sidebar />
                    <main className="main-content">
                        <div className="loader"><div className="spinner"></div></div>
                    </main>
                </div>
            );
        }

        return (
            <div className="app-layout">
                <Sidebar />
                <main className="main-content">
                    <div className="inspection-page">
                        {/* Page Header */}
                        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                            <div>
                                <h1 className="page-title">🗓️ Smart Inspection Scheduler</h1>
                                <p className="page-subtitle">AI-ranked inspection priority queue based on risk, compliance, and inspection history</p>
                            </div>
                            <div className="insp-view-toggle">
                                <button className={`toggle-btn ${viewMode === 'list' ? 'active' : ''}`} onClick={() => setViewMode('list')}>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" /></svg>
                                    List
                                </button>
                                <button className={`toggle-btn ${viewMode === 'calendar' ? 'active' : ''}`} onClick={() => setViewMode('calendar')}>
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" /></svg>
                                    Calendar
                                </button>
                            </div>
                        </div>

                        {/* Urgency Alert Banner */}
                        {(summary.critical > 0 || summary.high > 0) && (
                            <div className="insp-alert-banner">
                                <div className="insp-alert-icon">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                                        <line x1="12" y1="9" x2="12" y2="13"></line>
                                        <line x1="12" y1="17" x2="12.01" y2="17"></line>
                                    </svg>
                                </div>
                                <div className="insp-alert-text">
                                    <strong>{(summary.critical || 0) + (summary.high || 0)} plots need urgent inspection</strong>
                                    <span>{summary.critical || 0} critical and {summary.high || 0} high-priority plots require immediate attention</span>
                                </div>
                                <button className="insp-alert-action" onClick={() => { setFilterUrgency('critical'); setViewMode('list'); }}>
                                    View Critical →
                                </button>
                            </div>
                        )}

                        {/* Stats Row */}
                        <div className="insp-stats">
                            <div className="insp-stat-card stat-total">
                                <div className="insp-stat-icon">
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="7" height="9" /><rect x="14" y="3" width="7" height="5" /><rect x="14" y="12" width="7" height="9" /><rect x="3" y="16" width="7" height="5" /></svg>
                                </div>
                                <div className="insp-stat-value">{summary.total || 0}</div>
                                <div className="insp-stat-label">Total Plots</div>
                            </div>
                            <div className="insp-stat-card stat-critical">
                                <div className="insp-stat-icon">
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path><line x1="12" y1="9" x2="12" y2="13"></line><line x1="12" y1="17" x2="12.01" y2="17"></line></svg>
                                </div>
                                <div className="insp-stat-value">{summary.critical || 0}</div>
                                <div className="insp-stat-label">Critical</div>
                            </div>
                            <div className="insp-stat-card stat-high">
                                <div className="insp-stat-icon">
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 12h-4l-3 9L9 3l-3 9H2"></path></svg>
                                </div>
                                <div className="insp-stat-value">{summary.high || 0}</div>
                                <div className="insp-stat-label">High Priority</div>
                            </div>
                            <div className="insp-stat-card stat-medium">
                                <div className="insp-stat-icon">
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
                                </div>
                                <div className="insp-stat-value">{summary.medium || 0}</div>
                                <div className="insp-stat-label">Medium</div>
                            </div>
                            <div className="insp-stat-card stat-low">
                                <div className="insp-stat-icon">
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>
                                </div>
                                <div className="insp-stat-value">{summary.low || 0}</div>
                                <div className="insp-stat-label">Low</div>
                            </div>
                        </div>

                        {/* Filters */}
                        <div className="insp-filters">
                            <div className="filter-group">
                                <label>Industrial Area</label>
                                <select value={filterArea} onChange={(e) => setFilterArea(e.target.value)}>
                                    <option value="">All Areas</option>
                                    {areas.map(a => <option key={a} value={a}>{a}</option>)}
                                </select>
                            </div>
                            <div className="filter-group">
                                <label>Urgency</label>
                                <select value={filterUrgency} onChange={(e) => setFilterUrgency(e.target.value)}>
                                    <option value="">All Levels</option>
                                    <option value="critical">🔴 Critical</option>
                                    <option value="high">🟠 High</option>
                                    <option value="medium">🔵 Medium</option>
                                    <option value="low">🟢 Low</option>
                                </select>
                            </div>
                            <button className="btn btn-secondary btn-sm" onClick={fetchSchedule} style={{ alignSelf: 'flex-end' }}>
                                Refresh
                            </button>
                        </div>

                        {loading ? (
                            <div className="loader"><div className="spinner"></div></div>
                        ) : viewMode === 'list' ? (
                            /* LIST VIEW */
                            <div className="insp-table-container" style={{ overflowX: 'auto' }}>
                                <table className="insp-table">
                                    <thead>
                                        <tr>
                                            <th style={{ width: 50 }}>#</th>
                                            <th>Plot ID</th>
                                            <th>Industry</th>
                                            <th>Area</th>
                                            <th>Priority</th>
                                            <th>Urgency</th>
                                            <th>Last Inspection</th>
                                            <th>Violations</th>
                                            <th>Suggested Date</th>
                                            <th>Reasons</th>
                                            <th>Action</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {schedule.map((item, i) => {
                                            const uc = urgencyConfig[item.urgency] || urgencyConfig.low;
                                            return (
                                                <tr key={item.plot_id} className={`insp-row priority-row-${item.urgency === 'critical' ? 'critical' : item.urgency}`}>
                                                    <td className="rank-cell">
                                                        <span className="rank-badge">{i + 1}</span>
                                                    </td>
                                                    <td><span className="plot-code">{item.plot_id}</span></td>
                                                    <td>{item.industry_name}</td>
                                                    <td>{item.industrial_area}</td>
                                                    <td>
                                                        <div className="priority-bar-container">
                                                            <div className="priority-bar" style={{ width: `${item.priority_score}%`, background: uc.color }}></div>
                                                            <span className="priority-number">{item.priority_score}</span>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span className="urgency-badge" style={{ background: uc.bg, color: uc.color }}>
                                                            {uc.icon} {uc.label}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        {item.last_inspection_date ? (
                                                            <span>{item.last_inspection_date} <span className="days-ago">({item.days_since_inspection}d ago)</span></span>
                                                        ) : (
                                                            <span className="never-inspected">Never</span>
                                                        )}
                                                    </td>
                                                    <td>
                                                        {item.violation_count > 0 ? (
                                                            <span className="violation-count">{item.violation_count}</span>
                                                        ) : (
                                                            <span style={{ color: 'var(--text-muted)' }}>0</span>
                                                        )}
                                                    </td>
                                                    <td>
                                                        <span className="suggested-date">{item.suggested_date}</span>
                                                    </td>
                                                    <td>
                                                        <div className="reason-tags">
                                                            {item.reasons.slice(0, 2).map((r, j) => {
                                                                const [text, tip] = r.split('|');
                                                                return (
                                                                    <span
                                                                        key={j}
                                                                        className={`reason-tag ${text.includes('⚡') ? 'electricity' : ''}`}
                                                                        title={tip || text}
                                                                    >
                                                                        {text}
                                                                    </span>
                                                                );
                                                            })}
                                                            {item.reasons.length > 2 && (
                                                                <span className="reason-tag more">+{item.reasons.length - 2}</span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        {item.urgency === 'critical' && (
                                                            <button
                                                                className="btn-dispatch-action"
                                                                onClick={() => handleDispatch(item)}
                                                                title="Dispatch Drone Survey"
                                                            >
                                                                🚀 Dispatch
                                                            </button>
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                                {schedule.length === 0 && (
                                    <div className="empty-queue">
                                        <div className="empty-queue-icon">📋</div>
                                        <h3>No inspections scheduled</h3>
                                        <p>All plots are up to date</p>
                                    </div>
                                )}
                            </div>
                        ) : (
                            /* CALENDAR VIEW */
                            <div className="insp-calendar">
                                {calendarGrouped.map(([date, items]) => {
                                    const dateObj = new Date(date + 'T00:00:00');
                                    const dayName = dateObj.toLocaleDateString('en-US', { weekday: 'short' });
                                    const dayNum = dateObj.getDate();
                                    const monthName = dateObj.toLocaleDateString('en-US', { month: 'short' });
                                    const isToday = new Date().toISOString().split('T')[0] === date;
                                    const isTomorrow = (() => {
                                        const tmrw = new Date();
                                        tmrw.setDate(tmrw.getDate() + 1);
                                        return tmrw.toISOString().split('T')[0] === date;
                                    })();

                                    return (
                                        <div key={date} className={`cal-day-group ${isToday ? 'today' : ''}`}>
                                            <div className="cal-day-header">
                                                <div className="cal-day-badge">
                                                    <span className="cal-day-name">{isToday ? 'TODAY' : isTomorrow ? 'TOMORROW' : dayName.toUpperCase()}</span>
                                                    <span className="cal-day-num">{dayNum}</span>
                                                    <span className="cal-month">{monthName}</span>
                                                </div>
                                                <span className="cal-day-count">{items.length} inspection{items.length !== 1 ? 's' : ''}</span>
                                            </div>
                                            <div className="cal-items">
                                                {items.map(item => {
                                                    const uc = urgencyConfig[item.urgency] || urgencyConfig.low;
                                                    return (
                                                        <div key={item.plot_id} className="cal-item" style={{ borderLeftColor: uc.color }}>
                                                            <div className="cal-item-top">
                                                                <span className="plot-code">{item.plot_id}</span>
                                                                <span className="urgency-badge sm" style={{ background: uc.bg, color: uc.color }}>
                                                                    {uc.icon} {item.priority_score}
                                                                </span>
                                                            </div>
                                                            <div className="cal-item-industry">{item.industry_name}</div>
                                                            <div className="cal-item-meta">
                                                                <span>{item.industrial_area} · {item.sector}</span>
                                                                {item.violation_count > 0 && <span className="violation-count sm">{item.violation_count} violations</span>}
                                                            </div>
                                                            <div className="reason-tags sm">
                                                                {item.reasons.slice(0, 3).map((r, j) => {
                                                                    const [text, tip] = r.split('|');
                                                                    return (
                                                                        <span
                                                                            key={j}
                                                                            className={`reason-tag ${text.includes('⚡') ? 'electricity' : ''}`}
                                                                            title={tip || text}
                                                                        >
                                                                            {text}
                                                                        </span>
                                                                    );
                                                                })}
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
                        <DroneDispatchModal
                            isOpen={isDispatchModalOpen}
                            onClose={() => setIsDispatchModalOpen(false)}
                            plot={selectedPlot}
                            onDispatched={() => fetchSchedule()}
                        />
                    </div>
                </main>
            </div>
        );
    };

    return renderContent();
};

export default InspectionScheduler;
