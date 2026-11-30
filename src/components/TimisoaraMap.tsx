import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Globe, Map as MapIcon, Layers } from 'lucide-react';
import type { UserGeoLocation, Venue } from '../types';
import { useSportly } from '../context/SportlyContext';
import { getPinSvgGlyph, haversineMeters } from '../utils/sportConfig';

const TIMISOARA_CENTER: [number, number] = [45.7537, 21.2257];
const DEFAULT_ZOOM = 13;

const OSM_STREET_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

const ESRI_SATELLITE_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_ATTRIBUTION =
  'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics';

interface TimisoaraMapProps {
  venues: Venue[];
  matchCountByVenueId: Record<string, number>;
  userLocation: UserGeoLocation | null;
  userLocFlySignal: number;
  selectedVenueId: string | null;
  flyToSignal: number;
  onSelectVenue: (venueId: string) => void;
  isAddingVenueMode?: boolean;
  draftPinCoords?: { lat: number; lng: number } | null;
  onMapClickForNewVenue?: (lat: number, lng: number) => void;
}

interface VenueCluster {
  lat: number;
  lng: number;
  venues: Venue[];
  freeCount: number;
  activeMatchesTotal: number;
  zoneLabel: string;
}

function buildSpatialClusters(
  venues: Venue[],
  selectedVenueId: string | null,
  matchCountByVenueId: Record<string, number>,
  radiusMeters: number
): { clusters: VenueCluster[]; singles: Venue[] } {
  const remaining: Venue[] = [];
  const forcedSingles: Venue[] = [];

  for (const v of venues) {
    if (v.id === selectedVenueId) {
      forcedSingles.push(v);
    } else {
      remaining.push(v);
    }
  }

  const visited = new Set<string>();
  const clusters: VenueCluster[] = [];
  const singles: Venue[] = [...forcedSingles];

  for (const seed of remaining) {
    if (visited.has(seed.id)) continue;
    visited.add(seed.id);

    const group: Venue[] = [seed];
    for (const other of remaining) {
      if (visited.has(other.id)) continue;
      const d = haversineMeters(seed.lat, seed.lng, other.lat, other.lng);
      if (d <= radiusMeters) {
        visited.add(other.id);
        group.push(other);
      }
    }

    if (group.length === 1) {
      singles.push(seed);
    } else {
      const avgLat = group.reduce((s, item) => s + item.lat, 0) / group.length;
      const avgLng = group.reduce((s, item) => s + item.lng, 0) / group.length;
      const freeCount = group.filter((item) => item.isFree).length;
      const activeMatchesTotal = group.reduce(
        (s, item) => s + (matchCountByVenueId[item.id] || 0),
        0
      );
      const shortZone = seed.neighborhood.split('/')[0].trim();

      clusters.push({
        lat: avgLat,
        lng: avgLng,
        venues: group,
        freeCount,
        activeMatchesTotal,
        zoneLabel: shortZone,
      });
    }
  }

  return { clusters, singles };
}

/**
 * Strictly 32x32 circular pin head anchored at exact [16, 16] center so markers
 * NEVER drift or shift on zoom (zero margin/padding drift).
 * Price/GRATIS badge and active-match counter use position:absolute.
 */
