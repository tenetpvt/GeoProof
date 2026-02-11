import React, { useState, useEffect, useMemo } from 'react';

const RiskScoreGauge = ({ plot }) => {
    const [animatedScore, setAnimatedScore] = useState(0);
    const [showBreakdown, setShowBreakdown] = useState(false);

    // Calculate risk score from plot data
    const riskData = useMemo(() => {
        const factors = [];
        let totalScore = 0;

        // 1. Utilization Risk (0-30 points)
        const utilization = plot.allotted_area_sqm && plot.actual_used_area_sqm
            ? (plot.actual_used_area_sqm / plot.allotted_area_sqm) * 100
            : 100;

        let landScore;
        if (utilization > 100) {
            // Overutilization (Encroachment) - Stricter penalties
            landScore = utilization > 150 ? 30
                : utilization > 120 ? 25
                    : utilization > 110 ? 20
                        : utilization > 105 ? 15
                            : 10; // Even small encroachment gets Moderate risk
        } else {
            // Underutilization
            landScore = utilization < 50 ? 30
                : utilization < 75 ? 20
                    : utilization < 90 ? 10
                        : 2; // Close to 100 is good (low risk)
        }

        factors.push({ name: 'Utilization Risk', score: landScore, max: 30, detail: `${utilization.toFixed(1)}% used` });
        totalScore += landScore;

        // 2. Compliance Risk (0-25 points)
        const complianceScore = plot.status === 'violation' ? 25
            : plot.status === 'underutilized' ? 15
                : 3;
        factors.push({ name: 'Compliance Risk', score: complianceScore, max: 25, detail: plot.status });
        totalScore += complianceScore;

        // 3. Financial compliance (0-20 points)
        let financialScore = 0;
        if (!plot.lease_paid) financialScore += 8;
        if (!plot.water_charges_paid) financialScore += 6;
        if (!plot.other_dues_clear) financialScore += 6;
        factors.push({ name: 'Financial Dues', score: financialScore, max: 20, detail: financialScore === 0 ? 'All clear' : 'Pending' });
        totalScore += financialScore;

        // 4. Inspection recency (0-15 points)
        const daysSinceInspection = plot.last_inspection_date
            ? Math.floor((Date.now() - new Date(plot.last_inspection_date)) / (1000 * 60 * 60 * 24))
            : 365;
        const inspectionScore = daysSinceInspection > 180 ? 15
            : daysSinceInspection > 90 ? 10
                : daysSinceInspection > 30 ? 5
                    : 2;
        factors.push({ name: 'Inspection Gap', score: inspectionScore, max: 15, detail: `${daysSinceInspection}d ago` });
        totalScore += inspectionScore;

        // 5. Drone verification need (0-10 points)
        const droneScore = plot.drone_verification_required ? 10 : 2;
        factors.push({ name: 'Drone Needed', score: droneScore, max: 10, detail: plot.drone_verification_required ? 'Yes' : 'No' });
        totalScore += droneScore;

        // Normalize to 0-100
        const normalizedScore = Math.min(100, totalScore);

        return { score: normalizedScore, factors };
    }, [plot]);

    // Animate the gauge
    useEffect(() => {
        setAnimatedScore(0);
        const timer = setTimeout(() => {
            const duration = 1200;
            const startTime = Date.now();
            const animate = () => {
                const elapsed = Date.now() - startTime;
                const progress = Math.min(elapsed / duration, 1);
                const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
                setAnimatedScore(Math.round(riskData.score * eased));
                if (progress < 1) requestAnimationFrame(animate);
            };
            requestAnimationFrame(animate);
        }, 300);
        return () => clearTimeout(timer);
    }, [riskData.score]);

    const getRiskLevel = (score) => {
        if (score >= 70) return { label: 'CRITICAL', color: '#ef4444', bg: 'rgba(239, 68, 68, 0.15)' };
        if (score >= 50) return { label: 'HIGH', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.15)' };
        if (score >= 30) return { label: 'MODERATE', color: '#3b82f6', bg: 'rgba(59, 130, 246, 0.15)' };
        return { label: 'LOW', color: '#10b981', bg: 'rgba(16, 185, 129, 0.15)' };
    };

    const risk = getRiskLevel(riskData.score);

    // SVG Arc Gauge calculation
    const size = 160;
    const strokeWidth = 12;
    const center = size / 2;
    const radius = center - strokeWidth;
    const startAngle = 135;
    const endAngle = 405;
    const totalArc = endAngle - startAngle;
    const scoreAngle = startAngle + (totalArc * animatedScore / 100);

    const polarToCartesian = (angle) => {
        const rad = (angle - 90) * Math.PI / 180;
        return {
            x: center + radius * Math.cos(rad),
            y: center + radius * Math.sin(rad)
        };
    };

    const createArc = (start, end) => {
        const s = polarToCartesian(start);
        const e = polarToCartesian(end);
        const largeArc = end - start > 180 ? 1 : 0;
        return `M ${s.x} ${s.y} A ${radius} ${radius} 0 ${largeArc} 1 ${e.x} ${e.y}`;
    };

    // Tick marks for gauge
    const ticks = [0, 25, 50, 75, 100];

    return (
        <div className="risk-gauge-container">
            <div className="risk-gauge-header">
                <span className="plot-section-title" style={{ margin: 0 }}>📊 Risk Assessment</span>
                <button
                    className="risk-toggle-btn"
                    onClick={() => setShowBreakdown(!showBreakdown)}
                >
                    {showBreakdown ? 'Hide' : 'Details'}
                </button>
            </div>

            <div className="risk-gauge-body">
                {/* SVG Gauge */}
                <div className="risk-gauge-svg-wrapper" style={{ marginTop: '10px' }}>
                    <svg width={size} height={size * 0.85} viewBox={`0 0 ${size} ${size * 0.85}`} style={{ overflow: 'visible' }}>
                        {/* Background arc */}
                        <path
                            d={createArc(startAngle, endAngle)}
                            fill="none"
                            stroke="var(--gray-700)"
                            strokeWidth={strokeWidth}
                            strokeLinecap="round"
                            opacity="0.3"
                        />

                        {/* Gradient segments */}
                        <defs>
                            <linearGradient id="riskGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stopColor="#10b981" />
                                <stop offset="35%" stopColor="#3b82f6" />
                                <stop offset="60%" stopColor="#f59e0b" />
                                <stop offset="100%" stopColor="#ef4444" />
                            </linearGradient>
                        </defs>

                        {/* Score arc */}
                        {animatedScore > 0 && (
                            <path
                                d={createArc(startAngle, scoreAngle)}
                                fill="none"
                                stroke="url(#riskGradient)"
                                strokeWidth={strokeWidth}
                                strokeLinecap="round"
                                style={{ filter: `drop-shadow(0 0 8px ${risk.color}60)` }}
                            />
                        )}

                        {/* Tick marks */}
                        {ticks.map(tick => {
                            const angle = startAngle + (totalArc * tick / 100);
                            const inner = polarToCartesian(angle);
                            const outerR = radius + 8;
                            const rad = (angle - 90) * Math.PI / 180;
                            const outer = {
                                x: center + outerR * Math.cos(rad),
                                y: center + outerR * Math.sin(rad)
                            };
                            return (
                                <g key={tick}>
                                    <line
                                        x1={inner.x} y1={inner.y}
                                        x2={outer.x} y2={outer.y}
                                        stroke="var(--gray-500)"
                                        strokeWidth="1.5"
                                        opacity="0.5"
                                    />
                                </g>
                            );
                        })}

                        {/* Needle */}
                        {(() => {
                            const needleAngle = startAngle + (totalArc * animatedScore / 100);
                            const needleLength = radius - 15;
                            const rad = (needleAngle - 90) * Math.PI / 180;
                            const tip = {
                                x: center + needleLength * Math.cos(rad),
                                y: center + needleLength * Math.sin(rad)
                            };
                            return (
                                <>
                                    <line
                                        x1={center} y1={center}
                                        x2={tip.x} y2={tip.y}
                                        stroke={risk.color}
                                        strokeWidth="4"
                                        strokeLinecap="round"
                                        style={{ filter: `drop-shadow(0 0 6px ${risk.color})`, transition: 'stroke 0.3s ease' }}
                                    />
                                    <circle cx={center} cy={center} r="6" fill={risk.color} />
                                    <circle cx={center} cy={center} r="3" fill="var(--surface)" />
                                </>
                            );
                        })()}

                        {/* Center text */}
                        <text x={center} y={center + 15} textAnchor="middle" fill="var(--text-primary)" fontSize="36" fontWeight="800" style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))' }}>
                            {animatedScore}
                        </text>
                        <text x={center} y={center + 35} textAnchor="middle" fill="var(--text-secondary)" fontSize="11" fontWeight="600" letterSpacing="0.05em">
                            RISK SCORE
                        </text>
                    </svg>
                </div>

                {/* Risk Level Badge */}
                <div className="risk-level-badge" style={{
                    marginTop: '16px',
                    background: risk.bg,
                    color: risk.color,
                    padding: '8px 20px',
                    borderRadius: '24px',
                    fontSize: '0.9375rem',
                    fontWeight: '800',
                    letterSpacing: '0.05em',
                    boxShadow: `0 4px 12px ${risk.bg}`,
                    border: `1px solid ${risk.color}40`,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                }}>
                    <span className="risk-level-dot" style={{
                        background: risk.color,
                        width: '10px',
                        height: '10px',
                        borderRadius: '50%',
                        display: 'block',
                        boxShadow: `0 0 8px ${risk.color}`
                    }}></span>
                    {risk.label} RISK
                </div>
            </div>

            {/* Risk Factor Breakdown */}
            {showBreakdown && (
                <div className="risk-breakdown" style={{ marginTop: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {riskData.factors.map((factor, i) => (
                        <div key={i} className="risk-factor">
                            <div className="risk-factor-header" style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '0.8125rem' }}>
                                <span className="risk-factor-name" style={{ color: 'var(--text-secondary)', fontWeight: '500' }}>{factor.name}</span>
                                <span className="risk-factor-score" style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{factor.score}/{factor.max}</span>
                            </div>
                            <div className="risk-factor-bar-bg" style={{ height: '6px', background: 'rgba(255, 255, 255, 0.08)', borderRadius: '3px', overflow: 'hidden' }}>
                                <div
                                    className="risk-factor-bar-fill"
                                    style={{
                                        width: `${(factor.score / factor.max) * 100}%`,
                                        height: '100%',
                                        background: factor.score / factor.max > 0.6 ? '#ef4444' // High contribution
                                            : factor.score / factor.max > 0.3 ? '#f59e0b' // Medium
                                                : '#10b981', // Low
                                        borderRadius: '3px',
                                        transition: 'width 1s cubic-bezier(0.4, 0, 0.2, 1)'
                                    }}
                                ></div>
                            </div>
                            <span className="risk-factor-detail" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>{factor.detail}</span>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default RiskScoreGauge;
