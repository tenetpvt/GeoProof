import React, { useEffect, useRef, useState } from 'react';
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import OSM from 'ol/source/OSM';
import XYZ from 'ol/source/XYZ';
import { fromLonLat } from 'ol/proj';
import Feature from 'ol/Feature';
import Point from 'ol/geom/Point';
import Polygon from 'ol/geom/Polygon';
import { Style, Fill, Stroke, Circle as CircleStyle, Text } from 'ol/style';
import Overlay from 'ol/Overlay';
import 'ol/ol.css';

const STATUS_COLORS = {
    compliant: '#10b981',
    violation: '#ef4444',
    underutilized: '#f59e0b'
};

const MapComponent = ({ plots, onPlotSelect, selectedPlot }) => {
    const mapRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const vectorSourceRef = useRef(null);
    const popupRef = useRef(null);
    const overlayRef = useRef(null);

    const [activeLayer, setActiveLayer] = useState('osm');
    const [showAllotment, setShowAllotment] = useState(true);

    // Initialize map
    useEffect(() => {
        if (!mapRef.current || mapInstanceRef.current) return;

        // Vector source for plots
        vectorSourceRef.current = new VectorSource();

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
            style: (feature) => createPlotStyle(feature)
        });

        // Create map
        const map = new Map({
            target: mapRef.current,
            layers: [osmLayer, satelliteLayer, vectorLayer],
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

        // Click handler
        map.on('click', (evt) => {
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

        // Pointer cursor on hover
        map.on('pointermove', (evt) => {
            const hit = map.hasFeatureAtPixel(evt.pixel);
            map.getTargetElement().style.cursor = hit ? 'pointer' : '';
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
                    }
                }
            } catch (e) {
                console.warn('Error adding plot:', plot.plot_id, e);
            }
        });
    }, [plots]);

    // Create style for plot features
    const createPlotStyle = (feature) => {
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
