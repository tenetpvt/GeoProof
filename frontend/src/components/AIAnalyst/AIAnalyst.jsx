import React, { useState, useEffect, useRef } from 'react';
import api from '../../api/axios';

const AIAnalyst = ({ plot }) => {
    const [summary, setSummary] = useState('');
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [loadingText, setLoadingText] = useState('Thinking...');
    const [isDrafting, setIsDrafting] = useState(false);
    const messagesEndRef = useRef(null);

    const buildPayload = () => {
        const utilization = plot.allotted_area_sqm > 0
            ? ((plot.actual_used_area_sqm || 0) / plot.allotted_area_sqm) * 100
            : 0;
        return {
            plot_id: plot.plot_id,
            status: plot.status,
            industry_name: plot.industry_name,
            industry_type: plot.industry_type || '',
            industrial_area: plot.industrial_area || '',
            sector: plot.sector || '',
            allotted_area_sqm: plot.allotted_area_sqm,
            used_area_sqm: plot.actual_used_area_sqm || 0,
            utilization_percentage: parseFloat(utilization.toFixed(2)),
            lease_paid: Boolean(plot.lease_paid),
            water_charges_paid: Boolean(plot.water_charges_paid),
            other_dues_clear: Boolean(plot.other_dues_clear),
            last_inspection_date: plot.last_inspection_date
                ? new Date(plot.last_inspection_date).toISOString().split('T')[0]
                : null,
            allotment_date: plot.allotment_date
                ? new Date(plot.allotment_date).toISOString().split('T')[0]
                : null
        };
    };

    useEffect(() => {
        setSummary('');
        setMessages([]);
        const fetchSummary = async () => {
            try {
                const response = await api.post('/ai/analyze', buildPayload());
                setSummary(response.data.summary);
                setMessages([
                    { role: 'ai', content: response.data.summary }
                ]);
            } catch (error) {
                console.error("AI Analysis failed:", error);
                if (error.response && error.response.status === 429) {
                    setSummary("⚠️ AI System Overloaded. Please try again later.");
                } else {
                    setSummary("AI Analysis unavailable at the moment.");
                }
            }
        };
        fetchSummary();
    }, [plot.plot_id]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    // Simple markdown-like rendering
    const renderMarkdown = (text) => {
        if (!text) return '';
        const lines = text.split('\n');
        return lines.map((line, i) => {
            // Bold
            let html = line.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
            // Italic
            html = html.replace(/\*(.*?)\*/g, '<em>$1</em>');
            // Bullet points
            if (html.trim().startsWith('- ') || html.trim().startsWith('• ')) {
                html = `<span class="ai-bullet">•</span> ${html.trim().slice(2)}`;
                return <div key={i} className="ai-list-item" dangerouslySetInnerHTML={{ __html: html }} />;
            }
            // Numbered list
            const numMatch = html.trim().match(/^(\d+)\.\s(.*)$/);
            if (numMatch) {
                return <div key={i} className="ai-list-item"><span className="ai-bullet">{numMatch[1]}.</span> <span dangerouslySetInnerHTML={{ __html: numMatch[2] }} /></div>;
            }
            // Empty lines
            if (!html.trim()) return <br key={i} />;
            // Normal text
            return <p key={i} className="ai-text-line" dangerouslySetInnerHTML={{ __html: html }} />;
        });
    };

    const handleSendMessage = async (text = null) => {
        const messageText = typeof text === 'string' ? text : input;
        if (!messageText.trim()) return;

        const userMsg = { role: 'user', content: messageText };
        setMessages(prev => [...prev, userMsg]);
        setInput('');
        setIsLoading(true);
        setLoadingText('Analyzing data...');

        try {
            const response = await api.post('/ai/chat', {
                query: userMsg.content,
                plot_id: plot.plot_id,
                context: {
                    plot_id: plot.plot_id,
                    industry_name: plot.industry_name,
                    status: plot.status,
                    utilization: `${((plot.actual_used_area_sqm || 0) / plot.allotted_area_sqm * 100).toFixed(1)}%`,
                    allotted_area_sqm: plot.allotted_area_sqm,
                    used_area_sqm: plot.actual_used_area_sqm || 0,
                    lease_paid: plot.lease_paid,
                    water_charges_paid: plot.water_charges_paid,
                    other_dues_clear: plot.other_dues_clear,
                    last_inspection_date: plot.last_inspection_date
                },
                history: messages.slice(-6).map(m => ({ role: m.role, content: m.content }))
            });

            setMessages(prev => [...prev, { role: 'ai', content: response.data.response }]);
        } catch (error) {
            setMessages(prev => [...prev, { role: 'ai', content: "Sorry, I encountered an error processing your request." }]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDraftNotice = async () => {
        setIsDrafting(true);
        try {
            const response = await api.post('/ai/draft-notice', buildPayload());
            setMessages(prev => [...prev, {
                role: 'ai',
                content: `Here is the draft legal notice:\n\n${response.data.notice}`,
                isNotice: true
            }]);
        } catch (error) {
            console.error("Failed to draft notice", error);
        } finally {
            setIsDrafting(false);
        }
    };

    const handleDetectAnomalies = async () => {
        setIsLoading(true);
        setLoadingText('Scanning for anomalies...');
        setMessages(prev => [...prev, { role: 'user', content: '🔍 Detect anomalies for this plot' }]);

        try {
            const response = await api.post('/ai/anomalies', buildPayload());
            const data = response.data;

            let content = `**Anomaly Detection Report** (Risk Score: ${data.risk_score || '?'}/10)\n\n`;

            if (data.anomalies && data.anomalies.length > 0) {
                data.anomalies.forEach(a => {
                    const icon = a.severity === 'critical' ? '🔴' : a.severity === 'high' ? '🟠' : a.severity === 'medium' ? '🟡' : '🟢';
                    content += `${icon} **${a.title}** (${a.severity})\n- ${a.description}\n\n`;
                });
            } else {
                content += '✅ No significant anomalies detected.\n\n';
            }

            if (data.overall_assessment) {
                content += `**Assessment:** ${data.overall_assessment}`;
            }

            setMessages(prev => [...prev, { role: 'ai', content }]);
        } catch (error) {
            setMessages(prev => [...prev, { role: 'ai', content: "Failed to run anomaly detection." }]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleRecommendations = async () => {
        setIsLoading(true);
        setLoadingText('Generating recommendations...');
        setMessages(prev => [...prev, { role: 'user', content: '📋 Generate action recommendations' }]);

        try {
            const response = await api.post('/ai/recommend', buildPayload());
            const data = response.data;

            let content = '**Recommended Actions:**\n\n';

            if (data.recommendations && data.recommendations.length > 0) {
                data.recommendations.forEach((r, i) => {
                    const urgencyColors = { immediate: '🔴', this_week: '🟠', this_month: '🟡', routine: '🟢' };
                    const icon = urgencyColors[r.urgency] || '⚪';
                    content += `${i + 1}. ${icon} **${r.action}** (${r.urgency?.replace('_', ' ')})\n- ${r.description}\n\n`;
                });
            } else {
                content += 'No specific recommendations at this time.';
            }

            setMessages(prev => [...prev, { role: 'ai', content }]);
        } catch (error) {
            setMessages(prev => [...prev, { role: 'ai', content: "Failed to generate recommendations." }]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleComplianceReport = async () => {
        setIsLoading(true);
        setLoadingText('Compiling compliance report...');
        setMessages(prev => [...prev, { role: 'user', content: '📊 Generate compliance assessment' }]);

        try {
            const response = await api.post('/ai/chat', {
                query: `Generate a structured compliance assessment report for plot ${plot.plot_id}. Include sections for: 1) Land Utilization Status, 2) Financial Compliance, 3) Violation Summary, 4) Risk Rating, 5) Compliance Score (out of 100).`,
                plot_id: plot.plot_id,
                context: buildPayload(),
                history: []
            });

            setMessages(prev => [...prev, { role: 'ai', content: response.data.response }]);
        } catch (error) {
            setMessages(prev => [...prev, { role: 'ai', content: "Failed to generate compliance report." }]);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="ai-analyst-container">
            {/* Header / Summary */}
            <div className={`ai-summary-card ${summary.includes("Unavailable") || summary.includes("Overloaded") ? "error" : ""}`}>
                <div className="ai-summary-header">
                    <div className="ai-avatar-icon">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M12 2a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2 2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"></path>
                            <path d="M12 22a2 2 0 0 1 2-2v-2a2 2 0 0 1-2-2 2 2 0 0 1-2 2v2a2 2 0 0 1 2 2z"></path>
                            <path d="M2 12a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2 2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"></path>
                            <path d="M22 12a2 2 0 0 1-2-2h-2a2 2 0 0 1-2 2 2 2 0 0 1 2 2h2a2 2 0 0 1 2-2z"></path>
                            <rect x="8" y="8" width="8" height="8" rx="2"></rect>
                        </svg>
                    </div>
                    <span className="ai-summary-title">AI Executive Summary</span>
                </div>
                <div className="ai-summary-content">
                    {summary ? renderMarkdown(summary) : (
                        <div className="ai-summary-loading">
                            <span className="typing-dot"></span>
                            <span className="typing-dot"></span>
                            <span className="typing-dot"></span>
                            <span style={{ marginLeft: 8, fontSize: '0.85rem', color: 'var(--text-muted)' }}>Analyzing plot data...</span>
                        </div>
                    )}
                </div>
            </div>

            {/* Quick Actions — 3x2 Grid */}
            <div className="ai-actions-grid six-actions">
                <button className="ai-chip-btn" onClick={handleDraftNotice} disabled={isDrafting || isLoading}>
                    {isDrafting ? <span className="spinner-sm"></span> : (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                            <polyline points="14 2 14 8 20 8"></polyline>
                            <line x1="16" y1="13" x2="8" y2="13"></line>
                            <line x1="16" y1="17" x2="8" y2="17"></line>
                        </svg>
                    )}
                    Draft Notice
                </button>
                <button className="ai-chip-btn" onClick={handleDetectAnomalies} disabled={isLoading}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="11" cy="11" r="8"></circle>
                        <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
                    </svg>
                    Detect Anomalies
                </button>
                <button className="ai-chip-btn" onClick={handleComplianceReport} disabled={isLoading}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 12h-4l-3 9L9 3l-3 9H2"></path>
                    </svg>
                    Compliance Report
                </button>
                <button className="ai-chip-btn" onClick={handleRecommendations} disabled={isLoading}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 11 12 14 22 4"></polyline>
                        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
                    </svg>
                    Recommend Actions
                </button>
                <button className="ai-chip-btn" onClick={() => handleSendMessage("What are the violation risks for this plot?")} disabled={isLoading}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                        <line x1="12" y1="9" x2="12" y2="13"></line>
                        <line x1="12" y1="17" x2="12.01" y2="17"></line>
                    </svg>
                    Explain Risks
                </button>
                <button className="ai-chip-btn" onClick={() => handleSendMessage("Summarize the inspection and verification history.")} disabled={isLoading}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <circle cx="12" cy="12" r="10"></circle>
                        <polyline points="12 6 12 12 16 14"></polyline>
                    </svg>
                    History
                </button>
            </div>

            {/* Chat Area */}
            <div className="ai-chat-interface">
                <div className="chat-messages-area">
                    {messages.map((msg, i) => (
                        <div key={i} className={`chat-bubble-row ${msg.role}`}>
                            <div className="chat-bubble">
                                {msg.isNotice ? (
                                    <div className="legal-notice-preview">
                                        <div className="notice-header">DRAFT LEGAL NOTICE</div>
                                        <pre>{msg.content}</pre>
                                    </div>
                                ) : (
                                    <div className="ai-rendered-content">
                                        {renderMarkdown(msg.content)}
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                    {isLoading && (
                        <div className="chat-bubble-row ai">
                            <div className="chat-bubble loading">
                                <span className="typing-dot"></span>
                                <span className="typing-dot"></span>
                                <span className="typing-dot"></span>
                                <span className="ai-loading-text">{loadingText}</span>
                            </div>
                        </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>

                <div className="chat-input-wrapper">
                    <input
                        className="chat-input-field"
                        type="text"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                        placeholder="Ask about violations, compliance, trends..."
                        disabled={isLoading}
                    />
                    <button
                        className="chat-send-btn"
                        onClick={handleSendMessage}
                        disabled={isLoading || !input.trim()}
                    >
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <line x1="22" y1="2" x2="11" y2="13"></line>
                            <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                        </svg>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AIAnalyst;
