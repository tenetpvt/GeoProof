import React, { useState, useEffect } from 'react';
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
                api.get('/plots/areas')
            ]);
            setReportHistory(historyRes.data);
            setAreas(areasRes.data);
        } catch (error) {
            console.error('Failed to fetch data:', error);
        } finally {
            setLoading(false);
        }
    };

    const downloadReport = async (type) => {
        setGenerating(type);
        try {
            const params = selectedArea ? `?industrial_area=${selectedArea}` : '';
            const response = await api.post(`/reports/generate/${type}${params}`, {}, {
                responseType: 'blob'
            });

            const blob = new Blob([response.data], { type: 'application/pdf' });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${type}_report_${new Date().toISOString().split('T')[0]}.pdf`;
            link.click();
            window.URL.revokeObjectURL(url);

            fetchData(); // Refresh history
        } catch (error) {
            console.error('Failed to generate report:', error);
            alert('Failed to generate report. Please try again.');
        } finally {
            setGenerating(null);
        }
    };

    const generateClientReport = async () => {
        setGenerating('client');
        try {
            // Fetch data for client-side PDF generation
            const plotsUrl = selectedArea ? `/plots?industrial_area=${selectedArea}` : '/plots';
            const [plotsRes, analyticsRes] = await Promise.all([
                api.get(plotsUrl),
                api.get('/analytics/summary')
            ]);

            const doc = new jsPDF();
            const plots = plotsRes.data;
            const analytics = analyticsRes.data;

            // Filter analytics if area is selected (calculate from filtered plots)
            const filteredAnalytics = selectedArea ? {
                total_plots: plots.length,
                compliant_plots: plots.filter(p => p.status === 'compliant').length,
                violation_plots: plots.filter(p => p.status === 'violation').length,
                underutilized_plots: plots.filter(p => p.status === 'underutilized').length,
                plots_requiring_drone: plots.filter(p => p.drone_verification_required).length,
                financial_compliance_rate: analytics.financial_compliance_rate
            } : analytics;

            // Title
            doc.setFontSize(20);
            doc.setTextColor(26, 54, 93);
            doc.text('CSIDC Land Monitoring Report', 105, 20, { align: 'center' });

            doc.setFontSize(12);
            doc.setTextColor(100);
            if (selectedArea) {
                doc.text(`Area: ${selectedArea}`, 105, 28, { align: 'center' });
                doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 105, 35, { align: 'center' });
            } else {
                doc.text(`Generated: ${new Date().toLocaleString('en-IN')}`, 105, 28, { align: 'center' });
            }

            // Summary section
            const startY = selectedArea ? 50 : 45;
            doc.setFontSize(14);
            doc.setTextColor(0);
            doc.text('Summary Statistics', 14, startY);

            const summaryData = [
                ['Total Plots', filteredAnalytics.total_plots?.toString() || '0'],
                ['Compliant', filteredAnalytics.compliant_plots?.toString() || '0'],
                ['Violations', filteredAnalytics.violation_plots?.toString() || '0'],
                ['Underutilized', filteredAnalytics.underutilized_plots?.toString() || '0'],
                ['Drone Required', filteredAnalytics.plots_requiring_drone?.toString() || '0'],
                ['Financial Compliance', `${filteredAnalytics.financial_compliance_rate?.toFixed(1) || 0}%`]
            ];

            doc.autoTable({
                startY: startY + 5,
                head: [['Metric', 'Value']],
                body: summaryData,
                theme: 'striped',
                headStyles: { fillColor: [26, 54, 93] }
            });

            // Plot details
            doc.addPage();
            doc.setFontSize(14);
            doc.text(`Plot Details${selectedArea ? ` - ${selectedArea}` : ''}`, 14, 20);

            const plotData = plots.slice(0, 50).map(p => [
                p.plot_id,
                p.industry_name?.substring(0, 20) || '',
                p.industrial_area,
                p.status.toUpperCase(),
                p.drone_verification_required ? 'Yes' : 'No'
            ]);

            doc.autoTable({
                startY: 25,
                head: [['Plot ID', 'Industry', 'Area', 'Status', 'Drone']],
                body: plotData,
                theme: 'striped',
                headStyles: { fillColor: [26, 54, 93] },
                styles: { fontSize: 8 }
            });

            // Save
            const fileName = selectedArea
                ? `csidc_report_${selectedArea.toLowerCase().replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`
                : `csidc_report_${new Date().toISOString().split('T')[0]}.pdf`;
            doc.save(fileName);
        } catch (error) {
            console.error('Failed to generate client report:', error);
            alert('Failed to generate report');
        } finally {
            setGenerating(null);
        }
    };

    const formatDate = (dateStr) => {
        return new Date(dateStr).toLocaleString('en-IN', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    };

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
                <header className="header">
                    <div className="header-left">
                        <h1 className="header-title">Reports</h1>
                    </div>
                    <div className="header-right">
                        <AlertsDropdown />
                    </div>
                </header>

                <div style={{ padding: 'var(--spacing-lg)', overflowY: 'auto' }}>
                    {/* Generate Reports */}
                    <div className="card" style={{ marginBottom: 'var(--spacing-xl)' }}>
                        <div className="card-header">
                            <h3 className="card-title">Generate Reports</h3>
                            {areas.length > 0 && (
                                <select
                                    className="input"
                                    style={{ width: 'auto' }}
                                    value={selectedArea}
                                    onChange={(e) => setSelectedArea(e.target.value)}
                                >
                                    <option value="">All Areas</option>
                                    {areas.map(area => (
                                        <option key={area} value={area}>{area}</option>
                                    ))}
                                </select>
                            )}
                        </div>

                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(3, 1fr)',
                            gap: 'var(--spacing-lg)'
                        }}>
                            {/* Compliance Report */}
                            <div style={{
                                padding: 'var(--spacing-lg)',
                                background: 'var(--bg-primary)',
                                borderRadius: 'var(--radius-lg)',
                                border: '1px solid var(--border-color)'
                            }}>
                                <div style={{ fontSize: '2rem', marginBottom: 'var(--spacing-sm)' }}>📊</div>
                                <h4 style={{ marginBottom: 'var(--spacing-sm)' }}>Compliance Report</h4>
                                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: 'var(--spacing-md)' }}>
                                    Plot-wise compliance status with utilization details
                                </p>
                                <button
                                    className="btn btn-primary"
                                    style={{ width: '100%' }}
                                    onClick={() => downloadReport('compliance')}
                                    disabled={!canGenerate || generating === 'compliance'}
                                >
                                    {generating === 'compliance' ? 'Generating...' : 'Generate PDF'}
                                </button>
                            </div>

                            {/* Violation Report */}
                            <div style={{
                                padding: 'var(--spacing-lg)',
                                background: 'var(--bg-primary)',
                                borderRadius: 'var(--radius-lg)',
                                border: '1px solid var(--border-color)'
                            }}>
                                <div style={{ fontSize: '2rem', marginBottom: 'var(--spacing-sm)' }}>🚨</div>
                                <h4 style={{ marginBottom: 'var(--spacing-sm)' }}>Violation Summary</h4>
                                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: 'var(--spacing-md)' }}>
                                    Detailed breakdown of all detected violations
                                </p>
                                <button
                                    className="btn btn-danger"
                                    style={{ width: '100%' }}
                                    onClick={() => downloadReport('violations')}
                                    disabled={!canGenerate || generating === 'violations'}
                                >
                                    {generating === 'violations' ? 'Generating...' : 'Generate PDF'}
                                </button>
                            </div>

                            {/* Quick Report (Client-side) */}
                            <div style={{
                                padding: 'var(--spacing-lg)',
                                background: 'var(--bg-primary)',
                                borderRadius: 'var(--radius-lg)',
                                border: '1px solid var(--border-color)'
                            }}>
                                <div style={{ fontSize: '2rem', marginBottom: 'var(--spacing-sm)' }}>⚡</div>
                                <h4 style={{ marginBottom: 'var(--spacing-sm)' }}>Quick Report</h4>
                                <p style={{ fontSize: '0.875rem', color: 'var(--text-muted)', marginBottom: 'var(--spacing-md)' }}>
                                    Instant summary report generated in browser
                                </p>
                                <button
                                    className="btn btn-secondary"
                                    style={{ width: '100%' }}
                                    onClick={generateClientReport}
                                    disabled={generating === 'client'}
                                >
                                    {generating === 'client' ? 'Generating...' : 'Download Now'}
                                </button>
                            </div>
                        </div>

                        {!canGenerate && (
                            <div style={{
                                marginTop: 'var(--spacing-lg)',
                                padding: 'var(--spacing-md)',
                                background: 'rgba(245, 158, 11, 0.1)',
                                border: '1px solid rgba(245, 158, 11, 0.3)',
                                borderRadius: 'var(--radius-md)',
                                color: 'var(--warning-500)',
                                fontSize: '0.875rem'
                            }}>
                                ⚠️ Report generation requires Admin or Analyst role
                            </div>
                        )}
                    </div>

                    {/* Report History */}
                    <div className="card">
                        <div className="card-header">
                            <h3 className="card-title">Report History</h3>
                        </div>
                        {reportHistory.length === 0 ? (
                            <div style={{
                                padding: 'var(--spacing-xl)',
                                textAlign: 'center',
                                color: 'var(--text-muted)'
                            }}>
                                No reports generated yet
                            </div>
                        ) : (
                            <div className="table-container">
                                <table className="table">
                                    <thead>
                                        <tr>
                                            <th>Report Type</th>
                                            <th>Title</th>
                                            <th>Generated</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {reportHistory.map(report => (
                                            <tr key={report.id}>
                                                <td>
                                                    <span className={`badge ${report.report_type === 'compliance' ? 'badge-info' : 'badge-danger'
                                                        }`}>
                                                        {report.report_type}
                                                    </span>
                                                </td>
                                                <td>{report.title}</td>
                                                <td>{formatDate(report.created_at)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Reports;
