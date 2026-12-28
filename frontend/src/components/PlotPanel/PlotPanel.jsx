import React, { useState, useMemo, useEffect } from 'react';
import {
    X,
    Satellite,
    RefreshCw,
    Flag,
    PenTool,
    Save,
    RotateCcw,
    Send,
    Download,
    ShieldCheck,
    Sparkles,
    Layers,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import api from '../../api/axios';
import ImageComparison from '../ImageComparison/ImageComparison';
import DroneDispatchModal from '../DroneDispatch/DroneDispatchModal';
import AIAnalyst from '../AIAnalyst/AIAnalyst';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

const getDeterministicHash = (str) => {
    if (!str) return 0;
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = ((hash << 5) - hash) + str.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash);
};

const getRealityData = (plot, dbViolations = [], satelliteScan = null) => {
    const allottedArea = Number(plot.allotted_area_sqm ?? plot.total_area ?? 0);
    const usedArea = Number(plot.actual_used_area_sqm ?? 0);
    const utilPct = allottedArea > 0 ? Math.round((usedArea / allottedArea) * 100) : 0;
    const unresolvedCount = dbViolations.filter(v => !v.is_resolved).length;

    if (satelliteScan?.scanned) {
        const score = satelliteScan.reality_score;
        const verdict = satelliteScan.verdict || (score < 62 ? 'SUSPICIOUS' : score < 80 ? 'NEEDS REVIEW' : 'VERIFIED');
        const led = verdict === 'SUSPICIOUS' ? 'red' : verdict === 'NEEDS REVIEW' ? 'amber' : 'green';
        const colorVar = verdict === 'SUSPICIOUS' ? 'var(--led-red)' : verdict === 'NEEDS REVIEW' ? 'var(--led-amber)' : 'var(--led-green)';
        const statusEvidence = verdict === 'VERIFIED'
            ? `Verified (${satelliteScan.built_up_pct}% built-up)`
            : verdict === 'NEEDS REVIEW'
            ? `Low Built-up (${satelliteScan.built_up_pct}% | Veg ${satelliteScan.vegetation_pct}%)`
            : `Anomaly (Built ${satelliteScan.built_up_pct}%, Perim ${satelliteScan.perimeter_built_delta >= 0 ? '+' : ''}${satelliteScan.perimeter_built_delta}%)`;

        return {
            score,
            verdict,
            led,
            colorVar,
            statusEvidence,
            areaEvidence: `${satelliteScan.built_up_pct}% built-up (base ${satelliteScan.baseline_built_pct ?? satelliteScan.built_up_pct}%)`,
            activityEvidence: `NDVI ${satelliteScan.recent_ndvi} · NDBI ${satelliteScan.recent_ndbi} (${satelliteScan.acquisition_date})`,
            landUseEvidence: satelliteScan.built_up_pct >= 25 ? 'Industrial / Impervious' : 'Vegetation / Open Land',
            isLiveSatellite: true,
        };
    }

    if (plot.db_status) {
        let score = 92;
        if (plot.db_status === 'violation') score -= 35;
        if (plot.db_status === 'underutilized') score -= 22;
        if (unresolvedCount > 0) score -= Math.min(20, unresolvedCount * 10);
        if (plot.lease_paid === false) score -= 6;
        if (plot.water_charges_paid === false) score -= 4;
        if (plot.other_dues_clear === false) score -= 4;
        score = Math.max(25, Math.min(99, score));

        let verdict = 'VERIFIED';
        let led = 'green';
        let colorVar = 'var(--led-green)';
        let statusEvidence = plot.status === 'AVAILABLE' ? 'Vacant Land Confirmed' : 'Allotment Verified';
        let areaEvidence = allottedArea > 0 ? `${utilPct}% utilized (${Math.round(usedArea).toLocaleString()} sqm)` : 'Pending';
        let activityEvidence = plot.last_inspection_date
            ? `Last inspected ${new Date(plot.last_inspection_date).toLocaleDateString('en-IN')}`
            : 'Active Monitoring';
        let landUseEvidence = plot.industry_type || 'Industrial Setup';

        if (plot.db_status === 'violation' || unresolvedCount > 0) {
            verdict = 'SUSPICIOUS';
            led = 'red';
            colorVar = 'var(--led-red)';
            statusEvidence = unresolvedCount > 0 ? `${unresolvedCount} Open Violation(s)` : 'Boundary Discrepancy';
            if (utilPct > 105) areaEvidence = `Over-occupied (${utilPct}%)`;
            landUseEvidence = plot.encroachment_coordinates ? 'Encroachment Marked' : 'Unapproved Footprint';
        } else if (plot.db_status === 'underutilized') {
            verdict = 'NEEDS REVIEW';
            led = 'amber';
            colorVar = 'var(--led-amber)';
            statusEvidence = 'Underutilized Parcel';
            areaEvidence = `Low usage (${utilPct}%)`;
        }

        return { score, verdict, led, colorVar, statusEvidence, areaEvidence, activityEvidence, landUseEvidence };
    }

    return {
        score: null,
        verdict: 'UNSCANNED',
        led: 'amber',
        colorVar: 'var(--text-secondary)',
        statusEvidence: 'No DB Compliance Record',
        areaEvidence: allottedArea > 0 ? `${allottedArea.toLocaleString()} sqm` : 'N/A',
        activityEvidence: 'Run Sentinel-2 scan for live proof',
        landUseEvidence: plot.industry_type || 'Industrial',
    };
};

