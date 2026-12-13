import React, { useEffect, useMemo, useState } from 'react';
import {
  MapPin,
  Calendar,
  Clock,
  Users,
  Wallet,
  Award,
  CheckCircle2,
  AlertCircle,
  Minus,
  Plus,
  Backpack,
  Check,
  X,
  UserPlus,
  LogIn,
  Search,
  Map as MapIcon,
  ExternalLink,
  RotateCcw,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';
import type {
  SkillLevel,
  SportCategory,
  Venue,
  VenueCostFilter,
} from '../types';
import {
  SKILL_LEVELS,
  SKILL_STYLE,
  SPORT_CATEGORIES,
  SPORT_CONFIG,
  SPORT_EQUIPMENT_PRESETS,
  TIMISOARA_NEIGHBORHOODS,
  calculateCostPerPlayer,
  detectNearestNeighborhood,
  formatDistanceMeters,
  formatRON,
  getNextRecurringDateISO,
  getRelativeOffsetISO,
  haversineMeters,
  isMatchPast,
  normalizeRevolutTag,
} from '../utils/sportConfig';
import { TimisoaraMap } from './TimisoaraMap';

const CUSTOM_VENUE_VALUE = '__custom__';

const QUICK_TITLE_SUGGESTIONS: Record<SportCategory, string[]> = {
  'Fotbal Sintetic': [
    'Sintetic 5v5 – mai avem nevoie de 2 oameni',
    'Miuță amicală de seară după birou',
  ],
  Baschet: [
    'Baschet 3x3 relaxat la panou',
    'Meci 4x4 pe tartan – voie bună',
  ],
  Padel: [
    'Meci de padel la dublu, nivel mediu',
    'Padel de seară – căutăm al 4-lea jucător',
  ],
  Tenis: [
    'Tenis la dublu – 2 seturi dinamice',
    'Partener de schimb & set amical',
  ],
  'Ping Pong': [
    'Ping Pong la dublu în parc – am palete de rezervă',
    'Meciuri rotative de tenis de masă',
  ],
  Alergat: [
    'Alergare ușoară 5K pe Malul Begăi',
    'Alergare de grup prin Pădurea Verde',
  ],
  Bicicletă: [
    'Tură de seară pe Pista Begăi (25 km)',
    'Ieșire MTB lejeră prin Pădurea Verde',
  ],
  'Volei & Fitness': [
    'Volei amical în aer liber',
    'Antrenament Street Workout & Calisthenics în parc',
  ],
};

function normalizeSearch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const CreateMatchView: React.FC = () => {
  const {
    currentUser,
    venues,
    matches,
    userLocation,
    prefilledVenueId,
    clearPrefilledVenue,
    prefilledMatchTemplate,
    clearPrefilledMatchTemplate,
    createMatch,
    setActiveTab,
    isSupabaseCloudActive,
    isCloudAuthenticated,
    openAuthModal,
  } = useSportly();

  const initialSport: SportCategory = 'Fotbal Sintetic';
  const defaultVenue =
    venues.find((v) => v.sports.includes(initialSport)) ?? venues[0];

  const [sport, setSport] = useState<SportCategory>(initialSport);
  const [title, setTitle] = useState<string>('');
  const [venueId, setVenueId] = useState<string>(
    defaultVenue?.id ?? CUSTOM_VENUE_VALUE
  );

  // Venue filtering & interactive map state
  const [venueSearchQuery, setVenueSearchQuery] = useState<string>('');
  const [venueCostFilter, setVenueCostFilter] =
    useState<VenueCostFilter>('all');
  const [showVenueMap, setShowVenueMap] = useState<boolean>(true);
  const [mapFlySignal, setMapFlySignal] = useState<number>(0);
  const [mapRecenterSignal, setMapRecenterSignal] = useState<number>(0);

  // Custom spot state
  const [customVenueName, setCustomVenueName] = useState<string>('');
  const [customNeighborhood, setCustomNeighborhood] = useState<string>(
    TIMISOARA_NEIGHBORHOODS[0]
  );
  const [customAddress, setCustomAddress] = useState<string>('');
  const [customIsFree, setCustomIsFree] = useState<boolean>(true);
  const [customPinCoords, setCustomPinCoords] = useState<{
    lat: number;
    lng: number;
  } | null>(null);

  // Schedule & capacity state
  const [dateISO, setDateISO] = useState<string>(getRelativeOffsetISO(0));
  const [time, setTime] = useState<string>('19:30');
  const [totalSpots, setTotalSpots] = useState<number>(10);
  const [alreadyIn, setAlreadyIn] = useState<number>(8);
  const [totalCostInput, setTotalCostInput] = useState<string>(
    defaultVenue && !defaultVenue.isFree ? String(defaultVenue.hourlyRate) : '180'
  );
  const [skillLevel, setSkillLevel] = useState<SkillLevel>('Intermediar');
  const [hostNote, setHostNote] = useState<string>('');
  const [revolutTag, setRevolutTag] = useState<string>(
    currentUser.revolutTag || ''
  );
  const [equipmentLabels, setEquipmentLabels] = useState<string[]>(() =>
    SPORT_EQUIPMENT_PRESETS['Fotbal Sintetic'].slice(0, 2)
  );
  const [customEqInput, setCustomEqInput] = useState<string>('');
  const [reorganizedFromTitle, setReorganizedFromTitle] =
    useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (currentUser.revolutTag && !revolutTag) {
      setRevolutTag(currentUser.revolutTag);
    }
  }, [currentUser.revolutTag, revolutTag]);

  useEffect(() => {
    if (!prefilledMatchTemplate) return;
    const tpl = prefilledMatchTemplate;
    setSport(tpl.sport);
    setTitle(tpl.title);
    setSkillLevel(tpl.skillLevel);
    setDateISO(getNextRecurringDateISO(tpl.dateISO));
    setTime(tpl.time);
    setTotalSpots(tpl.totalSpots);
    setAlreadyIn(
      Math.min(
        Math.max(1, tpl.totalSpots - 1),
        Math.max(1, 1 + tpl.guestFriendsCount)
      )
    );
    setHostNote(tpl.hostNote || '');
    if (tpl.revolutTag) {
      setRevolutTag(tpl.revolutTag);
    }
    const eqLabels = (tpl.equipment ?? []).map((eq) => eq.label).filter(Boolean);
    setEquipmentLabels(
      eqLabels.length > 0
        ? eqLabels
        : SPORT_EQUIPMENT_PRESETS[tpl.sport].slice(0, 2)
    );

    const matchedVenue = venues.find((v) => v.id === tpl.venueId);
    if (matchedVenue) {
      setVenueId(matchedVenue.id);
      if (!tpl.isFree && tpl.totalCost > 0) {
        setTotalCostInput(String(tpl.totalCost));
      } else if (!matchedVenue.isFree) {
        setTotalCostInput(String(matchedVenue.hourlyRate));
      }
      setMapFlySignal((n) => n + 1);
    } else {
      setVenueId(CUSTOM_VENUE_VALUE);
      setCustomVenueName(tpl.venueName);
      setCustomNeighborhood(tpl.neighborhood);
      setCustomAddress(tpl.address);
      setCustomIsFree(tpl.isFree);
      if (!tpl.isFree && tpl.totalCost > 0) {
        setTotalCostInput(String(tpl.totalCost));
      }
    }

    setVenueSearchQuery('');
    setVenueCostFilter('all');
    setReorganizedFromTitle(tpl.title);
    setErrors({});
    clearPrefilledMatchTemplate();
  }, [prefilledMatchTemplate, venues, clearPrefilledMatchTemplate]);

  useEffect(() => {
    if (!prefilledVenueId) return;
    const found = venues.find((v) => v.id === prefilledVenueId);
    if (found) {
      setVenueId(found.id);
      if (found.sports.length > 0) {
        const primarySport = found.sports[0];
        setSport(primarySport);
        const defaults = SPORT_CONFIG[primarySport];
        setTotalSpots(defaults.defaultSpots);
        setAlreadyIn(defaults.defaultAlreadyIn);
        setEquipmentLabels(SPORT_EQUIPMENT_PRESETS[primarySport].slice(0, 2));
      }
      if (!found.isFree) {
        setTotalCostInput(String(found.hourlyRate));
      }
      setVenueSearchQuery('');
      setVenueCostFilter('all');
      setMapFlySignal((n) => n + 1);
    }
    clearPrefilledVenue();
  }, [prefilledVenueId, venues, clearPrefilledVenue]);

  // Active match counts per venue for subtle badge context on the map
  const activeMatchCountByVenueId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const m of matches) {
      if (!isMatchPast(m)) {
        counts[m.venueId] = (counts[m.venueId] || 0) + 1;
      }
    }
    return counts;
  }, [matches]);

  // Strictly filter courts by the selected sport!
  const sportVenues = useMemo(() => {
    const matching = venues.filter((v) => v.sports.includes(sport));
    return [...matching].sort((a, b) => {
      if (userLocation) {
        const da = haversineMeters(
          userLocation.lat,
          userLocation.lng,
          a.lat,
          a.lng
        );
        const db = haversineMeters(
          userLocation.lat,
          userLocation.lng,
          b.lat,
          b.lng
        );
        if (Math.abs(da - db) > 50) return da - db;
      }
      const rank = (item: Venue) =>
        item.source === 'custom'
          ? 0
          : item.bookingMode === 'request'
          ? 1
          : item.source === 'curated'
          ? 2
          : 3;
      const rDiff = rank(a) - rank(b);
      if (rDiff !== 0) return rDiff;
      return a.name.localeCompare(b.name, 'ro');
    });
  }, [venues, sport, userLocation]);

  const freeSportVenuesCount = useMemo(
    () => sportVenues.filter((v) => v.isFree).length,
    [sportVenues]
  );
  const paidSportVenuesCount = sportVenues.length - freeSportVenuesCount;

  const filteredSportVenues = useMemo(() => {
    const q = normalizeSearch(venueSearchQuery.trim());
    return sportVenues.filter((v) => {
      if (venueCostFilter === 'free' && !v.isFree) return false;
      if (venueCostFilter === 'paid' && v.isFree) return false;
      if (q) {
        const haystack = normalizeSearch(
          `${v.name} ${v.neighborhood} ${v.address} ${v.surface}`
        );
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [sportVenues, venueCostFilter, venueSearchQuery]);

  const selectedVenue = useMemo(
    () =>
      venueId === CUSTOM_VENUE_VALUE
        ? undefined
        : venues.find((v) => v.id === venueId),
    [venueId, venues]
  );

  const isFreeMatch =
    venueId === CUSTOM_VENUE_VALUE
      ? customIsFree
      : selectedVenue
      ? selectedVenue.isFree
      : false;

  const parsedCost = Number(totalCostInput);
  const validNumericCost =
    !Number.isNaN(parsedCost) && parsedCost > 0 ? parsedCost : 0;

  const handleSportChange = (nextSport: SportCategory) => {
    setSport(nextSport);
    const meta = SPORT_CONFIG[nextSport];
    setTotalSpots(meta.defaultSpots);
    setAlreadyIn(meta.defaultAlreadyIn);
    setEquipmentLabels(SPORT_EQUIPMENT_PRESETS[nextSport].slice(0, 2));
    setVenueSearchQuery('');
    setVenueCostFilter('all');
    setMapRecenterSignal((n) => n + 1);

    if (
      venueId !== CUSTOM_VENUE_VALUE &&
      (!selectedVenue || !selectedVenue.sports.includes(nextSport))
    ) {
      const nextMatching = venues
        .filter((v) => v.sports.includes(nextSport))
        .sort((a, b) => {
          const rank = (item: Venue) =>
            item.source === 'custom' ? 0 : item.source === 'curated' ? 1 : 2;
          const rDiff = rank(a) - rank(b);
          if (rDiff !== 0) return rDiff;
          return a.name.localeCompare(b.name, 'ro');
        });
      const firstForSport = nextMatching[0];
      if (firstForSport) {
        setVenueId(firstForSport.id);
        if (!firstForSport.isFree) {
          setTotalCostInput(String(firstForSport.hourlyRate));
        }
      } else {
        setVenueId(CUSTOM_VENUE_VALUE);
      }
    }
  };

  const handleVenueChange = (nextVenueId: string, flyOnMap = true) => {
    setVenueId(nextVenueId);
    if (nextVenueId !== CUSTOM_VENUE_VALUE) {
      const found = venues.find((v) => v.id === nextVenueId);
      if (found && !found.isFree) {
        setTotalCostInput(String(found.hourlyRate));
      }
      if (flyOnMap) {
        setMapFlySignal((n) => n + 1);
      }
    }
    setErrors((prev) => {
      const copy = { ...prev };
      delete copy.customVenueName;
      delete copy.totalCost;
      return copy;
    });
  };

  const handleCustomMapPinClick = (lat: number, lng: number) => {
    setCustomPinCoords({ lat, lng });
    const detectedZone = detectNearestNeighborhood(lat, lng);
    setCustomNeighborhood(detectedZone);
  };

  const adjustTotalSpots = (delta: number) => {
    setTotalSpots((prev) => {
      const next = Math.min(30, Math.max(2, prev + delta));
      if (alreadyIn >= next) {
        setAlreadyIn(Math.max(1, next - 1));
      }
      return next;
    });
  };

  const adjustAlreadyIn = (delta: number) => {
    setAlreadyIn((prev) => Math.min(totalSpots - 1, Math.max(1, prev + delta)));
  };

  const validateForm = (): boolean => {
    const nextErrors: Record<string, string> = {};

    if (title.trim().length < 4) {
      nextErrors.title =
        'Te rugăm să introduci un titlu clar (minim 4 caractere).';
    }

    if (venueId === CUSTOM_VENUE_VALUE && customVenueName.trim().length < 3) {
      nextErrors.customVenueName =
        'Introdu numele terenului sau al parcului (minim 3 caractere).';
    }

    if (!dateISO) {
      nextErrors.dateISO = 'Selectează data meciului.';
    }

    if (!time) {
      nextErrors.time = 'Selectează ora de începere.';
    }

    if (
      !Number.isInteger(totalSpots) ||
      totalSpots < 2 ||
      totalSpots > 30
    ) {
      nextErrors.spots =
        'Numărul total de jucători trebuie să fie între 2 și 30.';
    } else if (
      !Number.isInteger(alreadyIn) ||
      alreadyIn < 1 ||
      alreadyIn >= totalSpots
    ) {
      nextErrors.spots =
        'Numărul jucătorilor deja înscriși trebuie să fie cel puțin 1 și mai mic decât totalul locurilor.';
    }

    if (!isFreeMatch) {
      if (
        totalCostInput.trim() === '' ||
        Number.isNaN(parsedCost) ||
        parsedCost <= 0 ||
        parsedCost > 5000
      ) {
        nextErrors.totalCost =
          'Introdu un cost total pozitiv valid în RON (ex: 180).';
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const toggleEquipmentPreset = (label: string) => {
    setEquipmentLabels((prev) =>
      prev.includes(label)
        ? prev.filter((item) => item !== label)
        : [...prev, label]
    );
  };

  const handleAddCustomEquipment = () => {
    const clean = customEqInput.trim();
    if (!clean) return;
    if (
      !equipmentLabels.some(
        (item) => item.toLowerCase() === clean.toLowerCase()
      )
    ) {
      setEquipmentLabels((prev) => [...prev, clean]);
    }
    setCustomEqInput('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    createMatch({
      sport,
      skillLevel,
      title,
      venueId,
      customVenue:
        venueId === CUSTOM_VENUE_VALUE
          ? {
              name: customVenueName,
              neighborhood: customNeighborhood,
              address: customAddress,
              isFree: customIsFree,
              lat: customPinCoords?.lat,
              lng: customPinCoords?.lng,
            }
          : undefined,
      isFree: isFreeMatch,
      totalCost: isFreeMatch ? 0 : Math.round(parsedCost),
      revolutTag: isFreeMatch
        ? undefined
        : normalizeRevolutTag(revolutTag) || undefined,
      equipmentLabels,
      dateISO,
      time,
      totalSpots,
      alreadyJoinedCount: alreadyIn,
      hostNote,
    });
  };

  const spotsOpen = Math.max(1, totalSpots - alreadyIn);
  const pricePerPersonFull = calculateCostPerPlayer(
    validNumericCost,
    totalSpots
  );
  const pricePerPersonCurrent = calculateCostPerPlayer(
    validNumericCost,
    alreadyIn
  );

  const isCustomMode = venueId === CUSTOM_VENUE_VALUE;

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-14">
      <div className="mb-5">
        <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
          Creează meci
        </h1>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">
          Publică anunțul și strânge rapid jucători în Timișoara.
        </p>
      </div>

      {reorganizedFromTitle && (
        <div className="mb-5 p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <RotateCcw className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <p className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 truncate">
              Reorganizezi{' '}
              <strong className="font-bold">„{reorganizedFromTitle}”</strong> —
              verifică data aleasă și publică!
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReorganizedFromTitle('')}
            aria-label="Închide notificarea de reorganizare"
            className="p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isSupabaseCloudActive && !isCloudAuthenticated && (
        <div className="mb-5 p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sport">
          <div>
            <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Intră în cont pentru a publica meciul pe numele tău
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Durează câteva secunde ca jucătorii să știe cine organizează.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Creează cont</span>
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Intră</span>
            </button>
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/85 dark:border-zinc-800 shadow-sport p-5 sm:p-7 space-y-6"
      >
        {/* 1. Sport Visual Icon Grid */}
        <div>
          <label className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2.5">
            1. Ce sport jucați?
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {SPORT_CATEGORIES.map((cat) => {
              const meta = SPORT_CONFIG[cat];
              const Icon = meta.icon;
              const isSelected = sport === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => handleSportChange(cat)}
                  className={`min-h-[62px] p-3 rounded-xl border flex flex-col items-center justify-center gap-1.5 text-center transition-all ${
                    isSelected
                      ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900 shadow-sm'
                      : 'bg-zinc-50 dark:bg-zinc-800/50 hover:bg-zinc-100 dark:hover:bg-zinc-800 border-zinc-200/80 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 ${
                      isSelected ? 'text-current' : meta.iconColor
                    }`}
                  />
                  <span className="text-xs font-semibold leading-tight">
                    {cat}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Match Title & Description */}
        <div className="space-y-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
          <div>
            <label
              htmlFor="match-title"
              className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1.5"
            >
              2. Titlul meciului *
            </label>
            <input
              id="match-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) {
                  setErrors((prev) => ({ ...prev, title: '' }));
                }
              }}
              placeholder="Ex: Sintetic 5v5 – mai avem nevoie de 2 oameni"
              className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 transition-all ${
                errors.title
                  ? 'border-rose-400 bg-rose-500/5 focus:ring-rose-400/40'
                  : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 focus:ring-emerald-500/40'
              }`}
            />
            {errors.title && (
              <p className="mt-1.5 text-xs font-medium text-rose-500 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{errors.title}</span>
              </p>
            )}

            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              <span className="text-[11px] font-medium text-zinc-400">
                Idei:
              </span>
              {QUICK_TITLE_SUGGESTIONS[sport].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => {
                    setTitle(suggestion);
                    setErrors((prev) => ({ ...prev, title: '' }));
                  }}
                  className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/80 dark:hover:bg-zinc-700 text-zinc-600 dark:text-zinc-300 transition-colors"
                >
                  + {suggestion}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label
              htmlFor="match-note"
              className="block text-xs font-semibold text-zinc-600 dark:text-zinc-400 mb-1.5"
            >
              Detalii organizatorice (opțional)
            </label>
            <textarea
              id="match-note"
              rows={2}
              value={hostNote}
              onChange={(e) => setHostNote(e.target.value)}
              placeholder="Ex: Aduc eu mingea, luați tricou alb și negru."
              className="w-full px-3.5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 transition-all"
            />
          </div>
        </div>

        {/* 3. Sport-Filtered Venue Selector + Interactive Map Preview */}
        <div className="space-y-3.5 pt-4 border-t border-zinc-100 dark:border-zinc-800">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                3. Terenul de {sport} *
              </label>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                {sportVenues.length}{' '}
                {sportVenues.length === 1 ? 'teren' : 'terenuri'} în Timișoara
              </span>
            </div>

            <div className="flex items-center gap-1.5 self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setShowVenueMap((v) => !v)}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-all ${
                  showVenueMap
                    ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/35'
                    : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-zinc-300'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>{showVenueMap ? 'Ascunde harta' : 'Vezi pe hartă'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (isCustomMode) {
                    const first = sportVenues[0];
                    if (first) handleVenueChange(first.id, true);
                  } else {
                    handleVenueChange(CUSTOM_VENUE_VALUE, false);
                    setShowVenueMap(true);
                  }
                }}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-semibold inline-flex items-center gap-1 border transition-all ${
                  isCustomMode
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                    : 'bg-zinc-50 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-zinc-300'
                }`}
              >
                {isCustomMode ? (
                  <>
                    <X className="w-3.5 h-3.5" />
                    <span>Înapoi la terenuri</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Locație nouă</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {!isCustomMode && (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={venueSearchQuery}
                  onChange={(e) => setVenueSearchQuery(e.target.value)}
                  placeholder={`Caută teren de ${sport.toLowerCase()} sau zonă (ex: Rozelor, Baza 2)...`}
                  aria-label={`Caută teren de ${sport}`}
                  className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                {venueSearchQuery && (
                  <button
                    type="button"
                    onClick={() => setVenueSearchQuery('')}
                    aria-label="Șterge căutarea terenului"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl shrink-0 self-start sm:self-auto">
                {[
                  {
                    id: 'all' as VenueCostFilter,
                    label: `Toate (${sportVenues.length})`,
                  },
                  {
                    id: 'free' as VenueCostFilter,
                    label: `Gratis (${freeSportVenuesCount})`,
                  },
                  {
                    id: 'paid' as VenueCostFilter,
                    label: `Plată (${paidSportVenuesCount})`,
                  },
                ].map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setVenueCostFilter(pill.id)}
                    className={`min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                      venueCostFilter === pill.id
                        ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Interactive Map Preview (filtered strictly to the chosen sport!) */}
          {showVenueMap && (
            <div className="space-y-1.5">
              <TimisoaraMap
                compact
                heightClassName="h-[250px] sm:h-[300px]"
                venues={isCustomMode ? sportVenues : filteredSportVenues}
                matchCountByVenueId={activeMatchCountByVenueId}
                userLocation={userLocation}
                userLocFlySignal={0}
                selectedVenueId={isCustomMode ? null : venueId}
                flyToSignal={mapFlySignal}
                recenterSignal={mapRecenterSignal}
                activeSportIcon={sport}
                onSelectVenue={(pickedId) => {
                  handleVenueChange(pickedId, true);
                  window.setTimeout(() => {
                    document
                      .getElementById(`create-venue-opt-${pickedId}`)
                      ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
                  }, 50);
                }}
                isAddingVenueMode={isCustomMode}
                draftPinCoords={customPinCoords}
                onMapClickForNewVenue={handleCustomMapPinClick}
              />
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 px-1">
                {isCustomMode
                  ? 'Apasă pe hartă în locul terenului nou pentru a pune pin-ul exact (opțional).'
                  : `Pe hartă apar doar terenurile de ${sport}. Apasă pe orice pin sau alege din lista de mai jos.`}
              </p>
            </div>
          )}

          {!isCustomMode ? (
            <>
              {/* Scrollable Sport-Filtered Courts List */}
              {filteredSportVenues.length === 0 ? (
                <div className="p-5 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 text-center space-y-2">
                  <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    Niciun teren de {sport} găsit pentru filtrul curent.
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setVenueSearchQuery('');
                        setVenueCostFilter('all');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
                    >
                      Resetează căutarea
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleVenueChange(CUSTOM_VENUE_VALUE, false)
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      + Adaugă locație nouă
                    </button>
                  </div>
                </div>
              ) : (
                <div className="max-h-[220px] overflow-y-auto rounded-xl border border-zinc-200/85 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800/80 bg-zinc-50/50 dark:bg-zinc-900/60">
                  {filteredSportVenues.map((v) => {
                    const active = v.id === venueId;
                    const distMeters = userLocation
                      ? haversineMeters(
                          userLocation.lat,
                          userLocation.lng,
                          v.lat,
                          v.lng
                        )
                      : null;

                    return (
                      <button
                        key={v.id}
                        id={`create-venue-opt-${v.id}`}
                        type="button"
                        onClick={() => handleVenueChange(v.id, true)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition-colors ${
                          active
                            ? 'bg-emerald-500/10 dark:bg-emerald-500/15'
                            : 'hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60'
                        }`}
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span
                            className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                              active
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900'
                            }`}
                          >
                            {active && (
                              <Check className="w-2.5 h-2.5 stroke-[3]" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p
                                className={`text-xs sm:text-sm font-semibold truncate ${
                                  active
                                    ? 'text-emerald-800 dark:text-emerald-300'
                                    : 'text-zinc-900 dark:text-zinc-100'
                                }`}
                              >
                                {v.name}
                              </p>
                              {v.bookingMode === 'request' && (
                                <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold shrink-0">
                                  Cerere 1-click
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {v.neighborhood} · {v.surface}
                              {distMeters !== null
                                ? ` · ${formatDistanceMeters(distMeters)}`
                                : ''}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                            v.isFree
                              ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                              : 'bg-zinc-200/70 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
                          }`}
                        >
                          {v.isFree ? 'Gratis' : `${v.hourlyRate} RON/h`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Selected Venue Confirmation Summary */}
              {selectedVenue && (
                <div className="rounded-xl p-3 bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                        Selectat: {selectedVenue.name}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {selectedVenue.neighborhood} · {selectedVenue.address}
                      </p>
                    </div>
                  </div>
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${selectedVenue.lat},${selectedVenue.lng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="self-start sm:self-auto min-h-[30px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 shrink-0 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
                  >
                    <span>Google Maps</span>
                    <ExternalLink className="w-3 h-3 text-zinc-400" />
                  </a>
                </div>
              )}
            </>
          ) : (
            <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Nume teren / parc *
                  </label>
                  <input
                    type="text"
                    value={customVenueName}
                    onChange={(e) => setCustomVenueName(e.target.value)}
                    placeholder={`Ex: Teren ${sport} Baza 1`}
                    className={`w-full min-h-[42px] px-3.5 py-2 rounded-xl border text-sm bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 ${
                      errors.customVenueName
                        ? 'border-rose-400 focus:ring-rose-400/40'
                        : 'border-zinc-200 dark:border-zinc-700 focus:ring-emerald-500/40'
                    }`}
                  />
                  {errors.customVenueName && (
                    <p className="mt-1 text-xs font-medium text-rose-500">
                      {errors.customVenueName}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Zona terenului
                  </label>
                  <select
                    value={customNeighborhood}
                    onChange={(e) => setCustomNeighborhood(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  >
                    {TIMISOARA_NEIGHBORHOODS.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Adresă sau reper (opțional)
                </label>
                <input
                  type="text"
                  value={customAddress}
                  onChange={(e) => setCustomAddress(e.target.value)}
                  placeholder="Ex: Lângă Sala Olimpia"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              {customPinCoords && (
                <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                  ✓ Pin plasat pe hartă ({customPinCoords.lat.toFixed(4)},{' '}
                  {customPinCoords.lng.toFixed(4)})
                </p>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCustomIsFree(true)}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-all ${
                    customIsFree
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Gratis
                </button>
                <button
                  type="button"
                  onClick={() => setCustomIsFree(false)}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold border transition-all ${
                    !customIsFree
                      ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900'
                      : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                  }`}
                >
                  Cu plată
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 4. Date & Time Picker */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-zinc-100 dark:border-zinc-800">
          <div>
            <label
              htmlFor="match-date"
              className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1.5 flex items-center gap-1.5"
            >
              <Calendar className="w-4 h-4 text-zinc-400" />
              <span>4. Data meciului *</span>
            </label>
            <input
              id="match-date"
              type="date"
              min={getRelativeOffsetISO(0)}
              value={dateISO}
              onChange={(e) => setDateISO(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            <div className="flex items-center gap-1.5 mt-2">
              {[
                { label: 'Azi', offset: 0 },
                { label: 'Mâine', offset: 1 },
                { label: 'Peste 2 zile', offset: 2 },
              ].map((d) => {
                const targetISO = getRelativeOffsetISO(d.offset);
                return (
                  <button
                    key={d.label}
                    type="button"
                    onClick={() => setDateISO(targetISO)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                      dateISO === targetISO
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                    }`}
                  >
                    {d.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="match-time"
              className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-1.5 flex items-center gap-1.5"
            >
              <Clock className="w-4 h-4 text-zinc-400" />
              <span>Ora de start *</span>
            </label>
            <input
              id="match-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              {['18:00', '19:00', '20:00', '21:00', '10:00'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTime(preset)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    time === preset
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 5. Player Spots & Already Joined Stepper */}
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
          <label className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
            <Users className="w-4 h-4 text-zinc-400" />
            <span>5. Locuri și jucători deja strânși</span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800">
              <span className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
                Număr total de locuri
              </span>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => adjustTotalSpots(-1)}
                  disabled={totalSpots <= 2}
                  aria-label="Scade numărul total de locuri"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 flex items-center justify-center text-zinc-700 dark:text-zinc-200"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-xl font-bold text-zinc-900 dark:text-zinc-100">
                  {totalSpots}
                </span>
                <button
                  type="button"
                  onClick={() => adjustTotalSpots(1)}
                  disabled={totalSpots >= 30}
                  aria-label="Crește numărul total de locuri"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 flex items-center justify-center text-zinc-700 dark:text-zinc-200"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800">
              <span className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
                Câți sunteți deja (inclusiv tu)?
              </span>
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => adjustAlreadyIn(-1)}
                  disabled={alreadyIn <= 1}
                  aria-label="Scade numărul jucătorilor deja înscriși"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 flex items-center justify-center text-zinc-700 dark:text-zinc-200"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                  {alreadyIn}
                </span>
                <button
                  type="button"
                  onClick={() => adjustAlreadyIn(1)}
                  disabled={alreadyIn >= totalSpots - 1}
                  aria-label="Crește numărul jucătorilor deja înscriși"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 flex items-center justify-center text-zinc-700 dark:text-zinc-200"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="px-3.5 py-2 rounded-xl bg-zinc-100/80 dark:bg-zinc-800/60 text-xs font-medium text-zinc-700 dark:text-zinc-300 flex items-center justify-between">
            <span>
              În Feed: {alreadyIn}/{totalSpots} jucători
            </span>
            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
              {spotsOpen} {spotsOpen === 1 ? 'loc liber' : 'locuri libere'}
            </span>
          </div>

          {errors.spots && (
            <p className="text-xs font-medium text-rose-500 flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{errors.spots}</span>
            </p>
          )}
        </div>

        {/* 6. Live Cost Preview & Court Cost Input */}
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
          <label className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
            <Wallet className="w-4 h-4 text-zinc-400" />
            <span>6. Costul terenului</span>
          </label>

          {isFreeMatch ? (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/20 p-3.5 flex items-center justify-between">
              <span className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                Acces gratuit · 0 RON / persoană
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-stretch">
              <div className="sm:col-span-5">
                <label
                  htmlFor="total-cost-input"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                >
                  Cost total teren (RON) *
                </label>
                <div className="relative">
                  <input
                    id="total-cost-input"
                    type="number"
                    min={1}
                    max={5000}
                    step={5}
                    value={totalCostInput}
                    onChange={(e) => {
                      setTotalCostInput(e.target.value);
                      if (errors.totalCost) {
                        setErrors((prev) => ({ ...prev, totalCost: '' }));
                      }
                    }}
                    className={`w-full min-h-[44px] pl-3.5 pr-14 py-2 rounded-xl border text-base font-bold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 ${
                      errors.totalCost
                        ? 'border-rose-400 bg-rose-500/5 focus:ring-rose-400/40'
                        : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 focus:ring-emerald-500/40'
                    }`}
                  />
                  <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400">
                    RON
                  </span>
                </div>
                {errors.totalCost && (
                  <p className="mt-1.5 text-xs font-medium text-rose-500">
                    {errors.totalCost}
                  </p>
                )}
              </div>

              <div className="sm:col-span-7 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 p-3.5 flex flex-col justify-center">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                    {formatRON(pricePerPersonFull)}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    / pers. la {totalSpots}/{totalSpots} locuri
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Cu cei {alreadyIn} actuali:{' '}
                  <strong className="text-zinc-800 dark:text-zinc-200">
                    {formatRON(pricePerPersonCurrent)}/pers.
                  </strong>
                </p>
              </div>

              <div className="sm:col-span-12 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 p-3.5">
                <label
                  htmlFor="revolut-tag-input"
                  className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1"
                >
                  Revolut @revtag pentru încasarea părții fiecăruia (opțional)
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400">
                      revolut.me/
                    </span>
                    <input
                      id="revolut-tag-input"
                      type="text"
                      value={revolutTag}
                      onChange={(e) => setRevolutTag(e.target.value)}
                      placeholder="username"
                      className="w-full min-h-[40px] pl-24 pr-3.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>
                  {normalizeRevolutTag(revolutTag) && (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      @{normalizeRevolutTag(revolutTag)} ✓
                    </span>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 7. Sport Equipment Checklist */}
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-3">
          <div>
            <label className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
              <Backpack className="w-4 h-4 text-zinc-400" />
              <span>7. Echipament necesar (opțional)</span>
            </label>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Jucătorii înscriși pot bifa cine ce aduce.
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Array.from(
              new Set([...SPORT_EQUIPMENT_PRESETS[sport], ...equipmentLabels])
            ).map((itemLabel) => {
              const selected = equipmentLabels.includes(itemLabel);
              const isCustomItem =
                !SPORT_EQUIPMENT_PRESETS[sport].includes(itemLabel);
              return (
                <button
                  key={itemLabel}
                  type="button"
                  onClick={() => toggleEquipmentPreset(itemLabel)}
                  className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 border transition-all ${
                    selected
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/40'
                      : 'bg-zinc-50 dark:bg-zinc-800/50 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  {selected ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 text-zinc-400" />
                  )}
                  <span>{itemLabel}</span>
                  {isCustomItem && selected && (
                    <X className="w-3 h-3 text-zinc-400 ml-0.5" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 max-w-md">
            <input
              type="text"
              maxLength={60}
              value={customEqInput}
              onChange={(e) => setCustomEqInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddCustomEquipment();
                }
              }}
              placeholder="Adaugă alt articol..."
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
            <button
              type="button"
              onClick={handleAddCustomEquipment}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Adaugă</span>
            </button>
          </div>
        </div>

        {/* 8. Skill Level Selector */}
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
          <label className="block text-sm font-semibold text-zinc-900 dark:text-zinc-100 mb-2.5 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-zinc-400" />
            <span>8. Nivelul recomandat</span>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {SKILL_LEVELS.map((lvl) => {
              const active = skillLevel === lvl;
              const style = SKILL_STYLE[lvl];
              return (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setSkillLevel(lvl)}
                  className={`min-h-[68px] p-3 rounded-xl border text-left transition-all flex flex-col justify-between ${
                    active
                      ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900'
                      : 'bg-zinc-50 dark:bg-zinc-800/40 hover:bg-zinc-100 dark:hover:bg-zinc-800 border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`}
                    />
                    <span className="text-xs font-bold">{lvl}</span>
                  </div>
                  <p
                    className={`text-[11px] mt-1 leading-snug ${
                      active
                        ? 'text-zinc-300 dark:text-zinc-600'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    {style.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Submit / Cancel Row */}
        <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 flex flex-col-reverse sm:flex-row items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => setActiveTab('feed')}
            className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 font-semibold text-sm transition-colors"
          >
            Renunță
          </button>
          <button
            type="submit"
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-sm transition-all"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>Publică meciul</span>
          </button>
        </div>
      </form>
    </div>
  );
};
