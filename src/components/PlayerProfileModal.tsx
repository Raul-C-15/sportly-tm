import React, { useEffect, useState } from 'react';
import {
  X,
  Clock,
  Trophy,
  CalendarCheck2,
  UserCheck,
  Share2,
  UserPlus,
  Send,
  Check,
  Plus,
  Loader2,
  ThumbsUp,
} from 'lucide-react';
import type { PlayerProfile } from '../types';
import { useSportly } from '../context/SportlyContext';
import {
  SKILL_STYLE,
  SPORT_CONFIG,
  formatMatchDateTime,
  getMatchStartTimestamp,
  isMatchPast,
} from '../utils/sportConfig';
import { Avatar } from './Avatar';

export const PlayerProfileModal: React.FC = () => {
  const {
    inspectedPlayerId,
    closePlayerProfile,
    copyPlayerProfileLink,
    users,
    matches,
    currentUserId,
    isSupabaseCloudActive,
    isCloudAuthenticated,
    openAuthModal,
    hasInvitedPlayerToMatch,
    sendMatchInvite,
    kudosCountByUserId,
    openMatchDetails,
    setActiveTab,
  } = useSportly();

  const [invitePickerOpen, setInvitePickerOpen] = useState<boolean>(false);
  const [sendingMatchId, setSendingMatchId] = useState<string | null>(null);

  useEffect(() => {
    setInvitePickerOpen(false);
    setSendingMatchId(null);
  }, [inspectedPlayerId]);

  const fallbackPlayer: PlayerProfile | undefined = inspectedPlayerId
    ? {
        id: inspectedPlayerId,
        name: 'Jucător SportlyTM',
        age: 25,
        neighborhood: 'Timișoara',
        avatarColor: 'emerald',
        bio: 'Membru în comunitatea SportlyTM Timișoara.',
        preferredSports: [{ sport: 'Fotbal Sintetic', level: 'Intermediar' }],
        availability: 'Seara & Weekend',
        vibeTag: 'Fair-play & voie bună',
        matchesPlayedBase: 1,
        favoriteSport: 'Fotbal Sintetic',
      }
    : undefined;

  const player = inspectedPlayerId
    ? users[inspectedPlayerId] ?? fallbackPlayer
    : undefined;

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
  const allPlayerMatches = matches.filter(
    (m) => m.playerIds.includes(player.id) || m.hostId === player.id
  );
  const playerActiveMatches = allPlayerMatches
    .filter((m) => !isMatchPast(m))
    .sort(
      (a, b) =>
        getMatchStartTimestamp(a.dateISO, a.time) -
        getMatchStartTimestamp(b.dateISO, b.time)
    );
  const hostedMatchesCount = matches.filter(
    (m) => m.hostId === player.id
  ).length;
  const totalPlayed = player.matchesPlayedBase + allPlayerMatches.length;

  const myInvitableMatches = matches
    .filter((m) => {
      if (isMatchPast(m)) return false;
      const iAmInMatch =
        m.hostId === currentUserId || m.playerIds.includes(currentUserId);
      if (!iAmInMatch) return false;
      const targetAlreadyIn =
        m.hostId === player.id || m.playerIds.includes(player.id);
      if (targetAlreadyIn) return false;
      const spotsFilled = m.playerIds.length + m.guestFriendsCount;
      return spotsFilled < m.totalSpots;
    })
    .sort(
      (a, b) =>
        getMatchStartTimestamp(a.dateISO, a.time) -
        getMatchStartTimestamp(b.dateISO, b.time)
    );

  const handleOpenInviteSection = () => {
    if (isSupabaseCloudActive && !isCloudAuthenticated) {
      closePlayerProfile();
      openAuthModal('register');
      return;
    }
    setInvitePickerOpen((v) => !v);
  };

  const handleSendInvite = async (matchId: string) => {
    setSendingMatchId(matchId);
    await sendMatchInvite(player.id, matchId);
    setSendingMatchId(null);
  };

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
        className="w-full sm:max-w-lg max-h-[92dvh] bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
      >
        {/* Clean Minimalist Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar
              name={player.name}
              color={player.avatarColor}
              avatarUrl={player.avatarUrl}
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
                {isMe && (
                  <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                    Tu
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                  {player.vibeTag}
                </span>
                {(kudosCountByUserId[player.id] || 0) > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                    <ThumbsUp className="w-3 h-3" />
                    <span>{kudosCountByUserId[player.id]} Fair-Play</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void copyPlayerProfileLink(player.id)}
              title="Copiază link-ul către acest profil"
              aria-label="Distribuie profilul"
              className="min-h-[36px] px-2.5 rounded-xl text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center gap-1.5 text-xs font-semibold transition-colors"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Link</span>
            </button>
            <button
              type="button"
              onClick={closePlayerProfile}
              aria-label="Închide profilul jucătorului"
              className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Expandable Invite to Match Picker */}
          {!isMe && invitePickerOpen && (
            <div className="p-4 rounded-2xl bg-emerald-500/[0.06] dark:bg-emerald-500/10 border border-emerald-500/30 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Invită pe {player.name.split(' ')[0]} la un meci activ
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setInvitePickerOpen(false)}
                  className="text-xs text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  Închide
                </button>
              </div>

              {myInvitableMatches.length === 0 ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    Nu ai momentan un meci activ cu locuri libere în care{' '}
                    {player.name.split(' ')[0]} să nu fie deja înscris(ă).
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      closePlayerProfile();
                      setActiveTab('create');
                    }}
                    className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Creează un meci nou</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  {myInvitableMatches.map((m) => {
                    const alreadyInvited = hasInvitedPlayerToMatch(
                      player.id,
                      m.id
                    );
                    const isSending = sendingMatchId === m.id;
                    const spotsLeft = Math.max(
                      0,
                      m.totalSpots - (m.playerIds.length + m.guestFriendsCount)
                    );
                    const Icon = SPORT_CONFIG[m.sport].icon;

                    return (
                      <div
                        key={m.id}
                        className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800 flex items-center justify-between gap-2.5"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 mt-0.5 ${SPORT_CONFIG[m.sport].iconColor}`}
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                              {m.title}
                            </p>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {m.venueName} ·{' '}
                              {formatMatchDateTime(
                                m.dateISO,
                                m.time,
                                m.displayDayHint
                              )}{' '}
                              · {spotsLeft}{' '}
                              {spotsLeft === 1 ? 'loc liber' : 'libere'}
                            </p>
                          </div>
                        </div>

                        {alreadyInvited ? (
                          <span className="min-h-[32px] px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0">
                            <Check className="w-3 h-3 stroke-[2.5]" />
                            <span>Invitat</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            disabled={isSending}
                            onClick={() => void handleSendInvite(m.id)}
                            className="min-h-[32px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors"
                          >
                            {isSending ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Send className="w-3 h-3" />
                            )}
                            <span>Trimite</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 3-Stat Row */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 text-center">
              <span className="block text-lg font-bold text-zinc-900 dark:text-zinc-100">
                {totalPlayed}
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                Jucate
              </span>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 text-center">
              <span className="block text-lg font-bold text-zinc-900 dark:text-zinc-100">
                {hostedMatchesCount}
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                Organizate
              </span>
            </div>
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 text-center">
              <span className="block text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {playerActiveMatches.length}
              </span>
              <span className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">
                Active acum
              </span>
            </div>
          </div>

          {/* Bio */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
              Despre {player.name.split(' ')[0]}
            </h3>
            <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
              {player.bio}
            </p>
          </div>

          {/* Sports & Skill Levels */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5" />
              <span>Sporturi &amp; nivel</span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {player.preferredSports.map((s) => {
                const meta = SPORT_CONFIG[s.sport];
                const Icon = meta?.icon;
                const st = SKILL_STYLE[s.level];
                return (
                  <div
                    key={`${s.sport}-${s.customLabel || ''}`}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800"
                  >
                    {Icon && <Icon className={`w-3.5 h-3.5 ${meta.iconColor}`} />}
                    <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                      {s.customLabel || s.sport}
                    </span>
                    {st && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                        <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                        {s.level}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Availability */}
          <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 flex items-start gap-2.5">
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

          {/* Active Matches */}
          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
              <CalendarCheck2 className="w-3.5 h-3.5" />
              <span>Meciuri active ({playerActiveMatches.length})</span>
            </h3>

            {playerActiveMatches.length === 0 ? (
              <p className="text-xs text-zinc-500 dark:text-zinc-400 p-3 rounded-xl bg-zinc-50/70 dark:bg-zinc-800/30 border border-dashed border-zinc-200 dark:border-zinc-800">
                {player.name.split(' ')[0]} nu este înscris(ă) în niciun meci
                deschis momentan.
              </p>
            ) : (
              <div className="space-y-1.5">
                {playerActiveMatches.map((m) => {
                  const isPlayerHost = m.hostId === player.id;
                  const count = m.playerIds.length + m.guestFriendsCount;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        closePlayerProfile();
                        openMatchDetails(m.id);
                      }}
                      className="w-full p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-800/30 flex items-center justify-between gap-2 text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              isPlayerHost
                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {isPlayerHost ? 'Organizator' : 'Înscris'}
                          </span>
                          <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {count}/{m.totalSpots} jucători
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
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
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-2">
          <div>
            {!isMe && (
              <button
                type="button"
                onClick={handleOpenInviteSection}
                className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                  invitePickerOpen
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/35'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>
                  Invită la meci
                  {myInvitableMatches.length > 0
                    ? ` (${myInvitableMatches.length})`
                    : ''}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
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
                <span>Editează profilul meu</span>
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
    </div>
  );
};
