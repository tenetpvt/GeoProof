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
                const response = await api.post('/ai/analyze', plot);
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
                    <div className="ai-avatar-icon">🤖</div>
                    <span className="ai-summary-title">AI Executive Summary</span>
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
                    {isDrafting ? <span className="spinner-sm"></span> : '📝'}
                    Draft Legal Notice
                </button>
                <button
                    className="ai-chip-btn"
                    onClick={() => setInput("Explain the violation risks?")}
                >
                    ⚠️ Explain Risks
                </button>
                <button
                    className="ai-chip-btn"
                    onClick={() => setInput("When was the last inspection?")}
                >
                    📅 Inspection History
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
                                        <div className="notice-header">DRAFT NOTICE PREVIEW</div>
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
                        placeholder="Ask AI about this plot..."
                        disabled={isLoading}
                    />
                    <button
                        className="chat-send-btn"
                        onClick={handleSendMessage}
                        disabled={isLoading || !input.trim()}
                    >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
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
