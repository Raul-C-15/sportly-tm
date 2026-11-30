import React, { useEffect, useState } from 'react';
import {
  X,
  UserPlus,
  LogIn,
  Cloud,
  Check,
  Sparkles,
  Mail,
  AlertCircle,
  Users,
  Database,
  LogOut,
} from 'lucide-react';
import type { AvatarColor, SportCategory } from '../types';
import { useSportly } from '../context/SportlyContext';
import {
  AVATAR_PALETTE,
  SPORT_CATEGORIES,
  TIMISOARA_NEIGHBORHOODS,
} from '../utils/sportConfig';
import { Avatar } from './Avatar';

export const AuthModal: React.FC = () => {
  const {
    authModalOpen,
    closeAuthModal,
    currentUser,
    currentUserId,
    users,
    isSupabaseCloudActive,
    supabaseConfigSource,
    switchLocalUser,
    registerAccount,
    signInAccount,
    sendMagicLinkEmail,
    signInWithGoogleOAuth,
    signOutCloudSession,
    connectRuntimeSupabase,
    disconnectRuntimeSupabase,
    seedSupabaseDemoMatches,
  } = useSportly();

  const [tab, setTab] = useState<'login' | 'register' | 'cloud'>('login');

  // Login State
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [loginError, setLoginError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Register State
  const [regName, setRegName] = useState<string>('');
  const [regEmail, setRegEmail] = useState<string>('');
  const [regPassword, setRegPassword] = useState<string>('');
  const [regAge, setRegAge] = useState<string>('26');
  const [regNeighborhood, setRegNeighborhood] = useState<string>(
    TIMISOARA_NEIGHBORHOODS[0]
  );
  const [regSport, setRegSport] = useState<SportCategory>('Fotbal Sintetic');
  const [regColor, setRegColor] = useState<AvatarColor>('emerald');
  const [regError, setRegError] = useState<string>('');

  // Supabase Runtime Cloud Config State
  const [sbUrl, setSbUrl] = useState<string>('');
  const [sbAnonKey, setSbAnonKey] = useState<string>('');
  const [cloudError, setCloudError] = useState<string>('');

  useEffect(() => {
    if (!authModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKey);
    };
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  const allProfiles = Object.values(users);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!loginEmail.trim()) {
      setLoginError('Introdu adresa de email sau numele contului.');
      return;
    }
    if (isSupabaseCloudActive && !loginPassword.trim()) {
      setLoginError(
        'Introdu parola contului (sau apasă pe butonul „Trimite Magic Link”).'
      );
      return;
    }

    setIsSubmitting(true);
    const ok = await signInAccount(loginEmail, loginPassword);
    setIsSubmitting(false);
    if (ok) {
      closeAuthModal();
    } else {
      setLoginError(
        'Emailul sau parola nu corespund. Dacă tocmai ai creat contul, verifică parola aleasă.'
      );
    }
  };

  const handleMagicLink = async () => {
    setLoginError('');
    if (!loginEmail.trim() || !loginEmail.includes('@')) {
      setLoginError('Introdu o adresă de email validă pentru Magic Link.');
      return;
    }
    setIsSubmitting(true);
    await sendMagicLinkEmail(loginEmail);
    setIsSubmitting(false);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    if (regName.trim().length < 2) {
      setRegError('Numele trebuie să conțină cel puțin 2 caractere.');
      return;
    }
    if (!regEmail.trim() || !regEmail.includes('@')) {
      setRegError('Introdu o adresă de email validă.');
      return;
    }
    if (isSupabaseCloudActive && regPassword.length < 6) {
      setRegError(
        'Pentru conturile Supabase Cloud, parola trebuie să aibă minim 6 caractere.'
      );
      return;
    }
    const parsedAge = Number(regAge);
    if (!Number.isInteger(parsedAge) || parsedAge < 14 || parsedAge > 90) {
      setRegError('Vârsta trebuie să fie între 14 și 90 ani.');
      return;
    }

    setIsSubmitting(true);
    const ok = await registerAccount({
      name: regName,
      email: regEmail,
      password: regPassword || undefined,
      age: parsedAge,
      neighborhood: regNeighborhood,
      favoriteSport: regSport,
      avatarColor: regColor,
    });
    setIsSubmitting(false);
    if (ok) {
      closeAuthModal();
    }
  };

  const handleConnectCloud = async (e: React.FormEvent) => {
    e.preventDefault();
    setCloudError('');
    if (!sbUrl.trim().startsWith('https://') || !sbUrl.includes('supabase.co')) {
      setCloudError(
        'Introdu un Project URL Supabase valid (ex: https://xyz.supabase.co).'
      );
      return;
    }
    if (sbAnonKey.trim().length < 25) {
      setCloudError('Introdu cheia publică anon / publishable din Supabase.');
      return;
    }
    await connectRuntimeSupabase(sbUrl, sbAnonKey);
    setSbUrl('');
    setSbAnonKey('');
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
      onClick={closeAuthModal}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 bg-gradient-to-br from-[#064E3B] via-emerald-800 to-[#10B981] text-white">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-white/15 border border-white/25 text-lime-200 mb-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    isSupabaseCloudActive ? 'bg-[#84CC16]' : 'bg-sky-300'
                  }`}
                />
                <span>
                  {isSupabaseCloudActive
                    ? 'Supabase Cloud Real-Time Activ'
                    : 'Multi-User Activ (Sincronizare Live între Tab-uri)'}
                </span>
              </div>
              <h2 id="auth-modal-title" className="text-xl font-extrabold">
                Cont Jucător &amp; Multi-User
              </h2>
              <p className="text-xs text-emerald-100 mt-0.5">
                Conectat acum ca <strong>{currentUser.name}</strong> (
                {currentUser.neighborhood})
              </p>
            </div>

            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Închide fereastra de cont"
              className="min-h-[42px] min-w-[42px] rounded-2xl bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* 3-Tab Switcher */}
          <div className="grid grid-cols-3 gap-1.5 bg-black/20 p-1 rounded-2xl mt-4">
            <button
              type="button"
              onClick={() => setTab('login')}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
                tab === 'login'
                  ? 'bg-white text-[#064E3B] shadow-sm'
                  : 'text-emerald-100 hover:text-white'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Intră / Schimbă</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('register')}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
                tab === 'register'
                  ? 'bg-white text-[#064E3B] shadow-sm'
                  : 'text-emerald-100 hover:text-white'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Cont Nou</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('cloud')}
              className={`min-h-[38px] rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
                tab === 'cloud'
                  ? 'bg-[#84CC16] text-[#064E3B] shadow-sm'
                  : 'text-emerald-100 hover:text-white'
              }`}
            >
              <Cloud className="w-3.5 h-3.5" />
              <span>Supabase</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {tab === 'login' && (
            <>
              {/* Email / Magic Link / Google Auth Form */}
              <form onSubmit={handleLoginSubmit} noValidate className="space-y-3">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  Autentificare cu Email
                </h3>

                {loginError && (
                  <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{loginError}</span>
                  </div>
                )}

                <div>
                  <input
                    type="email"
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="Email (sau nume cont local)..."
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                {isSupabaseCloudActive && (
                  <div>
                    <input
                      type="password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Parolă cont..."
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Autentificare</span>
                  </button>

                  {isSupabaseCloudActive && (
                    <>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleMagicLink()}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#ECFDF5] hover:bg-emerald-100 text-[#064E3B] border border-emerald-200 text-xs font-extrabold inline-flex items-center gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Magic Link</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void signInWithGoogleOAuth()}
                        className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 text-xs font-extrabold"
                      >
                        Google
                      </button>
                    </>
                  )}
                </div>
              </form>

              {/* Multi-Tab Instant Player Switcher */}
              <div className="pt-4 border-t border-slate-200">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Testează Multi-User instant (pe acest tab)</span>
                  </h3>
                </div>
                <p className="text-xs text-slate-500 mb-3 leading-relaxed">
                  Deschide aplicația în <strong>2 tab-uri</strong> și alege doi
                  jucători diferiți — când unul ocupă un loc sau scrie în chat,
                  celălalt primește actualizarea și notificarea în timp real!
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-1">
                  {allProfiles.map((u) => {
                    const active = u.id === currentUserId;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => {
                          switchLocalUser(u.id);
                          closeAuthModal();
                        }}
                        className={`p-2.5 rounded-2xl border flex items-center justify-between gap-2 text-left transition-all ${
                          active
                            ? 'bg-[#ECFDF5] border-emerald-400 ring-1 ring-emerald-300'
                            : 'bg-slate-50/70 hover:bg-white border-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Avatar
                            name={u.name}
                            color={u.avatarColor}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#064E3B] truncate">
                              {u.name}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {u.neighborhood}
                            </p>
                          </div>
                        </div>
                        {active && (
                          <Check className="w-4 h-4 text-emerald-600 shrink-0 stroke-[3]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {tab === 'register' && (
            <form onSubmit={handleRegisterSubmit} noValidate className="space-y-3.5">
              {regError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{regError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nume complet *
                  </label>
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Ex: Andrei Popa"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Vârstă *
                  </label>
                  <input
                    type="number"
                    min={14}
                    max={90}
                    value={regAge}
                    onChange={(e) => setRegAge(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="andrei@exemplu.ro"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Parolă {isSupabaseCloudActive ? '*' : '(opțional local)'}
                  </label>
                  <input
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minim 6 caractere"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cartier în Timișoara
                  </label>
                  <select
                    value={regNeighborhood}
                    onChange={(e) => setRegNeighborhood(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {TIMISOARA_NEIGHBORHOODS.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Sport principal
                  </label>
                  <select
                    value={regSport}
                    onChange={(e) => setRegSport(e.target.value as SportCategory)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {SPORT_CATEGORIES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Culoare avatar
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {(Object.keys(AVATAR_PALETTE) as AvatarColor[]).map((col) => {
                    const pal = AVATAR_PALETTE[col];
                    const selected = regColor === col;
                    return (
                      <button
                        key={col}
                        type="button"
                        onClick={() => setRegColor(col)}
                        className={`w-8 h-8 rounded-full ${pal.bg} flex items-center justify-center text-white transition-transform ${
                          selected
                            ? 'ring-2 ring-offset-2 ring-[#064E3B] scale-110'
                            : 'opacity-80 hover:opacity-100'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <Sparkles className="w-4 h-4" />
                <span>Creează contul și intră pe teren</span>
              </button>
            </form>
          )}

          {tab === 'cloud' && (
            <div className="space-y-4">
              <div
                className={`p-4 rounded-2xl border ${
                  isSupabaseCloudActive
                    ? 'bg-[#ECFDF5] border-emerald-300'
                    : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-extrabold text-[#064E3B] flex items-center gap-2">
                    <Database className="w-4 h-4 text-emerald-600" />
                    <span>
                      {isSupabaseCloudActive
                        ? `Conectat la Supabase Cloud (${supabaseConfigSource})`
                        : 'Mod Local Multi-Tab (fără chei externe)'}
                    </span>
                  </p>
                </div>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                  {isSupabaseCloudActive
                    ? 'Toate meciurile, înscrierile, mesajele din chat și terenurile noi se sincronizează în timp real prin PostgreSQL & Supabase Realtime.'
                    : 'Pentru a sincroniza aplicația între telefoane și laptopuri diferite pe internet: rulează fișierul supabase/schema.sql în proiectul tău Supabase, apoi adaugă URL-ul și Anon Key mai jos (sau în .env.local).'}
                </p>

                {isSupabaseCloudActive && (
                  <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-emerald-200/80">
                    <button
                      type="button"
                      onClick={() => void seedSupabaseDemoMatches()}
                      className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#064E3B] hover:bg-emerald-900 text-white text-xs font-extrabold"
                    >
                      Populează Supabase cu meciurile demo
                    </button>
                    {supabaseConfigSource === 'runtime' && (
                      <button
                        type="button"
                        onClick={disconnectRuntimeSupabase}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-rose-700 text-xs font-bold inline-flex items-center gap-1"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Deconectează Cloud</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void signOutCloudSession()}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-bold"
                    >
                      Sign Out sesiune
                    </button>
                  </div>
                )}
              </div>

              {!isSupabaseCloudActive && (
                <form onSubmit={handleConnectCloud} noValidate className="space-y-3">
                  {cloudError && (
                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{cloudError}</span>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Supabase Project URL
                    </label>
                    <input
                      type="url"
                      value={sbUrl}
                      onChange={(e) => setSbUrl(e.target.value)}
                      placeholder="https://xyzcompany.supabase.co"
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs sm:text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Supabase Anon / Publishable Key
                    </label>
                    <input
                      type="password"
                      value={sbAnonKey}
                      onChange={(e) => setSbAnonKey(e.target.value)}
                      placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                      className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-xs sm:text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#064E3B] hover:bg-emerald-900 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
                  >
                    <Cloud className="w-4 h-4 text-[#84CC16]" />
                    <span>Conectează Supabase Real-Time</span>
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
