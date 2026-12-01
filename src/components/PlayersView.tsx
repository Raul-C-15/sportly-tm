import React, { useMemo, useState } from 'react';
import {
  Search,
  X,
  RotateCcw,
  Users,
  CalendarCheck2,
  ArrowUpRight,
  ThumbsUp,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';
import type { SportCategory } from '../types';
import {
  SKILL_STYLE,
  SPORT_CATEGORIES,
  SPORT_CONFIG,
  isMatchPast,
} from '../utils/sportConfig';
import { Avatar } from './Avatar';

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export const PlayersView: React.FC = () => {
  const {
    users,
    matches,
    currentUserId,
    kudosCountByUserId,
    openPlayerProfile,
  } = useSportly();

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedSport, setSelectedSport] = useState<'Toate' | SportCategory>(
    'Toate'
  );
  const [onlyInMatches, setOnlyInMatches] = useState<boolean>(false);

  const { activeMatchesCountByUser, allMatchesCountByUser } = useMemo(() => {
    const activeCounts: Record<string, number> = {};
    const totalCounts: Record<string, number> = {};
    for (const m of matches) {
      const expired = isMatchPast(m);
      const participants = new Set<string>([m.hostId, ...m.playerIds]);
      for (const uid of participants) {
        totalCounts[uid] = (totalCounts[uid] || 0) + 1;
        if (!expired) {
          activeCounts[uid] = (activeCounts[uid] || 0) + 1;
        }
      }
    }
    return {
      activeMatchesCountByUser: activeCounts,
      allMatchesCountByUser: totalCounts,
    };
  }, [matches]);

  const allPlayers = useMemo(() => {
    return Object.values(users)
      .filter((p) => p.id && p.id !== '__guest__')
      .sort((a, b) => {
        // Prioritize real registered community members first
        const aIsReal = !a.id.startsWith('user-') ? 1 : 0;
        const bIsReal = !b.id.startsWith('user-') ? 1 : 0;
        if (aIsReal !== bIsReal) return bIsReal - aIsReal;

        const aActive = activeMatchesCountByUser[a.id] || 0;
        const bActive = activeMatchesCountByUser[b.id] || 0;
        if (aActive !== bActive) return bActive - aActive;

        return a.name.localeCompare(b.name, 'ro');
      });
  }, [users, activeMatchesCountByUser]);

  const filteredPlayers = useMemo(() => {
    const q = normalizeText(searchQuery.trim());

    return allPlayers.filter((player) => {
      if (onlyInMatches && !(activeMatchesCountByUser[player.id] > 0)) {
        return false;
      }

      if (selectedSport !== 'Toate') {
        const playsSport =
          player.favoriteSport === selectedSport ||
          player.preferredSports.some((s) => s.sport === selectedSport);
        if (!playsSport) return false;
      }

      if (q) {
        const sportsStr = player.preferredSports
          .map((s) => `${s.sport} ${s.customLabel || ''} ${s.level}`)
          .join(' ');
        const haystack = normalizeText(
          `${player.name} ${player.favoriteSport} ${player.vibeTag} ${player.bio} ${sportsStr}`
        );
        if (!haystack.includes(q)) return false;
      }

      return true;
    });
  }, [
    allPlayers,
    onlyInMatches,
    activeMatchesCountByUser,
    selectedSport,
    searchQuery,
  ]);

  const hasActiveFilters =
    selectedSport !== 'Toate' ||
    onlyInMatches ||
    searchQuery.trim().length > 0;

  const resetFilters = () => {
    setSelectedSport('Toate');
    setOnlyInMatches(false);
    setSearchQuery('');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-12">
      {/* Top Row: Title + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="flex items-baseline gap-2.5">
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Jucători
          </h1>
          <span className="text-xs sm:text-sm font-medium text-zinc-500 dark:text-zinc-400">
            {hasActiveFilters
              ? `${filteredPlayers.length} din ${allPlayers.length}`
              : `${allPlayers.length} în Timișoara`}
          </span>
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Caută jucător după nume sau sport..."
              aria-label="Caută jucător în Timișoara"
              className="w-full min-h-[38px] pl-9 pr-8 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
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

          <button
            type="button"
            onClick={() => setOnlyInMatches((v) => !v)}
            className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border shrink-0 transition-all ${
              onlyInMatches
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/40'
                : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300'
            }`}
          >
            <CalendarCheck2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">În meciuri active</span>
            <span className="sm:hidden">Activi</span>
          </button>
        </div>
      </div>

      {/* Horizontal Sport Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 mb-5">
        <button
          type="button"
          onClick={() => setSelectedSport('Toate')}
          className={`min-h-[36px] px-3.5 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-all border ${
            selectedSport === 'Toate'
              ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
              : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
          }`}
        >
          Toți
        </button>
        {SPORT_CATEGORIES.map((sport) => {
          const Icon = SPORT_CONFIG[sport].icon;
          const active = selectedSport === sport;
          return (
            <button
              key={sport}
              type="button"
              onClick={() => setSelectedSport(sport)}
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

        {hasActiveFilters && (
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1 shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>
        )}
      </div>

      {/* Players Grid */}
      {filteredPlayers.length === 0 ? (
        <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-10 text-center max-w-md mx-auto my-6">
          <div className="w-12 h-12 rounded-2xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 flex items-center justify-center mx-auto mb-3">
            <Users className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100 mb-1">
            Niciun jucător găsit
          </h3>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mb-5">
            Încearcă alt nume sau resetează filtrele active.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-semibold text-xs inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Resetează filtrele</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredPlayers.map((player) => {
            const isMe = player.id === currentUserId;
            const activeMatchesCount = activeMatchesCountByUser[player.id] || 0;
            const totalPlayed =
              player.matchesPlayedBase + (allMatchesCountByUser[player.id] || 0);

            return (
              <button
                key={player.id}
                type="button"
                onClick={() => openPlayerProfile(player.id)}
                className="group bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/85 dark:border-zinc-800/90 hover:border-zinc-300 dark:hover:border-zinc-700 shadow-sport hover:shadow-sport-hover transition-all duration-150 p-4 sm:p-5 flex flex-col justify-between text-left focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              >
                <div>
                  {/* Header: Avatar + Name + Neighborhood */}
                  <div className="flex items-start gap-3 mb-3">
                    <Avatar
                      name={player.name}
                      color={player.avatarColor}
                      avatarUrl={player.avatarUrl}
                      size="md"
                      className="shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h2 className="text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors truncate">
                          {player.name}
                        </h2>
                        <span className="text-xs text-zinc-400 shrink-0">
                          · {player.age}
                        </span>
                        {isMe && (
                          <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 shrink-0">
                            Tu
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                        {player.vibeTag}
                      </p>
                    </div>
                  </div>

                  {/* Bio snippet */}
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-2 leading-relaxed mb-3">
                    {player.bio}
                  </p>

                  {/* Preferred Sports Pills */}
                  <div className="flex flex-wrap gap-1.5">
                    {player.preferredSports.slice(0, 3).map((item) => {
                      const meta = SPORT_CONFIG[item.sport];
                      const Icon = meta?.icon;
                      const st = SKILL_STYLE[item.level];
                      return (
                        <span
                          key={`${item.sport}-${item.customLabel || ''}`}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-zinc-800 text-[11px] font-medium text-zinc-700 dark:text-zinc-300"
                        >
                          {Icon && (
                            <Icon className={`w-3 h-3 ${meta.iconColor}`} />
                          )}
                          <span>{item.customLabel || meta?.shortLabel || item.sport}</span>
                          {st && (
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${st.dot}`}
                            />
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* Footer Row */}
                <div className="pt-3 mt-3.5 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    {activeMatchesCount > 0 ? (
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400 truncate">
                        {activeMatchesCount}{' '}
                        {activeMatchesCount === 1
                          ? 'meci activ'
                          : 'meciuri active'}
                      </span>
                    ) : (
                      <span className="text-zinc-400 dark:text-zinc-500 truncate">
                        {totalPlayed}{' '}
                        {totalPlayed === 1 ? 'meci jucat' : 'meciuri jucate'}
                      </span>
                    )}
                    {(kudosCountByUserId[player.id] || 0) > 0 && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                        <ThumbsUp className="w-2.5 h-2.5" />
                        <span>{kudosCountByUserId[player.id]}</span>
                      </span>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 font-semibold text-zinc-700 dark:text-zinc-300 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                    <span>Vezi profil</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