function createVenueDivIcon(
  venue: Venue,
  isSelected: boolean,
  showLabel: boolean,
  activeMatchesCount: number
): L.DivIcon {
  const pinFill = venue.isFree ? '#84CC16' : '#059669';
  const pinStroke = isSelected
    ? '#FFFFFF'
    : activeMatchesCount > 0
    ? '#FEF3C7'
    : venue.isFree
    ? '#064E3B'
    : '#FFFFFF';
  const glyphColor = venue.isFree ? '#064E3B' : '#FFFFFF';
  const badgeBg = venue.isFree ? '#ECFDF5' : '#064E3B';
  const badgeText = venue.isFree ? '#064E3B' : '#FFFFFF';
  const badgeBorder = venue.isFree ? '#84CC16' : '#10B981';
  const label = venue.isFree ? 'GRATIS' : `${venue.hourlyRate} RON`;

  const ringShadow = isSelected
    ? '0 0 0 3px #064E3B, 0 0 0 6px #84CC16, 0 6px 14px rgba(6,78,59,0.45)'
    : activeMatchesCount > 0
    ? '0 0 0 2.5px #F59E0B, 0 4px 12px rgba(245,158,11,0.45)'
    : '0 3px 10px rgba(6,78,59,0.34)';

  const pulseHtml = isSelected
    ? `<span class="pin-pulse-ring" style="position:absolute;inset:-6px;border-radius:9999px;background:${pinFill};pointer-events:none;"></span>`
    : '';

  const activeMatchBadgeHtml =
    activeMatchesCount > 0
      ? `<span style="position:absolute;top:-6px;right:-8px;z-index:4;min-width:18px;height:18px;padding:0 4px;border-radius:9999px;background:#F59E0B;color:#FFFFFF;border:2px solid #FFFFFF;font-size:10px;font-weight:900;line-height:14px;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 5px rgba(0,0,0,0.3);pointer-events:none;">${activeMatchesCount}</span>`
      : '';

  const glyphSvg = getPinSvgGlyph(venue.sports[0], glyphColor);

  const labelHtml = showLabel
    ? `<span style="position:absolute;top:34px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:1.5px 6px;border-radius:9999px;font-size:10px;font-weight:800;line-height:1.25;letter-spacing:0.02em;background:${badgeBg};color:${badgeText};border:1.5px solid ${badgeBorder};box-shadow:0 2px 6px rgba(0,0,0,0.24);pointer-events:none;">${label}</span>`
    : '';

  const html = `<div style="position:relative;width:32px;height:32px;margin:0;padding:0;display:block;box-sizing:border-box;">${pulseHtml}<div style="position:relative;z-index:2;width:32px;height:32px;border-radius:9999px;background:${pinFill};border:2.5px solid ${pinStroke};box-shadow:${ringShadow};display:flex;align-items:center;justify-content:center;box-sizing:border-box;">${glyphSvg}</div>${activeMatchBadgeHtml}${labelHtml}</div>`;

  return L.divIcon({
    className: 'sportly-custom-pin',
    html,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
  });
}

