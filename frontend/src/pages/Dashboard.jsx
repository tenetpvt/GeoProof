import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Search, Plus, Download } from 'lucide-react';
import Sidebar from '../components/Sidebar/Sidebar';
import MapComponent from '../components/Map/MapComponent';
import PlotPanel from '../components/PlotPanel/PlotPanel';
import AlertsDropdown from '../components/Alerts/AlertsDropdown';
import AddPlotModal from '../components/AddPlotModal/AddPlotModal';
import CommandPalette from '../components/CommandPalette/CommandPalette';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';

const Dashboard = () => {
    const { hasRole } = useAuth();
    const isAdmin = hasRole(['admin']);
    const [selectedPlot, setSelectedPlot] = useState(null);
    const [showAddModal, setShowAddModal] = useState(false);
    const [showCmdK, setShowCmdK] = useState(false);
    const [analytics, setAnalytics] = useState(null);
    const [allPlotProperties, setAllPlotProperties] = useState([]);
    const [dbPlotsMap, setDbPlotsMap] = useState({});
    const dbPlotsMapRef = useRef({});
    const [customPlots, setCustomPlots] = useState([]);
    const [filter, setFilter] = useState('all');

    const [isDrawing, setIsDrawing] = useState(false);
    const [encroachmentData, setEncroachmentData] = useState(null);

    // Cmd+K / Ctrl+K shortcut
    useEffect(() => {
        const onKey = (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setShowCmdK(prev => !prev);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const enrichPlotWithDb = useCallback((basePlot, indexMap) => {
        if (!basePlot) return null;
        const code = String(basePlot.uid || basePlot.plot_id || '').trim();
        const dbPlot = indexMap[code];
        if (!dbPlot) return basePlot;

        const csidcStatus =
            basePlot.status ||
            (dbPlot.status === 'violation'
                ? 'ALLOTTED'
                : dbPlot.status === 'underutilized'
                ? 'UNAVAILABLE'
                : 'AVAILABLE');

        return {
            ...basePlot,
            id: dbPlot.id,
            uid: dbPlot.plot_id,
            plot_id: dbPlot.plot_id,
            db_status: dbPlot.status,
            status: csidcStatus,
            industry_name:
                basePlot.industry_name && basePlot.industry_name !== 'N/A'
                    ? basePlot.industry_name
                    : dbPlot.industry_name,
            industry_type: dbPlot.industry_type || basePlot.industry_type,
            industrial_area: dbPlot.industrial_area || basePlot.location || basePlot.district,
            sector: dbPlot.sector || basePlot.sector,
            allotted_area_sqm: dbPlot.allotted_area_sqm ?? basePlot.total_area ?? 0,
            total_area: basePlot.total_area || dbPlot.allotted_area_sqm || 0,
            actual_used_area_sqm: dbPlot.actual_used_area_sqm ?? 0,
            allotment_date: dbPlot.allotment_date,
            last_inspection_date: dbPlot.last_inspection_date,
            drone_verification_required: dbPlot.drone_verification_required,
            encroachment_coordinates: dbPlot.encroachment_coordinates,
            lease_paid: dbPlot.lease_paid,
            water_charges_paid: dbPlot.water_charges_paid,
            other_dues_clear: dbPlot.other_dues_clear,
            center_lat: basePlot.center_lat ?? dbPlot.center_lat,
            center_lng: basePlot.center_lng ?? dbPlot.center_lng,
        };
    }, []);

    const refreshDbPlots = useCallback(
        async (plotCodeToRefresh = null, geoFeatures = null) => {
            try {
                const res = await api.get('/plots/index');
                const rows = res.data || [];
                const map = {};
                rows.forEach(p => {
                    map[String(p.plot_id).trim()] = p;
                });
                dbPlotsMapRef.current = map;
                setDbPlotsMap(map);

                const knownFeatures = geoFeatures || allPlotProperties;
                if (knownFeatures.length > 0) {
                    const geoIds = new Set(knownFeatures.map(f => String(f.uid || '').trim()));
                    const missing = rows.filter(r => !geoIds.has(String(r.plot_id).trim()));
                    if (missing.length > 0 && missing.length < 100) {
                        const fullCustom = await Promise.all(
                            missing.map(m => api.get(`/plots/${m.id}`).then(r => r.data).catch(() => null))
                        );
                        setCustomPlots(fullCustom.filter(Boolean));
                    } else {
                        setCustomPlots([]);
                    }
                }

                if (plotCodeToRefresh) {
                    setSelectedPlot(prev => {
                        if (!prev || (prev.plot_id !== plotCodeToRefresh && prev.uid !== plotCodeToRefresh)) return prev;
                        return enrichPlotWithDb(prev, map);
                    });
                }
                return map;
            } catch (err) {
                console.error('Failed to load DB plot index:', err);
                return null;
            }
        },
        [allPlotProperties, enrichPlotWithDb]
    );

    useEffect(() => {
        refreshDbPlots();
    }, []);

    useEffect(() => {
        if (allPlotProperties.length === 0 || Object.keys(dbPlotsMap).length === 0) return;
        const geoIds = new Set(allPlotProperties.map(f => String(f.uid || '').trim()));
        const missing = Object.values(dbPlotsMap).filter(r => !geoIds.has(String(r.plot_id).trim()));
        if (missing.length === 0 || missing.length >= 100) {
            setCustomPlots([]);
            return;
        }
        Promise.all(missing.map(m => api.get(`/plots/${m.id}`).then(r => r.data).catch(() => null))).then(res =>
            setCustomPlots(res.filter(Boolean))
        );
    }, [allPlotProperties, dbPlotsMap]);

    const handleGeoJsonLoaded = useCallback((featureProperties) => {
        setAllPlotProperties(featureProperties);

        const total = featureProperties.length;
        const allotted = featureProperties.filter(p => (p.status_inf || p.status_from_csidc) === 'ALLOTTED').length;
        const available = featureProperties.filter(p => (p.status_inf || p.status_from_csidc) === 'AVAILABLE').length;
        const unavailable = featureProperties.filter(p => (p.status_inf || p.status_from_csidc) === 'UNAVAILABLE').length;

        const districtMap = {};
        featureProperties.forEach(p => {
            const dist = p.district || p.district_i || 'Unknown';
            if (!districtMap[dist]) districtMap[dist] = 0;
            districtMap[dist]++;
        });

        setAnalytics({
            total_plots: total,
            allotted_plots: allotted,
            available_plots: available,
            unavailable_plots: unavailable,
            districts_count: Object.keys(districtMap).length,
        });
    }, []);

    const handlePlotSelect = useCallback(
        (plotData) => {
            setSelectedPlot(enrichPlotWithDb(plotData, dbPlotsMapRef.current));
        },
        [enrichPlotWithDb]
    );

    const searchablePlots = useMemo(() => {
        const geo = allPlotProperties.map(p => ({
            uid: p.uid,
            plot_id: p.uid || `Plot ${p.plotno_inf}`,
            plotno_inf: p.plotno_inf,
            industry_name: p.industrial || p.industri_1 || 'N/A',
            industry_type: p.plot_type || 'N/A',
            district: p.district || p.district_i || 'N/A',
            location: p.location || 'N/A',
            sector: p.sector_inf || 'N/A',
            status: p.status_inf || p.status_from_csidc || 'UNAVAILABLE',
            total_area: p.total_area || 0,
            premium_base: p.premium_ba || 0,
            additional_premium: p.addi_premi || 0,
            total_premium: p.total_prem || 0,
            corner_plot: p.corner_plo,
            category: p.category_i || 'N/A',
            reservation: p.reservatio,
            plot_municipality: p.plot_munci,
            center_lng: p.center_lng,
            center_lat: p.center_lat,
            _panTo: true,
        }));

        const custom = customPlots.map(cp => ({
            id: cp.id,
            uid: cp.plot_id,
            plot_id: cp.plot_id,
            industry_name: cp.industry_name,
            industry_type: cp.industry_type,
            industrial_area: cp.industrial_area,
            district: cp.sector,
            location: cp.industrial_area,
            sector: cp.sector,
            status: cp.status === 'violation' ? 'ALLOTTED' : cp.status === 'underutilized' ? 'UNAVAILABLE' : 'AVAILABLE',
            db_status: cp.status,
            total_area: cp.allotted_area_sqm,
            allotted_area_sqm: cp.allotted_area_sqm,
            actual_used_area_sqm: cp.actual_used_area_sqm,
            center_lat: cp.center_lat,
            center_lng: cp.center_lng,
            _panTo: true,
        }));

        return [...custom, ...geo];
    }, [allPlotProperties, customPlots]);

    const handleAddPlot = async (payload) => {
        const res = await api.post('/plots/', payload);
        const created = res.data;
        const freshMap = await refreshDbPlots();
        setCustomPlots(prev => [...prev, created]);
        setSelectedPlot(
            enrichPlotWithDb(
                {
                    ...created,
                    uid: created.plot_id,
                    total_area: created.allotted_area_sqm,
                    location: created.industrial_area,
                    district: created.sector,
                    status:
                        created.status === 'violation'
                            ? 'ALLOTTED'
                            : created.status === 'underutilized'
                            ? 'UNAVAILABLE'
                            : 'AVAILABLE',
                    db_status: created.status,
                    _panTo: true,
                },
                freshMap || dbPlotsMapRef.current
            )
        );
    };

    const exportToCSV = useCallback(() => {
        const headers = ['UID', 'Plot No', 'District', 'Location', 'Industry', 'Status', 'Total Area (sqm)', 'Plot Type', 'Category', 'Premium (INR)'];
        const rows = allPlotProperties.map(p => [
            p.uid, p.plotno_inf, p.district || p.district_i, p.location,
            p.industrial || p.industri_1, p.status_inf || p.status_from_csidc,
            p.total_area, p.plot_type, p.category_i, p.total_prem,
        ]);
        const csvContent = [headers.join(','), ...rows.map(r => r.map(c => `"${c || ''}"`).join(','))].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `csidc_plots_${new Date().toISOString().split('T')[0]}.csv`;
        link.click();
    }, [allPlotProperties]);

    const totalPlots = (analytics?.total_plots || 0) + customPlots.length;
    const pct = (val) => (analytics?.total_plots ? `${((val / analytics.total_plots) * 100).toFixed(1)}%` : '0.0%');

    return (
        <div className="app-layout">
            <Sidebar />

            <div className="main-content">
                {/* Instrument Top Header */}
                <header className="header">
                    <div className="header-left">
                        <span className="hardware-screw" />
                        <h1 className="header-title">CH_01 // Survey Console</h1>
                        <button type="button" className="cmdk-trigger" onClick={() => setShowCmdK(true)}>
                            <Search size={13} />
                            <span>Search plots, districts...</span>
                            <span className="cmdk-kbd">⌘K</span>
                        </button>
                    </div>
                    <div className="header-right">
                        {isAdmin && (
                            <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowAddModal(true)}>
                                <Plus size={14} />
                                Add Plot
                            </button>
                        )}
                        <button type="button" className="btn btn-secondary btn-sm" onClick={exportToCSV}>
                            <Download size={13} />
                            CSV
                        </button>
                        <AlertsDropdown />
                    </div>
                </header>

                {/* Recessed 4-Cell LCD KPI Strip (Always visible, click to filter!) */}
                <div className="kpi-strip">
                    <button
                        type="button"
                        className={`kpi-cell ${filter === 'all' ? 'active' : ''}`}
                        onClick={() => setFilter('all')}
                    >
                        <div className="kpi-meta">
                            <span className="kpi-label"><span className="led accent" /> Total Plots</span>
                            <span className="kpi-sub">{analytics?.districts_count || 0} Districts</span>
                        </div>
                        <span className="kpi-value">{totalPlots.toLocaleString()}</span>
                    </button>

                    <button
                        type="button"
                        className={`kpi-cell ${filter === 'ALLOTTED' ? 'active' : ''}`}
                        onClick={() => setFilter('ALLOTTED')}
                    >
                        <div className="kpi-meta">
                            <span className="kpi-label"><span className="led red" /> Allotted</span>
                            <span className="kpi-sub">{pct(analytics?.allotted_plots || 0)}</span>
                        </div>
                        <span className="kpi-value">{(analytics?.allotted_plots || 0).toLocaleString()}</span>
                    </button>

                    <button
                        type="button"
                        className={`kpi-cell ${filter === 'AVAILABLE' ? 'active' : ''}`}
                        onClick={() => setFilter('AVAILABLE')}
                    >
                        <div className="kpi-meta">
                            <span className="kpi-label"><span className="led green" /> Available</span>
                            <span className="kpi-sub">{pct(analytics?.available_plots || 0)}</span>
                        </div>
                        <span className="kpi-value">{(analytics?.available_plots || 0).toLocaleString()}</span>
                    </button>

                    <button
                        type="button"
                        className={`kpi-cell ${filter === 'UNAVAILABLE' ? 'active' : ''}`}
                        onClick={() => setFilter('UNAVAILABLE')}
                    >
                        <div className="kpi-meta">
                            <span className="kpi-label"><span className="led amber" /> Unavailable</span>
                            <span className="kpi-sub">{pct(analytics?.unavailable_plots || 0)}</span>
                        </div>
                        <span className="kpi-value">{(analytics?.unavailable_plots || 0).toLocaleString()}</span>
                    </button>
                </div>

                {/* Reflowing Split-Pane Workspace (Zero overlap when PlotPanel opens!) */}
                <div className="dashboard-workspace">
                    <div className="map-frame">
                        <MapComponent
                            onPlotSelect={handlePlotSelect}
                            selectedPlot={selectedPlot}
                            isDrawing={isDrawing}
                            onEncroachmentDrawn={(coords, area) => setEncroachmentData({ coordinates: coords, area })}
                            encroachmentBoundary={selectedPlot?.encroachment_coordinates || null}
                            filter={filter}
                            onGeoJsonLoaded={handleGeoJsonLoaded}
                            customPlots={customPlots}
                        />
                    </div>

                    {selectedPlot && (
                        <PlotPanel
                            plot={selectedPlot}
                            onClose={() => { setSelectedPlot(null); setIsDrawing(false); setEncroachmentData(null); }}
                            onUpdate={(code) => refreshDbPlots(code || selectedPlot?.plot_id)}
                            isDrawing={isDrawing}
                            onStartDrawing={() => { setIsDrawing(true); setEncroachmentData(null); }}
                            onStopDrawing={() => { setIsDrawing(false); setEncroachmentData(null); }}
                            encroachmentData={encroachmentData}
                        />
                    )}
                </div>
            </div>

            <AddPlotModal isOpen={showAddModal} onClose={() => setShowAddModal(false)} onSave={handleAddPlot} />
            <CommandPalette
                isOpen={showCmdK}
                onClose={() => setShowCmdK(false)}
                plots={searchablePlots}
                onSelectPlot={handlePlotSelect}
            />
        </div>
    );
};

export default Dashboard;
