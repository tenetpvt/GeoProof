import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const Login = () => {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const { login } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            await login(username, password);
            navigate('/');
        } catch (err) {
            setError(err.response?.data?.detail || 'Login failed. Please try again.');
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
            <div className="login-container animate-slide-up">
                <div className="login-card">
                    <div className="login-logo">
                        <div className="login-logo-icon">
                            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M12 2L2 7l10 5 10-5-10-5z" />
                                <path d="M2 17l10 5 10-5" />
                                <path d="M2 12l10 5 10-5" />
                            </svg>
                        </div>
                    </div>

                    <h1 className="login-title">CSIDC Land Monitoring</h1>
                    <p className="login-subtitle">
                        Automated Compliance Monitoring System
                    </p>

                    {error && <div className="login-error">{error}</div>}

                    <form className="login-form" onSubmit={handleSubmit}>
                        <div className="input-group">
                            <label className="input-label" htmlFor="username">Username</label>
                            <input
                                id="username"
                                className="input"
                                type="text"
                                placeholder="Enter your username"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                required
                            />
                        </div>

                        <div className="input-group">
                            <label className="input-label" htmlFor="password">Password</label>
                            <input
                                id="password"
                                className="input"
                                type="password"
                                placeholder="Enter your password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />
                        </div>

                        <button
                            type="submit"
                            className="btn btn-primary btn-lg"
                            style={{ width: '100%' }}
                            disabled={loading}
                        >
                            {loading ? 'Signing in...' : 'Sign In'}
                        </button>
                    </form>

                    <div className="login-demo">
                        <p className="login-demo-title">Demo Credentials</p>
                        <div className="login-demo-credentials">
                            <div
                                className="demo-credential"
                                onClick={() => fillDemoCredentials('admin', 'admin123')}
                            >
                                <span className="badge badge-danger">Admin</span>
                                <span>admin / admin123</span>
                            </div>
                            <div
                                className="demo-credential"
                                onClick={() => fillDemoCredentials('analyst', 'analyst123')}
                            >
                                <span className="badge badge-warning">Analyst</span>
                                <span>analyst / analyst123</span>
                            </div>
                            <div
                                className="demo-credential"
                                onClick={() => fillDemoCredentials('viewer', 'viewer123')}
                            >
                                <span className="badge badge-info">Viewer</span>
                                <span>viewer / viewer123</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Login;
