import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Calendar,
  MapPin,
  Wallet,
  MessageSquareQuote,
  MessageCircle,
  Users,
  Map,
  Check,
  UserMinus,
  ShieldCheck,
  ExternalLink,
  Share2,
  Copy,
  Edit3,
  Trash2,
  Send,
  AlertCircle,
  Plus,
  Minus,
  CalendarPlus,
  Download,
  Backpack,
  CheckCircle2,
  RotateCcw,
  Trophy,
  ThumbsUp,
  PhoneCall,
  Sparkles,
} from 'lucide-react';
import type { SkillLevel } from '../types';
import { useSportly } from '../context/SportlyContext';
import {
  buildTelUrl,
  buildWhatsAppBookingUrl,
  formatBookingSlotRo,
  formatRomanianPhoneDisplay,
  hasVenueWhatsApp,
} from '../utils/bookingHelpers';
import {
  buildGoogleCalendarUrl,
  downloadMatchIcsFile,
} from '../utils/calendarExport';
import {
  SKILL_LEVELS,
  SKILL_STYLE,
  SPORT_CONFIG,
  buildRevolutPayUrl,
  calculateCostPerPlayer,
  formatMatchDateTime,
  formatRON,
  formatRelativeMessageTime,
  getSportIcon,
  isMatchInProgress,
  isMatchPast,
  normalizeRevolutTag,
} from '../utils/sportConfig';
import { Avatar } from './Avatar';

const QUICK_CHAT_REPLIES = [
  'Ajung cu 10 min înainte!',
  'Aduc eu mingea!',
  'Mai aveți o paletă în plus?',
  'Întârzii 5 minute, dar vin sigur!',
];

