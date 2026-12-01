import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  RotateCcw,
  Plus,
  X,
  LocateFixed,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';
import type { CostFilter, SkillLevel, SportCategory, Venue } from '../types';
import {
  NEIGHBORHOOD_COORDS,
  SKILL_LEVELS,
  SPORT_CATEGORIES,
  SPORT_CONFIG,
  getMatchStartTimestamp,
  haversineMeters,
  isMatchPast,
} from '../utils/sportConfig';
import { MatchCard } from './MatchCard';

export const FeedView: React.FC = () => {
  const {
    matches,
    venues,
    setActiveTab,
    feedResetSignal,
    userLocation,
    isLocatingUser,
    requestUserLocation,
    clearUserLocation,
  } = useSportly();

  const [selectedSport, setSelectedSport] = useState<'Toate' | SportCategory>(
    'Toate'
  );
  const [selectedSkill, setSelectedSkill] = useState<
    'Toate nivelurile' | SkillLevel
  >('Toate nivelurile');
  const [selectedCost, setSelectedCost] = useState<CostFilter>('Toate');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (feedResetSignal > 0) {
      setSelectedSport('Toate');
      setSelectedSkill('Toate nivelurile');
      setSelectedCost('Toate');
      setSearchQuery('');
    }
  }, [feedResetSignal]);

  const hasActiveFilters =
    selectedSport !== 'Toate' ||
    selectedSkill !== 'Toate nivelurile' ||
    selectedCost !== 'Toate' ||
    searchQuery.trim().length > 0 ||
    Boolean(userLocation);

  const resetAllFilters = () => {
    setSelectedSport('Toate');
    setSelectedSkill('Toate nivelurile');
    setSelectedCost('Toate');
    setSearchQuery('');
    if (userLocation) {
      clearUserLocation();
    }
  };

  const venueById = useMemo(() => {
    const map: Record<string, Venue> = {};
    for (const v of venues) {
      map[v.id] = v;
    }
    return map;
  }, [venues]);

  const activeMatches = useMemo(
    () => matches.filter((m) => !isMatchPast(m, nowMs)),
    [matches, nowMs]
  );

  const filteredMatchesWithDistance = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = activeMatches.filter((m) => {
      if (selectedSport !== 'Toate' && m.sport !== selectedSport) {
        return false;
      }
      if (
        selectedSkill !== 'Toate nivelurile' &&
        m.skillLevel !== selectedSkill
      ) {
        return false;
      }
      if (selectedCost === 'Gratis' && !m.isFree) {
        return false;
      }
      if (selectedCost === 'Cu plată' && m.isFree) {
        return false;
      }
      if (q) {
        const haystack =
          `${m.title} ${m.venueName} ${m.neighborhood} ${m.sport} ${m.sportSubLabel ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });

    const mapped = filtered.map((match) => {
      if (!userLocation) {
        return { match, distanceMeters: null as number | null };
      }
      const venue = venueById[match.venueId];
      const coords = venue
        ? { lat: venue.lat, lng: venue.lng }
        : NEIGHBORHOOD_COORDS[match.neighborhood];

      const distanceMeters = coords
        ? haversineMeters(
            userLocation.lat,
            userLocation.lng,
            coords.lat,
            coords.lng
          )
        : null;
      return { match, distanceMeters };
    });

    if (userLocation) {
      mapped.sort(
        (a, b) =>
          (a.distanceMeters ?? Number.MAX_SAFE_INTEGER) -
          (b.distanceMeters ?? Number.MAX_SAFE_INTEGER)
      );
    } else {
      mapped.sort(
        (a, b) =>
          getMatchStartTimestamp(a.match.dateISO, a.match.time) -
          getMatchStartTimestamp(b.match.dateISO, b.match.time)
      );
    }

    return mapped;
  }, [
    activeMatches,
    selectedSport,
    selectedSkill,
    selectedCost,
    searchQuery,
    userLocation,
    venueById,
  ]);

  const sportCounts = useMemo(() => {
    const counts: Record<string, number> = { Toate: activeMatches.length };
    for (const s of SPORT_CATEGORIES) {
      counts[s] = activeMatches.filter((m) => m.sport === s).length;
    }
    return counts;
  }, [activeMatches]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
      {/* Compact Minimalist Top Row: Title + Search + Near Me */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100">
            Meciuri deschise
          </h1>
          <span className="text-xs font-medium text-zinc-400 dark:text-zinc-500">
            {filteredMatchesWithDistance.length}{' '}
            {filteredMatchesWithDistance.length === 1 ? 'meci' : 'meciuri'}
          </span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Caută teren, cartier, sport..."
              aria-label="Caută meciuri"
              className="w-full min-h-[40px] pl-9 pr-8 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/90 dark:border-zinc-800 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 focus:border-emerald-500 transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Șterge căutarea"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={isLocatingUser}
            onClick={() =>
              userLocation ? clearUserLocation() : requestUserLocation()
            }
            className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border shrink-0 transition-all ${
              userLocation
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-zinc-900 dark:border-zinc-100'
                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
            }`}
          >
            <LocateFixed className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {isLocatingUser
                ? 'Localizare...'
                : userLocation
                ? 'Aproape ✕'
                : 'Lângă mine'}
            </span>
          </button>
        </div>
      </div>

      {/* Direct Fast Filter Bar (No bulky wrapper box) */}
      <div className="space-y-2.5 mb-5">
        {/* Sport Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedSport('Toate')}
            className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all ${
              selectedSport === 'Toate'
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-sm'
                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            Toate ({sportCounts.Toate})
          </button>

          {SPORT_CATEGORIES.map((sport) => {
            const meta = SPORT_CONFIG[sport];
            const Icon = meta.icon;
            const active = selectedSport === sport;
            const count = sportCounts[sport] ?? 0;

            return (
              <button
                key={sport}
                type="button"
                onClick={() => setSelectedSport(sport)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all ${
                  active
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-sm'
                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200/80 dark:border-zinc-800 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    active ? 'text-current' : meta.iconColor
                  }`}
                />
                <span>{sport}</span>
                {count > 0 && (
                  <span
                    className={`text-[10px] ${
                      active
                        ? 'opacity-75'
                        : 'text-zinc-400 dark:text-zinc-500'
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Secondary Compact Row: Cost Segmented Toggle + Skill Select + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-zinc-200/60 dark:bg-zinc-900 p-0.5 rounded-xl border border-zinc-200/60 dark:border-zinc-800">
              {(['Toate', 'Gratis', 'Cu plată'] as CostFilter[]).map((opt) => {
                const active = selectedCost === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSelectedCost(opt)}
                    className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                      active
                        ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                    }`}
                  >
                    {opt}
                  </button>
                );
              })}
            </div>

            <select
              value={selectedSkill}
              onChange={(e) =>
                setSelectedSkill(
                  e.target.value as 'Toate nivelurile' | SkillLevel
                )
              }
              aria-label="Filtrează după nivel"
              className="min-h-[34px] px-3 py-1 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-medium text-zinc-700 dark:text-zinc-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/40 cursor-pointer"
            >
              <option value="Toate nivelurile">Orice nivel</option>
              {SKILL_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Resetează</span>
            </button>
          )}
        </div>
      </div>

      {/* Matches Grid or Clean Empty State */}
      {filteredMatchesWithDistance.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 p-10 text-center max-w-md mx-auto my-8">
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 mb-1.5">
            Niciun meci găsit
          </h3>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mb-5 leading-relaxed">
            Nu există meciuri active pentru filtrele selectate. Poți reseta
            filtrele sau crea un meci nou în câteva secunde.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Resetează filtrele</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Creează meci</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredMatchesWithDistance.map(({ match, distanceMeters }) => (
            <MatchCard
              key={match.id}
              match={match}
              distanceMeters={distanceMeters}
            />
          ))}
        </div>
      )}
    </div>
  );
};
