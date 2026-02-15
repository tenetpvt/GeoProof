import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Sidebar from '../components/Sidebar/Sidebar';
import MapComponent from '../components/Map/MapComponent';
import PlotPanel from '../components/PlotPanel/PlotPanel';
import AlertsDropdown from '../components/Alerts/AlertsDropdown';
import AlertsBanner from '../components/AlertsBanner/AlertsBanner';
import AddPlotModal from '../components/AddPlotModal/AddPlotModal';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';

const Dashboard = () => {
    const { user, token } = useAuth();
    const [plots, setPlots] = useState([]);
    const [selectedPlot, setSelectedPlot] = useState(null);
    const [showAddModal, setShowAddModal] = useState(false);
    const [analytics, setAnalytics] = useState(null);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [showSearchResults, setShowSearchResults] = useState(false);

    // Encroachment drawing state
    const [isDrawing, setIsDrawing] = useState(false);
    const [encroachmentData, setEncroachmentData] = useState(null);

    useEffect(() => {
        if (token) {
            fetchData();
        }
    }, [token]);

    const fetchData = async () => {
        try {
            const [plotsRes, analyticsRes] = await Promise.all([
                api.get('/plots'),
                api.get('/analytics/summary')
            ]);
            setPlots(plotsRes.data);
            setAnalytics(analyticsRes.data);
        } catch (error) {
            console.error('Failed to fetch data:', error);
        } finally {
            setLoading(false);
        }
    };

    const handlePlotSelect = async (plotBasic) => {
        try {
            const response = await api.get(`/plots/${plotBasic.id}`);
            setSelectedPlot(response.data);
            setShowSearchResults(false);
            setSearchQuery('');
        } catch (error) {
            console.error('Failed to fetch plot details:', error);
        }
    };

    // Search functionality
    const searchResults = useMemo(() => {
        if (!searchQuery.trim()) return [];
        const query = searchQuery.toLowerCase();
        return plots.filter(plot =>
            plot.plot_id?.toLowerCase().includes(query) ||
            plot.industry_name?.toLowerCase().includes(query) ||
            plot.industry_type?.toLowerCase().includes(query) ||
            plot.area?.toLowerCase().includes(query)
        ).slice(0, 8);
    }, [searchQuery, plots]);

    // Export to CSV functionality
    const exportToCSV = useCallback(() => {
        const headers = ['Plot ID', 'Industry Name', 'Industry Type', 'Area', 'Sector', 'Status', 'Allotted Area', 'Utilized Area', 'Latitude', 'Longitude'];
        const rows = plots.map(plot => [
            plot.plot_id,
            plot.industry_name,
            plot.industry_type,
            plot.area,
            plot.sector,
            plot.status,
            plot.allotted_area,
            plot.utilized_area,
            plot.center_lat,
            plot.center_lng
        ]);

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(cell => `"${cell || ''}"`).join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `csidc_plots_${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
    }, [plots]);

    const filteredPlots = plots.filter(plot => {
        if (filter === 'all') return true;
        return plot.status === filter;
    });

    if (loading) {
        return (
            <div className="app-layout">
                <Sidebar />
                <div className="main-content">
                    <div className="loader" style={{ flex: 1 }}>
                        <div className="spinner"></div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="app-layout">
            <Sidebar />

            <div className="main-content">
                {/* Real-time Alerts Banner */}
                <AlertsBanner />

                {/* Header */}
                <header className="header">
                    <div className="header-left">
                        <h1 className="header-title">Dashboard</h1>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            {['all', 'compliant', 'violation', 'underutilized'].map(f => {
                                const count = f === 'all'
                                    ? (plots ? plots.length : 0)
                                    : (plots ? plots.filter(p => p.status === f).length : 0);

                                return (
                                    <button
                                        key={f}
                                        className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-secondary'}`}
                                        onClick={() => setFilter(f)}
                                    >
                                        {f === 'all' ? 'All Plots' : f.charAt(0).toUpperCase() + f.slice(1)}
                                        <span className="badge-count" style={{
                                            marginLeft: '6px',
                                            background: 'rgba(255,255,255,0.2)',
                                            padding: '1px 6px',
                                            borderRadius: '10px',
                                            fontSize: '0.75rem'
                                        }}>{count}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                    <div className="header-right">
                        {/* Search Bar */}
                        <div className="search-container">
                            <div className="search-input-wrapper">
                                <svg className="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <circle cx="11" cy="11" r="8" />
                                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                                </svg>
                                <input
                                    type="text"
                                    className="search-input"
                                    placeholder="Search plots by ID or industry..."
                                    value={searchQuery}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        setShowSearchResults(true);
                                    }}
                                    onFocus={() => setShowSearchResults(true)}
                                    onBlur={() => setTimeout(() => setShowSearchResults(false), 200)}
                                />
                                {searchQuery && (
                                    <button
                                        className="search-clear"
                                        onClick={() => setSearchQuery('')}
                                    >
                                        ✕
                                    </button>
                                )}
                            </div>
                            {showSearchResults && searchResults.length > 0 && (
                                <div className="search-results">
                                    {searchResults.map(plot => (
                                        <div
                                            key={plot.id}
                                            className="search-result-item"
                                            onClick={() => handlePlotSelect(plot)}
                                        >
                                            <div className="search-result-main">
                                                <span className="search-result-id">{plot.plot_id}</span>
                                                <span className={`status-badge status-${plot.status}`}>
                                                    {plot.status}
                                                </span>
                                            </div>
                                            <div className="search-result-sub">
                                                {plot.industry_name} • {plot.area}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Export Button */}
                        <button className="btn btn-secondary export-btn" onClick={exportToCSV}>
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                                <polyline points="7 10 12 15 17 10" />
                                <line x1="12" y1="15" x2="12" y2="3" />
                            </svg>
                            Export CSV
                        </button>

                        <button className="btn btn-primary" onClick={() => setShowAddModal(true)} style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                            <span>+</span> Add Plot
                        </button>

                        <AlertsDropdown />
                    </div>
                </header>

                {/* Stats Row */}
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(5, 1fr)',
                    gap: 'var(--spacing-lg)',
                    padding: 'var(--spacing-lg)'
                }}>
                    <div className="card stat-card">
                        <div className="stat-label">Total Plots</div>
                        <div className="stat-value">{analytics?.total_plots || 0}</div>
                    </div>
                    <div className="card stat-card">
                        <div className="stat-label">Compliant</div>
                        <div className="stat-value" style={{ color: 'var(--success-500)' }}>
                            {analytics?.compliant_plots || 0}
                        </div>
                        <div className="stat-change positive">
                            {analytics?.total_plots
                                ? `${((analytics.compliant_plots / analytics.total_plots) * 100).toFixed(1)}%`
                                : '0%'}
                        </div>
                    </div>
                    <div className="card stat-card">
                        <div className="stat-label">Violations</div>
                        <div className="stat-value" style={{ color: 'var(--danger-500)' }}>
                            {analytics?.violation_plots || 0}
                        </div>
                        <div className="stat-change negative">
                            {analytics?.unresolved_violations || 0} unresolved
                        </div>
                    </div>
                    <div className="card stat-card">
                        <div className="stat-label">Underutilized</div>
                        <div className="stat-value" style={{ color: 'var(--warning-500)' }}>
                            {analytics?.underutilized_plots || 0}
                        </div>
                        <div className="stat-change" style={{ color: 'var(--warning-600)' }}>
                            {analytics?.total_plots
                                ? `${((analytics.underutilized_plots / analytics.total_plots) * 100).toFixed(1)}%`
                                : '0%'}
                        </div>
                    </div>
                    <div className="card stat-card">
                        <div className="stat-label">Drone Required</div>
                        <div className="stat-value" style={{ color: 'var(--primary-400)' }}>
                            {analytics?.plots_requiring_drone || 0}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            High-risk plots
                        </div>
                    </div>
                </div>

                {/* Map Section */}
                <div style={{ flex: 1, padding: '0 var(--spacing-lg) var(--spacing-lg)' }}>
                    <MapComponent
                        plots={filteredPlots}
                        onPlotSelect={handlePlotSelect}
                        selectedPlot={selectedPlot}
                        isDrawing={isDrawing}
                        onEncroachmentDrawn={(coords, area) => setEncroachmentData({ coordinates: coords, area })}
                        encroachmentBoundary={null}
                    />
                </div>
            </div>

            {/* Plot Details Panel */}
            {selectedPlot && (
                <PlotPanel
                    plot={selectedPlot}
                    onClose={() => { setSelectedPlot(null); setIsDrawing(false); setEncroachmentData(null); }}
                    onUpdate={() => {
                        fetchData();
                        handlePlotSelect(selectedPlot);
                    }}
                    isDrawing={isDrawing}
                    onStartDrawing={() => { setIsDrawing(true); setEncroachmentData(null); }}
                    onStopDrawing={() => { setIsDrawing(false); setEncroachmentData(null); }}
                    encroachmentData={encroachmentData}
                />
            )}

            <AddPlotModal
                isOpen={showAddModal}
                onClose={() => setShowAddModal(false)}
                onSave={(newPlot) => {
                    console.log("Saving plot:", newPlot);
                    // Add mock save logic or real API call here
                    setPlots(prev => [newPlot, ...prev]);
                    alert("Plot added successfully!");
                }}
            />
        </div>
    );
};

export default Dashboard;
