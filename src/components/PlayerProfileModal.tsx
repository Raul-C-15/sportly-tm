import React, { useEffect } from 'react';
import {
  X,
  MapPin,
  Clock,
  Trophy,
  CalendarCheck2,
  UserCheck,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';
import {
  SKILL_STYLE,
  SPORT_CONFIG,
  formatMatchDateTime,
} from '../utils/sportConfig';
import { Avatar } from './Avatar';

export const PlayerProfileModal: React.FC = () => {
  const {
    inspectedPlayerId,
    closePlayerProfile,
    users,
    matches,
    currentUserId,
    openMatchDetails,
    setActiveTab,
  } = useSportly();

  const player = inspectedPlayerId ? users[inspectedPlayerId] : undefined;

  useEffect(() => {
    if (!player) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        closePlayerProfile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [player, closePlayerProfile]);

  if (!player) return null;

  const isMe = player.id === currentUserId;
  const playerActiveMatches = matches.filter((m) =>
    m.playerIds.includes(player.id)
  );
  const totalPlayed = player.matchesPlayedBase + playerActiveMatches.length;

  return (
    <div
      className="fixed inset-0 z-[55] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={closePlayerProfile}
      role="dialog"
      aria-modal="true"
      aria-labelledby="player-preview-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[90dvh] bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
      >
        {/* Clean Minimalist Header */}
        <div className="px-5 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar
              name={player.name}
              color={player.avatarColor}
              size="lg"
              className="shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2
                  id="player-preview-title"
                  className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 leading-tight truncate"
                >
                  {player.name}, {player.age} ani
                </h2>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span>{player.neighborhood}, Timișoara</span>
              </p>
              <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                {player.vibeTag}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={closePlayerProfile}
            aria-label="Închide profilul jucătorului"
            className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 text-center">
              <span className="block text-lg font-bold text-zinc-900 dark:text-zinc-100">
                {totalPlayed}
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                Meciuri jucate
              </span>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 text-center flex flex-col justify-center">
              <span className="block text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                {player.favoriteSport}
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium mt-0.5">
                Sport preferat
              </span>
            </div>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1">
              Despre {player.name.split(' ')[0]}
            </h3>
            <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
              {player.bio}
            </p>
          </div>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              <span>Sporturi &amp; nivel</span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {player.preferredSports.map((s) => {
                const meta = SPORT_CONFIG[s.sport];
                const Icon = meta.icon;
                const st = SKILL_STYLE[s.level];
                return (
                  <div
                    key={`${s.sport}-${s.customLabel || ''}`}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800"
                  >
                    <Icon className={`w-3.5 h-3.5 ${meta.iconColor}`} />
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {s.customLabel || s.sport}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                      {s.level}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 flex items-start gap-2.5">
            <Clock className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
            <div>
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                Disponibilitate
              </span>
              <span className="text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200">
                {player.availability}
              </span>
            </div>
          </div>

          {playerActiveMatches.length > 0 && (
            <div>
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
                <CalendarCheck2 className="w-3.5 h-3.5" />
                <span>Meciuri active ({playerActiveMatches.length})</span>
              </h3>
              <div className="space-y-1.5">
                {playerActiveMatches.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      closePlayerProfile();
                      openMatchDetails(m.id);
                    }}
                    className="w-full p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-800/30 flex items-center justify-between gap-2 text-left transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                        {m.title}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                        {m.venueName} ·{' '}
                        {formatMatchDateTime(
                          m.dateISO,
                          m.time,
                          m.displayDayHint
                        )}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                      Vezi →
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-end gap-2">
          {isMe && (
            <button
              type="button"
              onClick={() => {
                closePlayerProfile();
                setActiveTab('profile');
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Profilul meu</span>
            </button>
          )}
          <button
            type="button"
            onClick={closePlayerProfile}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-900 text-xs font-semibold transition-colors"
          >
            Închide
          </button>
        </div>
      </div>
    </div>
  );
};