function createClusterDivIcon(cluster: VenueCluster): L.DivIcon {
  const count = cluster.venues.length;
  const mostlyFree = cluster.freeCount >= count / 2;
  const ringColor = mostlyFree ? '#84CC16' : '#10B981';

  const matchPillHtml =
    cluster.activeMatchesTotal > 0
      ? `<span style="position:absolute;top:-5px;right:-7px;z-index:4;padding:0 5px;height:18px;border-radius:9999px;background:#F59E0B;color:#FFFFFF;border:2px solid #FFFFFF;font-size:10px;font-weight:900;line-height:14px;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.3);pointer-events:none;">${cluster.activeMatchesTotal} meci</span>`
      : '';

  const html = `<div style="position:relative;width:40px;height:40px;margin:0;padding:0;display:block;box-sizing:border-box;"><div style="position:relative;z-index:2;width:40px;height:40px;border-radius:9999px;background:#064E3B;color:#FFFFFF;border:3px solid ${ringColor};box-shadow:0 4px 14px rgba(6,78,59,0.42);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;line-height:1;box-sizing:border-box;">${count}</div>${matchPillHtml}<span style="position:absolute;top:42px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:1.5px 6px;border-radius:9999px;font-size:9.5px;font-weight:800;line-height:1.2;background:rgba(255,255,255,0.95);color:#064E3B;border:1px solid #CBD5E1;box-shadow:0 2px 5px rgba(0,0,0,0.18);pointer-events:none;">${cluster.zoneLabel}</span></div>`;

  return L.divIcon({
    className: 'sportly-custom-pin',
    html,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

function createUserLocationDivIcon(label: string): L.DivIcon {
  const html = `<div style="position:relative;width:24px;height:24px;margin:0;padding:0;display:block;box-sizing:border-box;"><span class="pin-pulse-ring" style="position:absolute;inset:-8px;border-radius:9999px;background:#0284C7;pointer-events:none;"></span><div style="position:relative;z-index:2;width:24px;height:24px;border-radius:9999px;background:#0284C7;border:3px solid #FFFFFF;box-shadow:0 0 0 2px #0369A1, 0 4px 10px rgba(2,132,199,0.5);box-sizing:border-box;"></div><span style="position:absolute;top:26px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:1.5px 6px;border-radius:9999px;font-size:10px;font-weight:800;line-height:1.2;background:#0369A1;color:#FFFFFF;border:1.5px solid #BAE6FD;box-shadow:0 2px 6px rgba(0,0,0,0.25);pointer-events:none;">${label}</span></div>`;

  return L.divIcon({
    className: 'sportly-custom-pin',
    html,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function createDraftPinIcon(): L.DivIcon {
  const html = `<div style="position:relative;width:32px;height:32px;margin:0;padding:0;display:block;box-sizing:border-box;"><span class="pin-pulse-ring" style="position:absolute;inset:-7px;border-radius:9999px;background:#F59E0B;pointer-events:none;"></span><div style="position:relative;z-index:2;width:32px;height:32px;border-radius:9999px;background:#F59E0B;border:3px solid #FFFFFF;box-shadow:0 0 0 3px #064E3B, 0 6px 14px rgba(0,0,0,0.4);display:flex;align-items:center;justify-content:center;box-sizing:border-box;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div><span style="position:absolute;top:34px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:2px 7px;border-radius:9999px;font-size:10px;font-weight:800;line-height:1.25;background:#064E3B;color:#ECFDF5;border:1.5px solid #84CC16;box-shadow:0 2px 8px rgba(0,0,0,0.3);pointer-events:none;">TEREN NOU</span></div>`;

  return L.divIcon({
    className: 'sportly-custom-pin',
    html,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -18],
  });
}

export const TimisoaraMap: React.FC<TimisoaraMapProps> = ({
  venues,
  matchCountByVenueId,
  userLocation,
  userLocFlySignal,
  selectedVenueId,
  flyToSignal,
  onSelectVenue,
  isAddingVenueMode = false,
  draftPinCoords = null,
  onMapClickForNewVenue,
}) => {
  const { activeTab } = useSportly();
  const [mapStyle, setMapStyle] = useState<'street' | 'satellite'>('street');
  const [clusteringEnabled, setClusteringEnabled] = useState<boolean>(true);
  const [zoomLevel, setZoomLevel] = useState<number>(DEFAULT_ZOOM);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const streetLayerRef = useRef<L.TileLayer | null>(null);
  const satelliteLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const draftMarkerRef = useRef<L.Marker | null>(null);

  const onSelectRef = useRef(onSelectVenue);
  const isAddingRef = useRef(isAddingVenueMode);
  const onMapClickRef = useRef(onMapClickForNewVenue);

  onSelectRef.current = onSelectVenue;
  isAddingRef.current = isAddingVenueMode;
  onMapClickRef.current = onMapClickForNewVenue;

  // Initialize Leaflet Map once safely
  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: TIMISOARA_CENTER,
      zoom: DEFAULT_ZOOM,
      maxZoom: 20,
      zoomControl: false,
      scrollWheelZoom: true,
    });

    L.control.zoom({ position: 'bottomright' }).addTo(map);

    const streetLayer = L.tileLayer(OSM_STREET_TILES, {
      attribution: OSM_ATTRIBUTION,
      maxNativeZoom: 19,
      maxZoom: 20,
    }).addTo(map);

    const satelliteLayer = L.tileLayer(ESRI_SATELLITE_TILES, {
      attribution: ESRI_ATTRIBUTION,
      maxNativeZoom: 19,
      maxZoom: 20,
    });

    const markersLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    streetLayerRef.current = streetLayer;
    satelliteLayerRef.current = satelliteLayer;
    markersLayerRef.current = markersLayer;

    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (isAddingRef.current && onMapClickRef.current) {
        onMapClickRef.current(e.latlng.lat, e.latlng.lng);
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => {
      window.clearTimeout(timer);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      streetLayerRef.current = null;
      satelliteLayerRef.current = null;
      markersLayerRef.current = null;
      userMarkerRef.current = null;
      draftMarkerRef.current = null;
    };
  }, []);

  // Re-validate size whenever Map tab becomes active so pins never drift
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeTab !== 'map') return;
    map.invalidateSize();
    const t = window.setTimeout(() => map.invalidateSize(), 150);
    return () => window.clearTimeout(t);
  }, [activeTab]);

  // Toggle between Street Map (OSM) and Satellite View (Esri World Imagery)
  useEffect(() => {
    const map = mapRef.current;
    const street = streetLayerRef.current;
    const satellite = satelliteLayerRef.current;
    if (!map || !street || !satellite) return;

    if (mapStyle === 'satellite') {
      if (map.hasLayer(street)) map.removeLayer(street);
      if (!map.hasLayer(satellite)) satellite.addTo(map);
    } else {
      if (map.hasLayer(satellite)) map.removeLayer(satellite);
      if (!map.hasLayer(street)) street.addTo(map);
    }
  }, [mapStyle]);

  // Render zone clusters (at zoom < 14) OR exact 32x32 [16, 16] court pins (at zoom >= 14)
  useEffect(() => {
    const map = mapRef.current;
    const layerGroup = markersLayerRef.current;
    if (!map || !layerGroup) return;

    layerGroup.clearLayers();

    const shouldCluster =
      clusteringEnabled &&
      !isAddingVenueMode &&
      zoomLevel < 14 &&
      venues.length > 26;

    const radiusMeters = zoomLevel <= 12 ? 900 : 520;
    const { clusters, singles } = shouldCluster
      ? buildSpatialClusters(
          venues,
          selectedVenueId,
          matchCountByVenueId,
          radiusMeters
        )
      : { clusters: [], singles: venues };

    // 1. Render spatial zone clusters at city zoom
    clusters.forEach((cluster) => {
      const clusterMarker = L.marker([cluster.lat, cluster.lng], {
        icon: createClusterDivIcon(cluster),
        zIndexOffset: cluster.activeMatchesTotal > 0 ? 550 : 350,
        title: `${cluster.venues.length} terenuri în zona ${cluster.zoneLabel}`,
      });

      clusterMarker.bindTooltip(
        `<div style="font-weight:800;font-size:12px;color:#064E3B;">${
          cluster.venues.length
        } terenuri • ${
          cluster.zoneLabel
        }</div><div style="font-size:11px;color:#475569;">${
          cluster.freeCount
        } gratis, ${
          cluster.venues.length - cluster.freeCount
        } cu plată — apasă pentru zoom</div>`,
        {
          direction: 'top',
          offset: [0, -22],
          opacity: 0.96,
        }
      );

      clusterMarker.on('click', () => {
        const bounds = L.latLngBounds(
          cluster.venues.map((v) => [v.lat, v.lng] as [number, number])
        );
        map.flyToBounds(bounds, {
          padding: [55, 55],
          maxZoom: 15,
          duration: 0.55,
        });
      });

      clusterMarker.addTo(layerGroup);
    });

    // 2. Render exact 32x32 [16, 16] court pins
    const showAllLabels = singles.length <= 28 || zoomLevel >= 15;

    singles.forEach((venue) => {
      const isSelected = venue.id === selectedVenueId;
      const activeMatchCount = matchCountByVenueId[venue.id] || 0;
      const showLabel =
        isSelected ||
        activeMatchCount > 0 ||
        showAllLabels ||
        (zoomLevel >= 13 &&
          (venue.source === 'curated' || venue.source === 'custom'));

      const marker = L.marker([venue.lat, venue.lng], {
        icon: createVenueDivIcon(
          venue,
          isSelected,
          showLabel,
          activeMatchCount
        ),
        zIndexOffset: isSelected
          ? 900
          : activeMatchCount > 0
          ? 600
          : venue.source === 'custom'
          ? 400
          : venue.source === 'curated'
          ? 250
          : venue.isFree
          ? 140
          : 100,
        title: venue.name,
        alt: venue.name,
      });

      const matchTooltipExtra =
        activeMatchCount > 0
          ? `<div style="font-size:11px;font-weight:800;color:#D97706;margin-top:2px;">🔥 ${activeMatchCount} ${
              activeMatchCount === 1 ? 'meci deschis' : 'meciuri deschise'
            } aici</div>`
          : '';

      marker.bindTooltip(
        `<div style="font-weight:700;font-size:12px;color:#064E3B;">${
          venue.name
        }</div><div style="font-size:11px;color:#475569;">${
          venue.isFree ? 'Gratis' : `${venue.hourlyRate} RON/oră`
        } • ${venue.sports.join(', ')}</div>${matchTooltipExtra}`,
        {
          direction: 'top',
          offset: [0, -18],
          opacity: 0.96,
        }
      );

      marker.on('click', () => {
        if (isAddingRef.current && onMapClickRef.current) {
          onMapClickRef.current(venue.lat, venue.lng);
          return;
        }
        onSelectRef.current(venue.id);
      });

      marker.addTo(layerGroup);
    });
  }, [
    venues,
    matchCountByVenueId,
    selectedVenueId,
    zoomLevel,
    clusteringEnabled,
    isAddingVenueMode,
  ]);

  // Render User Geolocation ("Poziția ta") Pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (!userLocation) return;

    const userMarker = L.marker([userLocation.lat, userLocation.lng], {
      icon: createUserLocationDivIcon(
        userLocation.isFallbackNeighborhood
          ? `Reper: ${userLocation.label}`
          : 'Poziția ta'
      ),
      zIndexOffset: 950,
      interactive: false,
    });

    userMarker.addTo(map);
    userMarkerRef.current = userMarker;
  }, [userLocation]);

  // Fly to user's location when "Lângă mine" is triggered on MapView
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !userLocation || userLocFlySignal === 0) return;
    map.flyTo([userLocation.lat, userLocation.lng], 14, { duration: 0.6 });
  }, [userLocFlySignal, userLocation]);

  // Render interactive draggable/clickable draft pin when adding a new court
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (draftMarkerRef.current) {
      draftMarkerRef.current.remove();
      draftMarkerRef.current = null;
    }

    if (!isAddingVenueMode || !draftPinCoords) return;

    const draftMarker = L.marker([draftPinCoords.lat, draftPinCoords.lng], {
      icon: createDraftPinIcon(),
      draggable: true,
      zIndexOffset: 1000,
    });

    draftMarker.on('dragend', () => {
      const pos = draftMarker.getLatLng();
      if (onMapClickRef.current) {
        onMapClickRef.current(pos.lat, pos.lng);
      }
    });

    draftMarker.addTo(map);
    draftMarkerRef.current = draftMarker;
  }, [isAddingVenueMode, draftPinCoords]);

  // Smoothly zoom right onto the exact court whenever user explicitly selects/focuses a venue
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedVenueId || flyToSignal === 0 || isAddingVenueMode) {
      return;
    }
    const target = venues.find((v) => v.id === selectedVenueId);
    if (!target) return;

    map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 17), {
      duration: 0.55,
    });
  }, [flyToSignal, selectedVenueId, venues, isAddingVenueMode]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo(TIMISOARA_CENTER, DEFAULT_ZOOM, { duration: 0.6 });
  };

  return (
    <div
      className={`sportly-leaflet-wrapper relative z-10 isolate w-full h-[calc(100vh-285px)] min-h-[470px] max-h-[690px] rounded-3xl overflow-hidden border shadow-sport bg-[#ECFDF5] ${
        isAddingVenueMode
          ? 'sportly-add-cursor border-amber-400 ring-2 ring-amber-300'
          : 'border-slate-200'
      }`}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Left Color-Coded Pin Legend */}
      <div className="absolute top-3.5 left-3.5 z-[450] inline-flex flex-wrap items-center gap-2.5 px-3 py-2 rounded-2xl bg-white/95 backdrop-blur-md border border-slate-200/90 shadow-md pointer-events-auto max-w-[calc(100%-210px)]">
        <div className="flex items-center gap-1.5 text-xs font-bold text-[#064E3B]">
          <span className="w-3 h-3 rounded-full bg-[#84CC16] border-2 border-[#064E3B] shrink-0" />
          <span>Gratis</span>
        </div>
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <span className="w-3 h-3 rounded-full bg-[#059669] border-2 border-emerald-950 shrink-0" />
          <span>Cu plată</span>
        </div>
        <div className="hidden sm:flex items-center gap-1 text-xs font-bold text-amber-800">
          <span className="w-3.5 h-3.5 rounded-full bg-amber-500 text-white text-[9px] font-black inline-flex items-center justify-center shrink-0">
            1
          </span>
          <span>Meci activ</span>
        </div>
      </div>

      {/* Bottom-Left Clustering Toggle Pill */}
      <div className="absolute bottom-3.5 left-3.5 z-[450] pointer-events-auto">
        <button
          type="button"
          onClick={() => setClusteringEnabled((v) => !v)}
          className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 border shadow-md backdrop-blur-md transition-all ${
            clusteringEnabled
              ? 'bg-white/95 text-[#064E3B] border-emerald-300'
              : 'bg-white/90 text-slate-600 border-slate-200'
          }`}
          title="Comută gruparea automată pe zone la zoom mic"
        >
          <Layers className="w-3.5 h-3.5 text-emerald-600" />
          <span>
            {clusteringEnabled ? 'Grupare zone: Activă' : 'Toți pin-ii vizibili'}
          </span>
        </button>
      </div>

      {/* Top-Right Controls: Street vs Satellite Toggle + Recenter */}
      <div className="absolute top-3.5 right-3.5 z-[450] flex items-center gap-2 pointer-events-auto">
        <div className="inline-flex items-center bg-white/95 backdrop-blur-md p-1 rounded-2xl border border-slate-200 shadow-md">
          <button
            type="button"
            onClick={() => setMapStyle('street')}
            className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all ${
              mapStyle === 'street'
                ? 'bg-[#064E3B] text-white shadow-sm'
                : 'text-slate-700 hover:text-[#064E3B]'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
            <span>Hartă Stradală</span>
          </button>
          <button
            type="button"
            onClick={() => setMapStyle('satellite')}
            className={`min-h-[34px] px-2.5 py-1 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-all ${
              mapStyle === 'satellite'
                ? 'bg-[#064E3B] text-[#84CC16] shadow-sm'
                : 'text-slate-700 hover:text-[#064E3B]'
            }`}
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Satelit</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleRecenter}
          title="Vedere generală Timișoara"
          aria-label="Vedere generală Timișoara"
          className="min-h-[42px] min-w-[42px] px-2.5 py-2 rounded-2xl bg-white/95 hover:bg-[#ECFDF5] backdrop-blur-md border border-slate-200 shadow-md text-xs font-bold text-[#064E3B] inline-flex items-center justify-center transition-colors"
        >
          <LocateFixed className="w-4 h-4 text-emerald-600" />
        </button>
      </div>
    </div>
  );
};
