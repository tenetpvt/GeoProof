import React, { useEffect, useRef, useState, useCallback } from 'react';
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import OSM from 'ol/source/OSM';
import XYZ from 'ol/source/XYZ';
import GeoJSON from 'ol/format/GeoJSON';
import { fromLonLat, toLonLat } from 'ol/proj';
import Feature from 'ol/Feature';
import Polygon from 'ol/geom/Polygon';
import { Style, Fill, Stroke, Circle as CircleStyle, Text } from 'ol/style';
import Overlay from 'ol/Overlay';
import Draw from 'ol/interaction/Draw';
import Modify from 'ol/interaction/Modify';
import { getArea } from 'ol/sphere';
import 'ol/ol.css';

// Map CSIDC status_inf values to colors
const STATUS_COLORS = {
    'ALLOTTED': '#ef4444',     // Red - occupied
    'AVAILABLE': '#10b981',    // Green - vacant
    'UNAVAILABLE': '#f59e0b',  // Amber - unavailable
};

const STATUS_LABELS = {
    'ALLOTTED': 'Allotted',
    'AVAILABLE': 'Available',
    'UNAVAILABLE': 'Unavailable',
};

const MapComponent = ({ onPlotSelect, selectedPlot, isDrawing, onEncroachmentDrawn, encroachmentBoundary, filter, onGeoJsonLoaded }) => {
    const mapRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const geoJsonLayerRef = useRef(null);
    const geoJsonSourceRef = useRef(null);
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
    const [featureCount, setFeatureCount] = useState(0);

    // Create style for GeoJSON features
    const createGeoJsonStyle = useCallback((feature, resolution) => {
        const props = feature.getProperties();
        const status = props.status_inf || props.status_from_csidc || 'UNAVAILABLE';
        const color = STATUS_COLORS[status] || '#6b7280';
        const plotNo = props.plotno_inf || '';
        const isSelected = selectedPlot?.uid === props.uid;

        if (!showAllotment) {
            return new Style({
                stroke: new Stroke({
                    color: isSelected ? '#ffffff' : color,
                    width: isSelected ? 3 : 1,
                }),
                fill: new Fill({
                    color: 'transparent'
                })
            });
        }

        const styles = [
            new Style({
                stroke: new Stroke({
                    color: isSelected ? '#ffffff' : '#000000',
                    width: isSelected ? 3 : 1,
                }),
                fill: new Fill({
                    color: color + (isSelected ? 'B0' : '90')
                })
            })
        ];

        // Show plot number labels when zoomed in enough
        if (resolution < 5 && plotNo) {
            styles.push(new Style({
                text: new Text({
                    text: plotNo.toString(),
                    font: 'bold 11px "Inter", sans-serif',
                    fill: new Fill({ color: '#ffffff' }),
                    stroke: new Stroke({ color: '#000000', width: 3 }),
                    overflow: true,
                })
            }));
        }

        return styles;
    }, [selectedPlot, showAllotment]);

    // Initialize map
    useEffect(() => {
        if (!mapRef.current || mapInstanceRef.current) return;

        // Draw source for encroachment polygons
        drawSourceRef.current = new VectorSource();

        // GeoJSON source loading real CSIDC data
        geoJsonSourceRef.current = new VectorSource({
            url: '/data/csidc_plots.geojson',
            format: new GeoJSON({
                dataProjection: 'EPSG:4326',
                featureProjection: 'EPSG:3857',
            }),
        });

        // When data loads, notify parent with feature count and analytics
        geoJsonSourceRef.current.on('featuresloadend', () => {
            const features = geoJsonSourceRef.current.getFeatures();
            setFeatureCount(features.length);

            // Build analytics from real data and pass to parent
            if (onGeoJsonLoaded) {
                const allFeatures = features.map(f => f.getProperties());
                onGeoJsonLoaded(allFeatures);
            }

            // Fit view to data extent
            if (features.length > 0 && mapInstanceRef.current) {
                const extent = geoJsonSourceRef.current.getExtent();
                mapInstanceRef.current.getView().fit(extent, {
                    padding: [50, 50, 50, 50],
                    maxZoom: 16,
                    duration: 800,
                });
            }
        });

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

        // GeoJSON vector layer for real CSIDC plots
        geoJsonLayerRef.current = new VectorLayer({
            source: geoJsonSourceRef.current,
            style: (feature, resolution) => createGeoJsonStyle(feature, resolution),
            properties: { name: 'geojson-plots' }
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
            layers: [osmLayer, satelliteLayer, geoJsonLayerRef.current, drawLayer],
            view: new View({
                center: fromLonLat([81.6296, 21.2514]), // Raipur, Chhattisgarh
                zoom: 7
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
            padding: 8px 12px;
            background: rgba(15, 23, 42, 0.95);
            color: #fff;
            border-radius: 6px;
            font-size: 11px;
            pointer-events: none;
            white-space: nowrap;
            border: 1px solid rgba(255,255,255,0.15);
            backdrop-filter: blur(8px);
            z-index: 1000;
            box-shadow: 0 4px 12px rgba(0,0,0,0.3);
        `;
        hoverTooltipRef.current = hoverTooltip;
        hoverOverlayRef.current = new Overlay({
            element: hoverTooltip,
            offset: [12, 0],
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

        // Click handler for GeoJSON features
        map.on('click', (evt) => {
            // Don't handle plot clicks while drawing
            if (drawInteractionRef.current) return;

            const feature = map.forEachFeatureAtPixel(evt.pixel, (f) => f, {
                layerFilter: (layer) => layer.get('name') === 'geojson-plots'
            });

            if (feature) {
                const props = feature.getProperties();
                const status = props.status_inf || props.status_from_csidc || 'UNAVAILABLE';
                const statusColor = STATUS_COLORS[status] || '#6b7280';

                // Build a plot data object from GeoJSON properties
                const plotData = {
                    uid: props.uid,
                    plot_id: props.uid || `Plot ${props.plotno_inf}`,
                    plotno_inf: props.plotno_inf,
                    industry_name: props.industrial || props.industri_1 || 'N/A',
                    industry_type: props.plot_type || 'N/A',
                    district: props.district || props.district_i || 'N/A',
                    location: props.location || 'N/A',
                    sector: props.sector_inf || 'N/A',
                    status: status,
                    status_label: STATUS_LABELS[status] || status,
                    total_area: props.total_area || 0,
                    premium_base: props.premium_ba || 0,
                    additional_premium: props.addi_premi || 0,
                    total_premium: props.total_prem || 0,
                    corner_plot: props.corner_plo,
                    category: props.category_i || 'N/A',
                    reservation: props.reservatio,
                    plot_municipality: props.plot_munci,
                    // Get center coordinate for satellite imagery
                    center_lng: toLonLat(evt.coordinate)[0],
                    center_lat: toLonLat(evt.coordinate)[1],
                };

                onPlotSelect(plotData);
                overlayRef.current.setPosition(evt.coordinate);
                popupRef.current.innerHTML = `
                    <div style="padding: 10px; background: #1e293b; border-radius: 8px; border: 1px solid #334155; min-width: 180px;">
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                            <strong style="color: #f1f5f9; font-size: 13px;">${plotData.plot_id}</strong>
                            <span style="background: ${statusColor}; color: white; padding: 2px 8px; border-radius: 10px; font-size: 10px; font-weight: 600;">${plotData.status_label}</span>
                        </div>
                        <div style="color: #94a3b8; font-size: 11px;">${plotData.industry_name}</div>
                        <div style="color: #64748b; font-size: 10px; margin-top: 2px;">${plotData.district} • Plot ${plotData.plotno_inf || 'N/A'}</div>
                        ${plotData.total_area ? `<div style="color: #64748b; font-size: 10px;">Area: ${plotData.total_area.toLocaleString()} sqm</div>` : ''}
                    </div>
                `;
            } else {
                overlayRef.current.setPosition(undefined);
            }
        });

        // Pointer cursor and tooltip on hover
        map.on('pointermove', (evt) => {
            if (drawInteractionRef.current) return;
            const pixel = map.getEventPixel(evt.originalEvent);

            const feature = map.forEachFeatureAtPixel(pixel, (f) => f, {
                layerFilter: (layer) => layer.get('name') === 'geojson-plots'
            });

            map.getTargetElement().style.cursor = feature ? 'pointer' : '';

            if (feature) {
                const props = feature.getProperties();
                const status = props.status_inf || props.status_from_csidc || 'UNAVAILABLE';
                const statusColor = STATUS_COLORS[status] || '#6b7280';
                const plotNo = props.plotno_inf || 'N/A';
                const industryName = props.industrial || props.industri_1 || 'N/A';
                const district = props.district || '';

                hoverOverlayRef.current.setPosition(evt.coordinate);
                hoverTooltipRef.current.innerHTML = `
                    <div style="font-weight:600; margin-bottom: 2px;">Plot ${plotNo} <span style="color:${statusColor};">●</span></div>
                    <div style="color:#94a3b8;">${industryName}</div>
                    <div style="color:#64748b; font-size: 10px;">${district}</div>
                `;
                hoverTooltipRef.current.style.display = 'block';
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

    // Update GeoJSON layer style when selection or showAllotment changes
    useEffect(() => {
        if (geoJsonLayerRef.current) {
            geoJsonLayerRef.current.setStyle((feature, resolution) => createGeoJsonStyle(feature, resolution));
        }
    }, [createGeoJsonStyle]);

    // Handle filter changes - show/hide features based on status
    useEffect(() => {
        if (!geoJsonSourceRef.current) return;

        // Use the layer's style function to filter visually
        if (geoJsonLayerRef.current) {
            geoJsonLayerRef.current.setStyle((feature, resolution) => {
                const props = feature.getProperties();
                const status = props.status_inf || props.status_from_csidc || 'UNAVAILABLE';

                if (filter && filter !== 'all') {
                    if (filter !== status) {
                        return null; // Hide this feature
                    }
                }

                return createGeoJsonStyle(feature, resolution);
            });
        }
    }, [filter, createGeoJsonStyle]);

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

            {/* Feature Count Badge */}
            <div style={{
                position: 'absolute',
                top: '16px',
                right: '16px',
                background: 'rgba(15, 23, 42, 0.9)',
                color: '#f1f5f9',
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.75rem',
                fontWeight: 600,
                border: '1px solid rgba(255,255,255,0.1)',
                backdropFilter: 'blur(8px)',
                zIndex: 100,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
            }}>
                <span style={{ color: '#10b981' }}>●</span>
                {featureCount.toLocaleString()} Real Plots Loaded
            </div>

            {/* Custom Map Zoom Controls */}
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
                <div className="legend-title">Plot Status (CSIDC)</div>
                <div className="legend-item">
                    <div className="legend-color" style={{ background: '#10b981' }}></div>
                    <span>Available</span>
                </div>
                <div className="legend-item">
                    <div className="legend-color" style={{ background: '#ef4444' }}></div>
                    <span>Allotted</span>
                </div>
                <div className="legend-item">
                    <div className="legend-color" style={{ background: '#f59e0b' }}></div>
                    <span>Unavailable</span>
                </div>
                <div className="legend-item" style={{ marginTop: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '8px', fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                    Source: cggis.cgstate.gov.in
                </div>
            </div>
        </div>
    );
};

export default MapComponent;
