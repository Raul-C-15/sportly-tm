import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, Layers } from 'lucide-react';
import type { SportCategory, UserGeoLocation, Venue } from '../types';
import { useSportly } from '../context/SportlyContext';
import { getPinSvgGlyph, haversineMeters } from '../utils/sportConfig';

const TIMISOARA_CENTER: [number, number] = [45.7537, 21.2257];
const DEFAULT_ZOOM = 13;

const ESRI_SATELLITE_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
const ESRI_HYBRID_LABELS_TILES =
  'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}';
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
  compact?: boolean;
  heightClassName?: string;
  recenterSignal?: number;
  activeSportIcon?: SportCategory;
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
 */
function createVenueDivIcon(
  venue: Venue,
  isSelected: boolean,
  showLabel: boolean,
  activeMatchesCount: number,
  preferredSport?: SportCategory
): L.DivIcon {
  const pinFill = venue.isFree ? '#10B981' : '#18181B';
  const pinStroke = isSelected
    ? '#FFFFFF'
    : activeMatchesCount > 0
    ? '#FCD34D'
    : '#FFFFFF';
  const glyphColor = '#FFFFFF';
  const badgeBg = venue.isFree ? '#FFFFFF' : '#18181B';
  const badgeText = venue.isFree ? '#047857' : '#FAFAFA';
  const badgeBorder = venue.isFree ? '#10B981' : '#3F3F46';
  const label = venue.isFree ? 'Gratis' : `${venue.hourlyRate} RON`;

  const ringShadow = isSelected
    ? '0 0 0 3px #10B981, 0 6px 16px rgba(0,0,0,0.45)'
    : activeMatchesCount > 0
    ? '0 0 0 2.5px #F59E0B, 0 4px 12px rgba(245,158,11,0.45)'
    : '0 3px 10px rgba(0,0,0,0.4)';

  const pulseHtml = isSelected
    ? `<span class="pin-pulse-ring" style="position:absolute;inset:-6px;border-radius:9999px;background:#10B981;pointer-events:none;"></span>`
    : '';

  const activeMatchBadgeHtml =
    activeMatchesCount > 0
      ? `<span style="position:absolute;top:-6px;right:-8px;z-index:4;min-width:18px;height:18px;padding:0 4px;border-radius:9999px;background:#F59E0B;color:#FFFFFF;border:2px solid #FFFFFF;font-size:10px;font-weight:800;line-height:14px;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 5px rgba(0,0,0,0.35);pointer-events:none;">${activeMatchesCount}</span>`
      : '';

  const resolvedSport =
    preferredSport && venue.sports.includes(preferredSport)
      ? preferredSport
      : venue.sports[0];
  const glyphSvg = getPinSvgGlyph(resolvedSport, glyphColor);

  const labelHtml = showLabel
    ? `<span style="position:absolute;top:34px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:1.5px 6px;border-radius:9999px;font-size:10px;font-weight:700;line-height:1.25;background:${badgeBg};color:${badgeText};border:1px solid ${badgeBorder};box-shadow:0 2px 6px rgba(0,0,0,0.35);pointer-events:none;">${label}</span>`
    : '';

  const html = `<div style="position:relative;width:32px;height:32px;margin:0;padding:0;display:block;box-sizing:border-box;">${pulseHtml}<div style="position:relative;z-index:2;width:32px;height:32px;border-radius:9999px;background:${pinFill};border:2px solid ${pinStroke};box-shadow:${ringShadow};display:flex;align-items:center;justify-content:center;box-sizing:border-box;">${glyphSvg}</div>${activeMatchBadgeHtml}${labelHtml}</div>`;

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
  const ringColor = mostlyFree ? '#10B981' : '#A1A1AA';

  const matchPillHtml =
    cluster.activeMatchesTotal > 0
      ? `<span style="position:absolute;top:-5px;right:-7px;z-index:4;padding:0 5px;height:18px;border-radius:9999px;background:#F59E0B;color:#FFFFFF;border:2px solid #FFFFFF;font-size:10px;font-weight:800;line-height:14px;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,0.35);pointer-events:none;">${cluster.activeMatchesTotal}</span>`
      : '';

  const html = `<div style="position:relative;width:40px;height:40px;margin:0;padding:0;display:block;box-sizing:border-box;"><div style="position:relative;z-index:2;width:40px;height:40px;border-radius:9999px;background:rgba(24,24,27,0.94);color:#FFFFFF;border:2.5px solid ${ringColor};box-shadow:0 4px 14px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:800;line-height:1;box-sizing:border-box;">${count}</div>${matchPillHtml}<span style="position:absolute;top:42px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:1.5px 6px;border-radius:9999px;font-size:9.5px;font-weight:700;line-height:1.2;background:rgba(24,24,27,0.92);color:#FAFAFA;border:1px solid #3F3F46;box-shadow:0 2px 6px rgba(0,0,0,0.35);pointer-events:none;">${cluster.zoneLabel}</span></div>`;

  return L.divIcon({
    className: 'sportly-custom-pin',
    html,
    iconSize: [40, 40],
    iconAnchor: [20, 20],
  });
}

