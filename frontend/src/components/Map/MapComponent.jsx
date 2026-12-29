import React, { useEffect, useRef, useState, useCallback } from 'react';
import Map from 'ol/Map';
import View from 'ol/View';
import TileLayer from 'ol/layer/Tile';
import VectorLayer from 'ol/layer/Vector';
import VectorSource from 'ol/source/Vector';
import XYZ from 'ol/source/XYZ';
import GeoJSON from 'ol/format/GeoJSON';
import { fromLonLat, toLonLat } from 'ol/proj';
import Feature from 'ol/Feature';
import Polygon from 'ol/geom/Polygon';
import { getCenter } from 'ol/extent';
import { Style, Fill, Stroke, Circle as CircleStyle, Text } from 'ol/style';
import Overlay from 'ol/Overlay';
import Draw from 'ol/interaction/Draw';
import Modify from 'ol/interaction/Modify';
import { getArea } from 'ol/sphere';
import { Plus, Minus, Crosshair } from 'lucide-react';
import api from '../../api/axios';
import { useTheme } from '../../context/ThemeContext';
import 'ol/ol.css';

const STATUS_COLORS = {
    ALLOTTED: '#d93232',
    AVAILABLE: '#178a46',
    UNAVAILABLE: '#c77c06',
};

const STATUS_LABELS = {
    ALLOTTED: 'Allotted',
    AVAILABLE: 'Available',
    UNAVAILABLE: 'Unavailable',
};

const escapeHtml = (val) =>
    String(val ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

const BASE_TILE_URLS = {
    light: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    lightRef: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    dark: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    darkRef: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}',
    satellite: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
};