const getTemporalHistory = (score, plot, dbViolations = [], dispatchHistory = null, satelliteScan = null) => {
    const history = [
        {
            date: plot?.allotment_date
                ? new Date(plot.allotment_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
                : 'Baseline',
            event: 'Allotment baseline ingested',
            score: 100,
            led: 'green',
        },
    ];

    if (satelliteScan?.scanned && Array.isArray(satelliteScan.timeseries)) {
        satelliteScan.timeseries.forEach(pt => {
            history.push({
                date: `S2 · ${pt.year}`,
                event: `Built ${pt.built_pct}% · Veg ${pt.veg_pct}% (NDVI ${pt.ndvi})`,
                score: `${pt.built_pct}%`,
                led: pt.built_pct >= 25 ? 'green' : 'amber',
            });
        });
    }

    dbViolations.slice(0, 3).forEach(v => {
        history.push({
            date: v.detected_date
                ? new Date(v.detected_date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })
                : 'Detected',
            event: `${v.violation_type?.replace(/_/g, ' ')} (${v.is_resolved ? 'Resolved' : 'Open'})`,
            score: v.is_resolved ? 85 : score,
            led: v.is_resolved ? 'green' : 'red',
        });
    });

    if (dispatchHistory?.dispatches?.length > 0) {
        const latest = dispatchHistory.dispatches[0];
        history.push({
            date: new Date(latest.scheduled_date).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' }),
            event: `UAV survey (${latest.status.replace('_', ' ')})`,
            score,
            led: latest.status === 'completed' ? 'green' : 'amber',
        });
    }

    return history;
};

