import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Search,
    MapPin,
    LayoutGrid,
    BarChart3,
    FileText,
    ShieldCheck,
    CalendarCheck,
    Sun,
    Moon,
    X,
} from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

const ROUTES = [
    { path: '/', label: 'Survey Map Dashboard', ch: 'CH_01', icon: LayoutGrid },
    { path: '/analytics', label: 'Verification Analytics', ch: 'CH_02', icon: BarChart3 },
    { path: '/reports', label: 'Verification Reports', ch: 'CH_03', icon: FileText },
    { path: '/verification', label: 'UAV Operations Queue', ch: 'CH_04', icon: ShieldCheck },
    { path: '/inspections', label: 'Audit Targets Scheduler', ch: 'CH_05', icon: CalendarCheck },
];

const CommandPalette = ({ isOpen, onClose, plots = [], onSelectPlot }) => {
    const [query, setQuery] = useState('');
    const inputRef = useRef(null);
    const navigate = useNavigate();
    const { theme, toggleTheme } = useTheme();

    useEffect(() => {
        if (isOpen) {
            setQuery('');
            setTimeout(() => inputRef.current?.focus(), 20);
        }
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e) => {
            if (e.key === 'Escape') onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    const matchedPlots = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return plots.slice(0, 5);
        return plots
            .filter(p =>
                p.plot_id?.toLowerCase().includes(q) ||
                p.uid?.toLowerCase().includes(q) ||
                p.industry_name?.toLowerCase().includes(q) ||
                p.district?.toLowerCase().includes(q) ||
                p.location?.toLowerCase().includes(q)
            )
            .slice(0, 8);
    }, [query, plots]);

    const matchedRoutes = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return ROUTES;
        return ROUTES.filter(r => r.label.toLowerCase().includes(q) || r.ch.toLowerCase().includes(q));
    }, [query]);

    if (!isOpen) return null;

    const statusLed = (st) => {
        if (st === 'ALLOTTED' || st === 'violation') return 'red';
        if (st === 'AVAILABLE' || st === 'compliant') return 'green';
        return 'amber';
    };

    return (
        <div className="cmdk-backdrop" onClick={onClose}>
            <div className="cmdk-box" onClick={e => e.stopPropagation()}>
                <div className="cmdk-input-row">
                    <Search size={16} style={{ color: 'var(--text-muted)' }} />
                    <input
                        ref={inputRef}
                        className="cmdk-input"
                        placeholder="Jump to plot UID, district, industrial park, or channel..."
                        value={query}
                        onChange={e => setQuery(e.target.value)}
                    />
                    <button className="btn btn-ghost btn-icon btn-sm" onClick={onClose} aria-label="Close">
                        <X size={15} />
                    </button>
                </div>

                <div className="cmdk-results">
                    {matchedPlots.length > 0 && (
                        <div>
                            <div className="cmdk-group-label">Plots ({matchedPlots.length})</div>
                            {matchedPlots.map((p, idx) => (
                                <div
                                    key={p.uid || p.plot_id || idx}
                                    className="cmdk-item"
                                    onClick={() => {
                                        if (onSelectPlot) onSelectPlot(p);
                                        else navigate('/');
                                        onClose();
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                                        <MapPin size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                                        <span className="mono" style={{ fontWeight: 700, fontSize: 12 }}>{p.plot_id}</span>
                                        <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {p.industry_name} · {p.district}
                                        </span>
                                    </div>
                                    <span className="badge">
                                        <span className={`led ${statusLed(p.status)}`} />
                                        {p.status}
                                    </span>
                                </div>
                            ))}
                        </div>
                    )}

                    {matchedRoutes.length > 0 && (
                        <div style={{ marginTop: 6 }}>
                            <div className="cmdk-group-label">Channels</div>
                            {matchedRoutes.map(r => {
                                const Icon = r.icon;
                                return (
                                    <div
                                        key={r.path}
                                        className="cmdk-item"
                                        onClick={() => {
                                            navigate(r.path);
                                            onClose();
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                            <Icon size={14} style={{ color: 'var(--text-secondary)' }} />
                                            <span>{r.label}</span>
                                        </div>
                                        <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>{r.ch}</span>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    <div style={{ marginTop: 6 }}>
                        <div className="cmdk-group-label">System</div>
                        <div
                            className="cmdk-item"
                            onClick={() => {
                                toggleTheme();
                                onClose();
                            }}
                        >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                                {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
                                <span>Switch to {theme === 'light' ? 'OPS (Dark)' : 'DAY (Light)'} Mode</span>
                            </div>
                            <span className="mono" style={{ fontSize: 10, color: 'var(--text-muted)' }}>MODE</span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CommandPalette;
