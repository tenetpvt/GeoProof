import React, { useEffect, useRef } from 'react';

const TrendChart = ({ data, title, color = '#3b82f6', height = 200 }) => {
    const canvasRef = useRef(null);

    useEffect(() => {
        if (!canvasRef.current || !data || data.length === 0) return;

        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        const rect = canvas.getBoundingClientRect();

        // Set canvas size for high DPI
        const dpr = window.devicePixelRatio || 1;
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        ctx.scale(dpr, dpr);

        const width = rect.width;
        const chartHeight = rect.height;
        const padding = { top: 20, right: 20, bottom: 40, left: 50 };
        const chartWidth = width - padding.left - padding.right;
        const chartArea = chartHeight - padding.top - padding.bottom;

        // Clear canvas
        ctx.clearRect(0, 0, width, chartHeight);

        // Find min/max values
        const values = data.map(d => d.value);
        const maxValue = Math.max(...values) * 1.1;
        const minValue = 0;

        // Draw grid lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
        ctx.lineWidth = 1;
        for (let i = 0; i <= 4; i++) {
            const y = padding.top + (i / 4) * chartArea;
            ctx.beginPath();
            ctx.moveTo(padding.left, y);
            ctx.lineTo(width - padding.right, y);
            ctx.stroke();

            // Y-axis labels
            const value = maxValue - (i / 4) * (maxValue - minValue);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
            ctx.font = '11px system-ui';
            ctx.textAlign = 'right';
            ctx.fillText(Math.round(value).toString(), padding.left - 10, y + 4);
        }

        // Draw area fill
        const gradient = ctx.createLinearGradient(0, padding.top, 0, chartHeight - padding.bottom);
        gradient.addColorStop(0, color + '40');
        gradient.addColorStop(1, color + '05');

        ctx.beginPath();
        ctx.moveTo(padding.left, chartHeight - padding.bottom);

        data.forEach((point, index) => {
            const x = padding.left + (index / (data.length - 1)) * chartWidth;
            const y = padding.top + ((maxValue - point.value) / (maxValue - minValue)) * chartArea;

            if (index === 0) {
                ctx.lineTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        });

        ctx.lineTo(padding.left + chartWidth, chartHeight - padding.bottom);
        ctx.closePath();
        ctx.fillStyle = gradient;
        ctx.fill();

        // Draw line
        ctx.beginPath();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.5;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        data.forEach((point, index) => {
            const x = padding.left + (index / (data.length - 1)) * chartWidth;
            const y = padding.top + ((maxValue - point.value) / (maxValue - minValue)) * chartArea;

            if (index === 0) {
                ctx.moveTo(x, y);
            } else {
                ctx.lineTo(x, y);
            }
        });
        ctx.stroke();

        // Draw data points
        data.forEach((point, index) => {
            const x = padding.left + (index / (data.length - 1)) * chartWidth;
            const y = padding.top + ((maxValue - point.value) / (maxValue - minValue)) * chartArea;

            ctx.beginPath();
            ctx.arc(x, y, 4, 0, Math.PI * 2);
            ctx.fillStyle = color;
            ctx.fill();
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 2;
            ctx.stroke();
        });

        // Draw X-axis labels
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.font = '11px system-ui';
        ctx.textAlign = 'center';

        data.forEach((point, index) => {
            if (index % Math.ceil(data.length / 6) === 0 || index === data.length - 1) {
                const x = padding.left + (index / (data.length - 1)) * chartWidth;
                ctx.fillText(point.label, x, chartHeight - 10);
            }
        });

    }, [data, color]);

    return (
        <div className="trend-chart">
            <h4 className="chart-title">{title}</h4>
            <canvas
                ref={canvasRef}
                style={{ width: '100%', height: `${height}px` }}
            />
        </div>
    );
};

export default TrendChart;
