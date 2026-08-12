import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Sidebar from '../components/Sidebar/Sidebar';
import MapComponent from '../components/Map/MapComponent';
import PlotPanel from '../components/PlotPanel/PlotPanel';
import AlertsDropdown from '../components/Alerts/AlertsDropdown';
import AlertsBanner from '../components/AlertsBanner/AlertsBanner';
import AddPlotModal from '../components/AddPlotModal/AddPlotModal';
import { useAuth } from '../context/AuthContext';

const Dashboard = () => {
    const { user, token } = useAuth();
    const [selectedPlot, setSelectedPlot] = useState(null);
    const [showAddModal, setShowAddModal] = useState(false);
    const [analytics, setAnalytics] = useState(null);
    const [allPlotProperties, setAllPlotProperties] = useState([]);
    const [geoJsonReady, setGeoJsonReady] = useState(false);
    const [filter, setFilter] = useState('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [showSearchResults, setShowSearchResults] = useState(false);

    // Encroachment drawing state
    const [isDrawing, setIsDrawing] = useState(false);
    const [encroachmentData, setEncroachmentData] = useState(null);

    // Called when GeoJSON finishes loading in MapComponent
    const handleGeoJsonLoaded = useCallback((featureProperties) => {
        setAllPlotProperties(featureProperties);

        // Compute analytics from real GeoJSON data
        const total = featureProperties.length;
        const allotted = featureProperties.filter(p => (p.status_inf || p.status_from_csidc) === 'ALLOTTED').length;
        const available = featureProperties.filter(p => (p.status_inf || p.status_from_csidc) === 'AVAILABLE').length;
        const unavailable = featureProperties.filter(p => (p.status_inf || p.status_from_csidc) === 'UNAVAILABLE').length;

        // Compute district-wise breakdown
        const districtMap = {};
        featureProperties.forEach(p => {
            const dist = p.district || p.district_i || 'Unknown';
            if (!districtMap[dist]) districtMap[dist] = { total: 0, allotted: 0, available: 0, unavailable: 0 };
            districtMap[dist].total++;
            const status = p.status_inf || p.status_from_csidc || 'UNAVAILABLE';
            if (status === 'ALLOTTED') districtMap[dist].allotted++;
            else if (status === 'AVAILABLE') districtMap[dist].available++;
            else districtMap[dist].unavailable++;
        });

        setAnalytics({
            total_plots: total,
            allotted_plots: allotted,
            available_plots: available,
            unavailable_plots: unavailable,
            districts: districtMap,
        });

        setGeoJsonReady(true);
    }, []);

    const handlePlotSelect = (plotData) => {
        setSelectedPlot(plotData);
        setShowSearchResults(false);
        setSearchQuery('');
    };

    // Search functionality using real GeoJSON properties
    const searchResults = useMemo(() => {
        if (!searchQuery.trim()) return [];
        const query = searchQuery.toLowerCase();
        return allPlotProperties.filter(p =>
            p.uid?.toLowerCase().includes(query) ||
            p.plotno_inf?.toLowerCase().includes(query) ||
            p.industrial?.toLowerCase().includes(query) ||
            p.industri_1?.toLowerCase().includes(query) ||
            p.district?.toLowerCase().includes(query) ||
            p.location?.toLowerCase().includes(query)
        ).slice(0, 8).map(p => ({
            uid: p.uid,
            plot_id: p.uid || `Plot ${p.plotno_inf}`,
            plotno_inf: p.plotno_inf,
            industry_name: p.industrial || p.industri_1 || 'N/A',
            district: p.district || p.district_i || 'N/A',
            location: p.location || 'N/A',
            status: p.status_inf || p.status_from_csidc || 'UNAVAILABLE',
        }));
    }, [searchQuery, allPlotProperties]);

    // Export to CSV functionality
    const exportToCSV = useCallback(() => {
        const headers = ['UID', 'Plot No', 'District', 'Location', 'Industry', 'Status', 'Total Area (sqm)', 'Plot Type', 'Category', 'Premium (₹)'];
        const rows = allPlotProperties.map(p => [
            p.uid,
            p.plotno_inf,
            p.district || p.district_i,
            p.location,
            p.industrial || p.industri_1,
            p.status_inf || p.status_from_csidc,
            p.total_area,
            p.plot_type,
            p.category_i,
            p.total_prem,
        ]);

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(cell => `"${cell || ''}"`).join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `csidc_real_plots_${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
    }, [allPlotProperties]);

    const statusColorMap = {
        'ALLOTTED': 'var(--danger-500)',
        'AVAILABLE': 'var(--success-500)',
        'UNAVAILABLE': 'var(--warning-500)',
    };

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
                            {['all', 'ALLOTTED', 'AVAILABLE', 'UNAVAILABLE'].map(f => {
                                const count = f === 'all'
                                    ? (analytics?.total_plots || 0)
                                    : f === 'ALLOTTED' ? (analytics?.allotted_plots || 0)
                                    : f === 'AVAILABLE' ? (analytics?.available_plots || 0)
                                    : (analytics?.unavailable_plots || 0);

                                const label = f === 'all' ? 'All Plots'
                                    : f === 'ALLOTTED' ? 'Allotted'
                                    : f === 'AVAILABLE' ? 'Available'
                                    : 'Unavailable';

                                return (
                                    <button
                                        key={f}
                                        className={`btn btn-sm ${filter === f ? 'btn-primary' : 'btn-secondary'}`}
                                        onClick={() => setFilter(f)}
                                    >
                                        {label}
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
                                    placeholder="Search by UID, plot no, district..."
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
                                    {searchResults.map((plot, idx) => (
                                        <div
                                            key={plot.uid || idx}
                                            className="search-result-item"
                                            onClick={() => handlePlotSelect(plot)}
                                        >
                                            <div className="search-result-main">
                                                <span className="search-result-id">{plot.plot_id}</span>
                                                <span className={`status-badge`} style={{
                                                    background: statusColorMap[plot.status] || '#6b7280',
                                                    color: '#fff',
                                                    padding: '2px 8px',
                                                    borderRadius: '10px',
                                                    fontSize: '0.7rem',
                                                    fontWeight: 600,
                                                }}>
                                                    {plot.status}
                                                </span>
                                            </div>
                                            <div className="search-result-sub">
                                                {plot.industry_name} • {plot.district}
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

                        <AlertsDropdown />
                    </div>
                </header>

                {/* Stats Row */}
                <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(4, 1fr)',
                    gap: 'var(--spacing-lg)',
                    padding: 'var(--spacing-lg)'
                }}>
                    <div className="card stat-card">
                        <div className="stat-label">Total Plots</div>
                        <div className="stat-value">{analytics?.total_plots?.toLocaleString() || 0}</div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '4px' }}>
                            {Object.keys(analytics?.districts || {}).length} districts
                        </div>
                    </div>
                    <div className="card stat-card">
                        <div className="stat-label">Allotted</div>
                        <div className="stat-value" style={{ color: 'var(--danger-500)' }}>
                            {analytics?.allotted_plots?.toLocaleString() || 0}
                        </div>
                        <div className="stat-change negative">
                            {analytics?.total_plots
                                ? `${((analytics.allotted_plots / analytics.total_plots) * 100).toFixed(1)}%`
                                : '0%'}
                        </div>
                    </div>
                    <div className="card stat-card">
                        <div className="stat-label">Available</div>
                        <div className="stat-value" style={{ color: 'var(--success-500)' }}>
                            {analytics?.available_plots?.toLocaleString() || 0}
                        </div>
                        <div className="stat-change positive">
                            {analytics?.total_plots
                                ? `${((analytics.available_plots / analytics.total_plots) * 100).toFixed(1)}%`
                                : '0%'}
                        </div>
                    </div>
                    <div className="card stat-card">
                        <div className="stat-label">Unavailable</div>
                        <div className="stat-value" style={{ color: 'var(--warning-500)' }}>
                            {analytics?.unavailable_plots?.toLocaleString() || 0}
                        </div>
                        <div className="stat-change" style={{ color: 'var(--warning-600)' }}>
                            {analytics?.total_plots
                                ? `${((analytics.unavailable_plots / analytics.total_plots) * 100).toFixed(1)}%`
                                : '0%'}
                        </div>
                    </div>
                </div>

                {/* Map Section */}
                <div style={{ flex: 1, padding: '0 var(--spacing-lg) var(--spacing-lg)' }}>
                    <MapComponent
                        onPlotSelect={handlePlotSelect}
                        selectedPlot={selectedPlot}
                        isDrawing={isDrawing}
                        onEncroachmentDrawn={(coords, area) => setEncroachmentData({ coordinates: coords, area })}
                        encroachmentBoundary={null}
                        filter={filter}
                        onGeoJsonLoaded={handleGeoJsonLoaded}
                    />
                </div>
            </div>

            {/* Plot Details Panel */}
            {selectedPlot && (
                <PlotPanel
                    plot={selectedPlot}
                    onClose={() => { setSelectedPlot(null); setIsDrawing(false); setEncroachmentData(null); }}
                    onUpdate={() => {}}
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
                    alert("Plot added successfully!");
                }}
            />
        </div>
    );
};

export default Dashboard;
