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
  Sparkles,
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
} from 'lucide-react';
import type { SkillLevel } from '../types';
import { useSportly } from '../context/SportlyContext';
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
  normalizeRevolutTag,
} from '../utils/sportConfig';
import { Avatar } from './Avatar';

const QUICK_CHAT_REPLIES = [
  'Ajung cu 10 min înainte! 🙌',
  'Aduc eu mingea!',
  'Mai aveți o paletă / rachetă în plus?',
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
    addToast,
  } = useSportly();

  const match = matches.find((m) => m.id === selectedMatchId);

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

  // Reset internal modal tabs/states whenever opened match changes
  useEffect(() => {
    if (!match) return;
    setActiveSection(initialModalSection);
    setIsEditingMatch(false);
    setConfirmCancelMatch(false);
    setChatInput('');
    setChatError('');
    setEditError('');
    setNewEqInput('');
  }, [match?.id, initialModalSection]);

  // Auto-scroll chat to latest message when viewing chat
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

  const joinedProfiles = match.playerIds
    .map((id) => users[id])
    .filter(Boolean);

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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={closeMatchDetails}
      role="dialog"
      aria-modal="true"
      aria-labelledby="match-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-xl max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 pt-5 pb-3.5 border-b border-slate-100 bg-gradient-to-b from-[#ECFDF5]/70 to-white space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold border ${sportMeta.badgeBg} ${sportMeta.badgeText} ${sportMeta.badgeBorder}`}
                >
                  <SportIcon className={`w-3.5 h-3.5 ${sportMeta.iconColor}`} />
                  <span>{match.sportSubLabel || sportMeta.label}</span>
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-semibold border ${skillStyle.bg} ${skillStyle.text} ${skillStyle.border}`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${skillStyle.dot}`}
                  />
                  <span>{match.skillLevel}</span>
                </span>
                {match.isFree ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold uppercase bg-[#84CC16]/30 text-[#064E3B] border border-[#84CC16]/60">
                    <Sparkles className="w-3 h-3" />
                    GRATIS
                  </span>
                ) : (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-xl text-[11px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                    CU PLATĂ
                  </span>
                )}
                {isHost && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-extrabold bg-amber-100 text-amber-900 border border-amber-200">
                    <ShieldCheck className="w-3 h-3 text-amber-700" />
                    Meciul tău
                  </span>
                )}
              </div>

              <h2
                id="match-modal-title"
                className="text-lg sm:text-xl font-extrabold text-[#064E3B] leading-snug"
              >
                {match.title}
              </h2>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm font-semibold text-emerald-800">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="w-4 h-4 text-emerald-600 shrink-0" />
                  {formatMatchDateTime(
                    match.dateISO,
                    match.time,
                    match.displayDayHint
                  )}
                </span>
                <span className="text-slate-300">•</span>
                <span className="text-slate-600 font-medium truncate">
                  {match.venueName}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={closeMatchDetails}
              aria-label="Închide fereastra"
              className="min-h-[44px] min-w-[44px] rounded-2xl bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 hover:text-slate-800 inline-flex items-center justify-center shrink-0 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Interactive Sub-Toolbar: Detalii vs Chat Meci + Share Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="inline-flex items-center bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  setIsEditingMatch(false);
                  setActiveSection('details');
                }}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all ${
                  activeSection === 'details' && !isEditingMatch
                    ? 'bg-white text-[#064E3B] shadow-sm'
                    : 'text-slate-600 hover:text-[#064E3B]'
                }`}
              >
                <Users className="w-3.5 h-3.5 text-emerald-600" />
                <span>Detalii ({joinedCount}/{match.totalSpots})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsEditingMatch(false);
                  setActiveSection('chat');
                }}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-extrabold inline-flex items-center gap-1.5 transition-all ${
                  activeSection === 'chat'
                    ? 'bg-[#064E3B] text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#064E3B]'
                }`}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Chat meci</span>
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                    activeSection === 'chat'
                      ? 'bg-[#84CC16] text-[#064E3B]'
                      : 'bg-emerald-100 text-[#064E3B]'
                  }`}
                >
                  {messages.length}
                </span>
              </button>
            </div>

            {/* Quick Share Buttons (WhatsApp + Copy Invite) */}
            <div className="flex items-center gap-1.5">
              {shareData && (
                <a
                  href={shareData.whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  title="Trimite invitația pe WhatsApp"
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#ECFDF5] hover:bg-emerald-100 text-[#064E3B] border border-emerald-200 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5 text-emerald-600" />
                  <span>WhatsApp</span>
                </a>
              )}
              <button
                type="button"
                onClick={() => void copyMatchInvite(match.id)}
                title="Copiază textul și link-ul de invitație"
                className="min-h-[36px] px-2.5 py-1 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
              >
                <Copy className="w-3.5 h-3.5 text-slate-500" />
                <span>Copiază link</span>
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {isEditingMatch ? (
            /* HOST INLINE EDIT FORM */
            <form onSubmit={handleSaveMatchEdits} noValidate className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                <h3 className="text-base font-extrabold text-[#064E3B] flex items-center gap-2">
                  <Edit3 className="w-4 h-4 text-emerald-600" />
                  <span>Editează detaliile meciului</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setIsEditingMatch(false)}
                  className="text-xs font-bold text-slate-500 hover:text-slate-800 px-2.5 py-1 rounded-lg hover:bg-slate-100"
                >
                  Înapoi la detalii
                </button>
              </div>

              {editError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{editError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Titlu meci *
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Data *
                  </label>
                  <input
                    type="date"
                    value={editDateISO}
                    onChange={(e) => setEditDateISO(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Ora *
                  </label>
                  <input
                    type="time"
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nivel joc
                  </label>
                  <select
                    value={editSkill}
                    onChange={(e) => setEditSkill(e.target.value as SkillLevel)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {SKILL_LEVELS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {lvl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="block text-xs font-bold text-slate-800">
                      Locuri totale
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Min. {match.playerIds.length + editGuestFriends} ocupate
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
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-slate-200 inline-flex items-center justify-center text-slate-700 hover:bg-slate-100"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-7 text-center font-extrabold text-sm text-[#064E3B]">
                      {editTotalSpots}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setEditTotalSpots((n) => Math.min(30, n + 1))
                      }
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-slate-200 inline-flex items-center justify-center text-slate-700 hover:bg-slate-100"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                  <div>
                    <span className="block text-xs font-bold text-slate-800">
                      Prieteni extra (+{editGuestFriends})
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Aduși fără cont
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setEditGuestFriends((n) => Math.max(0, n - 1))
                      }
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-slate-200 inline-flex items-center justify-center text-slate-700 hover:bg-slate-100"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="w-7 text-center font-extrabold text-sm text-[#064E3B]">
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
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-white border border-slate-200 inline-flex items-center justify-center text-slate-700 hover:bg-slate-100"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Tip cost teren
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setEditIsFree(true)}
                      className={`min-h-[42px] rounded-xl text-xs font-extrabold border ${
                        editIsFree
                          ? 'bg-[#84CC16]/35 border-[#84CC16] text-[#064E3B]'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Gratis
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditIsFree(false)}
                      className={`min-h-[42px] rounded-xl text-xs font-extrabold border ${
                        !editIsFree
                          ? 'bg-[#064E3B] border-[#064E3B] text-white'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      Cu plată
                    </button>
                  </div>
                </div>

                {!editIsFree && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Cost total teren (RON)
                    </label>
                    <input
                      type="number"
                      min={10}
                      max={2000}
                      step={10}
                      value={editCostInput}
                      onChange={(e) => setEditCostInput(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-extrabold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                )}
              </div>

              {!editIsFree && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Revolut @revtag încasare teren (opțional)
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-extrabold text-slate-400">
                      revolut.me/
                    </span>
                    <input
                      type="text"
                      value={editRevolutTag}
                      onChange={(e) => setEditRevolutTag(e.target.value)}
                      placeholder="alexmunteanu"
                      className="w-full min-h-[42px] pl-24 pr-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Detalii &amp; reguli de la organizator
                </label>
                <textarea
                  rows={3}
                  value={editHostNote}
                  onChange={(e) => setEditHostNote(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsEditingMatch(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 text-slate-600 text-xs font-bold hover:bg-slate-50"
                >
                  Renunță
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Check className="w-4 h-4 stroke-[2.75]" />
                  <span>Salvează modificările</span>
                </button>
              </div>
            </form>
          ) : activeSection === 'chat' ? (
            /* LIVE MATCH CHAT SECTION */
            <div className="flex flex-col space-y-4">
              {/* Pinned Host Note */}
              <div className="rounded-2xl bg-[#ECFDF5]/70 border border-emerald-200/80 p-3.5">
                <div className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-emerald-900 mb-1">
                  <MessageSquareQuote className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Notă fixată de organizator</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">
                  „{match.hostNote}”
                </p>
              </div>

              {/* Messages Feed */}
              <div className="space-y-3 min-h-[180px]">
                {messages.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
                    <MessageCircle className="w-7 h-7 text-emerald-600 mx-auto mb-2" />
                    <p className="text-sm font-extrabold text-[#064E3B]">
                      Niciun mesaj încă în chatul meciului
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      Întreabă detalii despre teren, echipament sau anunță că
                      aduci mingea!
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
                          size="sm"
                          title={`Vezi profilul lui ${senderName}`}
                          onClick={
                            sender
                              ? () => openPlayerProfile(sender.id)
                              : undefined
                          }
                        />
                        <div
                          className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 border ${
                            isMine
                              ? 'bg-[#064E3B] text-white border-[#064E3B] rounded-tr-sm'
                              : 'bg-[#F8FAFC] text-slate-800 border-slate-200/90 rounded-tl-sm'
                          }`}
                        >
                          <div
                            className={`flex flex-wrap items-center gap-1.5 text-[11px] mb-1 ${
                              isMine ? 'text-emerald-200' : 'text-slate-500'
                            }`}
                          >
                            <span
                              className={`font-extrabold ${
                                isMine ? 'text-white' : 'text-[#064E3B]'
                              }`}
                            >
                              {isMine ? 'Tu' : senderName}
                            </span>
                            {isSenderHost && (
                              <span
                                className={`px-1.5 py-0.2 rounded text-[10px] font-extrabold ${
                                  isMine
                                    ? 'bg-[#84CC16] text-[#064E3B]'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                Org
                              </span>
                            )}
                            <span>•</span>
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

              {/* Quick Reply Chips + Chat Input Form */}
              <div className="pt-3 border-t border-slate-200 space-y-2.5">
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                  {QUICK_CHAT_REPLIES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setChatError('');
                        setChatInput(preset);
                      }}
                      className="min-h-[32px] px-2.5 py-1 rounded-xl bg-slate-100 hover:bg-[#ECFDF5] text-slate-700 hover:text-[#064E3B] text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {chatError && (
                  <p className="text-xs font-bold text-rose-600">{chatError}</p>
                )}

                <form onSubmit={handleSendChat} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => {
                      setChatInput(e.target.value);
                      if (chatError) setChatError('');
                    }}
                    placeholder="Scrie un mesaj pentru coechipieri..."
                    aria-label="Mesaj în chatul meciului"
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="submit"
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shrink-0 shadow-sm transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>Trimite</span>
                  </button>
                </form>
              </div>
            </div>
          ) : (
            /* STANDARD DETAILS & ROSTER SECTION */
            <>
              {/* Host Management Banner (Only for Match Organizer) */}
              {isHost && (
                <div className="rounded-2xl bg-amber-50/85 border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-amber-700" />
                      <span>Ești organizatorul acestui meci</span>
                    </p>
                    <p className="text-[11px] text-amber-900/80 mt-0.5">
                      Poți modifica ora, numărul de locuri sau poți anula meciul.
                    </p>
                  </div>

                  {!confirmCancelMatch ? (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleOpenEditMode}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white hover:bg-amber-100/60 text-[#064E3B] border border-amber-300 text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Editează</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancelMatch(true)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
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
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold transition-colors"
                      >
                        Confirmă anularea
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmCancelMatch(false)}
                        className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-600 text-xs font-bold"
                      >
                        Înapoi
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Venue & Map Link Card */}
              <div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0 mt-0.5">
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-extrabold text-[#064E3B] text-sm sm:text-base">
                        {match.venueName}
                      </p>
                      <p className="text-xs font-semibold text-emerald-700 mt-0.5">
                        {match.neighborhood} • Timișoara
                      </p>
                      <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                        {match.address}
                      </p>
                      {venue && (
                        <p className="text-[11px] text-slate-500 mt-1.5">
                          Suprafață:{' '}
                          <strong className="text-slate-700">
                            {venue.surface}
                          </strong>
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3.5 pt-3 border-t border-slate-200/80">
                  {venue && (
                    <button
                      type="button"
                      onClick={() => navigateToVenueOnMap(venue.id)}
                      className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-[#ECFDF5] text-[#064E3B] border border-emerald-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Map className="w-4 h-4 text-emerald-600" />
                      <span>Vezi terenul pe hartă</span>
                    </button>
                  )}
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-slate-500" />
                    <span>Indicații Google Maps</span>
                  </a>
                </div>
              </div>

              {/* Add to Calendar Card (Google Calendar & .ics Reminder) */}
              <div
                className={`rounded-2xl p-4 border ${
                  isJoined
                    ? 'bg-[#ECFDF5]/80 border-emerald-300'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#064E3B]">
                    <CalendarPlus className="w-4 h-4 text-emerald-600" />
                    <span>
                      {isJoined
                        ? 'Ești înscris — Salvează meciul în Calendar'
                        : 'Adaugă în Calendar (cu reminder 45 min)'}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href={buildGoogleCalendarUrl(match, venue)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#064E3B] hover:bg-emerald-900 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  >
                    <CalendarPlus className="w-3.5 h-3.5 text-[#84CC16]" />
                    <span>Google Calendar</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      downloadMatchIcsFile(match, venue);
                      addToast(
                        'Fișier Calendar (.ics) descărcat! ✓',
                        'Deschide fișierul pentru Apple Calendar, iOS sau Outlook (include reminder cu 45 min înainte).',
                        'success'
                      );
                    }}
                    className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-[#064E3B] border border-emerald-300 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Apple / Outlook (.ics)</span>
                  </button>
                </div>
              </div>

              {/* Cost Breakdown & Smart Revolut Split Card */}
              <div
                className={`rounded-2xl p-4 border space-y-3 ${
                  match.isFree
                    ? 'bg-[#ECFDF5]/70 border-emerald-200'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500">
                    <Wallet className="w-4 h-4 text-emerald-600" />
                    <span>Calculator împărțire cost teren</span>
                  </div>
                  {!match.isFree && match.playerIds.length > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#ECFDF5] border border-emerald-200 text-[11px] font-extrabold text-[#064E3B]">
                      {paidParticipantsCount}/{match.playerIds.length} achitat
                    </span>
                  )}
                </div>

                {match.isFree ? (
                  <p className="text-sm font-bold text-[#064E3B]">
                    Teren public cu acces GRATUIT — nu există niciun cost de
                    închiriere!
                  </p>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 rounded-xl p-3 border border-slate-100">
                      <div>
                        <span className="block text-[11px] text-slate-500 font-medium">
                          Total teren
                        </span>
                        <span className="text-sm sm:text-base font-extrabold text-slate-900">
                          {formatRON(match.totalCost)}
                        </span>
                      </div>
                      <div className="border-x border-slate-200 px-1">
                        <span className="block text-[11px] text-slate-500 font-medium">
                          Acum ({joinedCount} pers.)
                        </span>
                        <span className="text-sm sm:text-base font-extrabold text-emerald-700">
                          {formatRON(costPerCurrent)}
                        </span>
                      </div>
                      <div>
                        <span className="block text-[11px] text-slate-500 font-medium">
                          La {match.totalSpots}/{match.totalSpots} plin
                        </span>
                        <span className="text-sm sm:text-base font-extrabold text-[#064E3B]">
                          {formatRON(costAtFull)}
                        </span>
                      </div>
                    </div>

                    {/* Revolut Direct Link + Copy Share + Mark Paid */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {revolutPayUrl && (
                          <a
                            href={revolutPayUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#064E3B] hover:bg-emerald-900 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors"
                          >
                            <Wallet className="w-3.5 h-3.5 text-[#84CC16]" />
                            <span>Revolut @{effectiveRevolutTag}</span>
                            <ExternalLink className="w-3 h-3 opacity-80" />
                          </a>
                        )}

                        <button
                          type="button"
                          onClick={() => void handleCopyExactShareAmount()}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                          <span>Copiază {formatRON(costPerCurrent)}</span>
                        </button>
                      </div>

                      {isJoined && (
                        <button
                          type="button"
                          onClick={() => toggleMatchPaymentStatus(match.id)}
                          className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 border transition-all ${
                            hasCurrentUserPaid
                              ? 'bg-[#ECFDF5] text-[#064E3B] border-emerald-400 ring-1 ring-emerald-200'
                              : 'bg-white hover:bg-[#ECFDF5]/70 text-[#064E3B] border-emerald-300'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-4 h-4 ${
                              hasCurrentUserPaid
                                ? 'text-emerald-600'
                                : 'text-slate-400'
                            }`}
                          />
                          <span>
                            {hasCurrentUserPaid
                              ? 'Am achitat partea mea ✓'
                              : 'Marchează „Am achitat”'}
                          </span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>

              {/* Interactive Equipment Checklist Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#064E3B]">
                    <Backpack className="w-4 h-4 text-emerald-600" />
                    <span>Checklist echipament</span>
                  </div>
                  {equipmentList.length > 0 && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${
                        claimedEquipmentCount === equipmentList.length
                          ? 'bg-[#ECFDF5] text-[#064E3B] border-emerald-300'
                          : 'bg-amber-50 text-amber-900 border-amber-200'
                      }`}
                    >
                      {claimedEquipmentCount}/{equipmentList.length} asigurate
                    </span>
                  )}
                </div>

                {equipmentList.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Niciun articol adăugat încă. Dacă e nevoie de minge, veste
                    sau palete de rezervă, adaugă mai jos!
                  </p>
                ) : (
                  <div className="space-y-2">
                    {equipmentList.map((eq) => {
                      const isClaimed = Boolean(
                        eq.claimedByUserId || eq.claimedByName
                      );
                      const isClaimedByMe = eq.claimedByUserId === currentUserId;
                      return (
                        <div
                          key={eq.id}
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 ${
                            isClaimed
                              ? 'bg-[#ECFDF5]/60 border-emerald-200'
                              : 'bg-[#F8FAFC] border-slate-200/90'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`w-5 h-5 rounded-lg flex items-center justify-center shrink-0 mt-0.5 border ${
                                isClaimed
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-white border-slate-300'
                              }`}
                            >
                              {isClaimed && (
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              )}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs sm:text-sm font-bold text-slate-900 break-words">
                                {eq.label}
                              </p>
                              <p className="text-[11px] font-semibold text-slate-500">
                                {isClaimed ? (
                                  <span className="text-emerald-800">
                                    Aduce:{' '}
                                    <strong>
                                      {isClaimedByMe
                                        ? `${eq.claimedByName || 'Tu'} (Tu)`
                                        : eq.claimedByName || 'Jucător'}
                                    </strong>
                                  </span>
                                ) : (
                                  <span className="text-amber-700">
                                    Căutăm cine aduce acest articol
                                  </span>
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
                              className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-extrabold shrink-0 transition-all border ${
                                isClaimedByMe
                                  ? 'bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-700 border-slate-200'
                                  : 'bg-[#10B981] hover:bg-emerald-600 text-white border-[#10B981] shadow-sm'
                              }`}
                            >
                              {isClaimedByMe ? 'Renunță' : 'Aduc eu'}
                            </button>
                          ) : (
                            <span className="px-2.5 py-1 rounded-xl bg-white border border-emerald-200 text-[11px] font-extrabold text-emerald-700 shrink-0">
                              Asigurat ✓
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
                      placeholder="Adaugă echipament (ex: Pompă cu ac, Veste)..."
                      className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-[#ECFDF5] text-[#064E3B] border border-slate-200 text-xs font-extrabold inline-flex items-center gap-1 shrink-0 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Adaugă</span>
                    </button>
                  </form>
                )}
              </div>

              {/* Host Note + Quick Jump to Chat */}
              <div className="rounded-2xl bg-[#ECFDF5]/65 border border-emerald-200/80 p-4">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-900">
                    <MessageSquareQuote className="w-4 h-4 text-emerald-600" />
                    <span>Detalii &amp; reguli de la organizator</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveSection('chat')}
                    className="text-xs font-extrabold text-emerald-700 hover:text-[#064E3B] inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Deschide chat ({messages.length}) →</span>
                  </button>
                </div>
                <p className="text-sm text-slate-800 leading-relaxed">
                  „{match.hostNote}”
                </p>
              </div>

              {/* Joined Players List */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <h3 className="text-sm font-extrabold text-[#064E3B] flex items-center gap-2">
                    <Users className="w-4 h-4 text-emerald-600" />
                    <span>
                      Jucători înscriși ({joinedCount} / {match.totalSpots})
                    </span>
                  </h3>
                  <span className="text-xs font-semibold text-emerald-700">
                    {isFull
                      ? 'Toate locurile ocupate'
                      : `Mai sunt ${spotsLeft} locuri libere`}
                  </span>
                </div>

                <div className="space-y-2">
                  {joinedProfiles.map((player) => {
                    const isPlayerHost = player.id === match.hostId;
                    const isMe = player.id === currentUserId;
                    const matchingSportSkill = player.preferredSports.find(
                      (s) => s.sport === match.sport
                    );

                    return (
                      <button
                        key={player.id}
                        type="button"
                        onClick={() => openPlayerProfile(player.id)}
                        className="w-full min-h-[56px] p-3 rounded-2xl border border-slate-200/90 hover:border-emerald-300 bg-white hover:bg-[#ECFDF5]/50 flex items-center justify-between gap-3 text-left transition-all group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar
                            name={player.name}
                            color={player.avatarColor}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-sm text-slate-900 group-hover:text-[#064E3B] truncate">
                                {player.name}
                              </span>
                              {isMe && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-800">
                                  TU
                                </span>
                              )}
                              {isPlayerHost && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-amber-100 text-amber-900">
                                  <ShieldCheck className="w-3 h-3 text-amber-700" />
                                  Organizator
                                </span>
                              )}
                              {!match.isFree &&
                                paidPlayerIds.includes(player.id) && (
                                  <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-[#ECFDF5] text-emerald-800 border border-emerald-200">
                                    <Check className="w-2.5 h-2.5 text-emerald-600 stroke-[3]" />
                                    Achitat
                                  </span>
                                )}
                            </div>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                              {player.neighborhood} •{' '}
                              {matchingSportSkill
                                ? matchingSportSkill.level
                                : player.vibeTag}
                            </p>
                          </div>
                        </div>

                        <span className="text-xs font-bold text-emerald-700 group-hover:translate-x-0.5 transition-transform shrink-0">
                          Profil →
                        </span>
                      </button>
                    );
                  })}

                  {match.guestFriendsCount > 0 && (
                    <div className="p-3 rounded-2xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-full bg-slate-200 text-slate-700 font-extrabold text-xs flex items-center justify-center shrink-0">
                          +{match.guestFriendsCount}
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-800">
                            +{match.guestFriendsCount}{' '}
                            {match.guestFriendsCount === 1
                              ? 'coechipier confirmat'
                              : 'coechipieri confirmați'}
                          </p>
                          <p className="text-xs text-slate-500">
                            Prieteni aduși direct de organizator
                          </p>
                        </div>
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
          <div className="p-4 sm:px-6 border-t border-slate-200 bg-white flex items-center justify-between gap-3">
            {isJoined ? (
              <>
                <div className="flex items-center gap-2 text-xs sm:text-sm font-extrabold text-[#064E3B]">
                  <span className="w-7 h-7 rounded-full bg-[#ECFDF5] border border-emerald-300 flex items-center justify-center shrink-0">
                    <Check className="w-4 h-4 text-emerald-600 stroke-[2.75]" />
                  </span>
                  <span>Ești înscris la acest meci!</span>
                </div>
                <button
                  type="button"
                  onClick={() => toggleJoinMatch(match.id)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 transition-colors shrink-0"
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
                className={`w-full min-h-[48px] px-5 py-3 rounded-2xl text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 transition-all ${
                  isFull
                    ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    : 'bg-[#10B981] hover:bg-emerald-600 text-white shadow-md hover:shadow-lg active:scale-[0.99]'
                }`}
              >
                <span>
                  {isFull
                    ? 'Meci complet – nu mai sunt locuri'
                    : match.isFree
                    ? 'Alătură-te gratuit la meci'
                    : `Alătură-te la meci • ~${formatRON(
                        calculateCostPerPlayer(match.totalCost, joinedCount + 1)
                      )} / pers.`}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
