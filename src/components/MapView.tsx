import React, { useEffect, useMemo, useState } from 'react';
import {
  Map as MapIcon,
  List,
  MapPin,
  SunMedium,
  Car,
  Shirt,
  Layers,
  Plus,
  ExternalLink,
  RotateCcw,
  X,
  CalendarCheck2,
  RefreshCw,
  Crosshair,
  Check,
  AlertCircle,
  Search,
  LocateFixed,
  Navigation,
  Flame,
  ShieldCheck,
  Users,
  Send,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';
import type {
  CrowdLevel,
  SportCategory,
  Venue,
  VenueCostFilter,
  VenueStatusReport,
} from '../types';
import {
  SPORT_CATEGORIES,
  SPORT_CONFIG,
  TIMISOARA_NEIGHBORHOODS,
  VENUE_COMMUNITY_STATUS_TAGS,
  detectNearestNeighborhood,
  formatDistanceMeters,
  formatMatchDateTime,
  formatRelativeMessageTime,
  haversineMeters,
  isMatchPast,
} from '../utils/sportConfig';
import {
  buildTelUrl,
  buildWhatsAppBookingUrl,
  formatRomanianPhoneDisplay,
  hasVenueWhatsApp,
} from '../utils/bookingHelpers';
import { TimisoaraMap } from './TimisoaraMap';

const SURFACE_PRESETS = [
  'Gazon sintetic',
  'Suprafață tartan',
  'Bitum / Asfalt',
  'Zgură',
  'Teren padel sticlă',
  'Masă outdoor ping pong',
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const CROWD_LEVEL_OPTIONS: CrowdLevel[] = [
  'Liber / Lejer',
  'Moderat',
  'Aglomerat seara',
];

function getCrowdBadgeStyle(level: CrowdLevel): string {
  switch (level) {
    case 'Liber / Lejer':
      return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/20';
    case 'Moderat':
      return 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/20';
    case 'Aglomerat seara':
      return 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border-amber-500/20';
  }
}

export const MapView: React.FC = () => {
  const {
    venues,
    venueReports,
    submitVenueReport,
    matches,
    isFetchingVenues,
    refreshVenuesFromMap,
    addVenueOnMap,
    userLocation,
    isLocatingUser,
    requestUserLocation,
    clearUserLocation,
    focusedVenueId,
    setFocusedVenueId,
    startCreateMatchAtVenue,
    openMatchDetails,
    openPlayerProfile,
    openBookingModal,
    currentUser,
  } = useSportly();

  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [costFilter, setCostFilter] = useState<VenueCostFilter>('all');
  const [onlyActiveMatches, setOnlyActiveMatches] = useState<boolean>(false);
  const [sportFilter, setSportFilter] = useState<'Toate' | SportCategory>(
    'Toate'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedVenueId, setSelectedVenueId] = useState<string | null>(
    venues[0]?.id ?? null
  );
  const [flyToSignal, setFlyToSignal] = useState<number>(0);
  const [userLocFlySignal, setUserLocFlySignal] = useState<number>(0);
  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);

  // "+ Adaugă teren nou" Interactive Pin-Drop State
  const [isAddingVenueMode, setIsAddingVenueMode] = useState<boolean>(false);
  const [draftPinCoords, setDraftPinCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [newVenueName, setNewVenueName] = useState<string>('');
  const [newVenueNeighborhood, setNewVenueNeighborhood] = useState<string>(
    TIMISOARA_NEIGHBORHOODS[0]
  );
  const [newVenueSports, setNewVenueSports] = useState<SportCategory[]>([
    'Fotbal Sintetic',
  ]);
  const [newVenueIsFree, setNewVenueIsFree] = useState<boolean>(true);
  const [newVenueRateInput, setNewVenueRateInput] = useState<string>('150');
  const [newVenueSurface, setNewVenueSurface] =
    useState<string>('Gazon sintetic');
  const [addFormError, setAddFormError] = useState<string>('');
  const [mobileAddSheetOpen, setMobileAddSheetOpen] = useState<boolean>(false);

  // Community Venue Status Report Form State
  const [reportingVenueId, setReportingVenueId] = useState<string | null>(null);
  const [reportTags, setReportTags] = useState<string[]>([]);
  const [reportCrowd, setReportCrowd] = useState<CrowdLevel>('Liber / Lejer');
  const [reportNote, setReportNote] = useState<string>('');

  const reportsByVenueId = useMemo(() => {
    const grouped: Record<string, VenueStatusReport[]> = {};
    for (const rep of venueReports) {
      if (!grouped[rep.venueId]) {
        grouped[rep.venueId] = [];
      }
      grouped[rep.venueId].push(rep);
    }
    for (const key of Object.keys(grouped)) {
      grouped[key].sort((a, b) => b.createdAt - a.createdAt);
    }
    return grouped;
  }, [venueReports]);

  const toggleReportTag = (tag: string) => {
    setReportTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleOpenReportForm = (venueId: string) => {
    if (reportingVenueId === venueId) {
      setReportingVenueId(null);
      return;
    }
    setReportingVenueId(venueId);
    setReportTags([]);
    setReportCrowd('Liber / Lejer');
    setReportNote('');
  };

  const handleVenueReportSubmit = (e: React.FormEvent, venueId: string) => {
    e.preventDefault();
    submitVenueReport({
      venueId,
      statusTags: reportTags,
      crowdLevel: reportCrowd,
      note: reportNote,
    });
    if (reportTags.length > 0 || reportNote.trim().length > 0) {
      setReportingVenueId(null);
      setReportTags([]);
      setReportNote('');
    }
  };

  const matchCountByVenueId = useMemo(() => {
    const counts: Record<string, number> = {};
    const now = Date.now();
    for (const m of matches) {
      if (isMatchPast(m, now)) continue;
      counts[m.venueId] = (counts[m.venueId] || 0) + 1;
    }
    return counts;
  }, [matches]);

  const venuesWithActiveMatchesCount = useMemo(
    () => venues.filter((v) => (matchCountByVenueId[v.id] || 0) > 0).length,
    [venues, matchCountByVenueId]
  );

  useEffect(() => {
    if (focusedVenueId) {
      setIsAddingVenueMode(false);
      setDraftPinCoords(null);
      setCostFilter('all');
      setOnlyActiveMatches(false);
      setSportFilter('Toate');
      setSearchQuery('');
      setViewMode('map');
      setSelectedVenueId(focusedVenueId);
      setFlyToSignal((n) => n + 1);
      setMobileSheetOpen(true);
      setFocusedVenueId(null);
    }
  }, [focusedVenueId, setFocusedVenueId]);

  useEffect(() => {
    if (!mobileSheetOpen && !mobileAddSheetOpen && !isAddingVenueMode) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mobileAddSheetOpen) {
          setMobileAddSheetOpen(false);
        } else if (isAddingVenueMode) {
          setIsAddingVenueMode(false);
          setDraftPinCoords(null);
        } else {
          setMobileSheetOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [mobileSheetOpen, mobileAddSheetOpen, isAddingVenueMode]);

  const distanceByVenueId = useMemo(() => {
    if (!userLocation) return {} as Record<string, number>;
    const map: Record<string, number> = {};
    for (const v of venues) {
      map[v.id] = haversineMeters(
        userLocation.lat,
        userLocation.lng,
        v.lat,
        v.lng
      );
    }
    return map;
  }, [venues, userLocation]);

  const filteredVenues = useMemo(() => {
    const q = normalizeText(searchQuery.trim());
    const base = venues.filter((venue) => {
      if (costFilter === 'free' && !venue.isFree) return false;
      if (costFilter === 'paid' && venue.isFree) return false;
      if (onlyActiveMatches && !(matchCountByVenueId[venue.id] > 0)) {
        return false;
      }
      if (sportFilter !== 'Toate' && !venue.sports.includes(sportFilter)) {
        return false;
      }
      if (q) {
        const haystack = normalizeText(
          `${venue.name} ${venue.neighborhood} ${venue.address} ${venue.sports.join(
            ' '
          )} ${venue.surface}`
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    if (userLocation) {
      return [...base].sort(
        (a, b) =>
          (distanceByVenueId[a.id] ?? Number.MAX_SAFE_INTEGER) -
          (distanceByVenueId[b.id] ?? Number.MAX_SAFE_INTEGER)
      );
    }

    return base;
  }, [
    venues,
    costFilter,
    onlyActiveMatches,
    matchCountByVenueId,
    sportFilter,
    searchQuery,
    userLocation,
    distanceByVenueId,
  ]);

  useEffect(() => {
    if (filteredVenues.length === 0) {
      setSelectedVenueId(null);
      setMobileSheetOpen(false);
      return;
    }
    if (
      !selectedVenueId ||
      !filteredVenues.some((v) => v.id === selectedVenueId)
    ) {
      setSelectedVenueId(filteredVenues[0].id);
    }
  }, [filteredVenues, selectedVenueId]);

  const selectedVenue: Venue | undefined = filteredVenues.find(
    (v) => v.id === selectedVenueId
  );

  const hasActiveFilters =
    costFilter !== 'all' ||
    onlyActiveMatches ||
    sportFilter !== 'Toate' ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setCostFilter('all');
    setOnlyActiveMatches(false);
    setSportFilter('Toate');
    setSearchQuery('');
  };

  const handleToggleNearMe = () => {
    if (userLocation) {
      clearUserLocation();
    } else {
      requestUserLocation();
      setUserLocFlySignal((n) => n + 1);
    }
  };

  const handleStartAddVenueMode = () => {
    setViewMode('map');
    setMobileSheetOpen(false);
    setAddFormError('');
    if (isAddingVenueMode) {
      setIsAddingVenueMode(false);
      setDraftPinCoords(null);
      setMobileAddSheetOpen(false);
      return;
    }
    setIsAddingVenueMode(true);
    setDraftPinCoords(null);
    setNewVenueName('');
    setNewVenueIsFree(true);
    setNewVenueRateInput('150');
  };

  const handleMapClickForNewVenue = (lat: number, lng: number) => {
    const detectedZone = detectNearestNeighborhood(lat, lng);
    setDraftPinCoords({ lat, lng });
    setNewVenueNeighborhood(detectedZone);
    setAddFormError('');
    setMobileAddSheetOpen(true);
  };

  const toggleNewVenueSport = (sp: SportCategory) => {
    setNewVenueSports((prev) =>
      prev.includes(sp) ? prev.filter((s) => s !== sp) : [...prev, sp]
    );
  };

  const handleSaveNewVenue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftPinCoords) {
      setAddFormError(
        'Apasă mai întâi pe hartă pe locul exact al terenului pentru a plasa pin-ul.'
      );
      return;
    }
    if (newVenueName.trim().length < 3) {
      setAddFormError(
        'Introdu numele terenului (minim 3 caractere, ex: Teren Baschet Parc).'
      );
      return;
    }
    if (newVenueSports.length === 0) {
      setAddFormError('Selectează cel puțin un sport disponibil pe acest teren.');
      return;
    }

    const parsedRate = Number(newVenueRateInput);
    if (!newVenueIsFree && (Number.isNaN(parsedRate) || parsedRate <= 0)) {
      setAddFormError('Introdu un tarif orar valid în RON (ex: 150).');
      return;
    }

    const saved = addVenueOnMap({
      name: newVenueName,
      lat: draftPinCoords.lat,
      lng: draftPinCoords.lng,
      neighborhood: newVenueNeighborhood,
      sports: newVenueSports,
      isFree: newVenueIsFree,
      hourlyRate: newVenueIsFree ? 0 : parsedRate,
      surface: newVenueSurface,
    });
    if (!saved) return;

    setCostFilter('all');
    setOnlyActiveMatches(false);
    setSportFilter('Toate');
    setSearchQuery('');
    setIsAddingVenueMode(false);
    setDraftPinCoords(null);
    setMobileAddSheetOpen(false);
    setSelectedVenueId(saved.id);
    setFlyToSignal((n) => n + 1);
  };

  const handlePinOrCardSelect = (
    venueId: string,
    openMobileDrawer = true,
    zoomToCourt = true
  ) => {
    setSelectedVenueId(venueId);
    if (zoomToCourt) {
      setFlyToSignal((n) => n + 1);
    }
    if (openMobileDrawer) {
      setMobileSheetOpen(true);
    }
  };

  const renderAddVenueForm = (onClose?: () => void) => (
    <form onSubmit={handleSaveNewVenue} noValidate className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400 mb-1">
            <Crosshair className="w-3 h-3" />
            Pin nou pe hartă
          </span>
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
            Adaugă teren nou
          </h3>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Închide formularul"
            className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {draftPinCoords ? (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs flex items-center justify-between gap-2">
          <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              {draftPinCoords.lat.toFixed(5)}, {draftPinCoords.lng.toFixed(5)}
            </span>
          </div>
          <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
            Trage pin-ul pt. ajustare
          </span>
        </div>
      ) : (
        <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs font-medium text-amber-900 dark:text-amber-200">
          Apasă direct pe hartă exact pe terenul pe care vrei să-l adaugi.
        </div>
      )}

      {addFormError && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-start gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{addFormError}</span>
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
          Numele terenului *
        </label>
        <input
          type="text"
          value={newVenueName}
          onChange={(e) => setNewVenueName(e.target.value)}
          placeholder="Ex: Teren Sintetic Școala 24"
          className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
        />
      </div>

      <div>
        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
          Cartier / Zonă
        </label>
        <select
          value={newVenueNeighborhood}
          onChange={(e) => setNewVenueNeighborhood(e.target.value)}
          className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
        >
          {TIMISOARA_NEIGHBORHOODS.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
          Sporturi disponibile *
        </label>
        <div className="flex flex-wrap gap-1.5">
          {SPORT_CATEGORIES.map((sp) => {
            const active = newVenueSports.includes(sp);
            const Icon = SPORT_CONFIG[sp].icon;
            return (
              <button
                key={sp}
                type="button"
                onClick={() => toggleNewVenueSport(sp)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-all ${
                  active
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{sp}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
          Tip acces *
        </label>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setNewVenueIsFree(true)}
            className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
              newVenueIsFree
                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Gratis
          </button>
          <button
            type="button"
            onClick={() => setNewVenueIsFree(false)}
            className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-semibold border transition-all ${
              !newVenueIsFree
                ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900'
                : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
            }`}
          >
            Cu plată
          </button>
        </div>
      </div>

      {!newVenueIsFree && (
        <div>
          <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
            Tarif estimativ (RON / oră)
          </label>
          <input
            type="number"
            min={10}
            max={1000}
            step={10}
            value={newVenueRateInput}
            onChange={(e) => setNewVenueRateInput(e.target.value)}
            className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 text-sm font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
        </div>
      )}

      <div>
        <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
          Suprafață
        </label>
        <select
          value={newVenueSurface}
          onChange={(e) => setNewVenueSurface(e.target.value)}
          className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/60 text-xs font-medium text-zinc-800 dark:text-zinc-200 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
        >
          {SURFACE_PRESETS.map((surf) => (
            <option key={surf} value={surf}>
              {surf}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => {
            setIsAddingVenueMode(false);
            setDraftPinCoords(null);
            setMobileAddSheetOpen(false);
          }}
          className="min-h-[42px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800"
        >
          Anulează
        </button>
        <button
          type="submit"
          className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-all"
        >
          <Check className="w-4 h-4" />
          <span>Salvează terenul</span>
        </button>
      </div>
    </form>
  );

  const renderVenueDetailsContent = (
    venue: Venue,
    showCloseBtn?: () => void,
    inListView = false
  ) => {
    const venueMatches = matches.filter(
      (m) => m.venueId === venue.id && !isMatchPast(m)
    );
    const vReports = reportsByVenueId[venue.id] || [];
    const latestReport = vReports[0];
    const tagFrequencyMap = new Map<string, number>();
    for (const rep of vReports) {
      for (const tag of rep.statusTags) {
        tagFrequencyMap.set(tag, (tagFrequencyMap.get(tag) || 0) + 1);
      }
    }
    const aggregatedTags = Array.from(tagFrequencyMap.entries()).sort(
      (a, b) => b[1] - a[1]
    );
    const recentNotes = vReports
      .filter((r) => r.note.trim().length > 0)
      .slice(0, 2);
    const isReportingHere = reportingVenueId === venue.id;
    const distMeters = userLocation ? distanceByVenueId[venue.id] : undefined;
    const googleMapsUrl = `https://www.google.com/maps/search/?api=1&query=${venue.lat},${venue.lng}`;

    return (
      <div className="flex flex-col h-full justify-between">
        <div className="space-y-4">
          {/* Header + Badges */}
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                    venue.isFree
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
                  }`}
                >
                  {venue.isFree
                    ? 'Gratis'
                    : `${venue.hourlyRate} RON / oră`}
                </span>

                {typeof distMeters === 'number' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/10 text-sky-700 dark:text-sky-400">
                    <Navigation className="w-3 h-3" />
                    {formatDistanceMeters(distMeters)}
                  </span>
                )}

                {(venue.sportLabels || venue.sports).map((label) => (
                  <span
                    key={label}
                    className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
                  >
                    {label}
                  </span>
                ))}
                {venue.bookingMode === 'request' && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    {venue.isPartner
                      ? 'Partener · Rezervare 1-click'
                      : 'Cerere rezervare 1-click'}
                  </span>
                )}
              </div>

              <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 leading-snug">
                {venue.name}
              </h3>

              <div className="flex items-start gap-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
                <span>
                  <strong className="font-semibold text-zinc-700 dark:text-zinc-300">
                    {venue.neighborhood}
                  </strong>{' '}
                  · {venue.address}
                </span>
              </div>
            </div>

            {showCloseBtn && (
              <button
                type="button"
                onClick={showCloseBtn}
                aria-label="Închide detaliile terenului"
                className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {venue.description}
          </p>

          {/* Practical Details Grid */}
          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-800 flex items-start gap-2">
              <Layers className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                  Suprafață
                </span>
                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  {venue.surface}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-800 flex items-start gap-2">
              <SunMedium className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                  Iluminat
                </span>
                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  {venue.lightingNote}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-800 flex items-start gap-2">
              <Car className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                  Parcare
                </span>
                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  {venue.parkingNote}
                </span>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/70 dark:border-zinc-800 flex items-start gap-2">
              <Shirt className="w-3.5 h-3.5 text-zinc-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                  Vestiare
                </span>
                <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                  {venue.lockerNote}
                </span>
              </div>
            </div>
          </div>

          {/* Community Confirmed Venue Status Card */}
          <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                  Status comunitate
                </span>
                {vReports.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-md bg-zinc-200/70 dark:bg-zinc-700 text-[10px] font-semibold text-zinc-700 dark:text-zinc-300">
                    {vReports.length}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => handleOpenReportForm(venue.id)}
                className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-all border ${
                  isReportingHere
                    ? 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    : 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                }`}
              >
                {isReportingHere ? (
                  <>
                    <X className="w-3 h-3" />
                    <span>Închide</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3 h-3" />
                    <span>Confirmă</span>
                  </>
                )}
              </button>
            </div>

            {latestReport ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold border ${getCrowdBadgeStyle(
                      latestReport.crowdLevel
                    )}`}
                  >
                    <Users className="w-3 h-3" />
                    <span>{latestReport.crowdLevel}</span>
                  </span>
                  <span className="text-zinc-500 dark:text-zinc-400">
                    · {formatRelativeMessageTime(latestReport.createdAt)}
                  </span>
                </div>

                {aggregatedTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {aggregatedTags.slice(0, 6).map(([tag, count]) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-medium text-zinc-700 dark:text-zinc-300"
                      >
                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>{tag}</span>
                        {count > 1 && (
                          <span className="text-[10px] text-zinc-400">
                            ({count}×)
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                )}

                {recentNotes.length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    {recentNotes.map((rep) => (
                      <div
                        key={rep.id}
                        className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-xs text-zinc-700 dark:text-zinc-300"
                      >
                        <p className="leading-snug">„{rep.note}”</p>
                        <p className="text-[10px] text-zinc-400 mt-1">
                          {rep.userId && rep.userId !== '__guest__' ? (
                            <button
                              type="button"
                              onClick={() => openPlayerProfile(rep.userId)}
                              className="font-semibold text-zinc-600 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 hover:underline"
                            >
                              {rep.authorName}
                            </button>
                          ) : (
                            rep.authorName
                          )}{' '}
                          · {formatRelativeMessageTime(rep.createdAt)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              !isReportingHere && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Nicio verificare recentă. Ai fost aici? Apasă{' '}
                  <strong className="text-zinc-700 dark:text-zinc-200">
                    Confirmă
                  </strong>{' '}
                  pentru a ajuta comunitatea.
                </p>
              )
            )}

            {isReportingHere && (
              <form
                onSubmit={(e) => handleVenueReportSubmit(e, venue.id)}
                className="p-3 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3 mt-1"
              >
                <div>
                  <span className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Nivel aglomerație
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CROWD_LEVEL_OPTIONS.map((lvl) => {
                      const active = reportCrowd === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setReportCrowd(lvl)}
                          className={`min-h-[34px] px-2 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                            active
                              ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                              : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          {lvl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                    Ce ai verificat?
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {VENUE_COMMUNITY_STATUS_TAGS.map((tag) => {
                      const selected = reportTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => toggleReportTag(tag)}
                          className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1 border transition-all ${
                            selected
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/40'
                              : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          {selected && <Check className="w-3 h-3" />}
                          <span>{tag}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <input
                    type="text"
                    maxLength={160}
                    value={reportNote}
                    onChange={(e) => setReportNote(e.target.value)}
                    placeholder="Observație scurtă (opțional)..."
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setReportingVenueId(null)}
                    className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    Anulează
                  </button>
                  <button
                    type="submit"
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Send className="w-3 h-3" />
                    <span>Publică</span>
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Active Matches at This Venue */}
          {venueMatches.length > 0 && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3">
              <p className="text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-1.5 mb-2">
                <CalendarCheck2 className="w-3.5 h-3.5" />
                <span>Meciuri deschise aici ({venueMatches.length})</span>
              </p>
              <div className="space-y-1.5">
                {venueMatches.map((m) => {
                  const count = m.playerIds.length + m.guestFriendsCount;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setMobileSheetOpen(false);
                        openMatchDetails(m.id);
                      }}
                      className="w-full p-2.5 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2 text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {m.title}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {formatMatchDateTime(
                            m.dateISO,
                            m.time,
                            m.displayDayHint
                          )}{' '}
                          · {count}/{m.totalSpots} jucători
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                        Vezi →
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="space-y-2 pt-4 mt-4 border-t border-zinc-100 dark:border-zinc-800">
          {(venue.bookingMode === 'request' ||
            venue.phone ||
            venue.whatsapp) && (
            <div className="rounded-xl bg-emerald-500/[0.07] dark:bg-emerald-500/10 border border-emerald-500/25 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                  {venue.isPartner
                    ? 'Rezervare directă partener'
                    : 'Trimite cerere rezervare către bază'}
                </span>
                {venue.phone && (
                  <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                    {formatRomanianPhoneDisplay(venue.phone)}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {venue.bookingMode === 'request' && (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileSheetOpen(false);
                      openBookingModal(venue.id, null);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors shadow-sm"
                  >
                    <CalendarCheck2 className="w-3.5 h-3.5" />
                    <span>Rezervă terenul</span>
                  </button>
                )}

                {hasVenueWhatsApp(venue) ? (
                  <a
                    href={
                      buildWhatsAppBookingUrl({
                        venue,
                        sport: venue.sports[0] || 'Fotbal Sintetic',
                        slotLabel: 'Seara aceasta / Mâine',
                        playersCount:
                          venue.sports.includes('Tenis') ||
                          venue.sports.includes('Padel')
                            ? 4
                            : 10,
                        organizerName: currentUser.name,
                      }) || '#'
                    }
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>Trimite pe WhatsApp</span>
                  </a>
                ) : venue.phone ? (
                  <a
                    href={buildTelUrl(venue.phone) || '#'}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>
                      Sună la bază ({formatRomanianPhoneDisplay(venue.phone)})
                    </span>
                  </a>
                ) : null}
              </div>
            </div>
          )}

          {inListView && (
            <button
              type="button"
              onClick={() => {
                setViewMode('map');
                handlePinOrCardSelect(venue.id, false, true);
              }}
              className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Arată pe hartă</span>
            </button>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setMobileSheetOpen(false);
                startCreateMatchAtVenue(venue.id);
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-all"
            >
              <Plus className="w-4 h-4" />
              <span>Creează meci aici</span>
            </button>

            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-800 font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
              <span>Google Maps</span>
            </a>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
      {/* Compact Minimalist Top Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Harta terenurilor
          </h1>
          <span className="text-xs sm:text-sm font-medium text-zinc-500 dark:text-zinc-400">
            {hasActiveFilters
              ? `${filteredVenues.length} din ${venues.length}`
              : `${venues.length} locații`}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isLocatingUser}
            onClick={handleToggleNearMe}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-all ${
              userLocation
                ? 'bg-sky-500/10 text-sky-700 dark:text-sky-400 border-sky-500/30'
                : 'bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800'
            }`}
          >
            <LocateFixed className="w-3.5 h-3.5 text-sky-500" />
            <span>
              {isLocatingUser
                ? 'Localizare...'
                : userLocation
                ? `${userLocation.label} ✕`
                : 'Lângă mine'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleStartAddVenueMode}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
              isAddingVenueMode
                ? 'bg-amber-500 hover:bg-amber-600 text-white'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            {isAddingVenueMode ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Renunță</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Teren nou</span>
              </>
            )}
          </button>

          <button
            type="button"
            disabled={isFetchingVenues}
            onClick={() => void refreshVenuesFromMap()}
            title="Sincronizează terenurile din hartă"
            aria-label="Sincronizează terenurile din hartă"
            className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 text-zinc-600 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-800 inline-flex items-center justify-center transition-colors"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isFetchingVenues ? 'animate-spin' : ''}`}
            />
          </button>

          <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-900 p-1 rounded-xl border border-zinc-200/70 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                viewMode === 'map'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              <span>Hartă</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsAddingVenueMode(false);
                setDraftPinCoords(null);
                setViewMode('list');
              }}
              className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                viewMode === 'list'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>Listă</span>
            </button>
          </div>
        </div>
      </div>

      {/* Add-Court Mode Interactive Callout */}
      {isAddingVenueMode && (
        <div className="mb-4 p-3 sm:px-4 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-medium text-amber-900 dark:text-amber-200">
            <Crosshair className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              {draftPinCoords
                ? 'Pin plasat. Completează detaliile pentru a salva terenul.'
                : 'Apasă pe hartă (sau comută pe Satelit) exact pe locul terenului.'}
            </span>
          </div>
          {draftPinCoords && (
            <button
              type="button"
              onClick={() => setMobileAddSheetOpen(true)}
              className="lg:hidden self-start min-h-[34px] px-3 py-1 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold"
            >
              Completează →
            </button>
          )}
        </div>
      )}

      {/* Clean Filter Strip */}
      <div className="space-y-2.5 mb-4">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setSportFilter('Toate')}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all border ${
              sportFilter === 'Toate'
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            Toate sporturile
          </button>
          {SPORT_CATEGORIES.map((sport) => {
            const Icon = SPORT_CONFIG[sport].icon;
            const active = sportFilter === sport;
            return (
              <button
                key={sport}
                type="button"
                onClick={() => setSportFilter(sport)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all border ${
                  active
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    active ? 'text-current' : SPORT_CONFIG[sport].iconColor
                  }`}
                />
                <span>{sport}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-900 p-1 rounded-xl border border-zinc-200/70 dark:border-zinc-800">
              {[
                { id: 'all', label: 'Toate' },
                { id: 'free', label: 'Gratis' },
                { id: 'paid', label: 'Cu plată' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCostFilter(item.id as VenueCostFilter)}
                  className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                    costFilter === item.id
                      ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                      : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setOnlyActiveMatches((v) => !v)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all border ${
                onlyActiveMatches
                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-500/40'
                  : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
              }`}
            >
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              <span>Meciuri active ({venuesWithActiveMatchesCount})</span>
            </button>
          </div>

          <div className="flex items-center gap-2 flex-1 sm:max-w-xs">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Caută teren sau cartier..."
                aria-label="Caută teren sau cartier în Timișoara"
                className="w-full min-h-[38px] pl-8 pr-8 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Șterge căutarea"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1 shrink-0 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredVenues.length === 0 && !isAddingVenueMode ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-10 text-center max-w-md mx-auto my-6">
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 flex items-center justify-center mx-auto mb-3">
            <MapPin className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 mb-1">
            Niciun teren găsit
          </h3>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mb-5">
            Resetează filtrele sau adaugă terenul direct pe hartă.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold text-xs inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Resetează filtrele</span>
            </button>
            <button
              type="button"
              onClick={handleStartAddVenueMode}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs inline-flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adaugă teren</span>
            </button>
          </div>
        </div>
      ) : viewMode === 'map' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 xl:col-span-8 space-y-3">
            <TimisoaraMap
              venues={filteredVenues}
              matchCountByVenueId={matchCountByVenueId}
              userLocation={userLocation}
              userLocFlySignal={userLocFlySignal}
              selectedVenueId={selectedVenueId}
              flyToSignal={flyToSignal}
              onSelectVenue={(id) => handlePinOrCardSelect(id, true, true)}
              isAddingVenueMode={isAddingVenueMode}
              draftPinCoords={draftPinCoords}
              onMapClickForNewVenue={handleMapClickForNewVenue}
            />

            {/* Quick Strip under Map on Mobile/Tablet */}
            {!isAddingVenueMode && (
              <div className="lg:hidden flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
                {filteredVenues.slice(0, 35).map((venue) => {
                  const isSelected = venue.id === selectedVenueId;
                  const dist = userLocation
                    ? distanceByVenueId[venue.id]
                    : undefined;
                  const mCount = matchCountByVenueId[venue.id] || 0;
                  return (
                    <button
                      key={venue.id}
                      type="button"
                      onClick={() =>
                        handlePinOrCardSelect(venue.id, true, true)
                      }
                      className={`min-h-[52px] px-3.5 py-2 rounded-xl border text-left shrink-0 transition-all max-w-[240px] ${
                        isSelected
                          ? 'bg-white dark:bg-zinc-900 border-emerald-500 ring-1 ring-emerald-500/30'
                          : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                          {venue.name}
                        </p>
                        {mCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 text-[10px] font-bold shrink-0">
                            {mCount}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {typeof dist === 'number'
                          ? `${formatDistanceMeters(dist)} · `
                          : ''}
                        {venue.isFree
                          ? 'Gratis'
                          : `${venue.hourlyRate} RON/oră`}{' '}
                        · {venue.neighborhood}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Desktop Right Panel */}
          <aside className="hidden lg:block lg:col-span-5 xl:col-span-4 bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/85 dark:border-zinc-800 p-5 shadow-sport sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto">
            {isAddingVenueMode
              ? renderAddVenueForm()
              : selectedVenue && renderVenueDetailsContent(selectedVenue)}
          </aside>
        </div>
      ) : (
        /* DIRECTORY LIST VIEW */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredVenues.map((venue) => (
            <div
              key={venue.id}
              className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/85 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 p-5 shadow-sport transition-all"
            >
              {renderVenueDetailsContent(venue, undefined, true)}
            </div>
          ))}
        </div>
      )}

      {/* Mobile Bottom Sheet for Selected Venue Details */}
      {mobileSheetOpen &&
        !isAddingVenueMode &&
        selectedVenue &&
        viewMode === 'map' && (
          <div
            className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm"
            onClick={() => setMobileSheetOpen(false)}
            role="dialog"
            aria-modal="true"
            aria-label={`Detalii teren ${selectedVenue.name}`}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-h-[86dvh] bg-white dark:bg-zinc-900 rounded-t-3xl p-5 overflow-y-auto shadow-2xl border-t border-zinc-200 dark:border-zinc-800"
            >
              <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-4" />
              {renderVenueDetailsContent(selectedVenue, () =>
                setMobileSheetOpen(false)
              )}
            </div>
          </div>
        )}

      {/* Mobile Bottom Sheet for Saving Newly Dropped Pin */}
      {mobileAddSheetOpen && isAddingVenueMode && viewMode === 'map' && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-sm"
          onClick={() => setMobileAddSheetOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Adaugă teren nou pe hartă"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[88dvh] bg-white dark:bg-zinc-900 rounded-t-3xl p-5 overflow-y-auto shadow-2xl border-t border-zinc-200 dark:border-zinc-800"
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto mb-3" />
            {renderAddVenueForm(() => setMobileAddSheetOpen(false))}
          </div>
        </div>
      )}
    </div>
  );
};
