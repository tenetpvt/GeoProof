import React, { useState, useEffect, useRef } from 'react';
import api from '../../api/axios';

const AIAnalyst = ({ plot }) => {
    const [summary, setSummary] = useState('');
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isDrafting, setIsDrafting] = useState(false);
    const messagesEndRef = useRef(null);

    useEffect(() => {
        // Fetch initial summary only if not already present
        const fetchSummary = async () => {
            if (summary) return; // Prevent redundant calls

            try {
                // Construct payload matching backend PlotData schema
                const utilization = plot.allotted_area_sqm > 0
                    ? ((plot.actual_used_area_sqm || 0) / plot.allotted_area_sqm) * 100
                    : 0;

                const aiPayload = {
                    plot_id: plot.plot_id,
                    status: plot.status,
                    industry_name: plot.industry_name,
                    allotted_area_sqm: plot.allotted_area_sqm,
                    used_area_sqm: plot.actual_used_area_sqm || 0,
                    utilization_percentage: utilization.toFixed(2),
                    lease_paid: Boolean(plot.lease_paid),
                    water_charges_paid: Boolean(plot.water_charges_paid),
                    other_dues_clear: Boolean(plot.other_dues_clear),
                    last_inspection_date: plot.last_inspection_date ? new Date(plot.last_inspection_date).toISOString().split('T')[0] : null
                };

                const response = await api.post('/ai/analyze', aiPayload);
                setSummary(response.data.summary);
                // Add initial AI greeting
                setMessages([
                    { role: 'ai', content: `Hello! I've analyzed plot ${plot.plot_id}. ${response.data.summary}` }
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
    }, [plot]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const handleSendMessage = async () => {
        if (!input.trim()) return;

        const userMsg = { role: 'user', content: input };
        setMessages(prev => [...prev, userMsg]);
        setInput('');
        setIsLoading(true);

        try {
            // Context preparation
            const context = {
                plot_id: plot.plot_id,
                industry: plot.industry_name,
                status: plot.status,
                utilization: `${((plot.actual_used_area_sqm / plot.allotted_area_sqm) * 100).toFixed(1)}%`,
                dues: {
                    lease: plot.lease_paid ? 'Paid' : 'Pending',
                    water: plot.water_charges_paid ? 'Paid' : 'Pending'
                },
                inspection: plot.last_inspection_date
            };

            const response = await api.post('/ai/chat', {
                query: userMsg.content,
                context: context,
                history: messages.map(m => ({ role: m.role, content: m.content }))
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
            const response = await api.post('/ai/draft-notice', plot);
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

    return (
        <div className="ai-analyst-container">
            {/* Header / Summary */}
            <div className={`ai-summary-card ${summary.includes("Unavailable") ? "error" : ""}`}>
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
                    <span className="ai-summary-title">Executive Summary</span>
                </div>
                <div className="ai-summary-content">
                    {summary || "Analyzing plot data..."}
                </div>
            </div>

            {/* Quick Actions */}
            <div className="ai-actions-grid">
                <button
                    className="ai-chip-btn"
                    onClick={handleDraftNotice}
                    disabled={isDrafting}
                >
                    {isDrafting ? <span className="spinner-sm"></span> : (
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                            <polyline points="14 2 14 8 20 8"></polyline>
                            <line x1="16" y1="13" x2="8" y2="13"></line>
                            <line x1="16" y1="17" x2="8" y2="17"></line>
                            <polyline points="10 9 9 9 8 9"></polyline>
                        </svg>
                    )}
                    Draft Notice
                </button>
                <button
                    className="ai-chip-btn"
                    onClick={() => setInput("Explain the violation risks?")}
                >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                        <line x1="12" y1="9" x2="12" y2="13"></line>
                        <line x1="12" y1="17" x2="12.01" y2="17"></line>
                    </svg>
                    Explain Risks
                </button>
                <button
                    className="ai-chip-btn"
                    onClick={() => setInput("When was the last inspection?")}
                >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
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
                                    msg.content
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
                        placeholder="Ask AI assistant..."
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
