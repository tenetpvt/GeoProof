import React, { useState, useEffect } from 'react';
import { FileText, AlertTriangle, Zap, Download } from 'lucide-react';
import Sidebar from '../components/Sidebar/Sidebar';
import AlertsDropdown from '../components/Alerts/AlertsDropdown';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

const Reports = () => {
    const { hasRole } = useAuth();
    const [reportHistory, setReportHistory] = useState([]);
    const [generating, setGenerating] = useState(null);
    const [areas, setAreas] = useState([]);
    const [selectedArea, setSelectedArea] = useState('');
    const [loading, setLoading] = useState(true);
    const canGenerate = hasRole(['admin', 'analyst']);

    useEffect(() => {
        fetchData();
    }, []);

    const fetchData = async () => {
        try {
            const [historyRes, areasRes] = await Promise.all([
                api.get('/reports/history'),
                api.get('/plots/areas'),
            ]);
            setReportHistory(historyRes.data);
            setAreas(areasRes.data);
        } catch (err) {
            console.error('Failed to fetch report data:', err);
        } finally {
            setLoading(false);
        }
    };

    const downloadReport = async (type) => {
        setGenerating(type);
        try {
            const params = selectedArea ? `?industrial_area=${encodeURIComponent(selectedArea)}` : '';
            const res = await api.post(`/reports/generate/${type}${params}`, {}, { responseType: 'blob' });
            const url = window.URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `${type}_report_${new Date().toISOString().split('T')[0]}.pdf`;
            link.click();
            window.URL.revokeObjectURL(url);
            fetchData();
        } catch {
            alert('Failed to generate report.');
        } finally {
            setGenerating(null);
        }
    };

    const generateClientReport = async () => {
        setGenerating('client');
        try {
            const [analyticsRes, areaRes] = await Promise.all([
                api.get('/analytics/summary'),
                selectedArea ? api.get('/analytics/by-area') : Promise.resolve({ data: [] }),
            ]);
            const doc = new jsPDF();
            const analytics = analyticsRes.data;
            const areaMatch = selectedArea
                ? areaRes.data.find(a => a.area_name === selectedArea)
                : null;
            const summary = areaMatch
                ? {
                      total_plots: areaMatch.total_plots,
                      compliant_plots: areaMatch.compliant,
                      violation_plots: areaMatch.violations,
                      underutilized_plots: areaMatch.underutilized,
                      plots_requiring_drone: analytics.plots_requiring_drone,
                      financial_compliance_rate: areaMatch.compliance_rate,
                      drone_label: 'All Areas',
                      rate_label: 'Compliance Rate',
                  }
                : { ...analytics, drone_label: 'Drone Required', rate_label: 'Financial Compliance' };

            doc.setFontSize(18);
            doc.text('GeoProof Reality Audit Report', 105, 20, { align: 'center' });
            doc.setFontSize(10);
            doc.text(`${selectedArea ? `Area: ${selectedArea} · ` : ''}Generated: ${new Date().toLocaleString('en-IN')}`, 105, 27, { align: 'center' });
            doc.autoTable({
                startY: 36,
                head: [['Metric', 'Value']],
                body: [
                    ['Total Plots', String(summary.total_plots || 0)],
                    ['Verified Match', String(summary.compliant_plots || 0)],
                    ['Suspicious', String(summary.violation_plots || 0)],
                    ['Underutilized', String(summary.underutilized_plots || 0)],
                    [summary.drone_label, String(summary.plots_requiring_drone || 0)],
                    [summary.rate_label, `${(summary.financial_compliance_rate || 0).toFixed(1)}%`],
                ],
                headStyles: { fillColor: [26, 25, 22] },
            });
            doc.save(`geoproof_summary_${new Date().toISOString().split('T')[0]}.pdf`);
        } catch {
            alert('Failed to generate summary.');
        } finally {
            setGenerating(null);
        }
    };

    return (
        <div className="app-layout">
            <Sidebar />
            <div className="main-content">
                <header className="header">
                    <div className="header-left">
                        <span className="hardware-screw" />
                        <h1 className="header-title">CH_03 // Verification Reports</h1>
                    </div>
                    <div className="header-right">
                        <AlertsDropdown />
                    </div>
                </header>

                {loading ? (
                    <div className="loader" style={{ flex: 1 }}>
                        <div className="spinner" />
                        <span>Loading archive...</span>
                    </div>
                ) : (
                    <div className="page-scroll">
                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">Report Generator Deck</h3>
                                <select
                                    className="input"
                                    style={{ width: 'auto', minWidth: 220 }}
                                    value={selectedArea}
                                    onChange={(e) => setSelectedArea(e.target.value)}
                                >
                                    <option value="">All Industrial Areas</option>
                                    {areas.map(area => <option key={area} value={area}>{area}</option>)}
                                </select>
                            </div>

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
                                <div className="stat-bed" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    <FileText size={20} style={{ color: 'var(--accent)' }} />
                                    <div>
                                        <div style={{ fontWeight: 700, fontSize: 14 }}>Reality Match Report</div>
                                        <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                                            Server-generated PDF with parcel verification & utilization breakdowns.
                                        </p>
                                    </div>
                                    <button
                                        className="btn btn-primary"
                                        style={{ marginTop: 'auto' }}
                                        onClick={() => downloadReport('compliance')}
                                        disabled={generating === 'compliance'}
                                    >
                                        <Download size={13} />
                                        {generating === 'compliance' ? 'Exporting...' : 'Generate PDF'}
                                    </button>
                                </div>

                                <div className="stat-bed" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    <AlertTriangle size={20} style={{ color: 'var(--led-red)' }} />
                                    <div>
                                        <div style={{ fontWeight: 700, fontSize: 14 }}>Violation Summary</div>
                                        <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                                            Detailed discrepancy ledger of encroachments and unresolved flags.
                                        </p>
                                    </div>
                                    <button
                                        className="btn btn-danger"
                                        style={{ marginTop: 'auto' }}
                                        onClick={() => downloadReport('violations')}
                                        disabled={generating === 'violations'}
                                    >
                                        <Download size={13} />
                                        {generating === 'violations' ? 'Exporting...' : 'Generate PDF'}
                                    </button>
                                </div>

                                <div className="stat-bed" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                    <Zap size={20} style={{ color: 'var(--led-amber)' }} />
                                    <div>
                                        <div style={{ fontWeight: 700, fontSize: 14 }}>Quick Snapshot</div>
                                        <p style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                                            Instant browser-compiled executive summary (available to all roles).
                                        </p>
                                    </div>
                                    <button
                                        className="btn btn-secondary"
                                        style={{ marginTop: 'auto' }}
                                        onClick={generateClientReport}
                                        disabled={generating === 'client'}
                                    >
                                        <Download size={13} />
                                        {generating === 'client' ? 'Exporting...' : 'Download Now'}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">Export Ledger ({reportHistory.length})</h3>
                            </div>
                            {reportHistory.length === 0 ? (
                                <div className="empty-log"><span className="micro-label">No Reports Generated Yet</span></div>
                            ) : (
                                <div className="table-container">
                                    <table className="table">
                                        <thead>
                                            <tr>
                                                <th>Type</th>
                                                <th>Title</th>
                                                <th>Timestamp</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {reportHistory.map(r => (
                                                <tr key={r.id}>
                                                    <td>
                                                        <span className={`badge ${r.report_type === 'compliance' ? 'badge-info' : 'badge-danger'}`}>
                                                            {r.report_type}
                                                        </span>
                                                    </td>
                                                    <td style={{ fontWeight: 600 }}>{r.title}</td>
                                                    <td className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                                        {new Date(r.created_at).toLocaleString('en-IN')}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Reports;
