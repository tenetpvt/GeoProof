import React, { useEffect, useRef } from 'react';
import { useTheme } from '../../context/ThemeContext';

const TrendChart = ({ data, title, color = 'var(--accent)', height = 190 }) => {
    const canvasRef = useRef(null);
    const { theme } = useTheme();

    useEffect(() => {
        if (!canvasRef.current || !data || data.length === 0) return;

        const styles = getComputedStyle(document.documentElement);
        const gridColor = styles.getPropertyValue('--border').trim() || '#cbc6ba';
        const labelColor = styles.getPropertyValue('--text-muted').trim() || '#767268';
        const surfaceColor = styles.getPropertyValue('--bg-panel').trim() || '#f5f3ee';
        const strokeColor = color.startsWith('var(')
            ? styles.getPropertyValue(color.slice(4, -1)).trim() || '#e0430a'
            : color;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const dpr = window.devicePixelRatio || 1;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const width = rect.width;
        const chartHeight = rect.height;
        const padding = { top: 16, right: 16, bottom: 32, left: 52 };
        const chartWidth = width - padding.left - padding.right;
        const chartArea = chartHeight - padding.top - padding.bottom;

        ctx.clearRect(0, 0, width, chartHeight);

        const values = data.map(d => d.value);
        const maxValue = Math.max(...values, 1) * 1.12;

        ctx.strokeStyle = gridColor;
        ctx.lineWidth = 1;
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.fillStyle = labelColor;
        ctx.textAlign = 'right';

        for (let i = 0; i <= 4; i++) {
            const y = Math.round(padding.top + (i / 4) * chartArea) + 0.5;
            ctx.beginPath();
            ctx.setLineDash(i === 4 ? [] : [3, 3]);
            ctx.moveTo(padding.left, y);
            ctx.lineTo(width - padding.right, y);
            ctx.stroke();

            const val = maxValue - (i / 4) * maxValue;
            const formatted = val >= 1000 ? `${(val / 1000).toFixed(0)}k` : Math.round(val).toString();
            ctx.fillText(formatted, padding.left - 8, y + 3);
        }
        ctx.setLineDash([]);

        // Area fill
        ctx.beginPath();
        ctx.moveTo(padding.left, chartHeight - padding.bottom);
        data.forEach((pt, idx) => {
            const x = padding.left + (idx / Math.max(data.length - 1, 1)) * chartWidth;
            const y = padding.top + ((maxValue - pt.value) / maxValue) * chartArea;
            ctx.lineTo(x, y);
        });
        ctx.lineTo(padding.left + chartWidth, chartHeight - padding.bottom);
        ctx.closePath();
        ctx.globalAlpha = theme === 'dark' ? 0.16 : 0.11;
        ctx.fillStyle = strokeColor;
        ctx.fill();
        ctx.globalAlpha = 1;

        // Line
        ctx.beginPath();
        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = 2;
        ctx.lineJoin = 'round';
        data.forEach((pt, idx) => {
            const x = padding.left + (idx / Math.max(data.length - 1, 1)) * chartWidth;
            const y = padding.top + ((maxValue - pt.value) / maxValue) * chartArea;
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();

        // Points
        data.forEach((pt, idx) => {
            const x = padding.left + (idx / Math.max(data.length - 1, 1)) * chartWidth;
            const y = padding.top + ((maxValue - pt.value) / maxValue) * chartArea;
            ctx.beginPath();
            ctx.arc(x, y, 3, 0, Math.PI * 2);
            ctx.fillStyle = strokeColor;
            ctx.fill();
            ctx.strokeStyle = surfaceColor;
            ctx.lineWidth = 1.5;
            ctx.stroke();
        });

        // X Labels
        ctx.fillStyle = labelColor;
        ctx.textAlign = 'center';
        const step = Math.max(1, Math.ceil(data.length / 6));
        data.forEach((pt, idx) => {
            if (idx % step === 0 || idx === data.length - 1) {
                const x = padding.left + (idx / Math.max(data.length - 1, 1)) * chartWidth;
                ctx.fillText(pt.label, x, chartHeight - 10);
            }
        });
    }, [data, color, theme]);

    return (
        <div className="trend-chart">
            <h4 className="chart-title">{title}</h4>
            <canvas ref={canvasRef} style={{ width: '100%', height: `${height}px`, display: 'block' }} />
        </div>
    );
};

export default TrendChart;
