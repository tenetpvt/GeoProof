import React, { useState, useEffect } from 'react';
import { BarChart3, TrendingDown } from 'lucide-react';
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
        Promise.all([
            api.get('/analytics/summary'),
            api.get('/analytics/by-area'),
            api.get('/analytics/drone-cost-savings'),
            api.get('/analytics/violation-types'),
            api.get('/analytics/trends'),
        ])
            .then(([summaryRes, areaRes, droneRes, violationRes, trendsRes]) => {
                setAnalytics(summaryRes.data);
                setAreaStats(areaRes.data);
                setDroneSavings(droneRes.data);
                setViolationTypes(violationRes.data);
                setTrends(trendsRes.data);
            })
            .catch(err => console.error('Failed to fetch analytics:', err))
            .finally(() => setLoading(false));
    }, []);

    return (
        <div className="app-layout">
            <Sidebar />
            <div className="main-content">
                <header className="header">
                    <div className="header-left">
                        <span className="hardware-screw" />
                        <h1 className="header-title">CH_02 // Verification Analytics</h1>
                    </div>
                    <div className="header-right">
                        <AlertsDropdown />
                    </div>
                </header>

                {loading ? (
                    <div className="loader" style={{ flex: 1 }}>
                        <div className="spinner" />
                        <span>Loading telemetry...</span>
                    </div>
                ) : (
                    <div className="page-scroll">
                        <div className="stat-grid-4">
                            <div className="stat-bed">
                                <div className="stat-bed-label"><span className="led accent" /> Total Plots</div>
                                <div className="stat-bed-value">{(analytics?.total_plots || 0).toLocaleString()}</div>
                            </div>
                            <div className="stat-bed">
                                <div className="stat-bed-label"><span className="led red" /> Suspicious Claims</div>
                                <div className="stat-bed-value" style={{ color: 'var(--led-red)' }}>
                                    {(analytics?.total_violations || 0).toLocaleString()}
                                </div>
                            </div>
                            <div className="stat-bed">
                                <div className="stat-bed-label"><span className="led green" /> Financial Match</div>
                                <div className="stat-bed-value" style={{ color: 'var(--led-green)' }}>
                                    {(analytics?.financial_compliance_rate || 0).toFixed(1)}%
                                </div>
                            </div>
                            <div className="stat-bed">
                                <div className="stat-bed-label"><span className="led blue" /> Area Utilization</div>
                                <div className="stat-bed-value">
                                    {(analytics?.area_stats?.utilization_rate || 0).toFixed(1)}%
                                </div>
                            </div>
                        </div>

                        {droneSavings && (
                            <div className="card">
                                <div className="card-header">
                                    <h3 className="card-title"><TrendingDown size={14} style={{ color: 'var(--led-green)' }} /> Autonomous Verification Savings</h3>
                                    <span className="badge badge-success">S2 TRIAGE FILTER</span>
                                </div>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12 }}>
                                    <div className="stat-bed">
                                        <div className="stat-bed-label">100% Manual / Drone Audit</div>
                                        <div className="stat-bed-value" style={{ color: 'var(--led-red)', fontSize: 22 }}>
                                            ₹{droneSavings.cost_without_system?.toLocaleString('en-IN')}
                                        </div>
                                        <div className="micro-label" style={{ marginTop: 4 }}>All {droneSavings.total_plots?.toLocaleString('en-IN')} parcels (annualized)</div>
                                    </div>
                                    <div className="stat-bed">
                                        <div className="stat-bed-label">GeoProof Targeted Cost</div>
                                        <div className="stat-bed-value" style={{ fontSize: 22 }}>
                                            ₹{droneSavings.cost_with_system?.toLocaleString('en-IN')}
                                        </div>
                                        <div className="micro-label" style={{ marginTop: 4 }}>{droneSavings.high_risk_plots?.toLocaleString('en-IN')} UAV dispatches</div>
                                    </div>
                                    <div className="stat-bed" style={{ borderColor: 'var(--led-green-border)', background: 'var(--led-green-soft)' }}>
                                        <div className="stat-bed-label" style={{ color: 'var(--led-green)' }}>Projected Savings</div>
                                        <div className="stat-bed-value" style={{ color: 'var(--led-green)', fontSize: 22 }}>
                                            ₹{droneSavings.total_savings?.toLocaleString('en-IN')}
                                        </div>
                                        <div className="micro-label" style={{ marginTop: 4, color: 'var(--led-green)' }}>
                                            {droneSavings.savings_percentage?.toFixed(1)}% cost reduction
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}

                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title"><BarChart3 size={14} /> Discrepancy Types</h3>
                            </div>
                            <div className="stat-grid-4">
                                {violationTypes.map(vt => (
                                    <div key={vt.type} className="stat-bed" style={{ textAlign: 'center' }}>
                                        <div className="stat-bed-value" style={{ color: 'var(--led-red)' }}>{vt.count}</div>
                                        <div className="micro-label" style={{ marginTop: 4 }}>{vt.type?.replace(/_/g, ' ')}</div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        {trends && (
                            <div className="card">
                                <div className="card-header">
                                    <div>
                                        <h3 className="card-title">Monthly Trend Curves</h3>
                                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                                            Illustrative monthly projection (cumulative savings scale differs from the full-portfolio annual estimate above).
                                        </div>
                                    </div>
                                    <span className="badge badge-warning">DEMO PROJECTION</span>
                                </div>
                                <div className="trends-grid">
                                    <TrendChart data={trends.violations} title="Suspicious Claims Detected" color="var(--led-red)" />
                                    <TrendChart data={trends.compliance} title="Reality Match Rate (%)" color="var(--led-green)" />
                                    <TrendChart data={trends.drone_surveys} title="Drone Surveys Required" color="var(--led-amber)" />
                                    <TrendChart data={trends.cost_savings} title="Monthly Pilot Savings (INR)" color="var(--accent)" />
                                </div>
                            </div>
                        )}

                        <div className="card">
                            <div className="card-header">
                                <h3 className="card-title">Industrial Park Telemetry ({areaStats.length})</h3>
                            </div>
                            <div className="table-container">
                                <table className="table">
                                    <thead>
                                        <tr>
                                            <th>Industrial Area</th>
                                            <th>Total</th>
                                            <th>Verified</th>
                                            <th>Suspicious</th>
                                            <th>Underutilized</th>
                                            <th>Match Rate</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {areaStats.map(area => (
                                            <tr key={area.area_name}>
                                                <td style={{ fontWeight: 600 }}>{area.area_name}</td>
                                                <td className="mono">{area.total_plots}</td>
                                                <td className="mono" style={{ color: 'var(--led-green)' }}>{area.compliant}</td>
                                                <td className="mono" style={{ color: 'var(--led-red)' }}>{area.violations}</td>
                                                <td className="mono" style={{ color: 'var(--led-amber)' }}>{area.underutilized}</td>
                                                <td>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                        <div style={{ width: 64, height: 5, background: 'var(--bg-screen-inset)', borderRadius: 2, overflow: 'hidden', border: '1px solid var(--border)' }}>
                                                            <div
                                                                style={{
                                                                    width: `${area.compliance_rate}%`,
                                                                    height: '100%',
                                                                    background: area.compliance_rate >= 70 ? 'var(--led-green)' : area.compliance_rate >= 50 ? 'var(--led-amber)' : 'var(--led-red)',
                                                                }}
                                                            />
                                                        </div>
                                                        <span className="mono" style={{ fontSize: 11 }}>{area.compliance_rate?.toFixed(1)}%</span>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Analytics;
