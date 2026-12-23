import React, { useEffect, useState } from 'react';

const CHARS = ' .·:-=+*#%@';

const generateTopoFrame = (cols, rows, phase) => {
    const lines = [];
    for (let y = 0; y < rows; y++) {
        let row = '';
        for (let x = 0; x < cols; x++) {
            const nx = (x / cols) * 4.2 - 2.1;
            const ny = (y / rows) * 3.0 - 1.5;
            const h1 = Math.sin(nx * 1.9 + phase * 0.5) * Math.cos(ny * 2.1 - phase * 0.35);
            const h2 = Math.sin(Math.hypot(nx - 0.5, ny + 0.25) * 3.4 - phase * 0.8) * 0.6;
            const h3 = Math.cos(nx * 0.9 - ny * 1.4 + phase * 0.25) * 0.45;
            const val = (h1 + h2 + h3 + 2.05) / 4.1;
            // Emphasize contour bands
            const contour = Math.abs(((val * 6.0) % 1) - 0.5);
            if (contour < 0.09) {
                row += '─';
            } else {
                const idx = Math.max(0, Math.min(CHARS.length - 1, Math.floor(val * CHARS.length)));
                row += CHARS[idx];
            }
        }
        lines.push(row);
    }
    return lines.join('\n');
};

const AsciiTopo = ({ cols = 58, rows = 16 }) => {
    const [frame, setFrame] = useState(() => generateTopoFrame(cols, rows, 0));

    useEffect(() => {
        const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (reduced) return;

        let t = 0;
        const id = setInterval(() => {
            t += 0.14;
            setFrame(generateTopoFrame(cols, rows, t));
        }, 120);
        return () => clearInterval(id);
    }, [cols, rows]);

    return (
        <pre className="ascii-topo-pre" aria-hidden="true">
            {frame}
        </pre>
    );
};

export default AsciiTopo;