const PlotPanel = ({ plot, onClose, onUpdate, isDrawing, onStartDrawing, onStopDrawing, encroachmentData }) => {
    const { hasRole } = useAuth();
    const canEdit = hasRole(['admin', 'analyst']);
    const [showDroneModal, setShowDroneModal] = useState(false);
    const [activeTab, setActiveTab] = useState('overview');
    const [dbViolations, setDbViolations] = useState([]);
    const [dispatchHistory, setDispatchHistory] = useState(null);
    const [savingViolation, setSavingViolation] = useState(false);
    const [violationFeedback, setViolationFeedback] = useState(null);
    const [satelliteScan, setSatelliteScan] = useState(null);
    const [scanningSatellite, setScanningSatellite] = useState(false);
    const [scanError, setScanError] = useState(null);
    const [imageryMode, setImageryMode] = useState('wayback'); // wayback | sentinel_ndbi | sentinel_ndvi

    useEffect(() => {
        setViolationFeedback(null);
        setDbViolations([]);
        setDispatchHistory(null);
        setSatelliteScan(null);
        setScanError(null);

        if (!plot?.plot_id) return;
        let cancelled = false;

        Promise.all([
            api.get(`/satellite/scan/${encodeURIComponent(plot.plot_id)}`).catch(() => ({ data: null })),
            plot.id ? api.get(`/plots/${plot.id}/violations`).catch(() => ({ data: [] })) : Promise.resolve({ data: [] }),
            plot.id ? api.get(`/drone/plot/${plot.id}/history`).catch(() => ({ data: null })) : Promise.resolve({ data: null }),
        ]).then(([sRes, vRes, dRes]) => {
            if (!cancelled) {
                setSatelliteScan(sRes.data);
                setDbViolations(vRes.data || []);
                setDispatchHistory(dRes.data || null);
            }
        });

        return () => { cancelled = true; };
    }, [plot?.id, plot?.plot_id]);

    const status = plot?.status || 'UNAVAILABLE';
    const totalArea = Number(plot?.total_area ?? plot?.allotted_area_sqm ?? 0);

    const realityData = useMemo(
        () => (plot ? getRealityData(plot, dbViolations, satelliteScan) : null),
        [plot, dbViolations, satelliteScan]
    );
    const temporalHistory = useMemo(
        () => (realityData ? getTemporalHistory(realityData.score, plot, dbViolations, dispatchHistory, satelliteScan) : []),
        [realityData, plot, dbViolations, dispatchHistory, satelliteScan]
    );

    if (!plot) return null;

    const handleRunSatelliteScan = async (autoFlag = false) => {
        if (scanningSatellite) return;
        setScanningSatellite(true);
        setScanError(null);
        if (!canEdit) {
            setDbViolations(prev => [
                {
                    id: `sandbox-${Date.now()}`,
                    violation_type: 'encroachment',
                    description: `Sandbox preview boundary (${encroachmentData.area.toFixed(1)} sqm)`,
                    detected_date: new Date().toISOString(),
                    is_resolved: false,
                },
                ...prev,
            ]);
            setViolationFeedback({ type: 'success', text: 'Sandbox preview only — sign in as Operator to save to DB.' });
            onStopDrawing();
            setSavingViolation(false);
            return;
        }
        try {
            const res = await api.post(`/satellite/scan/${encodeURIComponent(plot.plot_id)}?auto_flag=${autoFlag}`);
            setSatelliteScan(res.data);
            if (onUpdate) await onUpdate(plot.plot_id);
        } catch (err) {
            setScanError(err.response?.data?.detail || 'Satellite scan failed.');
        } finally {
            setScanningSatellite(false);
        }
    };

    const handleSaveViolation = async () => {
        if (!encroachmentData || savingViolation) return;
        setSavingViolation(true);
        setViolationFeedback(null);
        if (!canEdit) {
            setDbViolations(prev => [
                {
                    id: `sandbox-${Date.now()}`,
                    violation_type: 'encroachment',
                    description: `Sandbox preview boundary (${encroachmentData.area.toFixed(1)} sqm)`,
                    detected_date: new Date().toISOString(),
                    is_resolved: false,
                },
                ...prev,
            ]);
            setViolationFeedback({ type: 'success', text: 'Sandbox preview only — sign in as Operator to save to DB.' });
            onStopDrawing();
            setSavingViolation(false);
            return;
        }
        try {
            let targetPlotId = plot.id;
            if (!targetPlotId) {
                const lookup = await api.get(`/plots/by-code/${encodeURIComponent(plot.plot_id)}`);
                targetPlotId = lookup.data.id;
            }
            const res = await api.post('/violations/', {
                plot_id: targetPlotId,
                violation_type: 'encroachment',
                description: `Manually marked encroachment boundary (${encroachmentData.area.toFixed(1)} sqm)`,
                detected_by: 'manual',
                affected_area_sqm: Number(encroachmentData.area.toFixed(2)),
                encroachment_boundary: JSON.stringify(encroachmentData.coordinates),
            });
            setDbViolations(prev => [res.data, ...prev]);
            setViolationFeedback({ type: 'success', text: 'Violation saved to database.' });
            onStopDrawing();
            if (onUpdate) await onUpdate(plot.plot_id);
        } catch (err) {
            setViolationFeedback({ type: 'error', text: err.response?.data?.detail || 'Failed to save violation.' });
        } finally {
            setSavingViolation(false);
        }
    };

    const formatCurrency = (val) => (!val || val === 0 ? 'N/A' : `₹${Number(val).toLocaleString('en-IN')}`);
    const statusBadgeClass = status === 'ALLOTTED' ? 'badge-danger' : status === 'AVAILABLE' ? 'badge-success' : 'badge-warning';

    const generateEvidencePackage = () => {
        const doc = new jsPDF();
        doc.setFontSize(18);
        doc.text('GeoProof Verification Dossier', 105, 20, { align: 'center' });
        doc.setFontSize(10);
        doc.text(`Generated ${new Date().toLocaleString('en-IN')}`, 105, 27, { align: 'center' });
        doc.setFontSize(12);
        doc.text(`Parcel: ${plot.plot_id} (${plot.industry_name || 'Industrial Plot'})`, 14, 42);

        const bodyRows = [
            ['CSIDC Status', status, realityData.statusEvidence],
            ['Total Area', totalArea ? `${totalArea.toLocaleString()} sqm` : 'N/A', realityData.areaEvidence],
            ['Land Use', plot.industry_type || 'INDUSTRIAL PURPOSE', realityData.landUseEvidence],
            ['Activity', 'Operational (Assumed)', realityData.activityEvidence],
        ];
        if (satelliteScan?.scanned) {
            bodyRows.push(['Sentinel-2 Built-up', '100% Sanctioned', `${satelliteScan.built_up_pct}% built-up · ${satelliteScan.vegetation_pct}% veg`]);
            bodyRows.push(['Spectral Indices', `Acq ${satelliteScan.acquisition_date}`, `NDVI ${satelliteScan.recent_ndvi} | NDBI ${satelliteScan.recent_ndbi}`]);
        }

        doc.autoTable({
            startY: 50,
            head: [['Parameter', 'Official Claim', 'GeoProof Evidence']],
            body: bodyRows,
            headStyles: { fillColor: [26, 25, 22] },
        });
        doc.save(`GeoProof_Evidence_${plot.plot_id}.pdf`);
    };

    const apiBase = (api.defaults.baseURL || '').replace(/\/+$/, '');

    return (
        <aside className="plot-panel">
            {/* Header */}
            <div className="plot-panel-header">
                <div style={{ minWidth: 0 }}>
                    <div className="micro-label" style={{ marginBottom: 3 }}>PARCEL TELEMETRY // UNIT</div>
                    <div className="plot-panel-id">{plot.plot_id || `Plot ${plot.plotno_inf}`}</div>
                    <div style={{ display: 'flex', gap: 5, alignItems: 'center', marginTop: 6, flexWrap: 'wrap' }}>
                        <span className={`badge ${statusBadgeClass}`}>
                            <span className={`led ${status === 'ALLOTTED' ? 'red' : status === 'AVAILABLE' ? 'green' : 'amber'}`} />
                            {status}
                        </span>
                        {plot.corner_plot === 'YES' && <span className="badge badge-info">CORNER</span>}
                        {satelliteScan?.scanned && <span className="badge badge-accent">S2-L2A</span>}
                    </div>
                </div>
                <button
                    type="button"
                    className="modal-close"
                    onClick={() => { onStopDrawing(); onClose(); }}
                    aria-label="Close panel"
                >
                    <X size={15} />
                </button>
            </div>

            {/* Channel Tabs */}
            <div className="plot-panel-tabs">
                <button type="button" className={`plot-tab-btn ${activeTab === 'overview' ? 'active' : ''}`} onClick={() => setActiveTab('overview')}>
                    Overview
                </button>
                <button type="button" className={`plot-tab-btn ${activeTab === 'details' ? 'active' : ''}`} onClick={() => setActiveTab('details')}>
                    Spec
                </button>
                <button type="button" className={`plot-tab-btn ${activeTab === 'verify' ? 'active' : ''}`} onClick={() => setActiveTab('verify')}>
                    <ShieldCheck size={11} />
                    Verify
                </button>
                <button type="button" className={`plot-tab-btn ${activeTab === 'ai' ? 'active' : ''}`} onClick={() => setActiveTab('ai')}>
                    <Sparkles size={11} />
                    AI
                </button>
            </div>

            <div className="plot-panel-content">
                {/* OVERVIEW TAB */}
                {activeTab === 'overview' && (
                    <>
                        {/* Recessed Reality Score LCD Bed */}
                        <div className="reality-lcd">
                            <div className="reality-lcd-top">
                                <div>
                                    <div className="micro-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                        <span className={`led ${realityData.led}`} />
                                        Reality Score // {realityData.verdict}
                                    </div>
                                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                                        {satelliteScan?.scanned
                                            ? `${satelliteScan.confidence}% conf · Acq ${satelliteScan.acquisition_date}`
                                            : 'Baseline DB · Scan Sentinel-2 for live proof'}
                                    </div>
                                </div>
                                <div className="reality-score-num" style={{ color: realityData.colorVar }}>
                                    {realityData.score ?? '—'}
                                </div>
                            </div>

                            <div className="reality-meter-track">
                                <div
                                    className="reality-meter-fill"
                                    style={{ width: `${realityData.score ?? 0}%`, background: realityData.colorVar }}
                                />
                            </div>

                            {satelliteScan?.scanned && (
                                <>
                                    <div className="spectral-grid">
                                        <div className="spectral-cell">
                                            <div className="spectral-cell-label">Built</div>
                                            <div className="spectral-cell-value">{satelliteScan.built_up_pct}%</div>
                                        </div>
                                        <div className="spectral-cell">
                                            <div className="spectral-cell-label">Veg</div>
                                            <div className="spectral-cell-value" style={{ color: 'var(--led-green)' }}>{satelliteScan.vegetation_pct}%</div>
                                        </div>
                                        <div className="spectral-cell">
                                            <div className="spectral-cell-label">NDVI</div>
                                            <div className="spectral-cell-value">{satelliteScan.recent_ndvi}</div>
                                        </div>
                                        <div className="spectral-cell">
                                            <div className="spectral-cell-label">NDBI</div>
                                            <div className="spectral-cell-value">{satelliteScan.recent_ndbi}</div>
                                        </div>
                                    </div>
                                    <div
                                        className={`spectral-ramp ${imageryMode === 'sentinel_ndvi' ? 'ndvi' : 'ndbi'}`}
                                        title={imageryMode === 'sentinel_ndvi' ? 'NDVI Vegetation Ramp' : 'NDBI Built-up Ramp'}
                                    />
                                </>
                            )}

                            {scanningSatellite && (
                                <div style={{ marginTop: 10 }}>
                                    <div className="radar-bar" />
                                    <div className="micro-label" style={{ marginTop: 5, color: 'var(--accent)' }}>
                                        Querying Copernicus CDSE Sentinel-2 L2A...
                                    </div>
                                </div>
                            )}

                            <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                                <button
                                    type="button"
                                    className="btn btn-primary btn-sm"
                                    style={{ flex: 1 }}
                                    onClick={() => handleRunSatelliteScan(false)}
                                    disabled={scanningSatellite}
                                >
                                    {satelliteScan?.scanned ? <RefreshCw size={12} /> : <Satellite size={13} />}
                                    {scanningSatellite ? 'Scanning...' : satelliteScan?.scanned ? 'Re-scan S2' : 'Run Live Sentinel-2 Scan'}
                                </button>
                                {canEdit && satelliteScan?.scanned && satelliteScan.verdict === 'SUSPICIOUS' && plot.db_status !== 'violation' && (
                                    <button
                                        type="button"
                                        className="btn btn-danger btn-sm"
                                        onClick={() => handleRunSatelliteScan(true)}
                                        disabled={scanningSatellite}
                                    >
                                        <Flag size={12} />
                                        Flag
                                    </button>
                                )}
                            </div>
                            {scanError && (
                                <div style={{ marginTop: 6, fontSize: 11, color: 'var(--led-red)' }}>{scanError}</div>
                            )}
                        </div>

                        {/* Quick Info */}
                        <div className="info-grid-2">
                            <div className="info-chip">
                                <div className="info-chip-label">District</div>
                                <div className="info-chip-val">{plot.district || 'N/A'}</div>
                            </div>
                            <div className="info-chip">
                                <div className="info-chip-label">Plot No</div>
                                <div className="info-chip-val mono">{plot.plotno_inf || 'N/A'}</div>
                            </div>
                            <div className="info-chip">
                                <div className="info-chip-label">Area</div>
                                <div className="info-chip-val mono">{totalArea ? `${totalArea.toLocaleString()} SQM` : 'N/A'}</div>
                            </div>
                            <div className="info-chip">
                                <div className="info-chip-label">Industrial Park</div>
                                <div className="info-chip-val" title={plot.industry_name}>{plot.industry_name || plot.location || 'N/A'}</div>
                            </div>
                        </div>

                        {/* Forensic Swipe Satellite Comparison */}
                        <div className="plot-section">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, gap: 6 }}>
                                <div className="plot-section-title" style={{ marginBottom: 0 }}>
                                    <Layers size={12} />
                                    Optical Swipe
                                </div>
                                <div className="layer-segmented">
                                    <button
                                        type="button"
                                        className={`layer-seg-btn ${imageryMode === 'wayback' ? 'active' : ''}`}
                                        onClick={() => setImageryMode('wayback')}
                                    >
                                        2020
                                    </button>
                                    <button
                                        type="button"
                                        className={`layer-seg-btn ${imageryMode === 'sentinel_ndbi' ? 'active' : ''}`}
                                        onClick={() => setImageryMode('sentinel_ndbi')}
                                    >
                                        NDBI
                                    </button>
                                    <button
                                        type="button"
                                        className={`layer-seg-btn ${imageryMode === 'sentinel_ndvi' ? 'active' : ''}`}
                                        onClick={() => setImageryMode('sentinel_ndvi')}
                                    >
                                        NDVI
                                    </button>
                                </div>
                            </div>
                            <ImageComparison
                                key={`${plot.plot_id}-${imageryMode}`}
                                beforeImage={`${apiBase}/satellite/imagery/${encodeURIComponent(plot.plot_id)}?mode=${imageryMode === 'wayback' ? 'wayback_before' : 'sentinel_rgb'}`}
                                afterImage={`${apiBase}/satellite/imagery/${encodeURIComponent(plot.plot_id)}?mode=${imageryMode === 'wayback' ? 'wayback_after' : imageryMode}`}
                                beforeLabel={imageryMode === 'wayback' ? (satelliteScan?.wayback_before_date || '2020-01') : 'S2 RGB'}
                                afterLabel={imageryMode === 'wayback' ? (satelliteScan?.wayback_after_date || 'LATEST') : imageryMode === 'sentinel_ndbi' ? 'NDBI BUILT' : 'NDVI VEG'}
                            />
                        </div>

                        {/* Encroachment Draw Tool & Actions (Sandbox preview for guests, persisted for operators) */}
                        <div className="plot-section" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                            <div className="plot-section-title" style={{ marginBottom: 0, justifyContent: 'space-between', display: 'flex', width: '100%' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                    <PenTool size={12} />
                                    Field Actions
                                </span>
                                {!canEdit && <span className="micro-label" style={{ color: 'var(--text-muted)' }}>SANDBOX</span>}
                            </div>

                            {!isDrawing && !encroachmentData && (
                                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                                    <button type="button" className="btn btn-secondary btn-sm" onClick={onStartDrawing}>
                                        <PenTool size={12} />
                                        Mark Encroach
                                    </button>
                                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setShowDroneModal(true)}>
                                        <Send size={12} />
                                        Dispatch UAV
                                    </button>
                                </div>
                            )}

                            {isDrawing && !encroachmentData && (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: 8, background: 'var(--bg-screen)', borderRadius: 4, border: '1px solid var(--accent)' }}>
                                    <span className="mono" style={{ fontSize: 10, color: 'var(--accent)' }}>CLICK MAP · DBL-CLICK END</span>
                                    <button type="button" className="btn btn-sm btn-secondary" onClick={onStopDrawing}>Cancel</button>
                                </div>
                            )}

                            {encroachmentData && (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                    <div className="info-grid-2">
                                        <div className="info-chip">
                                            <div className="info-chip-label">Encroach Area</div>
                                            <div className="info-chip-val mono" style={{ color: 'var(--led-red)' }}>
                                                {encroachmentData.area.toFixed(1)} SQM
                                            </div>
                                        </div>
                                        {totalArea > 0 && (
                                            <div className="info-chip">
                                                <div className="info-chip-label">% of Parcel</div>
                                                <div className="info-chip-val mono">
                                                    {((encroachmentData.area / totalArea) * 100).toFixed(1)}%
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                    <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 6 }}>
                                        <button type="button" className="btn btn-danger btn-sm" disabled={savingViolation} onClick={handleSaveViolation}>
                                            <Save size={12} />
                                            {savingViolation ? 'Saving...' : canEdit ? 'Save Violation' : 'Preview Flag'}
                                        </button>
                                        <button type="button" className="btn btn-secondary btn-sm" disabled={savingViolation} onClick={() => { onStopDrawing(); setTimeout(onStartDrawing, 80); }}>
                                            <RotateCcw size={12} />
                                        </button>
                                    </div>
                                </div>
                            )}

                            {violationFeedback && (
                                <div className={`badge ${violationFeedback.type === 'success' ? 'badge-success' : 'badge-danger'}`} style={{ padding: '6px 8px', whiteSpace: 'normal' }}>
                                    {violationFeedback.text}
                                </div>
                            )}
                        </div>
                    </>
                )}

                {/* SPEC / DETAILS TAB */}
                {activeTab === 'details' && (
                    <>
                        <div className="plot-section">
                            <div className="plot-section-title">Parcel Specification</div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Industry</span><span className="plot-detail-value">{plot.industry_name}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Type</span><span className="plot-detail-value">{plot.industry_type || 'N/A'}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Category</span><span className="plot-detail-value">{plot.category || 'N/A'}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Sector</span><span className="plot-detail-value">{plot.sector || 'N/A'}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Total Area</span><span className="plot-detail-value mono">{totalArea ? `${totalArea.toLocaleString()} SQM` : 'N/A'}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">District</span><span className="plot-detail-value">{plot.district}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Location</span><span className="plot-detail-value">{plot.location}</span></div>
                        </div>

                        <div className="plot-section">
                            <div className="plot-section-title">Financial Ledger</div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Base Premium</span><span className="plot-detail-value mono">{formatCurrency(plot.premium_base)}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Additional</span><span className="plot-detail-value mono">{formatCurrency(plot.additional_premium)}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Total Premium</span><span className="plot-detail-value mono" style={{ color: 'var(--accent)' }}>{formatCurrency(plot.total_premium)}</span></div>
                            <div className="plot-detail-row">
                                <span className="plot-detail-label">Dues Status</span>
                                <span className="plot-detail-value" style={{ display: 'inline-flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                    <span className={`badge ${plot.lease_paid !== false ? 'badge-success' : 'badge-danger'}`}>
                                        LEASE: {plot.lease_paid !== false ? 'PAID' : 'DUE'}
                                    </span>
                                    <span className={`badge ${plot.water_charges_paid !== false ? 'badge-success' : 'badge-danger'}`}>
                                        WATER: {plot.water_charges_paid !== false ? 'PAID' : 'DUE'}
                                    </span>
                                </span>
                            </div>
                        </div>

                        {plot.center_lat && plot.center_lng && (
                            <div className="lcd-screen" style={{ padding: '10px 12px', display: 'flex', justifyContent: 'space-between' }}>
                                <span className="micro-label">LAT {Number(plot.center_lat).toFixed(6)}°</span>
                                <span className="micro-label">LNG {Number(plot.center_lng).toFixed(6)}°</span>
                            </div>
                        )}
                    </>
                )}

                {/* VERIFY TAB */}
                {activeTab === 'verify' && (
                    <>
                        <div className="plot-section" style={{ borderLeft: `3px solid ${realityData.colorVar}` }}>
                            <div className="plot-section-title">Claim vs. Evidence Matrix</div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Status</span><span className="plot-detail-value" style={{ color: realityData.colorVar }}>{realityData.statusEvidence}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Area</span><span className="plot-detail-value mono">{realityData.areaEvidence}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Land Use</span><span className="plot-detail-value">{realityData.landUseEvidence}</span></div>
                            <div className="plot-detail-row"><span className="plot-detail-label">Activity</span><span className="plot-detail-value mono" style={{ fontSize: 11 }}>{realityData.activityEvidence}</span></div>
                        </div>

                        {satelliteScan?.scanned && satelliteScan.findings?.length > 0 && (
                            <div className="plot-section">
                                <div className="plot-section-title">
                                    <Satellite size={12} />
                                    Sentinel-2 Findings ({satelliteScan.acquisition_date})
                                </div>
                                <ul style={{ paddingLeft: 16, fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 5 }}>
                                    {satelliteScan.findings.map((f, idx) => <li key={idx}>{f}</li>)}
                                </ul>
                            </div>
                        )}

                        <div className="plot-section">
                            <div className="plot-section-title">Asset Timeline</div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingLeft: 12, borderLeft: '1px solid var(--border-strong)' }}>
                                {temporalHistory.map((item, idx) => (
                                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, position: 'relative' }}>
                                        <span className={`led ${item.led}`} style={{ position: 'absolute', left: -16, top: 4 }} />
                                        <div>
                                            <div className="micro-label">{item.date}</div>
                                            <div style={{ fontSize: 11.5, color: 'var(--text-primary)', marginTop: 1 }}>{item.event}</div>
                                        </div>
                                        <span className="badge mono">{item.score}</span>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <button type="button" className="btn btn-primary" style={{ width: '100%' }} onClick={generateEvidencePackage}>
                            <Download size={14} />
                            Export Evidence Dossier (PDF)
                        </button>
                    </>
                )}

                {/* AI TAB */}
                {activeTab === 'ai' && <AIAnalyst plot={plot} />}
            </div>

            <DroneDispatchModal
                isOpen={showDroneModal}
                onClose={() => setShowDroneModal(false)}
                plot={{ ...plot, industrial_area: plot.industrial_area || plot.location || plot.district || 'CSIDC Industrial Area' }}
                sandboxMode={!canEdit}
                onDispatched={() => { if (canEdit) onUpdate(plot.plot_id); setShowDroneModal(false); }}
            />
        </aside>
    );
};

export default PlotPanel;
