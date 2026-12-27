import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, FileText, Search, BarChart3, CheckSquare, AlertTriangle, Clock, Send } from 'lucide-react';
import api from '../../api/axios';

const AIAnalyst = ({ plot }) => {
    const [summary, setSummary] = useState('');
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [loadingText, setLoadingText] = useState('Processing...');
    const [isDrafting, setIsDrafting] = useState(false);
    const messagesEndRef = useRef(null);

    const buildPayload = () => {
        const allotted = Number(plot.allotted_area_sqm ?? plot.total_area ?? 0);
        const used = Number(plot.actual_used_area_sqm ?? 0);
        const utilization = allotted > 0 ? (used / allotted) * 100 : 0;
        return {
            plot_id: plot.plot_id,
            status: plot.db_status || plot.status || 'compliant',
            industry_name: plot.industry_name || plot.plot_id || 'Industrial Unit',
            industry_type: plot.industry_type || '',
            industrial_area: plot.industrial_area || plot.location || plot.district || '',
            sector: plot.sector || '',
            allotted_area_sqm: allotted,
            used_area_sqm: used,
            utilization_percentage: parseFloat(utilization.toFixed(2)),
            lease_paid: plot.lease_paid ?? true,
            water_charges_paid: plot.water_charges_paid ?? true,
            other_dues_clear: plot.other_dues_clear ?? true,
            last_inspection_date: plot.last_inspection_date ? new Date(plot.last_inspection_date).toISOString().split('T')[0] : null,
            allotment_date: plot.allotment_date ? new Date(plot.allotment_date).toISOString().split('T')[0] : null,
        };
    };

    useEffect(() => {
        setSummary('');
        setMessages([]);
        api.post('/ai/analyze', buildPayload())
            .then(res => {
                setSummary(res.data.summary);
            })
            .catch(err => {
                setSummary(err.response?.status === 429 ? 'AI quota overloaded. Try again shortly.' : 'AI Analysis unavailable.');
            });
    }, [plot.plot_id, plot.id]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const renderMarkdown = (text) => {
        if (!text) return null;
        const escapeHtml = (str) =>
            str
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        const formatInline = (str) =>
            escapeHtml(str)
                .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
                .replace(/\*(.*?)\*/g, '<em>$1</em>');
        return text.split('\n').map((line, i) => {
            const trimmed = line.trim();
            if (!trimmed) return <br key={i} />;
            const bulletMatch = trimmed.match(/^[-•*]\s+(.*)$/);
            if (bulletMatch) {
                return (
                    <div key={i} className="ai-list-item">
                        <span className="ai-bullet">›</span>
                        <span dangerouslySetInnerHTML={{ __html: formatInline(bulletMatch[1]) }} />
                    </div>
                );
            }
            const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
            if (numMatch) {
                return (
                    <div key={i} className="ai-list-item">
                        <span className="ai-bullet mono">{numMatch[1]}.</span>
                        <span dangerouslySetInnerHTML={{ __html: formatInline(numMatch[2]) }} />
                    </div>
                );
            }
            return <p key={i} className="ai-text-line" dangerouslySetInnerHTML={{ __html: formatInline(line) }} />;
        });
    };

    const handleSendMessage = async (text = null) => {
        const messageText = typeof text === 'string' ? text : input;
        if (!messageText.trim()) return;
        setMessages(prev => [...prev, { role: 'user', content: messageText }]);
        setInput('');
        setIsLoading(true);
        setLoadingText('Analyzing parcel telemetry...');
        try {
            const payload = buildPayload();
            const res = await api.post('/ai/chat', {
                query: messageText,
                plot_id: plot.plot_id,
                context: { ...payload, utilization: `${payload.utilization_percentage}%` },
                history: [
                    ...(summary ? [{ role: 'ai', content: summary }] : []),
                    ...messages.slice(-5).map(m => ({ role: m.role, content: m.content })),
                ],
            });
            setMessages(prev => [...prev, { role: 'ai', content: res.data.response }]);
        } catch (err) {
            const msg = err.response?.status === 429
                ? (err.response?.data?.detail || 'Rate limit reached. Wait a moment and retry.')
                : 'Error processing request.';
            setMessages(prev => [...prev, { role: 'ai', content: msg }]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleDraftNotice = async () => {
        setIsDrafting(true);
        try {
            const res = await api.post('/ai/draft-notice', buildPayload());
            setMessages(prev => [...prev, { role: 'ai', content: res.data.notice, isNotice: true }]);
        } finally {
            setIsDrafting(false);
        }
    };

    const handleDetectAnomalies = async () => {
        setIsLoading(true);
        setLoadingText('Scanning anomalies...');
        setMessages(prev => [...prev, { role: 'user', content: 'Run anomaly scan' }]);
        try {
            const data = (await api.post('/ai/anomalies', buildPayload())).data;
            let content = `**Anomaly Report** (Risk: ${data.risk_score || '?'}/10)\n\n`;
            if (data.anomalies?.length) {
                data.anomalies.forEach(a => {
                    content += `- **${a.title}** (${a.severity}): ${a.description}\n`;
                });
            } else {
                content += 'No critical anomalies detected.\n';
            }
            if (data.overall_assessment) content += `\n**Assessment:** ${data.overall_assessment}`;
            setMessages(prev => [...prev, { role: 'ai', content }]);
        } catch {
            setMessages(prev => [...prev, { role: 'ai', content: 'Anomaly scan failed.' }]);
        } finally {
            setIsLoading(false);
        }
    };

    const handleRecommendations = async () => {
        setIsLoading(true);
        setLoadingText('Drafting action plan...');
        setMessages(prev => [...prev, { role: 'user', content: 'Generate action plan' }]);
        try {
            const data = (await api.post('/ai/recommend', buildPayload())).data;
            let content = '**Recommended Actions:**\n\n';
            (data.recommendations || []).forEach((r, i) => {
                content += `${i + 1}. **${r.action}** (${r.urgency?.replace('_', ' ')}) — ${r.description}\n`;
            });
            setMessages(prev => [...prev, { role: 'ai', content }]);
        } catch {
            setMessages(prev => [...prev, { role: 'ai', content: 'Could not generate recommendations.' }]);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="ai-analyst-container">
            <div className={`ai-summary-card ${summary.includes('unavailable') || summary.includes('overloaded') ? 'error' : ''}`}>
                <div className="ai-summary-header">
                    <Sparkles size={13} style={{ color: 'var(--accent)' }} />
                    <span className="ai-summary-title">Gemini Analyst // {plot.plot_id}</span>
                </div>
                <div className="ai-summary-content">
                    {summary ? renderMarkdown(summary) : (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="typing-dot" />
                            <span className="typing-dot" />
                            <span className="micro-label">Compiling summary...</span>
                        </div>
                    )}
                </div>
            </div>

            <div className="ai-actions-grid">
                <button type="button" className="ai-chip-btn" onClick={handleDraftNotice} disabled={isDrafting || isLoading}>
                    <FileText size={12} /> {isDrafting ? 'Drafting...' : 'Draft Notice'}
                </button>
                <button type="button" className="ai-chip-btn" onClick={handleDetectAnomalies} disabled={isLoading}>
                    <Search size={12} /> Anomalies
                </button>
                <button type="button" className="ai-chip-btn" onClick={handleRecommendations} disabled={isLoading}>
                    <CheckSquare size={12} /> Action Plan
                </button>
                <button type="button" className="ai-chip-btn" onClick={() => handleSendMessage('Generate a structured compliance assessment using satellite scan metrics.')} disabled={isLoading}>
                    <BarChart3 size={12} /> Assessment
                </button>
                <button type="button" className="ai-chip-btn" onClick={() => handleSendMessage('What are the main violation risks for this plot?')} disabled={isLoading}>
                    <AlertTriangle size={12} /> Risks
                </button>
                <button type="button" className="ai-chip-btn" onClick={() => handleSendMessage('Summarize the inspection and verification history.')} disabled={isLoading}>
                    <Clock size={12} /> History
                </button>
            </div>

            <div className="ai-chat-interface">
                <div className="chat-messages-area">
                    {messages.length === 0 && !isLoading && (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '6px 2px', lineHeight: 1.5 }}>
                            Run a quick action above or ask a follow-up question about this plot.
                        </div>
                    )}
                    {messages.map((msg, i) => (
                        <div key={i} className={`chat-bubble-row ${msg.role}`}>
                            <div className="chat-bubble">
                                {msg.isNotice ? (
                                    <div className="legal-notice-preview">
                                        <div className="notice-header">SHOW CAUSE NOTICE DRAFT</div>
                                        <pre>{msg.content}</pre>
                                    </div>
                                ) : (
                                    renderMarkdown(msg.content)
                                )}
                            </div>
                        </div>
                    ))}
                    {isLoading && (
                        <div className="chat-bubble-row ai">
                            <div className="chat-bubble">
                                <span className="typing-dot" />
                                <span className="micro-label" style={{ marginLeft: 4 }}>{loadingText}</span>
                            </div>
                        </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>
                <div className="chat-input-wrapper">
                    <input
                        className="chat-input-field"
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                        placeholder="Query plot data, NDVI, dues..."
                        disabled={isLoading}
                    />
                    <button type="button" className="chat-send-btn" onClick={() => handleSendMessage()} disabled={isLoading || !input.trim()}>
                        <Send size={13} />
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AIAnalyst;
