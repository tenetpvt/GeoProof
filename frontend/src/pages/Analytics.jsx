import React, { useState, useEffect } from 'react';
import Sidebar from '../components/Sidebar/Sidebar';
import AlertsDropdown from '../components/Alerts/AlertsDropdown';
import TrendChart from '../components/TrendChart/TrendChart';
import api from '../api/axios';

const Analytics = () => {
    const [analytics, setAnalytics] = useState(null);
    const [areaStats, setAreaStats] = useState([]);
    const [droneSavings, setDroneSavings] = useState(null);
    const [violationTypes, setViolationTypes] = useState([]);
    const [trends, setTrends] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        fetchAnalytics();
    }, []);

    const fetchAnalytics = async () => {
        try {
            const [summaryRes, areaRes, droneRes, violationRes, trendsRes] = await Promise.all([
                api.get('/analytics/summary'),
                api.get('/analytics/by-area'),
                api.get('/analytics/drone-cost-savings'),
                api.get('/analytics/violation-types'),
                api.get('/analytics/trends')
            ]);
            setAnalytics(summaryRes.data);
            setAreaStats(areaRes.data);
            setDroneSavings(droneRes.data);
            setViolationTypes(violationRes.data);
            setTrends(trendsRes.data);
        } catch (error) {
            console.error('Failed to fetch analytics:', error);
        } finally {
            setLoading(false);
        }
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
                        <h1 className="header-title">Analytics</h1>
                    </div>
                    <div className="header-right">
                        <AlertsDropdown />
                    </div>
                </header>

                <div style={{ padding: 'var(--spacing-lg)', overflowY: 'auto' }}>
                    {/* Summary Stats */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, 1fr)',
                        gap: 'var(--spacing-lg)',
                        marginBottom: 'var(--spacing-xl)'
                    }}>
                        <div className="card stat-card">
                            <div className="stat-label">Total Plots</div>
                            <div className="stat-value">{analytics?.total_plots || 0}</div>
                        </div>
                        <div className="card stat-card">
                            <div className="stat-label">Total Violations</div>
                            <div className="stat-value" style={{ color: 'var(--danger-500)' }}>
                                {analytics?.total_violations || 0}
                            </div>
                        </div>
                        <div className="card stat-card">
                            <div className="stat-label">Financial Compliance</div>
                            <div className="stat-value" style={{ color: 'var(--success-500)' }}>
                                {analytics?.financial_compliance_rate?.toFixed(1) || 0}%
                            </div>
                        </div>
                        <div className="card stat-card">
                            <div className="stat-label">Area Utilization</div>
                            <div className="stat-value" style={{ color: 'var(--primary-400)' }}>
                                {analytics?.area_stats?.utilization_rate?.toFixed(1) || 0}%
                            </div>
                        </div>
                    </div>

                    {/* Drone Cost Savings */}
                    {droneSavings && (
                        <div className="card" style={{ marginBottom: 'var(--spacing-xl)' }}>
                            <div className="card-header">
                                <h3 className="card-title">🚁 Drone Survey Cost Savings</h3>
                                <span className="badge badge-success">Smart Allocation</span>
                            </div>
                            <div style={{
                                display: 'grid',
                                gridTemplateColumns: 'repeat(3, 1fr)',
                                gap: 'var(--spacing-lg)'
                            }}>
                                <div>
                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '4px' }}>
                                        Without System
                                    </div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: '600', color: 'var(--danger-500)' }}>
                                        ₹{droneSavings.cost_without_system?.toLocaleString()}
                                    </div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                        Drone survey for all {droneSavings.total_plots} plots
                                    </div>
                                </div>
                                <div>
                                    <div style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '4px' }}>
                                        With System
                                    </div>
                                    <div style={{ fontSize: '1.5rem', fontWeight: '600', color: 'var(--success-500)' }}>
                                        ₹{droneSavings.cost_with_system?.toLocaleString()}
                                    </div>
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                                        Satellite + Drone for {droneSavings.high_risk_plots} high-risk
                                    </div>
                                </div>
                                <div style={{
                                    background: 'linear-gradient(135deg, var(--success-500), var(--success-600))',
                                    padding: 'var(--spacing-md)',
                                    borderRadius: 'var(--radius-md)',
                                    textAlign: 'center'
                                }}>
                                    <div style={{ fontSize: '0.875rem', opacity: '0.9' }}>Total Savings</div>
                                    <div style={{ fontSize: '2rem', fontWeight: '700' }}>
                                        ₹{droneSavings.total_savings?.toLocaleString()}
                                    </div>
                                    <div style={{ fontSize: '0.875rem' }}>
                                        {droneSavings.savings_percentage?.toFixed(1)}% cost reduction
                                    </div>
                                </div>
                            </div>
                            <div style={{
                                marginTop: 'var(--spacing-lg)',
                                padding: 'var(--spacing-md)',
                                background: 'var(--bg-primary)',
                                borderRadius: 'var(--radius-md)',
                                fontSize: '0.8125rem',
                                color: 'var(--text-muted)'
                            }}>
                                <strong>Cost Assumptions:</strong> Drone survey ₹{droneSavings.assumptions?.drone_cost_per_plot}/plot,
                                Satellite analysis ₹{droneSavings.assumptions?.satellite_cost_per_plot}/plot
                            </div>
                        </div>
                    )}

                    {/* Area-wise Statistics */}
                    <div className="card" style={{ marginBottom: 'var(--spacing-xl)' }}>
                        <div className="card-header">
                            <h3 className="card-title">Industrial Area Statistics</h3>
                        </div>
                        <div className="table-container">
                            <table className="table">
                                <thead>
                                    <tr>
                                        <th>Area</th>
                                        <th>Total Plots</th>
                                        <th>Compliant</th>
                                        <th>Violations</th>
                                        <th>Underutilized</th>
                                        <th>Compliance Rate</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {areaStats.map(area => (
                                        <tr key={area.area_name}>
                                            <td><strong>{area.area_name}</strong></td>
                                            <td>{area.total_plots}</td>
                                            <td style={{ color: 'var(--success-500)' }}>{area.compliant}</td>
                                            <td style={{ color: 'var(--danger-500)' }}>{area.violations}</td>
                                            <td style={{ color: 'var(--warning-500)' }}>{area.underutilized}</td>
                                            <td>
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                    <div style={{
                                                        width: '60px',
                                                        height: '6px',
                                                        background: 'var(--bg-primary)',
                                                        borderRadius: '3px',
                                                        overflow: 'hidden'
                                                    }}>
                                                        <div style={{
                                                            width: `${area.compliance_rate}%`,
                                                            height: '100%',
                                                            background: area.compliance_rate >= 70 ? 'var(--success-500)' :
                                                                area.compliance_rate >= 50 ? 'var(--warning-500)' : 'var(--danger-500)'
                                                        }}></div>
                                                    </div>
                                                    <span>{area.compliance_rate?.toFixed(1)}%</span>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* Violation Types */}
                    <div className="card">
                        <div className="card-header">
                            <h3 className="card-title">Violations by Type</h3>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 'var(--spacing-lg)' }}>
                            {violationTypes.map(vt => (
                                <div key={vt.type} style={{
                                    padding: 'var(--spacing-lg)',
                                    background: 'var(--bg-primary)',
                                    borderRadius: 'var(--radius-md)',
                                    textAlign: 'center'
                                }}>
                                    <div style={{ fontSize: '2rem', fontWeight: '700', color: 'var(--danger-500)' }}>
                                        {vt.count}
                                    </div>
                                    <div style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                                        {vt.type?.replace(/_/g, ' ')}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Historical Trends */}
                    {trends && (
                        <div className="trends-section">
                            <h2 style={{ marginBottom: 'var(--spacing-lg)', fontSize: '1.25rem' }}>📊 Historical Trends</h2>
                            <div className="trends-grid">
                                <TrendChart
                                    data={trends.violations}
                                    title="Violations Over Time"
                                    color="#ef4444"
                                    height={200}
                                />
                                <TrendChart
                                    data={trends.compliance}
                                    title="Compliance Rate (%)"
                                    color="#10b981"
                                    height={200}
                                />
                                <TrendChart
                                    data={trends.drone_surveys}
                                    title="Drone Surveys Required"
                                    color="#f59e0b"
                                    height={200}
                                />
                                <TrendChart
                                    data={trends.cost_savings}
                                    title="Cumulative Cost Savings (₹)"
                                    color="#3b82f6"
                                    height={200}
                                />
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Analytics;