const MapComponent = ({
    onPlotSelect,
    selectedPlot,
    isDrawing,
    onEncroachmentDrawn,
    encroachmentBoundary,
    filter,
    onGeoJsonLoaded,
    customPlots = [],
}) => {
    const { theme } = useTheme();
    const mapRef = useRef(null);
    const mapInstanceRef = useRef(null);
    const geoJsonLayerRef = useRef(null);
    const geoJsonSourceRef = useRef(null);
    const customPlotsSourceRef = useRef(null);
    const customPlotsLayerRef = useRef(null);
    const cartoLayerRef = useRef(null);
    const refLabelsLayerRef = useRef(null);
    const satelliteLayerRef = useRef(null);
    const historicalLayerRef = useRef(null);
    const onPlotSelectRef = useRef(onPlotSelect);
    const onGeoJsonLoadedRef = useRef(onGeoJsonLoaded);
    const popupRef = useRef(null);
    const overlayRef = useRef(null);

    const hoverTooltipRef = useRef(null);
    const hoverOverlayRef = useRef(null);
    const drawSourceRef = useRef(null);
    const drawInteractionRef = useRef(null);
    const modifyInteractionRef = useRef(null);
    const areaOverlayRef = useRef(null);
    const areaTooltipRef = useRef(null);

    const [activeLayer, setActiveLayer] = useState('map'); // map | satellite | historical
    const [showAllotment, setShowAllotment] = useState(true);
    const [featureCount, setFeatureCount] = useState(0);
    const [waybackBefore, setWaybackBefore] = useState({ release: '23001', date: '2020-01-08' });
    const [cursorCoords, setCursorCoords] = useState({ lat: 21.2514, lng: 81.6296, zoom: 7 });

    useEffect(() => {
        onPlotSelectRef.current = onPlotSelect;
    }, [onPlotSelect]);

    useEffect(() => {
        onGeoJsonLoadedRef.current = onGeoJsonLoaded;
    }, [onGeoJsonLoaded]);

    const createGeoJsonStyle = useCallback(
        (feature, resolution) => {
            const props = feature.getProperties();
            const status = props.status_inf || props.status_from_csidc || 'UNAVAILABLE';
            const color = STATUS_COLORS[status] || '#6b7280';
            const plotNo = props.plotno_inf || '';
            const isSelected = selectedPlot?.uid === props.uid;

            if (!showAllotment && !isSelected) {
                return new Style({
                    stroke: new Stroke({ color, width: 1.2 }),
                    fill: new Fill({ color: 'transparent' }),
                });
            }

            const isZoomedOut = resolution > 15;
            const styles = [
                new Style({
                    stroke: new Stroke({
                        color: isSelected
                            ? '#ff5a1f'
                            : isZoomedOut
                            ? color + 'AA'
                            : theme === 'dark'
                            ? 'rgba(14,14,12,0.85)'
                            : 'rgba(26,25,22,0.55)',
                        width: isSelected ? 3 : isZoomedOut ? 0.6 : 1,
                    }),
                    fill: new Fill({
                        color: color + (isSelected ? 'CC' : isZoomedOut ? 'B0' : '82'),
                    }),
                }),
            ];

            if (resolution < 5 && plotNo) {
                styles.push(
                    new Style({
                        text: new Text({
                            text: plotNo.toString(),
                            font: '700 10px "JetBrains Mono", monospace',
                            fill: new Fill({ color: '#ffffff' }),
                            stroke: new Stroke({ color: '#11110e', width: 3 }),
                            overflow: true,
                        }),
                    })
                );
            }

            return styles;
        },
        [selectedPlot, showAllotment, theme]
    );

    useEffect(() => {
        if (!mapRef.current || mapInstanceRef.current) return;

        drawSourceRef.current = new VectorSource();
        customPlotsSourceRef.current = new VectorSource();
        geoJsonSourceRef.current = new VectorSource();

        // Fetch GeoJSON directly so array index order matches seed_data.py 1-to-1 (2,367 exact plots)
        fetch('/data/csidc_plots.geojson')
            .then(res => res.json())
            .then(data => {
                const rawFeatures = Array.isArray(data?.features) ? data.features : [];
                rawFeatures.forEach((feat, idx) => {
                    if (!feat.properties) feat.properties = {};
                    const rawUid = feat.properties.uid;
                    const cleanUid = rawUid ? String(rawUid).trim() : '';
                    feat.properties.uid = cleanUid || `CSIDC-UNMAPPED-${String(idx).padStart(4, '0')}`;
                });

                const olFeatures = new GeoJSON({
                    dataProjection: 'EPSG:4326',
                    featureProjection: 'EPSG:3857',
                }).readFeatures(data);

                geoJsonSourceRef.current?.addFeatures(olFeatures);
                setFeatureCount(olFeatures.length);

                if (onGeoJsonLoadedRef.current) {
                    const allFeatures = olFeatures.map(f => {
                        const props = { ...f.getProperties() };
                        delete props.geometry;
                        const geom = f.getGeometry();
                        if (geom) {
                            const [lng, lat] = toLonLat(getCenter(geom.getExtent()));
                            props.center_lng = lng;
                            props.center_lat = lat;
                        }
                        return props;
                    });
                    onGeoJsonLoadedRef.current(allFeatures);
                }

                if (olFeatures.length > 0 && mapInstanceRef.current) {
                    mapInstanceRef.current.updateSize();
                    mapInstanceRef.current.getView().animate({
                        center: fromLonLat([81.69, 21.25]),
                        zoom: 11,
                        duration: 450,
                    });
                }
            })
            .catch(err => console.error('Failed to load GeoJSON:', err));

        const cartoLayer = new TileLayer({
            source: new XYZ({
                url: theme === 'dark' ? BASE_TILE_URLS.dark : BASE_TILE_URLS.light,
                attributions: 'Tiles © Esri',
            }),
            visible: true,
            properties: { name: 'map' },
        });
        cartoLayerRef.current = cartoLayer;

        const refLabelsLayer = new TileLayer({
            source: new XYZ({
                url: theme === 'dark' ? BASE_TILE_URLS.darkRef : BASE_TILE_URLS.lightRef,
            }),
            visible: true,
            properties: { name: 'map-labels' },
        });
        refLabelsLayerRef.current = refLabelsLayer;

        const satelliteLayer = new TileLayer({
            source: new XYZ({
                url: BASE_TILE_URLS.satellite,
                attributions: 'Tiles © Esri',
            }),
            visible: false,
            properties: { name: 'satellite' },
        });
        satelliteLayerRef.current = satelliteLayer;

        const historicalLayer = new TileLayer({
            source: new XYZ({
                url: `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${waybackBefore.release}/{z}/{y}/{x}`,
                attributions: 'Historical © Esri Wayback',
            }),
            visible: false,
            properties: { name: 'historical' },
        });
        historicalLayerRef.current = historicalLayer;

        api.get('/satellite/status')
            .then(res => {
                const before = res.data?.wayback?.before;
                if (before?.release && historicalLayerRef.current) {
                    setWaybackBefore(before);
                    historicalLayerRef.current.setSource(
                        new XYZ({
                            url: `https://wayback.maptiles.arcgis.com/arcgis/rest/services/World_Imagery/WMTS/1.0.0/default028mm/MapServer/tile/${before.release}/{z}/{y}/{x}`,
                            attributions: `Historical (${before.date}) © Esri Wayback`,
                        })
                    );
                }
            })
            .catch(() => {});

        geoJsonLayerRef.current = new VectorLayer({
            source: geoJsonSourceRef.current,
            style: (feature, resolution) => createGeoJsonStyle(feature, resolution),
            properties: { name: 'geojson-plots' },
        });

        customPlotsLayerRef.current = new VectorLayer({
            source: customPlotsSourceRef.current,
            style: (feature, resolution) => createGeoJsonStyle(feature, resolution),
            properties: { name: 'custom-plots' },
        });

        const drawLayer = new VectorLayer({
            source: drawSourceRef.current,
            style: new Style({
                stroke: new Stroke({ color: '#ff5a1f', width: 2.5, lineDash: [8, 5] }),
                fill: new Fill({ color: 'rgba(255, 90, 31, 0.2)' }),
                image: new CircleStyle({
                    radius: 5,
                    fill: new Fill({ color: '#ff5a1f' }),
                    stroke: new Stroke({ color: '#ffffff', width: 2 }),
                }),
            }),
            properties: { name: 'draw' },
        });

        const map = new Map({
            target: mapRef.current,
            layers: [cartoLayer, refLabelsLayer, satelliteLayer, historicalLayer, geoJsonLayerRef.current, customPlotsLayerRef.current, drawLayer],
            view: new View({
                center: fromLonLat([81.69, 21.25]),
                zoom: 11,
            }),
        });

        overlayRef.current = new Overlay({
            element: popupRef.current,
            positioning: 'bottom-center',
            offset: [0, -12],
            autoPan: false,
        });
        map.addOverlay(overlayRef.current);

        const hoverTooltip = document.createElement('div');
        hoverTooltip.className = 'map-hover-tooltip';
        hoverTooltipRef.current = hoverTooltip;
        hoverOverlayRef.current = new Overlay({
            element: hoverTooltip,
            offset: [14, 0],
            positioning: 'center-left',
        });
        map.addOverlay(hoverOverlayRef.current);

        const areaTooltip = document.createElement('div');
        areaTooltip.className = 'map-area-tooltip';
        areaTooltipRef.current = areaTooltip;
        areaOverlayRef.current = new Overlay({
            element: areaTooltip,
            positioning: 'bottom-center',
            offset: [0, -12],
        });
        map.addOverlay(areaOverlayRef.current);

        map.on('click', (evt) => {
            if (drawInteractionRef.current) return;

            const feature = map.forEachFeatureAtPixel(evt.pixel, (f) => f, {
                layerFilter: (layer) => layer.get('name') === 'geojson-plots' || layer.get('name') === 'custom-plots',
            });

            if (feature) {
                const props = feature.getProperties();
                const status = props.status_inf || props.status_from_csidc || 'UNAVAILABLE';
                const statusColor = STATUS_COLORS[status] || '#6b7280';

                const plotData = {
                    uid: props.uid,
                    plot_id: props.uid || `Plot ${props.plotno_inf}`,
                    plotno_inf: props.plotno_inf,
                    industry_name: props.industrial || props.industri_1 || 'N/A',
                    industry_type: props.plot_type || 'N/A',
                    district: props.district || props.district_i || 'N/A',
                    location: props.location || 'N/A',
                    sector: props.sector_inf || 'N/A',
                    status,
                    status_label: STATUS_LABELS[status] || status,
                    total_area: props.total_area || 0,
                    premium_base: props.premium_ba || 0,
                    additional_premium: props.addi_premi || 0,
                    total_premium: props.total_prem || 0,
                    corner_plot: props.corner_plo,
                    category: props.category_i || 'N/A',
                    reservation: props.reservatio,
                    plot_municipality: props.plot_munci,
                    center_lng: toLonLat(evt.coordinate)[0],
                    center_lat: toLonLat(evt.coordinate)[1],
                };

                if (onPlotSelectRef.current) {
                    onPlotSelectRef.current(plotData);
                }

                overlayRef.current.setPosition(evt.coordinate);
                popupRef.current.innerHTML = `
                    <div class="map-popup-card">
                        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px;">
                            <strong class="mono" style="font-size:12px;">${escapeHtml(plotData.plot_id)}</strong>
                            <span style="background:${statusColor};color:#fff;padding:1px 6px;border-radius:2px;font-family:var(--font-mono);font-size:9px;font-weight:700;text-transform:uppercase;">${escapeHtml(plotData.status_label)}</span>
                        </div>
                        <div style="font-size:11px;color:var(--text-secondary);">${escapeHtml(plotData.industry_name)}</div>
                        <div class="mono" style="font-size:10px;color:var(--text-muted);margin-top:3px;">${escapeHtml(plotData.district)} · ${plotData.total_area ? `${Number(plotData.total_area).toLocaleString()} SQM` : 'N/A'}</div>
                    </div>
                `;
            } else {
                overlayRef.current.setPosition(undefined);
            }
        });

        map.on('pointermove', (evt) => {
            const [lng, lat] = toLonLat(evt.coordinate);
            const zoom = Math.round((map.getView().getZoom() || 7) * 10) / 10;
            setCursorCoords({ lat, lng, zoom });

            if (drawInteractionRef.current) return;
            const pixel = map.getEventPixel(evt.originalEvent);
            const feature = map.forEachFeatureAtPixel(pixel, (f) => f, {
                layerFilter: (layer) => layer.get('name') === 'geojson-plots' || layer.get('name') === 'custom-plots',
            });

            map.getTargetElement().style.cursor = feature ? 'pointer' : '';
            if (feature) {
                const props = feature.getProperties();
                const status = props.status_inf || props.status_from_csidc || 'UNAVAILABLE';
                const statusColor = STATUS_COLORS[status] || '#6b7280';
                hoverOverlayRef.current.setPosition(evt.coordinate);
                hoverTooltipRef.current.innerHTML = `
                    <div class="mono" style="font-weight:700;display:flex;align-items:center;gap:6px;">
                        <span style="width:6px;height:6px;border-radius:50%;background:${statusColor};display:inline-block;"></span>
                        ${escapeHtml(props.uid || `Plot ${props.plotno_inf || 'N/A'}`)}
                    </div>
                    <div style="color:var(--text-secondary);font-size:10.5px;">${escapeHtml(props.industrial || props.industri_1 || 'N/A')}</div>
                `;
            } else {
                hoverOverlayRef.current.setPosition(undefined);
            }
        });

        map.getView().on('change:resolution', () => {
            setCursorCoords(prev => ({ ...prev, zoom: Math.round((map.getView().getZoom() || 7) * 10) / 10 }));
        });

        mapInstanceRef.current = map;

        const ro = new ResizeObserver(() => {
            map.updateSize();
        });
        ro.observe(mapRef.current);

        return () => {
            ro.disconnect();
            map.setTarget(null);
            mapInstanceRef.current = null;
        };
    }, []);

    // Switch Esri Light/Dark Gray Canvas basemap tiles dynamically with theme
    useEffect(() => {
        if (!cartoLayerRef.current) return;
        cartoLayerRef.current.setSource(
            new XYZ({
                url: theme === 'dark' ? BASE_TILE_URLS.dark : BASE_TILE_URLS.light,
                attributions: 'Tiles © Esri',
            })
        );
        refLabelsLayerRef.current?.setSource(
            new XYZ({
                url: theme === 'dark' ? BASE_TILE_URLS.darkRef : BASE_TILE_URLS.lightRef,
            })
        );
    }, [theme]);

    // Render custom plots added via AddPlotModal
    useEffect(() => {
        if (!customPlotsSourceRef.current) return;
        customPlotsSourceRef.current.clear();

        customPlots.forEach(cp => {
            if (!cp.coordinates) return;
            try {
                const ring = JSON.parse(cp.coordinates);
                if (!Array.isArray(ring) || ring.length < 3) return;
                const transformed = ring.map(pt => fromLonLat(pt));
                const mappedStatus =
                    cp.status === 'violation' ? 'ALLOTTED' : cp.status === 'underutilized' ? 'UNAVAILABLE' : 'AVAILABLE';
                customPlotsSourceRef.current.addFeature(
                    new Feature({
                        geometry: new Polygon([transformed]),
                        uid: cp.plot_id,
                        plotno_inf: cp.plot_id,
                        industrial: cp.industrial_area,
                        industri_1: cp.industry_name,
                        plot_type: cp.industry_type,
                        district: cp.sector,
                        location: cp.industrial_area,
                        sector_inf: cp.sector,
                        status_inf: mappedStatus,
                        total_area: cp.allotted_area_sqm,
                    })
                );
            } catch (e) {
                console.warn('Error rendering custom plot:', e);
            }
        });
    }, [customPlots]);

    // Pan to plot when triggered from search / Cmd+K / Add Plot
    useEffect(() => {
        const map = mapInstanceRef.current;
        if (!map || !selectedPlot?._panTo || !selectedPlot.center_lng || !selectedPlot.center_lat) return;
        map.getView().animate({
            center: fromLonLat([selectedPlot.center_lng, selectedPlot.center_lat]),
            zoom: 16,
            duration: 450,
        });
    }, [selectedPlot]);

    // Update plot styles on selection, theme, showAllotment, or filter
    useEffect(() => {
        const filterStyle = (feature, resolution) => {
            const props = feature.getProperties();
            const status = props.status_inf || props.status_from_csidc || 'UNAVAILABLE';
            if (filter && filter !== 'all' && filter !== status) return null;
            return createGeoJsonStyle(feature, resolution);
        };
        geoJsonLayerRef.current?.setStyle(filterStyle);
        customPlotsLayerRef.current?.setStyle(filterStyle);
    }, [filter, createGeoJsonStyle]);

    // Clear popup when plot is deselected
    useEffect(() => {
        if (!selectedPlot && overlayRef.current) {
            overlayRef.current.setPosition(undefined);
        }
    }, [selectedPlot]);

    // Handle drawing mode toggle
    useEffect(() => {
        const map = mapInstanceRef.current;
        if (!map) return;

        if (isDrawing) {
            drawSourceRef.current.clear();
            areaOverlayRef.current.setPosition(undefined);

            const drawInteraction = new Draw({
                source: drawSourceRef.current,
                type: 'Polygon',
                style: new Style({
                    stroke: new Stroke({ color: '#ff5a1f', width: 2, lineDash: [8, 5] }),
                    fill: new Fill({ color: 'rgba(255, 90, 31, 0.16)' }),
                    image: new CircleStyle({
                        radius: 5,
                        fill: new Fill({ color: '#ff5a1f' }),
                        stroke: new Stroke({ color: '#fff', width: 2 }),
                    }),
                }),
            });

            drawInteraction.on('drawend', (evt) => {
                const geometry = evt.feature.getGeometry();
                const areaSqM = Math.abs(getArea(geometry, { projection: 'EPSG:3857' }));
                const coords = geometry.getCoordinates()[0].map(c => {
                    const ll = toLonLat(c);
                    return [Math.round(ll[0] * 1e7) / 1e7, Math.round(ll[1] * 1e7) / 1e7];
                });

                const extent = geometry.getExtent();
                areaTooltipRef.current.textContent = `${areaSqM.toFixed(1)} SQM`;
                areaOverlayRef.current.setPosition([(extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2]);

                map.removeInteraction(drawInteraction);
                drawInteractionRef.current = null;

                const modifyInteraction = new Modify({ source: drawSourceRef.current });
                modifyInteraction.on('modifyend', () => {
                    const features = drawSourceRef.current.getFeatures();
                    if (!features.length) return;
                    const modGeom = features[0].getGeometry();
                    const newArea = Math.abs(getArea(modGeom, { projection: 'EPSG:3857' }));
                    const newCoords = modGeom.getCoordinates()[0].map(c => {
                        const ll = toLonLat(c);
                        return [Math.round(ll[0] * 1e7) / 1e7, Math.round(ll[1] * 1e7) / 1e7];
                    });
                    const ext = modGeom.getExtent();
                    areaTooltipRef.current.textContent = `${newArea.toFixed(1)} SQM`;
                    areaOverlayRef.current.setPosition([(ext[0] + ext[2]) / 2, (ext[1] + ext[3]) / 2]);
                    onEncroachmentDrawn?.(newCoords, newArea);
                });

                map.addInteraction(modifyInteraction);
                modifyInteractionRef.current = modifyInteraction;
                onEncroachmentDrawn?.(coords, areaSqM);
            });

            map.addInteraction(drawInteraction);
            drawInteractionRef.current = drawInteraction;
            map.getTargetElement().style.cursor = 'crosshair';
        } else {
            if (drawInteractionRef.current) {
                map.removeInteraction(drawInteractionRef.current);
                drawInteractionRef.current = null;
            }
            if (modifyInteractionRef.current) {
                map.removeInteraction(modifyInteractionRef.current);
                modifyInteractionRef.current = null;
            }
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

        if (!isDrawing && encroachmentBoundary) {
            drawSourceRef.current.clear();
            try {
                const coords = JSON.parse(encroachmentBoundary);
                if (coords && coords.length > 2) {
                    const transformed = coords.map(c => fromLonLat(c));
                    const encFeature = new Feature({
                        geometry: new Polygon([transformed]),
                        isEncroachment: true,
                    });
                    drawSourceRef.current.addFeature(encFeature);

                    const geom = encFeature.getGeometry();
                    const area = Math.abs(getArea(geom, { projection: 'EPSG:3857' }));
                    const extent = geom.getExtent();
                    areaTooltipRef.current.textContent = `ENCROACH: ${area.toFixed(0)} SQM`;
                    areaOverlayRef.current.setPosition([(extent[0] + extent[2]) / 2, (extent[1] + extent[3]) / 2]);
                }
            } catch (e) {
                console.warn('Error rendering encroachment boundary:', e);
            }
        } else if (!isDrawing && !encroachmentBoundary) {
            drawSourceRef.current.clear();
            areaOverlayRef.current?.setPosition(undefined);
        }
    }, [encroachmentBoundary, isDrawing]);

    const toggleLayer = (layerName) => {
        if (!mapInstanceRef.current) return;
        mapInstanceRef.current.getLayers().forEach(layer => {
            const name = layer.get('name');
            if (name === 'map' || name === 'satellite' || name === 'historical') {
                layer.setVisible(name === layerName);
            } else if (name === 'map-labels') {
                layer.setVisible(layerName === 'map');
            }
        });
        setActiveLayer(layerName);
    };

    const fitAllPlots = () => {
        if (!mapInstanceRef.current || !geoJsonSourceRef.current) return;
        const features = geoJsonSourceRef.current.getFeatures();
        if (!features.length) return;
        mapInstanceRef.current.getView().fit(geoJsonSourceRef.current.getExtent(), {
            padding: [44, 44, 56, 44],
            maxZoom: 16,
            duration: 450,
        });
    };

    return (
        <div className="map-container">
            <div ref={mapRef} style={{ width: '100%', height: '100%' }} />
            <div ref={popupRef} />

            {isDrawing && (
                <div className="drawing-mode-banner">
                    <span className="led accent pulse" />
                    <span>DRAW MODE // Click vertices · Double-click to close polygon</span>
                </div>
            )}

            {/* Top-Left Zoom Controls */}
            <div className="map-hud-top-left">
                <button
                    type="button"
                    className="map-zoom-btn"
                    title="Zoom in"
                    onClick={() => mapInstanceRef.current?.getView().setZoom((mapInstanceRef.current.getView().getZoom() || 7) + 1)}
                >
                    <Plus size={15} />
                </button>
                <button
                    type="button"
                    className="map-zoom-btn"
                    title="Zoom out"
                    onClick={() => mapInstanceRef.current?.getView().setZoom((mapInstanceRef.current.getView().getZoom() || 7) - 1)}
                >
                    <Minus size={15} />
                </button>
                <button
                    type="button"
                    className="map-zoom-btn"
                    title="Fit all parcels"
                    onClick={fitAllPlots}
                >
                    <Crosshair size={14} />
                </button>
            </div>

            {/* Top-Right Hardware Layer Bay */}
            <div className="map-layer-bay">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                    <span className="micro-label">Layer Bay</span>
                    <span className="mono" style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>
                        {activeLayer === 'historical' ? waybackBefore.date : activeLayer.toUpperCase()}
                    </span>
                </div>
                <div className="layer-segmented">
                    <button
                        type="button"
                        className={`layer-seg-btn ${activeLayer === 'map' ? 'active' : ''}`}
                        onClick={() => toggleLayer('map')}
                    >
                        MAP
                    </button>
                    <button
                        type="button"
                        className={`layer-seg-btn ${activeLayer === 'satellite' ? 'active' : ''}`}
                        onClick={() => toggleLayer('satellite')}
                    >
                        SAT
                    </button>
                    <button
                        type="button"
                        className={`layer-seg-btn ${activeLayer === 'historical' ? 'active' : ''}`}
                        onClick={() => toggleLayer('historical')}
                        title={`Esri Wayback (${waybackBefore.date})`}
                    >
                        {waybackBefore.date ? waybackBefore.date.slice(0, 4) : '2020'}
                    </button>
                </div>
                <label className="hw-switch" onClick={() => setShowAllotment(v => !v)}>
                    <span className={`hw-switch-track ${showAllotment ? 'on' : ''}`}>
                        <span className="hw-switch-thumb" />
                    </span>
                    <span>Fill Bounds</span>
                </label>
            </div>

            {/* Compact Legend */}
            <div className="map-legend">
                <div className="legend-item">
                    <span className="legend-swatch" style={{ background: STATUS_COLORS.AVAILABLE }} />
                    <span>AVAIL</span>
                </div>
                <div className="legend-item">
                    <span className="legend-swatch" style={{ background: STATUS_COLORS.ALLOTTED }} />
                    <span>ALLOT</span>
                </div>
                <div className="legend-item">
                    <span className="legend-swatch" style={{ background: STATUS_COLORS.UNAVAILABLE }} />
                    <span>UNAVAIL</span>
                </div>
            </div>

            {/* Bottom Coordinate & Telemetry Strip */}
            <div className="map-telemetry-bar">
                <div className="telemetry-group">
                    <span>LAT {cursorCoords.lat.toFixed(4)}°</span>
                    <span>LNG {cursorCoords.lng.toFixed(4)}°</span>
                    <span>Z {cursorCoords.zoom.toFixed(1)}</span>
                </div>
                <div className="telemetry-group">
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                        <span className="led green" />
                        {(featureCount + customPlots.length).toLocaleString()} PARCELS
                    </span>
                    <span>EPSG:4326</span>
                </div>
            </div>
        </div>
    );
};

export default MapComponent;
