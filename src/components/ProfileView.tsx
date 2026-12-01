import React, { useMemo, useRef, useState } from 'react';
import {
  Edit3,
  Check,
  X,
  Clock,
  Trophy,
  CalendarCheck2,
  RotateCcw,
  Plus,
  AlertCircle,
  CalendarPlus,
  Download,
  Users,
  Wallet,
  ExternalLink,
  UserPlus,
  LogIn,
  Smartphone,
  Share2,
  Camera,
  Trash2,
  Loader2,
  ThumbsUp,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';
import {
  buildGoogleCalendarUrl,
  downloadMatchIcsFile,
} from '../utils/calendarExport';
import type {
  AvatarColor,
  PlayerSportSkill,
  SkillLevel,
  SportCategory,
} from '../types';
import {
  AVATAR_PALETTE,
  SKILL_LEVELS,
  SKILL_STYLE,
  SPORT_CATEGORIES,
  SPORT_CONFIG,
  buildRevolutPayUrl,
  formatMatchDateTime,
  formatRON,
  calculateCostPerPlayer,
  getMatchStartTimestamp,
  isMatchPast,
  normalizeRevolutTag,
} from '../utils/sportConfig';
import { Avatar } from './Avatar';
import { isRunningStandalonePwa } from './InstallPwaBanner';

export const ProfileView: React.FC = () => {
  const {
    currentUser,
    currentUserId,
    kudosCountByUserId,
    matches,
    venues,
    updateCurrentUserProfile,
    isUploadingAvatar,
    uploadCurrentUserAvatar,
    removeCurrentUserAvatar,
    openMatchDetails,
    startReorganizeMatch,
    openAuthModal,
    isSupabaseCloudActive,
    isCloudAuthenticated,
    setActiveTab,
    resetDemoData,
    addToast,
    copyPlayerProfileLink,
  } = useSportly();

  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [confirmReset, setConfirmReset] = useState<boolean>(false);
  const [myMatchesFilter, setMyMatchesFilter] = useState<
    'upcoming' | 'hosted' | 'joined' | 'past'
  >('upcoming');

  const isStandalone = isRunningStandalonePwa();

  // Edit Form State
  const [name, setName] = useState<string>(currentUser.name);
  const [ageInput, setAgeInput] = useState<string>(String(currentUser.age));
  const [avatarColor, setAvatarColor] = useState<AvatarColor>(
    currentUser.avatarColor
  );
  const [bio, setBio] = useState<string>(currentUser.bio);
  const [availability, setAvailability] = useState<string>(
    currentUser.availability
  );
  const [vibeTag, setVibeTag] = useState<string>(currentUser.vibeTag);
  const [revolutTag, setRevolutTag] = useState<string>(
    currentUser.revolutTag || ''
  );
  const [preferredSports, setPreferredSports] = useState<PlayerSportSkill[]>(
    currentUser.preferredSports
  );
  const [formError, setFormError] = useState<string>('');
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const handleAvatarFileSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await uploadCurrentUserAvatar(file);
  };

  const startEditing = () => {
    setName(currentUser.name);
    setAgeInput(String(currentUser.age));
    setAvatarColor(currentUser.avatarColor);
    setBio(currentUser.bio);
    setAvailability(currentUser.availability);
    setVibeTag(currentUser.vibeTag);
    setRevolutTag(currentUser.revolutTag || '');
    setPreferredSports(structuredClone(currentUser.preferredSports));
    setFormError('');
    setIsEditing(true);
  };

  const toggleSportPreference = (sport: SportCategory) => {
    setPreferredSports((prev) => {
      const exists = prev.some((s) => s.sport === sport);
      if (exists) {
        return prev.filter((s) => s.sport !== sport);
      }
      return [...prev, { sport, level: 'Relaxat / Începător' }];
    });
  };

  const changeSportSkill = (sport: SportCategory, level: SkillLevel) => {
    setPreferredSports((prev) =>
      prev.map((item) => (item.sport === sport ? { ...item, level } : item))
    );
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAge = Number(ageInput);

    if (name.trim().length < 2) {
      setFormError('Numele trebuie să conțină cel puțin 2 caractere.');
      return;
    }
    if (!Number.isInteger(parsedAge) || parsedAge < 14 || parsedAge > 90) {
      setFormError('Vârsta trebuie să fie un număr întreg între 14 și 90 ani.');
      return;
    }
    if (bio.trim().length < 10) {
      setFormError(
        'Scrie câteva cuvinte în secțiunea „Despre mine” (minim 10 caractere).'
      );
      return;
    }
    if (preferredSports.length === 0) {
      setFormError('Selectează cel puțin un sport preferat.');
      return;
    }

    updateCurrentUserProfile({
      name: name.trim(),
      age: parsedAge,
      avatarColor,
      bio: bio.trim(),
      availability:
        availability.trim() || 'În cursul săptămânii după 18:00 & Weekend',
      vibeTag: vibeTag.trim() || 'Fair-play & voie bună',
      revolutTag: normalizeRevolutTag(revolutTag) || undefined,
      preferredSports,
      favoriteSport:
        preferredSports[0]?.customLabel || preferredSports[0]?.sport || 'Sport',
    });

    setIsEditing(false);
    setFormError('');
  };

  const myMatches = useMemo(() => {
    return matches.filter(
      (m) => m.playerIds.includes(currentUserId) || m.hostId === currentUserId
    );
  }, [matches, currentUserId]);

  const myActiveMatches = useMemo(() => {
    return myMatches
      .filter((m) => !isMatchPast(m))
      .sort(
        (a, b) =>
          getMatchStartTimestamp(a.dateISO, a.time) -
          getMatchStartTimestamp(b.dateISO, b.time)
      );
  }, [myMatches]);

  const myPastMatches = useMemo(() => {
    return myMatches
      .filter((m) => isMatchPast(m))
      .sort(
        (a, b) =>
          getMatchStartTimestamp(b.dateISO, b.time) -
          getMatchStartTimestamp(a.dateISO, a.time)
      );
  }, [myMatches]);

  const filteredMyMatches = useMemo(() => {
    if (myMatchesFilter === 'past') {
      return myPastMatches;
    }
    if (myMatchesFilter === 'hosted') {
      return myActiveMatches.filter((m) => m.hostId === currentUserId);
    }
    if (myMatchesFilter === 'joined') {
      return myActiveMatches.filter(
        (m) => m.playerIds.includes(currentUserId) && m.hostId !== currentUserId
      );
    }
    return myActiveMatches;
  }, [myActiveMatches, myPastMatches, myMatchesFilter, currentUserId]);

  const totalMatchesPlayed = currentUser.matchesPlayedBase + myMatches.length;

  if (isSupabaseCloudActive && !isCloudAuthenticated) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 pt-8 pb-28 md:pb-14">
        <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/85 dark:border-zinc-800 shadow-sport p-6 sm:p-8 text-center">
          <div className="w-14 h-14 rounded-2xl bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center mx-auto mb-4">
            <UserPlus className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Profilul tău pe SportlyTM
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-2 max-w-md mx-auto leading-relaxed">
            Creează-ți contul în câteva secunde pentru a-ți seta sporturile
            preferate și pentru a intra sau organiza meciuri.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 mt-6">
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all"
            >
              <UserPlus className="w-4 h-4" />
              <span>Creează cont</span>
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              <span>Am deja cont</span>
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-5 pb-28 md:pb-14 space-y-5">
      {/* Minimalist Profile Card (Zero giant gradient banners) */}
      <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/85 dark:border-zinc-800 shadow-sport p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative shrink-0">
              <Avatar
                name={isEditing ? name || 'TM' : currentUser.name}
                color={isEditing ? avatarColor : currentUser.avatarColor}
                avatarUrl={currentUser.avatarUrl}
                size="xl"
              />
              <button
                type="button"
                disabled={isUploadingAvatar}
                onClick={() => avatarInputRef.current?.click()}
                title={
                  currentUser.avatarUrl
                    ? 'Schimbă poza de profil'
                    : 'Adaugă poză de profil'
                }
                aria-label="Schimbă poza de profil"
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-2 border-white dark:border-zinc-900 shadow-sm flex items-center justify-center hover:scale-105 active:scale-95 transition-transform disabled:opacity-60"
              >
                {isUploadingAvatar ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Camera className="w-3.5 h-3.5" />
                )}
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                onChange={(e) => void handleAvatarFileSelect(e)}
                className="hidden"
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 leading-tight truncate">
                  {isEditing ? name || currentUser.name : currentUser.name},{' '}
                  {isEditing ? ageInput || currentUser.age : currentUser.age} ani
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 truncate">
                  {isEditing ? vibeTag || currentUser.vibeTag : currentUser.vibeTag}
                </span>
                {(kudosCountByUserId[currentUserId] || 0) > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                    <ThumbsUp className="w-3 h-3" />
                    <span>{kudosCountByUserId[currentUserId]} Fair-Play</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          {!isEditing && (
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
              {!isStandalone && (
                <button
                  type="button"
                  onClick={() =>
                    window.dispatchEvent(new Event('sportlytm:open-install'))
                  }
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
                >
                  <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  <span>Instalează</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void copyPlayerProfileLink(currentUserId)}
                title="Copiază link-ul profilului tău"
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Distribuie</span>
              </button>

              <button
                type="button"
                onClick={() => openAuthModal()}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <Users className="w-3.5 h-3.5" />
                <span>Cont</span>
              </button>

              <button
                type="button"
                onClick={startEditing}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 hover:bg-zinc-800 dark:hover:bg-white text-white dark:text-zinc-900 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Editează</span>
              </button>
            </div>
          )}
        </div>

        <div className="pt-5">
          {isEditing ? (
            <form
              onSubmit={handleSaveProfile}
              noValidate
              className="space-y-5"
            >
              {formError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/80 dark:border-zinc-800">
                <div>
                  <label className="block text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                    Poză de profil
                  </label>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Decupată pătrat și optimizată automat.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isUploadingAvatar}
                    onClick={() => avatarInputRef.current?.click()}
                    className="min-h-[34px] px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 transition-colors"
                  >
                    {isUploadingAvatar ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Camera className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    )}
                    <span>
                      {isUploadingAvatar
                        ? 'Se încarcă...'
                        : currentUser.avatarUrl
                        ? 'Schimbă poza'
                        : 'Încarcă poză'}
                    </span>
                  </button>
                  {currentUser.avatarUrl && (
                    <button
                      type="button"
                      disabled={isUploadingAvatar}
                      onClick={() => void removeCurrentUserAvatar()}
                      className="min-h-[34px] px-2.5 py-1.5 rounded-xl hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-60 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Șterge</span>
                    </button>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-2">
                  Culoare avatar (când nu ai poză)
                </label>
                <div className="flex flex-wrap items-center gap-2.5">
                  {(Object.keys(AVATAR_PALETTE) as AvatarColor[]).map((col) => {
                    const pal = AVATAR_PALETTE[col];
                    const selected = avatarColor === col;
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setAvatarColor(col)}
                        title={pal.label}
                        aria-label={`Culoare avatar ${pal.label}`}
                        className={`w-8 h-8 rounded-full ${pal.bg} flex items-center justify-center text-white transition-transform ${
                          selected
                            ? 'ring-2 ring-offset-2 ring-zinc-900 dark:ring-zinc-100 dark:ring-offset-zinc-900 scale-110'
                            : 'opacity-75 hover:opacity-100'
                        }`}
                      >
                        {selected && <Check className="w-4 h-4 stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Nume *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Vârstă *
                  </label>
                  <input
                    type="number"
                    min={14}
                    max={90}
                    value={ageInput}
                    onChange={(e) => setAgeInput(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Despre mine *
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Disponibilitate
                  </label>
                  <input
                    type="text"
                    value={availability}
                    onChange={(e) => setAvailability(e.target.value)}
                    placeholder="Ex: După 18:30 & Weekend"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Stil pe teren
                  </label>
                  <input
                    type="text"
                    value={vibeTag}
                    onChange={(e) => setVibeTag(e.target.value)}
                    placeholder="Ex: Fair-play & spirit de echipă"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1 flex items-center gap-1.5">
                  <Wallet className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Revolut @revtag (opțional)</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-zinc-400">
                    revolut.me/
                  </span>
                  <input
                    type="text"
                    value={revolutTag}
                    onChange={(e) => setRevolutTag(e.target.value)}
                    placeholder="username"
                    className="w-full min-h-[42px] pl-24 pr-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-2">
                  Sporturi preferate &amp; nivel *
                </label>
                <div className="space-y-2">
                  {SPORT_CATEGORIES.map((sportCat) => {
                    const chosen = preferredSports.find(
                      (s) => s.sport === sportCat
                    );
                    const Icon = SPORT_CONFIG[sportCat].icon;
                    return (
                      <div
                        key={sportCat}
                        className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors ${
                          chosen
                            ? 'bg-emerald-500/5 border-emerald-500/30'
                            : 'bg-zinc-50 dark:bg-zinc-800/40 border-zinc-200 dark:border-zinc-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSportPreference(sportCat)}
                          className="min-h-[34px] flex items-center gap-2.5 text-left"
                        >
                          <span
                            className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                              chosen
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-white dark:bg-zinc-900 border-zinc-300 dark:border-zinc-700'
                            }`}
                          >
                            {chosen && (
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            )}
                          </span>
                          <Icon
                            className={`w-4 h-4 ${SPORT_CONFIG[sportCat].iconColor}`}
                          />
                          <span className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                            {sportCat}
                          </span>
                        </button>

                        {chosen && (
                          <div className="flex flex-wrap items-center gap-1">
                            {SKILL_LEVELS.map((lvl) => (
                              <button
                                key={lvl}
                                type="button"
                                onClick={() => changeSportSkill(sportCat, lvl)}
                                className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                                  chosen.level === lvl
                                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                                    : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400 border border-zinc-200 dark:border-zinc-700'
                                }`}
                              >
                                {lvl}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsEditing(false);
                    setFormError('');
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-400 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Anulează</span>
                </button>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Salvează</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-5">
              {/* Quick Stats Row */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 text-center">
                  <span className="block text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100">
                    {totalMatchesPlayed}
                  </span>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Meciuri jucate
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 text-center">
                  <span className="block text-lg sm:text-xl font-bold text-emerald-600 dark:text-emerald-400">
                    {myActiveMatches.length}
                  </span>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Meciuri active
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 text-center flex flex-col justify-center">
                  <span className="block text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    {currentUser.favoriteSport}
                  </span>
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Sport preferat
                  </span>
                </div>
              </div>

              {/* Bio */}
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-1.5">
                  Despre mine
                </h2>
                <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                  {currentUser.bio}
                </p>
              </div>

              {/* Sporturi preferate */}
              <div>
                <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5" />
                  <span>Sporturi &amp; nivel</span>
                </h2>
                <div className="flex flex-wrap gap-2">
                  {currentUser.preferredSports.map((item) => {
                    const meta = SPORT_CONFIG[item.sport];
                    const Icon = meta.icon;
                    const lvlStyle = SKILL_STYLE[item.level];
                    return (
                      <div
                        key={`${item.sport}-${item.customLabel || ''}`}
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800"
                      >
                        <Icon className={`w-3.5 h-3.5 ${meta.iconColor}`} />
                        <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                          {item.customLabel || item.sport}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${lvlStyle.dot}`}
                          />
                          {item.level}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Disponibilitate & Revolut */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 flex items-start gap-2.5">
                  <Clock className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                  <div>
                    <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                      Disponibilitate
                    </h2>
                    <p className="text-xs sm:text-sm font-medium text-zinc-800 dark:text-zinc-200 mt-0.5">
                      {currentUser.availability}
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200/70 dark:border-zinc-800 flex items-start justify-between gap-2.5">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Wallet className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <h2 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                        Revolut Split
                      </h2>
                      {currentUser.revolutTag ? (
                        <p className="text-xs sm:text-sm font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5 truncate">
                          @{normalizeRevolutTag(currentUser.revolutTag)}
                        </p>
                      ) : (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                          Nesetat
                        </p>
                      )}
                    </div>
                  </div>
                  {buildRevolutPayUrl(currentUser.revolutTag) && (
                    <a
                      href={buildRevolutPayUrl(currentUser.revolutTag)!}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 shrink-0"
                    >
                      <span>Link</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Meciurile mele Section */}
      <section className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200/85 dark:border-zinc-800 shadow-sport p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <h2 className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
            <CalendarCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>
              Meciurile mele (
              {myMatchesFilter === 'past'
                ? `${myPastMatches.length} trecute`
                : `${myActiveMatches.length} active`}
              )
            </span>
          </h2>

          <div className="inline-flex flex-wrap items-center bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl self-start sm:self-auto gap-0.5">
            {[
              { id: 'upcoming', label: 'Viitoare' },
              { id: 'hosted', label: 'Organizate' },
              { id: 'joined', label: 'Înscris' },
              {
                id: 'past',
                label:
                  myPastMatches.length > 0
                    ? `Trecute (${myPastMatches.length})`
                    : 'Trecute',
              },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() =>
                  setMyMatchesFilter(
                    tab.id as 'upcoming' | 'hosted' | 'joined' | 'past'
                  )
                }
                className={`min-h-[30px] px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  myMatchesFilter === tab.id
                    ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {filteredMyMatches.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-200 dark:border-zinc-800 p-7 text-center">
            <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
              {myMatchesFilter === 'past'
                ? 'Niciun meci încheiat încă'
                : 'Niciun meci activ în această categorie'}
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 mb-4">
              {myMatchesFilter === 'past'
                ? 'Meciurile la care participi vor apărea automat aici după încheiere.'
                : 'Intră la un meci deschis sau organizează o ieșire.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('feed')}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold transition-colors"
              >
                Vezi meciuri
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Creează meci</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredMyMatches.map((match) => {
              const isHost = match.hostId === currentUserId;
              const expired = isMatchPast(match);
              const count = match.playerIds.length + match.guestFriendsCount;
              const perPlayer = calculateCostPerPlayer(
                match.totalCost,
                Math.max(1, count)
              );
              const Icon = SPORT_CONFIG[match.sport].icon;
              const matchVenue = venues.find((v) => v.id === match.venueId);

              return (
                <div
                  key={match.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openMatchDetails(match.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openMatchDetails(match.id);
                    }
                  }}
                  className="w-full p-3.5 rounded-xl border border-zinc-200/80 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 bg-zinc-50/70 dark:bg-zinc-800/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left transition-all group cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-center shrink-0 mt-0.5">
                      <Icon
                        className={`w-4 h-4 ${SPORT_CONFIG[match.sport].iconColor}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                            isHost
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-400'
                              : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                          }`}
                        >
                          {isHost ? 'Organizator' : 'Înscris'}
                        </span>
                        {expired && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-zinc-200/80 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                            Încheiat
                          </span>
                        )}
                        {match.finalScore && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                            Scor: {match.finalScore}
                          </span>
                        )}
                        <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                          {formatMatchDateTime(
                            match.dateISO,
                            match.time,
                            match.displayDayHint
                          )}
                        </span>
                      </div>
                      <p className="font-bold text-sm text-zinc-900 dark:text-zinc-100 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 truncate">
                        {match.title}
                      </p>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {match.venueName} · {count}/{match.totalSpots} jucători ·{' '}
                        {match.isFree
                          ? 'Gratis'
                          : `${formatRON(perPlayer)}/pers.`}
                      </p>
                    </div>
                  </div>

                  {expired ? (
                    <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          startReorganizeMatch(match.id);
                        }}
                        title="Reorganizează acest meci săptămâna viitoare"
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 hover:bg-emerald-500/10 border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 transition-colors"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reorganizează</span>
                      </button>
                      <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 group-hover:text-emerald-600 dark:group-hover:text-emerald-400">
                        Detalii →
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                      <a
                        href={buildGoogleCalendarUrl(match, matchVenue)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        title="Adaugă în Google Calendar"
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1"
                      >
                        <CalendarPlus className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        <span>GCal</span>
                      </a>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          downloadMatchIcsFile(match, matchVenue);
                          addToast(
                            'Fișier .ics descărcat!',
                            'Deschide-l pentru Apple Calendar / Outlook.',
                            'success'
                          );
                        }}
                        title="Descarcă .ics"
                        className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 inline-flex items-center gap-1"
                      >
                        <Download className="w-3 h-3 text-zinc-400" />
                        <span>.ics</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {!isSupabaseCloudActive && (
        <section className="rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
              Date locale demo
            </p>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Resetează datele locale din browser la starea inițială.
            </p>
          </div>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="self-start sm:self-auto min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Resetează demo</span>
            </button>
          ) : (
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  resetDemoData();
                  setConfirmReset(false);
                  setIsEditing(false);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
              >
                Confirmă
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 text-xs font-semibold"
              >
                Anulează
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
