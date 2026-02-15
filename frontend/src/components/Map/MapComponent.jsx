import React, { useEffect, useRef, useState, useCallback } from 'react';
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import OSM from 'ol/source/OSM';
import XYZ from 'ol/source/XYZ';
import { fromLonLat, toLonLat } from 'ol/proj';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import Polygon from 'ol/geom/Polygon';
import { Style, Fill, Stroke, Circle as CircleStyle, Text } from 'ol/style';
import Overlay from 'ol/Overlay';
import Draw from 'ol/interaction/Draw';
import Modify from 'ol/interaction/Modify';
import { getArea } from 'ol/sphere';
import 'ol/ol.css';

const STATUS_COLORS = {
    compliant: '#10b981',
    violation: '#ef4444',
    underutilized: '#f59e0b'
};

const MapComponent = ({ plots, onPlotSelect, selectedPlot, isDrawing, onEncroachmentDrawn, encroachmentBoundary }) => {
    const mapRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const vectorSourceRef = useRef(null);
    const popupRef = useRef(null);
    const overlayRef = useRef(null);

    // Hover tooltip refs
    const hoverTooltipRef = useRef(null);
    const hoverOverlayRef = useRef(null);

    // Drawing refs
    const drawSourceRef = useRef(null);
    const drawInteractionRef = useRef(null);
    const modifyInteractionRef = useRef(null);
    const areaOverlayRef = useRef(null);
    const areaTooltipRef = useRef(null);

    const [activeLayer, setActiveLayer] = useState('osm');
    const [showAllotment, setShowAllotment] = useState(true);

    // Initialize map
    useEffect(() => {
        if (!mapRef.current || mapInstanceRef.current) return;

        // Vector source for plots
        vectorSourceRef.current = new VectorSource();

        // Draw source for encroachment polygons
        drawSourceRef.current = new VectorSource();

        // OSM base layer
        const osmLayer = new TileLayer({
            source: new OSM(),
            visible: true,
            properties: { name: 'osm' }
        });

        // Satellite layer (using ESRI World Imagery - free)
        const satelliteLayer = new TileLayer({
            source: new XYZ({
                url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
                attributions: 'Tiles © Esri'
            }),
            visible: false,
            properties: { name: 'satellite' }
        });

        // Vector layer for plots
        const vectorLayer = new VectorLayer({
            source: vectorSourceRef.current,
            style: (feature) => createPlotStyle(feature),
            properties: { name: 'plots' }
        });

        // Draw layer for encroachment polygons
        const drawLayer = new VectorLayer({
            source: drawSourceRef.current,
            style: new Style({
                stroke: new Stroke({
                    color: '#ff6b35',
                    width: 3,
                    lineDash: [10, 6]
                }),
                fill: new Fill({
                    color: 'rgba(255, 107, 53, 0.2)'
                }),
                image: new CircleStyle({
                    radius: 6,
                    fill: new Fill({ color: '#ff6b35' }),
                    stroke: new Stroke({ color: '#ffffff', width: 2 })
                })
            }),
            properties: { name: 'draw' }
        });

        // Create map
        const map = new Map({
            target: mapRef.current,
            layers: [osmLayer, satelliteLayer, vectorLayer, drawLayer],
            view: new View({
                center: fromLonLat([81.6296, 21.2514]), // Raipur, Chhattisgarh
                zoom: 11
            })
        });

        // Create popup overlay
        overlayRef.current = new Overlay({
            element: popupRef.current,
            positioning: 'bottom-center',
            offset: [0, -15],
            autoPan: true
        });
        map.addOverlay(overlayRef.current);

        // Create Hover Tooltip Overlay
        const hoverTooltip = document.createElement('div');
        hoverTooltip.className = 'hover-tooltip';
        hoverTooltip.style.cssText = `
            padding: 6px 10px;
            background: rgba(15, 23, 42, 0.9);
            color: #fff;
            border-radius: 4px;
            font-size: 11px;
            pointer-events: none;
            white-space: nowrap;
            border: 1px solid rgba(255,255,255,0.1);
            backdrop-filter: blur(4px);
            z-index: 1000;
        `;
        hoverTooltipRef.current = hoverTooltip;
        hoverOverlayRef.current = new Overlay({
            element: hoverTooltip,
            offset: [10, 0],
            positioning: 'center-left'
        });
        map.addOverlay(hoverOverlayRef.current);

        // Create area tooltip overlay
        const areaTooltip = document.createElement('div');
        areaTooltip.className = 'area-tooltip';
        areaTooltip.style.cssText = `
            padding: 6px 12px;
            background: rgba(30, 41, 59, 0.95);
            color: #ff6b35;
            border-radius: 6px;
            font-size: 13px;
            font-weight: 600;
            border: 1px solid #ff6b35;
            pointer-events: none;
            white-space: nowrap;
        `;
        areaTooltipRef.current = areaTooltip;

        areaOverlayRef.current = new Overlay({
            element: areaTooltip,
            positioning: 'bottom-center',
            offset: [0, -15]
        });
        map.addOverlay(areaOverlayRef.current);

        // Click handler
        map.on('click', (evt) => {
            // Don't handle plot clicks while drawing
            if (drawInteractionRef.current) return;

            const feature = map.forEachFeatureAtPixel(evt.pixel, (f) => f);
            if (feature) {
                const plotData = feature.get('plotData');
                if (plotData) {
                    onPlotSelect(plotData);
                    overlayRef.current.setPosition(evt.coordinate);
                    popupRef.current.innerHTML = `
                        <div style="padding: 8px; background: #1e293b; border-radius: 6px; border: 1px solid #334155;">
                            <strong style="color: #f1f5f9;">${plotData.plot_id}</strong>
                            <br/>
                            <span style="color: #94a3b8; font-size: 12px;">${plotData.industry_name}</span>
                        </div>
                    `;
                }
            } else {
                overlayRef.current.setPosition(undefined);
            }
        });

        // Pointer cursor and tooltip on hover
        map.on('pointermove', (evt) => {
            if (drawInteractionRef.current) return;
            const pixel = map.getEventPixel(evt.originalEvent);
            const hit = map.hasFeatureAtPixel(pixel);

            map.getTargetElement().style.cursor = hit ? 'pointer' : '';

            // Handle hover tooltip
            const feature = map.forEachFeatureAtPixel(pixel, (f) => f);

            if (feature) {
                const plotData = feature.get('plotData');
                if (plotData) {
                    hoverOverlayRef.current.setPosition(evt.coordinate);
                    hoverTooltipRef.current.innerHTML = `
                        <div style="font-weight:600;">${plotData.plot_id}</div>
                        <div style="color:#94a3b8;">${plotData.industry_name}</div>
                        ${plotData.status === 'violation' ? '<div style="color:#ef4444; margin-top:2px;">⚠️ Violation</div>' : ''}
                    `;
                    hoverTooltipRef.current.style.display = 'block';
                } else {
                    hoverOverlayRef.current.setPosition(undefined);
                }
            } else {
                hoverOverlayRef.current.setPosition(undefined);
            }
        });

        mapInstanceRef.current = map;

        // Force map to update its size after DOM is ready
        setTimeout(() => {
            map.updateSize();
        }, 100);

        // Also update on window resize
        const handleResize = () => map.updateSize();
        window.addEventListener('resize', handleResize);

        return () => {
            window.removeEventListener('resize', handleResize);
            map.setTarget(null);
            mapInstanceRef.current = null;
        };
    }, []);

    // Update plots on map
    useEffect(() => {
        if (!vectorSourceRef.current || !plots) return;

        vectorSourceRef.current.clear();

        plots.forEach((plot) => {
            try {
                // Create point feature for each plot
                const coords = fromLonLat([plot.center_lng, plot.center_lat]);

                const feature = new Feature({
                    geometry: new Point(coords),
                    plotData: plot
                });

                vectorSourceRef.current.addFeature(feature);

                // If coordinates exist, add polygon
                if (plot.coordinates) {
                    const polygonCoords = JSON.parse(plot.coordinates);
                    if (polygonCoords && polygonCoords.length > 0) {
                        const transformedCoords = polygonCoords.map(coord => fromLonLat(coord));
                        const polygonFeature = new Feature({
                            geometry: new Polygon([transformedCoords]),
                            plotData: plot,
                            isPolygon: true
                        });
                        vectorSourceRef.current.addFeature(polygonFeature);

                        // Add Encroachment Overlay if exists
                        if (plot.encroachment_coordinates) {
                            try {
                                const encCoords = JSON.parse(plot.encroachment_coordinates);
                                if (encCoords && encCoords.length > 0) {
                                    const trEncCoords = encCoords.map(c => fromLonLat(c));
                                    const encFeature = new Feature({
                                        geometry: new Polygon([trEncCoords]),
                                        plotData: plot,
                                        isEncroachmentOverlay: true
                                    });
                                    vectorSourceRef.current.addFeature(encFeature);
                                }
                            } catch (e) {
                                console.warn("Error parsing encroachment:", e);
                            }
                        }
                    }
                }
            } catch (e) {
                console.warn('Error adding plot:', plot.plot_id, e);
            }
        });
    }, [plots]);

    // Handle drawing mode toggle
    useEffect(() => {
        const map = mapInstanceRef.current;
        if (!map) return;

        if (isDrawing) {
            // Clear previous drawings
            drawSourceRef.current.clear();
            areaOverlayRef.current.setPosition(undefined);

            // Add Draw interaction
            const drawInteraction = new Draw({
                source: drawSourceRef.current,
                type: 'Polygon',
                style: new Style({
                    stroke: new Stroke({
                        color: '#ff6b35',
                        width: 2,
                        lineDash: [10, 6]
                    }),
                    fill: new Fill({
                        color: 'rgba(255, 107, 53, 0.15)'
                    }),
                    image: new CircleStyle({
                        radius: 5,
                        fill: new Fill({ color: '#ff6b35' }),
                        stroke: new Stroke({ color: '#fff', width: 2 })
                    })
                })
            });

            drawInteraction.on('drawend', (evt) => {
                const geometry = evt.feature.getGeometry();

                // Calculate area using geodesic measurement
                const areaSqM = Math.abs(getArea(geometry, { projection: 'EPSG:3857' }));

                // Get coordinates in lon/lat for storage
                const coords = geometry.getCoordinates()[0].map(coord => {
                    const lonlat = toLonLat(coord);
                    return [Math.round(lonlat[0] * 10000000) / 10000000, Math.round(lonlat[1] * 10000000) / 10000000];
                });

                // Show area tooltip at the centroid
                const extent = geometry.getExtent();
                const center = [(extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2];
                areaTooltipRef.current.textContent = `Area: ${areaSqM.toFixed(1)} m²`;
                areaOverlayRef.current.setPosition(center);

                // Remove draw interaction, add modify
                map.removeInteraction(drawInteraction);
                drawInteractionRef.current = null;

                const modifyInteraction = new Modify({
                    source: drawSourceRef.current,
                    style: new Style({
                        image: new CircleStyle({
                            radius: 6,
                            fill: new Fill({ color: '#ff6b35' }),
                            stroke: new Stroke({ color: '#fff', width: 2 })
                        })
                    })
                });

                modifyInteraction.on('modifyend', (modEvt) => {
                    // Recalculate area after modification
                    const features = drawSourceRef.current.getFeatures();
                    if (features.length > 0) {
                        const modGeom = features[0].getGeometry();
                        const newArea = Math.abs(getArea(modGeom, { projection: 'EPSG:3857' }));
                        const newCoords = modGeom.getCoordinates()[0].map(c => {
                            const ll = toLonLat(c);
                            return [Math.round(ll[0] * 10000000) / 10000000, Math.round(ll[1] * 10000000) / 10000000];
                        });

                        const ext = modGeom.getExtent();
                        const ctr = [(ext[0] + ext[2]) / 2, (ext[1] + ext[3]) / 2];
                        areaTooltipRef.current.textContent = `Area: ${newArea.toFixed(1)} m²`;
                        areaOverlayRef.current.setPosition(ctr);

                        if (onEncroachmentDrawn) {
                            onEncroachmentDrawn(newCoords, newArea);
                        }
                    }
                });

                map.addInteraction(modifyInteraction);
                modifyInteractionRef.current = modifyInteraction;

                // Callback with data
                if (onEncroachmentDrawn) {
                    onEncroachmentDrawn(coords, areaSqM);
                }
            });

            map.addInteraction(drawInteraction);
            drawInteractionRef.current = drawInteraction;

            // Change cursor
            map.getTargetElement().style.cursor = 'crosshair';

        } else {
            // Remove interactions
            if (drawInteractionRef.current) {
                map.removeInteraction(drawInteractionRef.current);
                drawInteractionRef.current = null;
            }
            if (modifyInteractionRef.current) {
                map.removeInteraction(modifyInteractionRef.current);
                modifyInteractionRef.current = null;
            }
            // Clear drawn features and tooltip
            drawSourceRef.current.clear();
            areaOverlayRef.current.setPosition(undefined);

            map.getTargetElement().style.cursor = '';
        }

        return () => {
            if (drawInteractionRef.current) {
                map.removeInteraction(drawInteractionRef.current);
                drawInteractionRef.current = null;
            }
            if (modifyInteractionRef.current) {
                map.removeInteraction(modifyInteractionRef.current);
                modifyInteractionRef.current = null;
            }
        };
    }, [isDrawing, onEncroachmentDrawn]);

    // Render saved encroachment boundary overlay
    useEffect(() => {
        if (!drawSourceRef.current) return;

        // Only render if not actively drawing and there is a boundary to show
        if (!isDrawing && encroachmentBoundary) {
            drawSourceRef.current.clear();
            try {
                const coords = JSON.parse(encroachmentBoundary);
                if (coords && coords.length > 0) {
                    const transformedCoords = coords.map(c => fromLonLat(c));
                    const encFeature = new Feature({
                        geometry: new Polygon([transformedCoords]),
                        isEncroachment: true
                    });
                    drawSourceRef.current.addFeature(encFeature);

                    // Show area
                    const geom = encFeature.getGeometry();
                    const area = Math.abs(getArea(geom, { projection: 'EPSG:3857' }));
                    const extent = geom.getExtent();
                    const center = [(extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2];
                    areaTooltipRef.current.textContent = `Encroachment: ${area.toFixed(1)} m²`;
                    areaOverlayRef.current.setPosition(center);
                }
            } catch (e) {
                console.warn('Error rendering encroachment boundary:', e);
            }
        } else if (!isDrawing && !encroachmentBoundary) {
            drawSourceRef.current.clear();
            areaOverlayRef.current?.setPosition(undefined);
        }
    }, [encroachmentBoundary, isDrawing]);

    // Create style for plot features
    const createPlotStyle = (feature) => {
        if (feature.get('isEncroachmentOverlay')) {
            return new Style({
                stroke: new Stroke({
                    color: '#ef4444', // Red-500
                    width: 2,
                    lineDash: [5, 5]
                }),
                fill: new Fill({
                    color: 'rgba(239, 68, 68, 0.15)' // Red tint
                }),
                text: new Text({
                    text: '⚠️ Encroachment (AI)',
                    font: 'bold 10px sans-serif',
                    fill: new Fill({ color: '#ef4444' }),
                    stroke: new Stroke({ color: '#ffffff', width: 3 }),
                    overflow: true,
                    offsetY: -10
                })
            });
        }

        const plotData = feature.get('plotData');
        const isPolygon = feature.get('isPolygon');
        const status = plotData?.status || 'compliant';
        const color = STATUS_COLORS[status];
        const isSelected = selectedPlot?.id === plotData?.id;

        if (isPolygon) {
            return showAllotment ? new Style({
                stroke: new Stroke({
                    color: isSelected ? '#ffffff' : color,
                    width: isSelected ? 3 : 2
                }),
                fill: new Fill({
                    color: color + (isSelected ? '40' : '20')
                })
            }) : null;
        }

        // Point style
        return new Style({
            image: new CircleStyle({
                radius: isSelected ? 12 : 8,
                fill: new Fill({ color }),
                stroke: new Stroke({
                    color: isSelected ? '#ffffff' : '#1e293b',
                    width: isSelected ? 3 : 2
                })
            }),
            text: plotData?.drone_verification_required ? new Style({
                text: new Text({
                    text: '🚁',
                    font: '12px sans-serif',
                    offsetY: -20
                })
            }).getText() : null
        });
    };

    // Toggle layers
    const toggleLayer = (layerName) => {
        if (!mapInstanceRef.current) return;

        mapInstanceRef.current.getLayers().forEach(layer => {
            const name = layer.get('name');
            if (name === 'osm' || name === 'satellite') {
                layer.setVisible(name === layerName);
            }
        });
        setActiveLayer(layerName);
    };

    // Refresh vector layer style
    useEffect(() => {
        if (vectorSourceRef.current) {
            vectorSourceRef.current.changed();
        }
    }, [selectedPlot, showAllotment]);

    return (
        <div className="map-container">
            <div ref={mapRef} style={{ width: '100%', height: '100%' }}></div>

            {/* Hidden popup element */}
            <div ref={popupRef} style={{ display: 'block' }}></div>

            {/* Drawing mode indicator */}
            {isDrawing && (
                <div className="drawing-mode-banner">
                    <div className="drawing-dot"></div>
                    <span>Drawing Mode — Click on map to mark encroachment boundary. Double-click to finish.</span>
                </div>
            )}

            {/* Custom Map Zoom Controls (Top Right) */}
            <div className="map-zoom-controls" style={{
                position: 'absolute',
                top: '16px',
                left: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                zIndex: 100
            }}>
                <button
                    onClick={() => mapInstanceRef.current?.getView().setZoom(mapInstanceRef.current.getView().getZoom() + 1)}
                    style={{
                        width: '32px', height: '32px',
                        background: 'var(--surface)', border: '1px solid var(--border-color)',
                        borderRadius: '6px', color: 'var(--text-primary)', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                </button>
                <button
                    onClick={() => mapInstanceRef.current?.getView().setZoom(mapInstanceRef.current.getView().getZoom() - 1)}
                    style={{
                        width: '32px', height: '32px',
                        background: 'var(--surface)', border: '1px solid var(--border-color)',
                        borderRadius: '6px', color: 'var(--text-primary)', cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="5" y1="12" x2="19" y2="12"></line></svg>
                </button>
            </div>

            {/* Map Controls */}
            <div className="map-controls">
                <div className="map-layer-toggle">
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '8px' }}>
                        Base Layer
                    </div>
                    <div style={{ display: 'flex', gap: '4px' }}>
                        <button
                            className={`btn btn-sm ${activeLayer === 'osm' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => toggleLayer('osm')}
                        >
                            Map
                        </button>
                        <button
                            className={`btn btn-sm ${activeLayer === 'satellite' ? 'btn-primary' : 'btn-secondary'}`}
                            onClick={() => toggleLayer('satellite')}
                        >
                            Satellite
                        </button>
                    </div>
                    <div style={{ marginTop: '12px' }}>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.8125rem' }}>
                            <input
                                type="checkbox"
                                checked={showAllotment}
                                onChange={(e) => setShowAllotment(e.target.checked)}
                            />
                            Show Boundaries
                        </label>
                    </div>
                </div>
            </div>

            {/* Legend */}
            <div className="map-legend">
                <div className="legend-title">Plot Status</div>
                <div className="legend-item">
                    <div className="legend-color compliant"></div>
                    <span>Compliant</span>
                </div>
                <div className="legend-item">
                    <div className="legend-color violation"></div>
                    <span>Violation</span>
                </div>
                <div className="legend-item">
                    <div className="legend-color underutilized"></div>
                    <span>Underutilized</span>
                </div>
                <div className="legend-item" style={{ marginTop: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '8px' }}>
                    <span>🚁</span>
                    <span>Drone Required</span>
                </div>
            </div>
        </div>
    );
};

export default MapComponent;
