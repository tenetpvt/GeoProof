import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Sun, Moon, ArrowRight, ArrowLeft, Satellite } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import AsciiTopo from '../components/AsciiTopo/AsciiTopo';

const Login = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const { login } = useAuth();
    const { theme, setTheme } = useTheme();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            await login(username, password);
            navigate('/');
        } catch (err) {
            setError(err.response?.data?.detail || 'Authentication failed. Check credentials.');
        } finally {
            setLoading(false);
        }
    };

    const fillDemoCredentials = (user, pass) => {
        setUsername(user);
        setPassword(pass);
    };

    return (
        <div className="login-page">
            <div className="login-chassis">
                {/* Hardware Top Bezel */}
                <div className="login-bezel-top">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="hardware-screw" />
                        <span>GEOPROOF // SYS-01 · CSIDC LAND VERIFICATION UNIT</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span className="led green pulse" />
                            SENTINEL-2 READY
                        </span>
                        <div className="theme-rocker" style={{ width: 112 }}>
                            <button
                                type="button"
                                className={`theme-rocker-btn ${theme === 'light' ? 'active' : ''}`}
                                onClick={() => setTheme('light')}
                            >
                                <Sun size={11} />
                                DAY
                            </button>
                            <button
                                type="button"
                                className={`theme-rocker-btn ${theme === 'dark' ? 'active' : ''}`}
                                onClick={() => setTheme('dark')}
                            >
                                <Moon size={11} />
                                OPS
                            </button>
                        </div>
                        <span className="hardware-screw" />
                    </div>
                </div>

                {/* Split Console */}
                <div className="login-grid">
                    {/* Left: Animated ASCII Topographic Telemetry Screen */}
                    <div className="login-display-side">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                                <div className="sidebar-logo-box" style={{ width: 36, height: 36 }}>
                                    <img src="/favicon.svg" alt="GeoProof" />
                                </div>
                                <div>
                                    <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: '-0.02em' }}>GeoProof</div>
                                    <div className="micro-label">Chhattisgarh Industrial Survey</div>
                                </div>
                            </div>
                            <Satellite size={18} style={{ color: 'var(--accent)' }} />
                        </div>

                        <div className="ascii-bezel">
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                                <span className="micro-label">TOPO // 21.2514° N, 81.6296° E</span>
                                <span className="micro-label" style={{ color: 'var(--accent)' }}>RAIPUR BASIN</span>
                            </div>
                            <AsciiTopo cols={52} rows={14} />
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                                <span className="micro-label">PLOTS: 2,367</span>
                                <span className="micro-label">PARKS: 34</span>
                                <span className="micro-label">RES: 10M L2A</span>
                            </div>
                        </div>

                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                            Automated monitoring of industrial land allotments combining real CSIDC boundaries,
                            live Copernicus Sentinel-2 spectral indices, Esri Wayback history, and UAV dispatch.
                        </div>
                    </div>

                    {/* Right: Operator Authentication */}
                    <div className="login-form-side">
                        <div>
                            <div className="micro-label" style={{ color: 'var(--accent)', marginBottom: 4 }}>
                                OPERATOR AUTH // RBAC
                            </div>
                            <h1 style={{ fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em' }}>
                                Sign in to Console
                            </h1>
                        </div>

                        {error && <div className="login-error">{error}</div>}

                        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                            <div className="input-group">
                                <label className="input-label" htmlFor="username">Operator ID</label>
                                <input
                                    id="username"
                                    className="input"
                                    type="text"
                                    placeholder="admin / analyst / viewer"
                                    value={username}
                                    onChange={(e) => setUsername(e.target.value)}
                                    required
                                />
                            </div>

                            <div className="input-group">
                                <label className="input-label" htmlFor="password">Passkey</label>
                                <input
                                    id="password"
                                    className="input"
                                    type="password"
                                    placeholder="Enter password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                />
                            </div>

                            <button
                                type="submit"
                                className="btn btn-primary btn-lg"
                                style={{ width: '100%', marginTop: 4 }}
                                disabled={loading}
                            >
                                <span>{loading ? 'Authenticating...' : 'Initialize Session'}</span>
                                <ArrowRight size={15} />
                            </button>
                        </form>

                        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
                            {!import.meta.env.PROD && (
                                <>
                                    <div className="micro-label">Dev Quick Presets (hidden in production)</div>
                                    <div className="login-demo-grid">
                                        <button type="button" className="demo-key-btn" onClick={() => fillDemoCredentials('admin', 'admin123')}>
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }} className="demo-key-role">
                                                <span className="led red" /> Admin
                                            </span>
                                            <span className="demo-key-cred">admin123</span>
                                        </button>
                                        <button type="button" className="demo-key-btn" onClick={() => fillDemoCredentials('analyst', 'analyst123')}>
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }} className="demo-key-role">
                                                <span className="led amber" /> Analyst
                                            </span>
                                            <span className="demo-key-cred">analyst123</span>
                                        </button>
                                        <button type="button" className="demo-key-btn" onClick={() => fillDemoCredentials('viewer', 'viewer123')}>
                                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }} className="demo-key-role">
                                                <span className="led green" /> Viewer
                                            </span>
                                            <span className="demo-key-cred">viewer123</span>
                                        </button>
                                    </div>
                                </>
                            )}
                            <Link to="/" className="btn btn-secondary btn-sm" style={{ alignSelf: 'flex-start' }}>
                                <ArrowLeft size={13} />
                                Back to Public Console
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;