export const MatchDetailsModal: React.FC = () => {
  const {
    selectedMatchId,
    initialModalSection,
    closeMatchDetails,
    matches,
    venues,
    users,
    currentUserId,
    toggleJoinMatch,
    toggleMatchPaymentStatus,
    toggleClaimEquipment,
    addEquipmentItem,
    updateMatch,
    deleteMatch,
    addMatchMessage,
    buildMatchShareData,
    copyMatchInvite,
    openPlayerProfile,
    inspectedPlayerId,
    navigateToVenueOnMap,
    startReorganizeMatch,
    hasVotedKudos,
    toggleMatchKudos,
    saveMatchFinalScore,
    bookingsByMatchId,
    openBookingModal,
    addToast,
  } = useSportly();

  const match = matches.find((m) => m.id === selectedMatchId);
  const matchBooking = match ? bookingsByMatchId[match.id] : undefined;

  const [activeSection, setActiveSection] = useState<'details' | 'chat'>(
    'details'
  );
  const [isEditingMatch, setIsEditingMatch] = useState<boolean>(false);
  const [confirmCancelMatch, setConfirmCancelMatch] = useState<boolean>(false);

  // Chat state
  const [chatInput, setChatInput] = useState<string>('');
  const [chatError, setChatError] = useState<string>('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  // Host Edit Match Form State
  const [editTitle, setEditTitle] = useState<string>('');
  const [editSkill, setEditSkill] = useState<SkillLevel>('Intermediar');
  const [editDateISO, setEditDateISO] = useState<string>('');
  const [editTime, setEditTime] = useState<string>('');
  const [editTotalSpots, setEditTotalSpots] = useState<number>(10);
  const [editGuestFriends, setEditGuestFriends] = useState<number>(0);
  const [editIsFree, setEditIsFree] = useState<boolean>(false);
  const [editCostInput, setEditCostInput] = useState<string>('180');
  const [editRevolutTag, setEditRevolutTag] = useState<string>('');
  const [editHostNote, setEditHostNote] = useState<string>('');
  const [editError, setEditError] = useState<string>('');
  const [newEqInput, setNewEqInput] = useState<string>('');
  const [scoreInput, setScoreInput] = useState<string>('');
  const [isEditingScore, setIsEditingScore] = useState<boolean>(false);

  useEffect(() => {
    if (!match) return;
    setActiveSection(initialModalSection);
    setIsEditingMatch(false);
    setConfirmCancelMatch(false);
    setChatInput('');
    setChatError('');
    setEditError('');
    setNewEqInput('');
    setScoreInput(match.finalScore || '');
    setIsEditingScore(false);
  }, [match?.id, initialModalSection]);

  useEffect(() => {
    if (activeSection === 'chat') {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeSection, match?.messages?.length]);

  useEffect(() => {
    if (!match) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !inspectedPlayerId) {
        if (isEditingMatch) {
          setIsEditingMatch(false);
        } else if (confirmCancelMatch) {
          setConfirmCancelMatch(false);
        } else {
          closeMatchDetails();
        }
      }
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    match,
    inspectedPlayerId,
    isEditingMatch,
    confirmCancelMatch,
    closeMatchDetails,
  ]);

  if (!match) return null;

  const venue = venues.find((v) => v.id === match.venueId);
  const sportMeta = SPORT_CONFIG[match.sport];
  const SportIcon = getSportIcon(match.sport, match.sportSubLabel);
  const skillStyle = SKILL_STYLE[match.skillLevel];

  const isHost = match.hostId === currentUserId;
  const isJoined = match.playerIds.includes(currentUserId);
  const joinedCount = match.playerIds.length + match.guestFriendsCount;
  const spotsLeft = Math.max(0, match.totalSpots - joinedCount);
  const isFull = spotsLeft === 0;
  const isPast = isMatchPast(match);
  const isInProgress = isMatchInProgress(match);
  const messages = match.messages || [];
  const equipmentList = match.equipment || [];
  const claimedEquipmentCount = equipmentList.filter(
    (item) => Boolean(item.claimedByUserId || item.claimedByName)
  ).length;
  const paidPlayerIds = match.paidPlayerIds || [];
  const hasCurrentUserPaid = paidPlayerIds.includes(currentUserId);
  const paidParticipantsCount = match.playerIds.filter((id) =>
    paidPlayerIds.includes(id)
  ).length;
  const effectiveRevolutTag = normalizeRevolutTag(
    match.revolutTag || users[match.hostId]?.revolutTag
  );
  const revolutPayUrl = buildRevolutPayUrl(effectiveRevolutTag);

  const costPerCurrent = calculateCostPerPlayer(
    match.totalCost,
    Math.max(1, joinedCount)
  );
  const costAtFull = calculateCostPerPlayer(match.totalCost, match.totalSpots);

  const hostProfile = users[match.hostId];
  const joinedProfiles = match.playerIds.map(
    (id) =>
      users[id] ?? {
        id,
        name: 'Jucător SportlyTM',
        age: 25,
        neighborhood: 'Timișoara',
        avatarColor: 'emerald' as const,
        bio: 'Membru în comunitatea SportlyTM.',
        preferredSports: [{ sport: match.sport, level: match.skillLevel }],
        availability: 'Seara & Weekend',
        vibeTag: 'Fair-play',
        matchesPlayedBase: 1,
        favoriteSport: match.sport,
      }
  );

  const googleMapsUrl = venue
    ? `https://www.google.com/maps/search/?api=1&query=${venue.lat},${venue.lng}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
        `${match.venueName} ${match.neighborhood} Timișoara`
      )}`;

  const shareData = buildMatchShareData(match.id);

  const handleOpenEditMode = () => {
    setEditTitle(match.title);
    setEditSkill(match.skillLevel);
    setEditDateISO(match.dateISO);
    setEditTime(match.time);
    setEditTotalSpots(match.totalSpots);
    setEditGuestFriends(match.guestFriendsCount);
    setEditIsFree(match.isFree);
    setEditCostInput(String(match.totalCost || venue?.hourlyRate || 160));
    setEditRevolutTag(
      match.revolutTag || users[match.hostId]?.revolutTag || ''
    );
    setEditHostNote(match.hostNote);
    setEditError('');
    setConfirmCancelMatch(false);
    setActiveSection('details');
    setIsEditingMatch(true);
  };

  const handleSaveMatchEdits = (e: React.FormEvent) => {
    e.preventDefault();
    if (editTitle.trim().length < 5) {
      setEditError('Titlul meciului trebuie să aibă cel puțin 5 caractere.');
      return;
    }
    if (!editDateISO || !editTime) {
      setEditError('Selectează o dată și o oră valide pentru meci.');
      return;
    }
    const minPlayers = match.playerIds.length + editGuestFriends;
    if (editTotalSpots < Math.max(2, minPlayers)) {
      setEditError(
        `Numărul total de locuri nu poate fi mai mic decât jucătorii deja înscriși (${minPlayers}).`
      );
      return;
    }
    const parsedCost = Number(editCostInput);
    if (!editIsFree && (Number.isNaN(parsedCost) || parsedCost <= 0)) {
      setEditError('Introdu un cost total valid în RON (sau marchează Gratis).');
      return;
    }

    updateMatch(match.id, {
      title: editTitle,
      skillLevel: editSkill,
      dateISO: editDateISO,
      time: editTime,
      totalSpots: editTotalSpots,
      guestFriendsCount: editGuestFriends,
      isFree: editIsFree,
      totalCost: editIsFree ? 0 : parsedCost,
      revolutTag: editIsFree
        ? undefined
        : normalizeRevolutTag(editRevolutTag) || undefined,
      hostNote: editHostNote,
    });
    setIsEditingMatch(false);
  };

  const handleAddNewEquipment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEqInput.trim()) return;
    addEquipmentItem(match.id, newEqInput);
    setNewEqInput('');
  };

  const handleCopyExactShareAmount = async () => {
    const exactRon = formatRON(costPerCurrent);
    try {
      await navigator.clipboard.writeText(String(costPerCurrent));
      addToast(
        `Suma copiată: ${exactRon} ✓`,
        effectiveRevolutTag
          ? `Poți lipi suma direct pe Revolut către @${effectiveRevolutTag}.`
          : 'Suma per jucător a fost copiată în clipboard.',
        'success'
      );
    } catch {
      addToast(`Partea ta: ${exactRon}`, 'Trimite suma organizatorului.', 'info');
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) {
      setChatError('Scrie un mesaj scurt înainte de a trimite.');
      return;
    }
    setChatError('');
    addMatchMessage(match.id, chatInput);
    setChatInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={closeMatchDetails}
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[92dvh] bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
      >
        {/* Minimalist Modal Header */}
        <div className="px-5 sm:px-6 pt-5 pb-3.5 border-b border-zinc-100 dark:border-zinc-800 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-200">
                  <SportIcon className={`w-3.5 h-3.5 ${sportMeta.iconColor}`} />
                  <span>{match.sportSubLabel || sportMeta.label}</span>
                </span>
                <span className="text-zinc-300 dark:text-zinc-700">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${skillStyle.dot}`}
                  />
                  <span>{match.skillLevel}</span>
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                    match.isFree
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300'
                  }`}
                >
                  {match.isFree
                    ? 'Gratis'
                    : `${formatRON(costPerCurrent)}/pers`}
                </span>
                {isHost && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                    <ShieldCheck className="w-3 h-3" />
                    Organizator
                  </span>
                )}
                {isPast ? (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                    Încheiat
                  </span>
                ) : isInProgress ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
                    În desfășurare
                  </span>
                ) : null}
              </div>

              <h2
                id="match-modal-title"
                className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 leading-snug"
              >
                {match.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-800 dark:text-zinc-200">
                  <Calendar className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  {formatMatchDateTime(
                    match.dateISO,
                    match.time,
                    match.displayDayHint
                  )}
                </span>
                <span className="text-zinc-300 dark:text-zinc-700">·</span>
                <span className="truncate">{match.venueName}</span>
                {hostProfile && (
                  <>
                    <span className="text-zinc-300 dark:text-zinc-700">·</span>
                    <button
                      type="button"
                      onClick={() => openPlayerProfile(hostProfile.id)}
                      className="font-semibold text-zinc-700 dark:text-zinc-300 hover:text-emerald-600 dark:hover:text-emerald-400 underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-2 transition-colors"
                    >
                      de {hostProfile.name}
                    </button>
                  </>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={closeMatchDetails}
              aria-label="Închide fereastra"
              className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Sub-Toolbar: Detalii vs Chat + Share */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="inline-flex items-center bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setIsEditingMatch(false);
                  setActiveSection('details');
                }}
                className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                  activeSection === 'details' && !isEditingMatch
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>
                  Detalii ({joinedCount}/{match.totalSpots})
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditingMatch(false);
                  setActiveSection('chat');
                }}
                className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all ${
                  activeSection === 'chat'
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat</span>
                {messages.length > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                    {messages.length}
                  </span>
                )}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              {shareData && (
                <a
                  href={shareData.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Trimite pe WhatsApp"
                  className="min-h-[32px] px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => void copyMatchInvite(match.id)}
                title="Copiază link-ul de invitație"
                className="min-h-[32px] px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Copy className="w-3.5 h-3.5 text-zinc-400" />
                <span>Link</span>
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-4">
          {isEditingMatch ? (
            /* HOST INLINE EDIT FORM */
            <form onSubmit={handleSaveMatchEdits} noValidate className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-800">
                <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Editează meciul</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsEditingMatch(false)}
                  className="text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 px-2.5 py-1 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800"
                >
                  Înapoi
                </button>
              </div>

              {editError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Titlu meci *
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Data *
                  </label>
                  <input
                    type="date"
                    value={editDateISO}
                    onChange={(e) => setEditDateISO(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Ora *
                  </label>
                  <input
                    type="time"
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Nivel
                  </label>
                  <select
                    value={editSkill}
                    onChange={(e) => setEditSkill(e.target.value as SkillLevel)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  >
                    {SKILL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <div>
                    <span className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Locuri totale
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      Min. {match.playerIds.length + editGuestFriends}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditTotalSpots((n) =>
                          Math.max(
                            2,
                            match.playerIds.length + editGuestFriends,
                            n - 1
                          )
                        )
                      }
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 inline-flex items-center justify-center text-zinc-700 dark:text-zinc-200"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-sm text-zinc-900 dark:text-zinc-100">
                      {editTotalSpots}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditTotalSpots((n) => Math.min(30, n + 1))
                      }
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 inline-flex items-center justify-center text-zinc-700 dark:text-zinc-200"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                  <div>
                    <span className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                      Prieteni extra
                    </span>
                    <span className="text-[11px] text-zinc-500">
                      Aduși fără cont
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditGuestFriends((n) => Math.max(0, n - 1))
                      }
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 inline-flex items-center justify-center text-zinc-700 dark:text-zinc-200"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-6 text-center font-bold text-sm text-zinc-900 dark:text-zinc-100">
                      {editGuestFriends}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditGuestFriends((n) => {
                          const next = n + 1;
                          if (match.playerIds.length + next > editTotalSpots) {
                            setEditTotalSpots(match.playerIds.length + next);
                          }
                          return next;
                        });
                      }}
                      className="min-h-[34px] min-w-[34px] rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 inline-flex items-center justify-center text-zinc-700 dark:text-zinc-200"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Tip cost teren
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditIsFree(true)}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                        editIsFree
                          ? 'bg-emerald-500/15 border-emerald-500 text-emerald-800 dark:text-emerald-300'
                          : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      Gratis
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditIsFree(false)}
                      className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                        !editIsFree
                          ? 'bg-zinc-900 dark:bg-zinc-100 border-zinc-900 dark:border-zinc-100 text-white dark:text-zinc-900'
                          : 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      Cu plată
                    </button>
                  </div>
                </div>

                {!editIsFree && (
                  <div>
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                      Cost total teren (RON)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={2000}
                      step={10}
                      value={editCostInput}
                      onChange={(e) => setEditCostInput(e.target.value)}
                      className="w-full min-h-[40px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm font-bold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>
                )}
              </div>

              {!editIsFree && (
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Revolut @revtag (opțional)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400">
                      revolut.me/
                    </span>
                    <input
                      type="text"
                      value={editRevolutTag}
                      onChange={(e) => setEditRevolutTag(e.target.value)}
                      placeholder="username"
                      className="w-full min-h-[40px] pl-24 pr-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Detalii organizator
                </label>
                <textarea
                  rows={2}
                  value={editHostNote}
                  onChange={(e) => setEditHostNote(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditingMatch(false)}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 text-xs font-semibold"
                >
                  Renunță
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Salvează</span>
                </button>
              </div>
            </form>
          ) : activeSection === 'chat' ? (
            /* LIVE MATCH CHAT SECTION */
            <div className="flex flex-col space-y-4">
              {match.hostNote && (
                <div className="rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-0.5">
                    <MessageSquareQuote className="w-3.5 h-3.5" />
                    <span>Notă organizator</span>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-800 dark:text-zinc-200 leading-relaxed">
                    „{match.hostNote}”
                  </p>
                </div>
              )}

              <div className="space-y-2.5 min-h-[180px]">
                {messages.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-6 text-center">
                    <MessageCircle className="w-6 h-6 text-zinc-400 mx-auto mb-1.5" />
                    <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                      Niciun mesaj încă
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Scrie aici detalii despre teren sau echipament.
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const sender = users[msg.senderId];
                    const isMine = msg.senderId === currentUserId;
                    const isSenderHost = msg.senderId === match.hostId;
                    const senderName = sender?.name || 'Jucător SportlyTM';

                    return (
                      <div
                        key={msg.id}
                        className={`flex items-start gap-2.5 ${
                          isMine ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <Avatar
                          name={senderName}
                          color={sender?.avatarColor || 'emerald'}
                          avatarUrl={sender?.avatarUrl}
                          size="sm"
                          title={`Vezi profilul lui ${senderName}`}
                          onClick={() => openPlayerProfile(msg.senderId)}
                        />
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2 ${
                            isMine
                              ? 'bg-emerald-600 text-white rounded-tr-sm'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 rounded-tl-sm'
                          }`}
                        >
                          <div
                            className={`flex flex-wrap items-center gap-1.5 text-[11px] mb-0.5 ${
                              isMine
                                ? 'text-emerald-100'
                                : 'text-zinc-500 dark:text-zinc-400'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => openPlayerProfile(msg.senderId)}
                              className={`font-semibold hover:underline ${
                                isMine
                                  ? 'text-white'
                                  : 'text-zinc-800 dark:text-zinc-200'
                              }`}
                            >
                              {isMine ? 'Tu' : senderName}
                            </button>
                            {isSenderHost && (
                              <span
                                className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                                  isMine
                                    ? 'bg-white/20 text-white'
                                    : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                                }`}
                              >
                                Org
                              </span>
                            )}
                            <span>·</span>
                            <span>{formatRelativeMessageTime(msg.createdAt)}</span>
                          </div>
                          <p className="text-xs sm:text-sm leading-relaxed break-words">
                            {msg.text}
                          </p>
                        </div>
                      </div>
                    );
                  })
                )}
                <div ref={chatEndRef} />
              </div>

              <div className="pt-3 border-t border-zinc-100 dark:border-zinc-800 space-y-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {QUICK_CHAT_REPLIES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setChatError('');
                        setChatInput(preset);
                      }}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {chatError && (
                  <p className="text-xs font-medium text-rose-500">{chatError}</p>
                )}

                <form onSubmit={handleSendChat} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => {
                      setChatInput(e.target.value);
                      if (chatError) setChatError('');
                    }}
                    placeholder="Scrie un mesaj..."
                    aria-label="Mesaj în chatul meciului"
                    className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Trimite</span>
                  </button>
                </form>
              </div>
            </div>
          ) : (
            /* STANDARD DETAILS & ROSTER SECTION */
            <>
              {/* Host Controls Row */}
              {isHost && (
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Organizezi acest meci</span>
                  </div>

                  {!confirmCancelMatch ? (
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => startReorganizeMatch(match.id)}
                        title="Precompletează un meci nou pentru săptămâna următoare"
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-emerald-700 dark:text-emerald-400 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reorganizează</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleOpenEditMode}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Editează</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancelMatch(true)}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Anulează</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => deleteMatch(match.id)}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                      >
                        Confirmă anularea
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancelMatch(false)}
                        className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-400 text-xs font-semibold"
                      >
                        Înapoi
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Combined Location & Calendar Card */}
              {(isPast || isInProgress || Boolean(match.finalScore)) && (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.05] dark:bg-emerald-500/10 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-zinc-900 dark:text-zinc-100">
                      <Trophy className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      <span>Rezultat &amp; Fair-Play</span>
                    </div>
                    {match.finalScore &&
                      !isEditingScore &&
                      (isJoined || isHost) && (
                        <button
                          type="button"
                          onClick={() => {
                            setScoreInput(match.finalScore || '');
                            setIsEditingScore(true);
                          }}
                          className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          Modifică scorul
                        </button>
                      )}
                  </div>

                  {match.finalScore && !isEditingScore ? (
                    <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/80 dark:border-zinc-800">
                      <span className="text-xs text-zinc-500 dark:text-zinc-400 font-medium">
                        Scor / Rezultat final
                      </span>
                      <span className="text-sm font-extrabold text-zinc-900 dark:text-zinc-100">
                        {match.finalScore}
                      </span>
                    </div>
                  ) : (isJoined || isHost) ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void saveMatchFinalScore(match.id, scoreInput).then(
                          (ok) => {
                            if (ok) setIsEditingScore(false);
                          }
                        );
                      }}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="text"
                        maxLength={48}
                        value={scoreInput}
                        onChange={(e) => setScoreInput(e.target.value)}
                        placeholder="Trece scorul final (ex: 6 - 4)..."
                        className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                      <button
                        type="submit"
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shrink-0 transition-colors"
                      >
                        Salvează
                      </button>
                      {isEditingScore && (
                        <button
                          type="button"
                          onClick={() => setIsEditingScore(false)}
                          className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 text-xs font-semibold shrink-0"
                        >
                          Anulează
                        </button>
                      )}
                    </form>
                  ) : null}

                  {(isJoined || isHost) && joinedProfiles.length > 1 && (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      Poți acorda mai jos un vot{' '}
                      <strong className="font-semibold text-zinc-700 dark:text-zinc-300">
                        Fair-Play
                      </strong>{' '}
                      colegilor de joc.
                    </p>
                  )}
                </div>
              )}

              {/* Combined Location & Calendar Card */}
              <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40 p-4 space-y-3">
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <MapPin className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-zinc-900 dark:text-zinc-100">
                        {match.venueName}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                        {match.neighborhood} · {match.address}
                        {venue ? ` · ${venue.surface}` : ''}
                      </p>
                    </div>
                  </div>

                  {matchBooking && (
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 inline-flex items-center gap-1 ${
                        matchBooking.status === 'confirmed'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : matchBooking.status === 'pending'
                          ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                          : matchBooking.status === 'rejected'
                          ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                          : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      {matchBooking.status === 'confirmed'
                        ? 'Teren confirmat ✓'
                        : matchBooking.status === 'pending'
                        ? 'Cerere în așteptare'
                        : matchBooking.status === 'rejected'
                        ? 'Oră indisponibilă'
                        : 'Cerere anulată'}
                    </span>
                  )}
                </div>

                {matchBooking && (
                  <div
                    className={`rounded-xl p-3 border text-xs space-y-1.5 ${
                      matchBooking.status === 'confirmed'
                        ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-900 dark:text-emerald-200'
                        : matchBooking.status === 'rejected'
                        ? 'bg-rose-500/10 border-rose-500/25 text-rose-900 dark:text-rose-200'
                        : 'bg-amber-500/10 border-amber-500/25 text-amber-900 dark:text-amber-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">
                        Interval rezervare:{' '}
                        {formatBookingSlotRo(
                          matchBooking.startTimeISO,
                          matchBooking.endTimeISO
                        )}
                      </span>
                      {isHost &&
                        (matchBooking.status === 'pending' ||
                          matchBooking.status === 'confirmed') && (
                          <button
                            type="button"
                            onClick={() =>
                              openBookingModal(match.venueId, match.id)
                            }
                            className="underline font-bold hover:opacity-80"
                          >
                            Vezi link / Retrimite la bază
                          </button>
                        )}
                    </div>
                    {matchBooking.proposedNote && (
                      <p className="text-xs font-medium opacity-95">
                        Notă de la bază: „{matchBooking.proposedNote}”
                      </p>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-zinc-200/70 dark:border-zinc-800">
                  {isHost &&
                    !isPast &&
                    venue &&
                    (venue.bookingMode === 'request' || !venue.isFree) && (
                      <button
                        type="button"
                        onClick={() =>
                          openBookingModal(match.venueId, match.id)
                        }
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs inline-flex items-center gap-1.5 transition-colors shadow-sm"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>
                          {matchBooking &&
                          (matchBooking.status === 'pending' ||
                            matchBooking.status === 'confirmed')
                            ? 'Detalii cerere rezervare'
                            : 'Rezervă terenul (1-click)'}
                        </span>
                      </button>
                    )}

                  {isHost &&
                    !isPast &&
                    venue &&
                    hasVenueWhatsApp(venue) &&
                    !matchBooking && (
                      <a
                        href={
                          buildWhatsAppBookingUrl({
                            venue,
                            sport: match.sport,
                            slotLabel: formatMatchDateTime(
                              match.dateISO,
                              match.time,
                              match.displayDayHint
                            ),
                            playersCount: match.totalSpots,
                            organizerName:
                              hostProfile?.name || 'Organizator SportlyTM',
                          }) || '#'
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp bază</span>
                      </a>
                    )}

                  {isHost &&
                    !isPast &&
                    venue &&
                    !hasVenueWhatsApp(venue) &&
                    venue.phone && (
                      <a
                        href={buildTelUrl(venue.phone) || '#'}
                        className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                      >
                        <PhoneCall className="w-3.5 h-3.5" />
                        <span>
                          Sună baza ({formatRomanianPhoneDisplay(venue.phone)})
                        </span>
                      </a>
                    )}

                  {venue && (
                    <button
                      type="button"
                      onClick={() => navigateToVenueOnMap(venue.id)}
                      className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Map className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Pe hartă</span>
                    </button>
                  )}
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Google Maps</span>
                  </a>
                  <a
                    href={buildGoogleCalendarUrl(match, venue)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span>Calendar</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      downloadMatchIcsFile(match, venue);
                      addToast(
                        'Fișier .ics descărcat!',
                        'Deschide-l pentru Apple Calendar / Outlook.',
                        'success'
                      );
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-800 dark:text-zinc-200 border border-zinc-200 dark:border-zinc-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-zinc-400" />
                    <span>.ics</span>
                  </button>
                </div>
              </div>

              {/* Cost Breakdown & Smart Revolut Split Card (Only expanded when paid, compact when free) */}
              {!match.isFree && (
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      <Wallet className="w-3.5 h-3.5 text-zinc-400" />
                      <span>Împărțire cost teren</span>
                    </div>
                    {match.playerIds.length > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        {paidParticipantsCount}/{match.playerIds.length} achitat
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center bg-white dark:bg-zinc-900 rounded-xl p-2.5 border border-zinc-200/70 dark:border-zinc-800">
                    <div>
                      <span className="block text-[11px] text-zinc-400">
                        Total
                      </span>
                      <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {formatRON(match.totalCost)}
                      </span>
                    </div>
                    <div className="border-x border-zinc-100 dark:border-zinc-800 px-1">
                      <span className="block text-[11px] text-zinc-400">
                        Acum ({joinedCount})
                      </span>
                      <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                        {formatRON(costPerCurrent)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-zinc-400">
                        La {match.totalSpots}/{match.totalSpots}
                      </span>
                      <span className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                        {formatRON(costAtFull)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {revolutPayUrl && (
                        <a
                          href={revolutPayUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[34px] px-3 py-1.5 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Wallet className="w-3.5 h-3.5" />
                          <span>Revolut @{effectiveRevolutTag}</span>
                          <ExternalLink className="w-3 h-3 opacity-70" />
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => void handleCopyExactShareAmount()}
                        className="min-h-[34px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Copy className="w-3 h-3 text-zinc-400" />
                        <span>Copiază {formatRON(costPerCurrent)}</span>
                      </button>
                    </div>

                    {isJoined && (
                      <button
                        type="button"
                        onClick={() => toggleMatchPaymentStatus(match.id)}
                        className={`min-h-[34px] px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition-all ${
                          hasCurrentUserPaid
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                            : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          {hasCurrentUserPaid ? 'Am achitat ✓' : 'Marchează achitat'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Equipment Checklist Card */}
              {(equipmentList.length > 0 || isJoined || isHost) && (
                <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-800/40 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      <Backpack className="w-3.5 h-3.5 text-zinc-400" />
                      <span>Echipament</span>
                    </div>
                    {equipmentList.length > 0 && (
                      <span className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                        {claimedEquipmentCount}/{equipmentList.length} asigurate
                      </span>
                    )}
                  </div>

                  {equipmentList.length > 0 && (
                    <div className="space-y-1.5">
                      {equipmentList.map((eq) => {
                        const isClaimed = Boolean(
                          eq.claimedByUserId || eq.claimedByName
                        );
                        const isClaimedByMe =
                          eq.claimedByUserId === currentUserId;
                        return (
                          <div
                            key={eq.id}
                            className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 flex items-center justify-between gap-2.5"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                  isClaimed
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'border-zinc-300 dark:border-zinc-700'
                                }`}
                              >
                                {isClaimed && (
                                  <Check className="w-3 h-3 stroke-[3]" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                  {eq.label}
                                </p>
                                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                                  {isClaimed ? (
                                    eq.claimedByUserId ? (
                                      <>
                                        <span>Aduce: </span>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            openPlayerProfile(
                                              eq.claimedByUserId!
                                            )
                                          }
                                          className="font-semibold text-zinc-700 dark:text-zinc-200 hover:text-emerald-600 dark:hover:text-emerald-400 underline decoration-zinc-300 dark:decoration-zinc-700 underline-offset-2"
                                        >
                                          {isClaimedByMe
                                            ? 'Tu'
                                            : eq.claimedByName || 'Jucător'}
                                        </button>
                                      </>
                                    ) : (
                                      `Aduce: ${eq.claimedByName || 'Jucător'}`
                                    )
                                  ) : (
                                    'Neasigurat încă'
                                  )}
                                </p>
                              </div>
                            </div>

                            {!isClaimed || isClaimedByMe ? (
                              <button
                                type="button"
                                onClick={() =>
                                  toggleClaimEquipment(match.id, eq.id)
                                }
                                className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold shrink-0 transition-all border ${
                                  isClaimedByMe
                                    ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                                    : 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-600'
                                }`}
                              >
                                {isClaimedByMe ? 'Renunță' : 'Aduc eu'}
                              </button>
                            ) : (
                              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                                Asigurat
                              </span>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {(isJoined || isHost) && (
                    <form
                      onSubmit={handleAddNewEquipment}
                      className="flex items-center gap-2 pt-1"
                    >
                      <input
                        type="text"
                        maxLength={60}
                        value={newEqInput}
                        onChange={(e) => setNewEqInput(e.target.value)}
                        placeholder="Adaugă echipament (ex: Veste)..."
                        className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                      />
                      <button
                        type="submit"
                        className="min-h-[36px] px-3 py-1.5 rounded-lg bg-zinc-200/70 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Adaugă</span>
                      </button>
                    </form>
                  )}
                </div>
              )}

              {/* Host Note */}
              {match.hostNote && (
                <div className="rounded-xl bg-zinc-50/70 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800 p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Notă organizator
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveSection('chat')}
                      className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Chat ({messages.length})</span>
                    </button>
                  </div>
                  <p className="text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    „{match.hostNote}”
                  </p>
                </div>
              )}

              {/* Joined Players List */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Jucători ({joinedCount}/{match.totalSpots})
                  </h3>
                  <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                    {isFull ? 'Complet' : `${spotsLeft} locuri libere`}
                  </span>
                </div>

                <div className="space-y-1.5">
                  {joinedProfiles.map((player) => {
                    const isPlayerHost = player.id === match.hostId;
                    const isMe = player.id === currentUserId;
                    const matchingSportSkill = player.preferredSports.find(
                      (s) => s.sport === match.sport
                    );
                    const canVoteFairPlay =
                      (isPast || isInProgress) &&
                      (isJoined || isHost) &&
                      !isMe;
                    const votedFairPlay = hasVotedKudos(match.id, player.id);

                    return (
                      <div
                        key={player.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => openPlayerProfile(player.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            openPlayerProfile(player.id);
                          }
                        }}
                        className="w-full min-h-[52px] p-2.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3 text-left transition-all group cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            name={player.name}
                            color={player.avatarColor}
                            avatarUrl={player.avatarUrl}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 truncate">
                                {player.name}
                              </span>
                              {isMe && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                                  Tu
                                </span>
                              )}
                              {isPlayerHost && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-400">
                                  Org
                                </span>
                              )}
                              {!match.isFree &&
                                paidPlayerIds.includes(player.id) && (
                                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
                                    <Check className="w-2.5 h-2.5" />
                                    Achitat
                                  </span>
                                )}
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                              {matchingSportSkill
                                ? `${match.sport} · ${matchingSportSkill.level}`
                                : player.vibeTag}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {canVoteFairPlay && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleMatchKudos(match.id, player.id);
                              }}
                              title={
                                votedFairPlay
                                  ? 'Ai acordat vot Fair-Play (apasă pentru anulare)'
                                  : `Acordă vot Fair-Play lui ${player.name}`
                              }
                              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition-all ${
                                votedFairPlay
                                  ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/35'
                                  : 'bg-zinc-50 dark:bg-zinc-800 hover:bg-emerald-500/10 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                              }`}
                            >
                              <ThumbsUp className="w-3 h-3" />
                              <span>
                                {votedFairPlay ? 'Fair-Play ✓' : 'Fair-Play'}
                              </span>
                            </button>
                          )}
                          <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 group-hover:translate-x-0.5 transition-transform">
                            Profil →
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {match.guestFriendsCount > 0 && (
                    <div className="p-2.5 rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-800/30 flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 font-bold text-xs flex items-center justify-center shrink-0">
                        +{match.guestFriendsCount}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                          +{match.guestFriendsCount}{' '}
                          {match.guestFriendsCount === 1
                            ? 'prieten confirmat'
                            : 'prieteni confirmați'}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          Aduși de organizator
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Sticky Modal Footer Action */}
        {!isEditingMatch && (
          <div className="p-4 sm:px-6 border-t border-zinc-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-3">
            {isPast ? (
              <>
                <div className="text-xs sm:text-sm font-medium text-zinc-500 dark:text-zinc-400">
                  <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                    Meci încheiat
                  </span>
                  {isJoined && <span> · Ai participat</span>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startReorganizeMatch(match.id)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reorganizează</span>
                  </button>
                  <button
                    type="button"
                    onClick={closeMatchDetails}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-900 text-xs sm:text-sm font-semibold transition-colors"
                  >
                    Închide
                  </button>
                </div>
              </>
            ) : isJoined ? (
              <>
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                  <span className="w-6 h-6 rounded-full bg-emerald-500/15 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                  <span>Ești înscris</span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleJoinMatch(match.id)}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0"
                >
                  <UserMinus className="w-4 h-4" />
                  <span>Retrage-te</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={isFull}
                onClick={() => toggleJoinMatch(match.id)}
                className={`w-full min-h-[46px] px-5 py-2.5 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all ${
                  isFull
                    ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-600 cursor-not-allowed'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-sm active:scale-[0.99]'
                }`}
              >
                <span>
                  {isFull
                    ? 'Meci complet'
                    : match.isFree
                    ? 'Alătură-te gratuit'
                    : `Alătură-te · ~${formatRON(
                        calculateCostPerPlayer(match.totalCost, joinedCount + 1)
                      )}/pers`}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