function createUserLocationDivIcon(label: string): L.DivIcon {
  const html = `<div style="position:relative;width:24px;height:24px;margin:0;padding:0;display:block;box-sizing:border-box;"><span class="pin-pulse-ring" style="position:absolute;inset:-8px;border-radius:9999px;background:#0EA5E9;pointer-events:none;"></span><div style="position:relative;z-index:2;width:24px;height:24px;border-radius:9999px;background:#0284C7;border:3px solid #FFFFFF;box-shadow:0 0 0 2px #0369A1, 0 4px 10px rgba(2,132,199,0.5);box-sizing:border-box;"></div><span style="position:absolute;top:26px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:1.5px 6px;border-radius:9999px;font-size:10px;font-weight:700;line-height:1.2;background:#0369A1;color:#FFFFFF;border:1px solid #7DD3FC;box-shadow:0 2px 6px rgba(0,0,0,0.3);pointer-events:none;">${label}</span></div>`;

  return L.divIcon({
    className: 'sportly-custom-pin',
    html,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function createDraftPinIcon(): L.DivIcon {
  const html = `<div style="position:relative;width:32px;height:32px;margin:0;padding:0;display:block;box-sizing:border-box;"><span class="pin-pulse-ring" style="position:absolute;inset:-7px;border-radius:9999px;background:#F59E0B;pointer-events:none;"></span><div style="position:relative;z-index:2;width:32px;height:32px;border-radius:9999px;background:#F59E0B;border:3px solid #FFFFFF;box-shadow:0 0 0 3px #18181B, 0 6px 14px rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;box-sizing:border-box;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></div><span style="position:absolute;top:34px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:2px 7px;border-radius:9999px;font-size:10px;font-weight:700;line-height:1.25;background:#18181B;color:#FAFAFA;border:1px solid #F59E0B;box-shadow:0 2px 8px rgba(0,0,0,0.35);pointer-events:none;">Pin nou</span></div>`;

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
  compact = false,
  heightClassName,
  recenterSignal = 0,
  activeSportIcon,
}) => {
  const { activeTab } = useSportly();
  const [clusteringEnabled, setClusteringEnabled] = useState<boolean>(!compact);
  const [zoomLevel, setZoomLevel] = useState<number>(DEFAULT_ZOOM);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const draftMarkerRef = useRef<L.Marker | null>(null);

  const onSelectRef = useRef(onSelectVenue);
  const isAddingRef = useRef(isAddingVenueMode);
  const onMapClickRef = useRef(onMapClickForNewVenue);

  onSelectRef.current = onSelectVenue;
  isAddingRef.current = isAddingVenueMode;
  onMapClickRef.current = onMapClickForNewVenue;

  // Initialize Leaflet Satellite Map once safely (zero API keys required)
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

    L.tileLayer(ESRI_SATELLITE_TILES, {
      attribution: ESRI_ATTRIBUTION,
      maxNativeZoom: 19,
      maxZoom: 20,
    }).addTo(map);

    L.tileLayer(ESRI_HYBRID_LABELS_TILES, {
      maxNativeZoom: 19,
      maxZoom: 20,
      opacity: 0.9,
      pane: 'overlayPane',
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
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
      markersLayerRef.current = null;
      userMarkerRef.current = null;
      draftMarkerRef.current = null;
    };
  }, []);

  // Re-validate size whenever Map or Create tab becomes active so pins never drift
  useEffect(() => {
    const map = mapRef.current;
    if (!map || (activeTab !== 'map' && activeTab !== 'create')) return;
    map.invalidateSize();
    const t = window.setTimeout(() => map.invalidateSize(), 150);
    return () => window.clearTimeout(t);
  }, [activeTab]);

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

    const radiusMeters = zoomLevel <= 12 ? 1200 : 820;
    const { clusters, singles } = shouldCluster
      ? buildSpatialClusters(
          venues,
          selectedVenueId,
          matchCountByVenueId,
          radiusMeters
        )
      : { clusters: [], singles: venues };

    clusters.forEach((cluster) => {
      const clusterMarker = L.marker([cluster.lat, cluster.lng], {
        icon: createClusterDivIcon(cluster),
        zIndexOffset: cluster.activeMatchesTotal > 0 ? 550 : 350,
        title: `${cluster.venues.length} terenuri în zona ${cluster.zoneLabel}`,
      });

      clusterMarker.bindTooltip(
        `<div style="font-weight:700;font-size:12px;color:#18181B;">${
          cluster.venues.length
        } terenuri · ${
          cluster.zoneLabel
        }</div><div style="font-size:11px;color:#52525B;">${
          cluster.freeCount
        } gratis, ${
          cluster.venues.length - cluster.freeCount
        } cu plată</div>`,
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
          activeMatchCount,
          activeSportIcon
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
          ? `<div style="font-size:11px;font-weight:700;color:#D97706;margin-top:2px;">${activeMatchCount} ${
              activeMatchCount === 1 ? 'meci deschis' : 'meciuri deschise'
            }</div>`
          : '';

      marker.bindTooltip(
        `<div style="font-weight:700;font-size:12px;color:#18181B;">${
          venue.name
        }</div><div style="font-size:11px;color:#52525B;">${
          venue.isFree ? 'Gratis' : `${venue.hourlyRate} RON/oră`
        } · ${venue.sports.join(', ')}</div>${matchTooltipExtra}`,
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
    activeSportIcon,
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

    map.flyTo(
      [target.lat, target.lng],
      Math.max(map.getZoom(), compact ? 16 : 17),
      {
        duration: 0.55,
      }
    );
  }, [flyToSignal, selectedVenueId, venues, isAddingVenueMode, compact]);

  // Reset to Timișoara overview when recenterSignal increments (e.g. sport changed)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || recenterSignal === 0) return;
    map.flyTo(TIMISOARA_CENTER, DEFAULT_ZOOM, { duration: 0.5 });
  }, [recenterSignal]);

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;
    map.flyTo(TIMISOARA_CENTER, DEFAULT_ZOOM, { duration: 0.6 });
  };

  const resolvedHeightCls =
    heightClassName ||
    (compact
      ? 'h-[260px] sm:h-[310px]'
      : 'h-[calc(100vh-270px)] min-h-[460px] max-h-[680px]');

  return (
    <div
      className={`sportly-leaflet-wrapper relative z-10 isolate w-full ${resolvedHeightCls} rounded-2xl overflow-hidden border shadow-sport bg-zinc-900 ${
        isAddingVenueMode
          ? 'sportly-add-cursor border-amber-400 ring-2 ring-amber-400/50'
          : 'border-zinc-200/85 dark:border-zinc-800'
      }`}
    >
      <div ref={containerRef} className="w-full h-full" />

      {/* Top-Left Minimal Pin Legend */}
      <div className="absolute top-3 left-3 z-[450] inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-zinc-900/85 backdrop-blur-md border border-zinc-700/80 shadow-sm pointer-events-auto">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-100">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
          <span>Gratis</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-100">
          <span className="w-2.5 h-2.5 rounded-full bg-zinc-950 border border-zinc-400 shrink-0" />
          <span>Cu plată</span>
        </div>
        {!compact && (
          <div className="hidden sm:flex items-center gap-1 text-[11px] font-semibold text-amber-400">
            <span className="w-3.5 h-3.5 rounded-full bg-amber-500 text-white text-[9px] font-bold inline-flex items-center justify-center shrink-0">
              1
            </span>
            <span>Meci</span>
          </div>
        )}
      </div>

      {/* Bottom-Left Clustering Toggle Pill */}
      {venues.length > 26 && (
        <div className="absolute bottom-3 left-3 z-[450] pointer-events-auto">
          <button
            type="button"
            onClick={() => setClusteringEnabled((v) => !v)}
            className="min-h-[34px] px-2.5 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 border shadow-sm backdrop-blur-md bg-zinc-900/85 text-zinc-100 border-zinc-700/80 hover:bg-zinc-900 transition-all"
            title="Comută gruparea automată pe zone la zoom mic"
          >
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            <span>{clusteringEnabled ? 'Grupare zone' : 'Toți pin-ii'}</span>
          </button>
        </div>
      )}

      {/* Top-Right Recenter Button */}
      <div className="absolute top-3 right-3 z-[450] pointer-events-auto">
        <button
          type="button"
          onClick={handleRecenter}
          title="Vedere generală Timișoara"
          aria-label="Vedere generală Timișoara"
          className="min-h-[36px] min-w-[36px] rounded-xl bg-zinc-900/85 hover:bg-zinc-900 backdrop-blur-md border border-zinc-700/80 shadow-sm text-zinc-100 inline-flex items-center justify-center transition-colors"
        >
          <LocateFixed className="w-4 h-4 text-emerald-400" />
        </button>
      </div>
    </div>
  );
};
