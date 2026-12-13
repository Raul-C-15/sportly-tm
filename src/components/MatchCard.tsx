import React from 'react';
import {
  Calendar,
  MapPin,
  Check,
  UserMinus,
  MessageCircle,
  Share2,
} from 'lucide-react';
import type { Match } from '../types';
import { useSportly } from '../context/SportlyContext';
import {
  SKILL_STYLE,
  SPORT_CONFIG,
  calculateCostPerPlayer,
  formatDistanceMeters,
  formatMatchDateTime,
  formatRON,
  getSportIcon,
  isMatchInProgress,
  isMatchPast,
} from '../utils/sportConfig';
import { Avatar } from './Avatar';

interface MatchCardProps {
  match: Match;
  distanceMeters?: number | null;
}

export const MatchCard: React.FC<MatchCardProps> = ({
  match,
  distanceMeters = null,
}) => {
  const {
    users,
    currentUserId,
    bookingsByMatchId,
    toggleJoinMatch,
    openMatchDetails,
    openPlayerProfile,
    copyMatchInvite,
  } = useSportly();

  const matchBooking = bookingsByMatchId[match.id];

  const sportMeta = SPORT_CONFIG[match.sport];
  const SportIcon = getSportIcon(match.sport, match.sportSubLabel);
  const skillStyle = SKILL_STYLE[match.skillLevel];

  const isJoined = match.playerIds.includes(currentUserId);
  const joinedCount = match.playerIds.length + match.guestFriendsCount;
  const spotsLeft = Math.max(0, match.totalSpots - joinedCount);
  const isFull = spotsLeft === 0;
  const isPast = isMatchPast(match);
  const isInProgress = isMatchInProgress(match);
  const messageCount = match.messages?.length || 0;

  const costPerCurrentPlayer = calculateCostPerPlayer(
    match.totalCost,
    Math.max(1, joinedCount)
  );

  const hostProfile = users[match.hostId];
  const visiblePlayers = match.playerIds.slice(0, 4).map(
    (id) =>
      users[id] ?? {
        id,
        name: 'Jucător',
        avatarColor: 'emerald' as const,
        avatarUrl: undefined,
      }
  );
  const extraPlayersCount = Math.max(0, joinedCount - visiblePlayers.length);

  const handleCardKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openMatchDetails(match.id);
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => openMatchDetails(match.id)}
      onKeyDown={handleCardKeyDown}
      aria-label={`Detalii meci: ${match.title}`}
      className="group bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/85 dark:border-zinc-800/90 hover:border-zinc-300 dark:hover:border-zinc-700 shadow-sport hover:shadow-sport-hover transition-all duration-150 p-4 sm:p-5 flex flex-col justify-between cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
    >
      <div>
        {/* Minimalist Top Meta Row: Sport + Skill Dot on Left | Single Clean Price Pill on Right */}
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0 text-xs font-medium text-zinc-500 dark:text-zinc-400">
            <SportIcon className={`w-4 h-4 shrink-0 ${sportMeta.iconColor}`} />
            <span className="font-semibold text-zinc-700 dark:text-zinc-200 truncate">
              {match.sportSubLabel || sportMeta.shortLabel}
            </span>
            <span className="text-zinc-300 dark:text-zinc-700">·</span>
            <span className="inline-flex items-center gap-1.5 truncate">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${skillStyle.dot}`}
              />
              <span className="truncate">{match.skillLevel}</span>
            </span>
          </div>

          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
              match.isFree
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200'
            }`}
          >
            {match.isFree ? 'Gratis' : `${formatRON(costPerCurrentPlayer)}/pers`}
          </span>
        </div>

        {/* Crisp Match Title */}
        <h3 className="text-[15px] sm:text-base font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors leading-snug line-clamp-2 mb-3">
          {match.title}
        </h3>

        {/* Clean 2-Line Time & Location */}
        <div className="space-y-1.5 text-xs text-zinc-500 dark:text-zinc-400">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-2 font-semibold text-zinc-800 dark:text-zinc-200">
                <Calendar className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 shrink-0" />
                {formatMatchDateTime(
                  match.dateISO,
                  match.time,
                  match.displayDayHint
                )}
              </span>
              {isInProgress && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                  În desfășurare
                </span>
              )}
              {matchBooking?.status === 'confirmed' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <Check className="w-3 h-3 stroke-[2.5]" />
                  <span>Teren confirmat</span>
                </span>
              )}
              {matchBooking?.status === 'pending' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  <span>Rezervare în așteptare</span>
                </span>
              )}
              {matchBooking?.status === 'rejected' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                  <span>Oră indisponibilă</span>
                </span>
              )}
            </div>

            {messageCount > 0 && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openMatchDetails(match.id, 'chat');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{messageCount}</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 min-w-0">
            <MapPin className="w-3.5 h-3.5 text-zinc-400 dark:text-zinc-500 shrink-0" />
            <span className="truncate">
              {match.venueName} · {match.neighborhood}
            </span>
            {typeof distanceMeters === 'number' && (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                · {formatDistanceMeters(distanceMeters)}
              </span>
            )}
          </div>

          {hostProfile && (
            <div className="pt-0.5">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openPlayerProfile(hostProfile.id);
                }}
                className="inline-flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors"
              >
                <span>Organizat de</span>
                <span className="font-semibold text-zinc-700 dark:text-zinc-300 underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-2">
                  {hostProfile.name}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Single Airy Footer Row: Avatars & Spots Left | Primary Action */}
      <div className="pt-3.5 mt-4 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex items-center -space-x-1.5 shrink-0">
            {visiblePlayers.map((player) => (
              <Avatar
                key={player.id}
                name={player.name}
                color={player.avatarColor}
                avatarUrl={player.avatarUrl}
                size="xs"
                className="ring-2 ring-white dark:ring-zinc-900"
                title={player.name}
                onClick={(e) => {
                  e.stopPropagation();
                  openPlayerProfile(player.id);
                }}
              />
            ))}
            {extraPlayersCount > 0 && (
              <span className="w-7 h-7 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 ring-2 ring-white dark:ring-zinc-900 text-[10px] font-bold inline-flex items-center justify-center">
                +{extraPlayersCount}
              </span>
            )}
          </div>

          <div className="min-w-0 leading-tight">
            <span className="block text-xs font-bold text-zinc-900 dark:text-zinc-100">
              {joinedCount}/{match.totalSpots}
            </span>
            <span
              className={`block text-[11px] font-medium truncate ${
                isFull
                  ? 'text-amber-500'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {isFull
                ? 'Complet'
                : spotsLeft === 1
                ? '1 loc liber'
                : `${spotsLeft} libere`}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isPast ? (
            <span className="min-h-[36px] px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 font-semibold text-xs inline-flex items-center">
              Încheiat
            </span>
          ) : isJoined ? (
            <>
              <span className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold text-xs inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Înscris</span>
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleJoinMatch(match.id);
                }}
                title="Retrage-te din meci"
                aria-label="Retrage-te din meci"
                className="min-h-[36px] min-w-[36px] rounded-xl border border-zinc-200 dark:border-zinc-800 hover:border-rose-300 dark:hover:border-rose-800 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 inline-flex items-center justify-center transition-colors"
              >
                <UserMinus className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={isFull}
              onClick={(e) => {
                e.stopPropagation();
                toggleJoinMatch(match.id);
              }}
              className={`min-h-[36px] px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center transition-all ${
                isFull
                  ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500 cursor-not-allowed'
                  : 'bg-zinc-900 hover:bg-zinc-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-zinc-950 shadow-sm'
              }`}
            >
              {isFull ? 'Complet' : 'Alătură-te'}
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void copyMatchInvite(match.id);
            }}
            aria-label="Distribuie meciul"
            title="Copiază invitația (WhatsApp)"
            className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center transition-colors"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
