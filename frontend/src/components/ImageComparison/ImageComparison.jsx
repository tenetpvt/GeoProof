import React, { useState, useRef, useCallback } from 'react';

const ImageComparison = ({ beforeImage, afterImage, beforeLabel = "Before", afterLabel = "After", plotId = "" }) => {
    const [sliderPosition, setSliderPosition] = useState(50);
    const [zoomLevel, setZoomLevel] = useState(1);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [imagePosition, setImagePosition] = useState({ x: 0, y: 0 });
    const [loadedCount, setLoadedCount] = useState(0);
    const containerRef = useRef(null);
    const isDragging = useRef(false);
    const isPanning = useRef(false);
    const lastPanPosition = useRef({ x: 0, y: 0 });

    const handleMouseDown = (e) => {
        if (e.target.closest('.slider-handle') || e.target.closest('.comparison-slider')) {
            isDragging.current = true;
        } else if (zoomLevel > 1) {
            isPanning.current = true;
            lastPanPosition.current = { x: e.clientX, y: e.clientY };
        }
    };

    const handleMouseUp = () => {
        isDragging.current = false;
        isPanning.current = false;
    };

    const handleMouseMove = (e) => {
        if (!containerRef.current) return;

        if (isDragging.current) {
            const rect = containerRef.current.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
            setSliderPosition(percentage);
        } else if (isPanning.current && zoomLevel > 1) {
            const deltaX = e.clientX - lastPanPosition.current.x;
            const deltaY = e.clientY - lastPanPosition.current.y;
            lastPanPosition.current = { x: e.clientX, y: e.clientY };

            setImagePosition(prev => ({
                x: Math.max(-100, Math.min(100, prev.x + deltaX / 2)),
                y: Math.max(-50, Math.min(50, prev.y + deltaY / 2))
            }));
        }
    };

    const handleTouchMove = (e) => {
        if (!containerRef.current) return;

        const rect = containerRef.current.getBoundingClientRect();
        const touch = e.touches[0];
        const x = touch.clientX - rect.left;
        const percentage = Math.max(0, Math.min(100, (x / rect.width) * 100));
        setSliderPosition(percentage);
    };

    const handleZoomIn = useCallback(() => {
        setZoomLevel(prev => Math.min(3, prev + 0.5));
    }, []);

    const handleZoomOut = useCallback(() => {
        setZoomLevel(prev => {
            const newZoom = Math.max(1, prev - 0.5);
            if (newZoom === 1) setImagePosition({ x: 0, y: 0 });
            return newZoom;
        });
    }, []);

    const handleReset = useCallback(() => {
        setZoomLevel(1);
        setImagePosition({ x: 0, y: 0 });
        setSliderPosition(50);
    }, []);

    const toggleFullscreen = useCallback(() => {
        setIsFullscreen(prev => !prev);
        if (isFullscreen) {
            setZoomLevel(1);
            setImagePosition({ x: 0, y: 0 });
        }
    }, [isFullscreen]);

    const imageStyle = {
        transform: `scale(${zoomLevel}) translate(${imagePosition.x / zoomLevel}px, ${imagePosition.y / zoomLevel}px)`,
        transition: isPanning.current ? 'none' : 'transform 0.2s ease'
    };

    return (
        <>
            <div className={`image-comparison-container ${isFullscreen ? 'fullscreen' : ''}`}>
                {/* Toolbar */}
                <div className="comparison-toolbar">
                    <div className="comparison-labels">
                        <span className="label-before">{beforeLabel}</span>
                        <span className="label-after">{afterLabel}</span>
                    </div>
                    <div className="comparison-controls">
                        <button
                            className="control-btn"
                            onClick={handleZoomOut}
                            disabled={zoomLevel <= 1}
                            title="Zoom Out"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="11" cy="11" r="8" />
                                <line x1="21" y1="21" x2="16.65" y2="16.65" />
                                <line x1="8" y1="11" x2="14" y2="11" />
                            </svg>
                        </button>
                        <span className="zoom-level">{Math.round(zoomLevel * 100)}%</span>
                        <button
                            className="control-btn"
                            onClick={handleZoomIn}
                            disabled={zoomLevel >= 3}
                            title="Zoom In"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <circle cx="11" cy="11" r="8" />
                                <line x1="21" y1="21" x2="16.65" y2="16.65" />
                                <line x1="11" y1="8" x2="11" y2="14" />
                                <line x1="8" y1="11" x2="14" y2="11" />
                            </svg>
                        </button>
                        <button
                            className="control-btn"
                            onClick={handleReset}
                            title="Reset View"
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                                <path d="M3 3v5h5" />
                            </svg>
                        </button>
                        <button
                            className="control-btn"
                            onClick={toggleFullscreen}
                            title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                        >
                            {isFullscreen ? (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
                                </svg>
                            ) : (
                                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
                                </svg>
                            )}
                        </button>
                    </div>
                </div>

                {/* Image Container */}
                <div
                    ref={containerRef}
                    className="image-comparison"
                    onMouseDown={handleMouseDown}
                    onMouseMove={handleMouseMove}
                    onMouseUp={handleMouseUp}
                    onMouseLeave={handleMouseUp}
                    onTouchMove={handleTouchMove}
                    style={{ cursor: zoomLevel > 1 ? 'grab' : 'default' }}
                >
                    {/* After Image (Background) */}
                    <div className="comparison-image after-image" style={imageStyle}>
                        <img
                            src={afterImage}
                            alt="After"
                            draggable={false}
                            onLoad={() => setLoadedCount(c => c + 1)}
                            onError={() => setLoadedCount(c => c + 1)}
                        />
                    </div>

                    {/* Before Image (Clipped) */}
                    <div
                        className="comparison-image before-image"
                        style={{
                            clipPath: `inset(0 ${100 - sliderPosition}% 0 0)`,
                            ...imageStyle
                        }}
                    >
                        <img
                            src={beforeImage}
                            alt="Before"
                            draggable={false}
                            onLoad={() => setLoadedCount(c => c + 1)}
                            onError={() => setLoadedCount(c => c + 1)}
                        />
                    </div>

                    {loadedCount < 2 && (
                        <div style={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            background: 'rgba(15, 23, 42, 0.72)',
                            color: '#cbd5e1',
                            fontSize: '0.78rem',
                            gap: '8px',
                            zIndex: 5,
                            pointerEvents: 'none'
                        }}>
                            <div className="spinner" style={{ width: '16px', height: '16px', borderWidth: '2px' }}></div>
                            Loading satellite imagery...
                        </div>
                    )}

                    {/* Slider */}
                    <div
                        className="comparison-slider"
                        style={{ left: `${sliderPosition}%` }}
                        onMouseDown={(e) => { e.stopPropagation(); isDragging.current = true; }}
                        onTouchStart={(e) => { e.stopPropagation(); isDragging.current = true; }}
                    >
                        <div className="slider-line"></div>
                        <div className="slider-handle">
                            <svg viewBox="0 0 24 24" fill="currentColor">
                                <path d="M8 5v14l-5-7 5-7zm8 0v14l5-7-5-7z" />
                            </svg>
                        </div>
                    </div>

                    {/* Zoom indicator */}
                    {zoomLevel > 1 && (
                        <div className="zoom-indicator">
                            🔍 {Math.round(zoomLevel * 100)}% - Drag to pan
                        </div>
                    )}
                </div>

                {/* Instructions */}
                <div className="comparison-instructions">
                    {zoomLevel > 1 ? '← Drag to pan • Scroll to compare →' : '← Drag slider to compare →'}
                </div>
            </div>

            {/* Fullscreen Overlay */}
            {isFullscreen && (
                <div className="fullscreen-overlay" onClick={toggleFullscreen}>
                    <div className="fullscreen-close" title="Close">✕</div>
                </div>
            )}
        </>
    );
};

export default ImageComparison;
