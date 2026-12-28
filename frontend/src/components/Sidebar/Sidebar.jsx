import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
    LayoutGrid,
    BarChart3,
    FileText,
    ShieldCheck,
    CalendarCheck,
    Bell,
    LogOut,
    Lock,
    Sun,
    Moon,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import NotificationSettings from '../NotificationSettings/NotificationSettings';

const NAV_ITEMS = [
    { to: '/', label: 'Dashboard', ch: '01', icon: LayoutGrid },
    { to: '/analytics', label: 'Analytics', ch: '02', icon: BarChart3 },
    { to: '/reports', label: 'Reports', ch: '03', icon: FileText },
    { to: '/verification', label: 'UAV Ops', ch: '04', icon: ShieldCheck },
    { to: '/inspections', label: 'Audit Targets', ch: '05', icon: CalendarCheck },
];

const Sidebar = () => {
    const { user, logout } = useAuth();
    const { theme, setTheme } = useTheme();
    const navigate = useNavigate();
    const [showNotificationSettings, setShowNotificationSettings] = useState(false);

    const handleLogout = () => {
        logout();
        navigate('/login');
    };

    return (
        <>
            <aside className="sidebar">
                <div className="sidebar-header">
                    <div className="sidebar-logo-box">
                        <img src="/favicon.svg" alt="GeoProof Logo" />
                    </div>
                    <div>
                        <div className="sidebar-title">GEOPROOF</div>
                        <div className="sidebar-subtitle">CSIDC // UNIT 01</div>
                    </div>
                </div>

                <nav className="sidebar-nav">
                    <div className="nav-section">
                        <div className="nav-section-title">Channels</div>
                        {NAV_ITEMS.map(({ to, label, ch, icon: Icon }) => (
                            <NavLink
                                key={to}
                                to={to}
                                end={to === '/'}
                                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                            >
                                <Icon size={16} strokeWidth={1.75} />
                                <span className="nav-label">{label}</span>
                                <span className="nav-ch">{ch}</span>
                            </NavLink>
                        ))}
                    </div>

                    <div className="nav-section">
                        <div className="nav-section-title">Display</div>
                        <div className="theme-rocker" role="group" aria-label="Theme mode">
                            <button
                                type="button"
                                className={`theme-rocker-btn ${theme === 'light' ? 'active' : ''}`}
                                onClick={() => setTheme('light')}
                                title="Daylight Bone Mode"
                            >
                                <Sun size={12} />
                                <span className="rocker-label">DAY</span>
                            </button>
                            <button
                                type="button"
                                className={`theme-rocker-btn ${theme === 'dark' ? 'active' : ''}`}
                                onClick={() => setTheme('dark')}
                                title="Graphite Ops Mode"
                            >
                                <Moon size={12} />
                                <span className="rocker-label">OPS</span>
                            </button>
                        </div>
                    </div>

                    <div className="nav-section">
                        <div className="nav-section-title">System</div>
                        {user ? (
                            <>
                                <button
                                    type="button"
                                    className="nav-item"
                                    style={{ background: 'transparent', width: '100%', textAlign: 'left' }}
                                    onClick={() => setShowNotificationSettings(true)}
                                >
                                    <Bell size={16} strokeWidth={1.75} />
                                    <span className="nav-label">Alert Rules</span>
                                </button>
                                <button
                                    type="button"
                                    className="nav-item"
                                    style={{ background: 'transparent', width: '100%', textAlign: 'left' }}
                                    onClick={handleLogout}
                                >
                                    <LogOut size={16} strokeWidth={1.75} />
                                    <span className="nav-label">Sign Out</span>
                                </button>
                            </>
                        ) : (
                            <NavLink to="/login" className="nav-item">
                                <Lock size={15} strokeWidth={1.75} />
                                <span className="nav-label">Operator Sign-In</span>
                            </NavLink>
                        )}
                    </div>
                </nav>

                <div className="sidebar-footer">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }} className="micro-label">
                            <span className="led green pulse" />
                            <span className="nav-label">S2-L2A LIVE</span>
                        </span>
                        <span className="hardware-screw" />
                    </div>
                    {user ? (
                        <div className="user-menu">
                            <div className="user-avatar">
                                {user.username.charAt(0).toUpperCase()}
                            </div>
                            <div className="user-info">
                                <div className="user-name">{user.username}</div>
                                <div className="user-role">{user.role}</div>
                            </div>
                        </div>
                    ) : (
                        <div className="user-menu">
                            <div className="user-avatar" style={{ background: 'var(--bg-screen)', color: 'var(--text-secondary)', border: '1px solid var(--border)' }}>
                                G
                            </div>
                            <div className="user-info">
                                <div className="user-name">Public View</div>
                                <div className="user-role">Sandbox Mode</div>
                            </div>
                        </div>
                    )}
                </div>
            </aside>

            <NotificationSettings
                isOpen={showNotificationSettings}
                onClose={() => setShowNotificationSettings(false)}
            />
        </>
    );
};

export default Sidebar;
