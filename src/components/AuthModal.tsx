import React, { useEffect, useState } from 'react';
import {
  X,
  UserPlus,
  LogIn,
  Check,
  Sparkles,
  AlertCircle,
  Users,
  LogOut,
  Flame,
  Eye,
  EyeOff,
  MapPin,
  Plus,
  User,
  ArrowRight,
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
    authModalInitialTab,
    closeAuthModal,
    currentUser,
    currentUserId,
    users,
    isSupabaseCloudActive,
    isCloudAuthenticated,
    switchLocalUser,
    registerAccount,
    signInAccount,
    signOutCloudSession,
    setActiveTab,
  } = useSportly();

  const [tab, setTab] = useState<'register' | 'login'>('register');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  // Login State
  const [loginEmail, setLoginEmail] = useState<string>('');
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [loginError, setLoginError] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Register State
  const [regName, setRegName] = useState<string>('');
  const [regEmail, setRegEmail] = useState<string>('');
  const [regPassword, setRegPassword] = useState<string>('');
  const [regAge, setRegAge] = useState<string>('24');
  const [regNeighborhood, setRegNeighborhood] = useState<string>(
    TIMISOARA_NEIGHBORHOODS[0]
  );
  const [regSport, setRegSport] = useState<SportCategory>('Fotbal Sintetic');
  const [regColor, setRegColor] = useState<AvatarColor>('emerald');
  const [regError, setRegError] = useState<string>('');

  useEffect(() => {
    if (authModalOpen) {
      setTab(authModalInitialTab);
      setLoginError('');
      setRegError('');
    }
  }, [authModalOpen, authModalInitialTab]);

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
      setLoginError('Introdu adresa ta de email.');
      return;
    }
    if (isSupabaseCloudActive && !loginPassword.trim()) {
      setLoginError('Introdu parola contului tău.');
      return;
    }

    setIsSubmitting(true);
    const ok = await signInAccount(loginEmail, loginPassword);
    setIsSubmitting(false);
    if (ok) {
      closeAuthModal();
    } else {
      setLoginError(
        'Emailul sau parola nu corespund. Verifică datele sau creează un cont nou.'
      );
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError('');
    if (regName.trim().length < 2) {
      setRegError('Introdu numele sau prenumele tău (minim 2 caractere).');
      return;
    }
    if (!regEmail.trim() || !regEmail.includes('@')) {
      setRegError('Introdu o adresă de email validă.');
      return;
    }
    if (isSupabaseCloudActive && regPassword.length < 6) {
      setRegError('Alege o parolă de minim 6 caractere.');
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

  // Authenticated Account Summary View (when logged into Supabase Cloud)
  if (isSupabaseCloudActive && isCloudAuthenticated) {
    return (
      <div
        className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
        onClick={closeAuthModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-account-title"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
        >
          <div className="px-6 pt-6 pb-5 bg-gradient-to-br from-[#064E3B] via-emerald-800 to-[#10B981] text-white">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <Avatar
                  name={currentUser.name}
                  color={currentUser.avatarColor}
                  size="lg"
                  className="ring-3 ring-white/90 shadow-md shrink-0"
                />
                <div className="min-w-0">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-white/15 border border-white/25 text-lime-200 mb-1">
                    <span className="w-2 h-2 rounded-full bg-[#84CC16]" />
                    <span>Cont activ SportlyTM</span>
                  </span>
                  <h2
                    id="auth-account-title"
                    className="text-lg font-extrabold truncate"
                  >
                    {currentUser.name}
                  </h2>
                  <p className="text-xs text-emerald-100 truncate">
                    {currentUser.email || `${currentUser.neighborhood}, Timișoara`}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={closeAuthModal}
                aria-label="Închide fereastra"
                className="min-h-[40px] min-w-[40px] rounded-2xl bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center transition-colors shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="p-6 space-y-3">
            <button
              type="button"
              onClick={() => {
                closeAuthModal();
                setActiveTab('create');
              }}
              className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#10B981] hover:bg-emerald-600 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4 stroke-[2.75]" />
              <span>Creează un Meci Nou</span>
            </button>

            <button
              type="button"
              onClick={() => {
                closeAuthModal();
                setActiveTab('profile');
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#ECFDF5] hover:bg-emerald-100 text-[#064E3B] border border-emerald-200 text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <User className="w-4 h-4 text-emerald-700" />
              <span>Vezi &amp; Editează Profilul Meu</span>
            </button>

            <div className="pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={async () => {
                  await signOutCloudSession();
                  closeAuthModal();
                }}
                className="w-full min-h-[44px] px-4 py-2 rounded-2xl bg-white hover:bg-rose-50 text-rose-700 border border-rose-200 text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Deconectează-te din cont</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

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
        className="w-full sm:max-w-lg max-h-[94dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Welcome Sporty Hero Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 bg-gradient-to-br from-[#064E3B] via-emerald-800 to-[#10B981] text-white">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-white/15 border border-white/25 text-lime-200 mb-2">
                <Flame className="w-3.5 h-3.5 text-[#84CC16] fill-[#84CC16]" />
                <span>Comunitatea sportivă din Timișoara</span>
              </div>
              <h2
                id="auth-modal-title"
                className="text-xl sm:text-2xl font-extrabold leading-tight"
              >
                Bun venit pe SportlyTM!
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100 mt-1 leading-snug">
                Fă-ți cont rapid ca să creezi meciuri, să ocupi locuri pe teren
                și să vorbești în chat cu jucătorii din Timișoara.
              </p>
            </div>

            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Închide fereastra de bun venit"
              className="min-h-[40px] min-w-[40px] rounded-2xl bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Clean 2-Tab Switcher: Creează cont nou (First!) & Am deja cont */}
          <div className="grid grid-cols-2 gap-1.5 bg-black/20 p-1 rounded-2xl mt-4">
            <button
              type="button"
              onClick={() => {
                setRegError('');
                setTab('register');
              }}
              className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
                tab === 'register'
                  ? 'bg-white text-[#064E3B] shadow-sm'
                  : 'text-emerald-100 hover:text-white'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>Creează cont nou</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginError('');
                setTab('login');
              }}
              className={`min-h-[40px] rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 transition-all ${
                tab === 'login'
                  ? 'bg-white text-[#064E3B] shadow-sm'
                  : 'text-emerald-100 hover:text-white'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>Am deja cont</span>
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          {tab === 'register' ? (
            <form
              onSubmit={handleRegisterSubmit}
              noValidate
              className="space-y-3.5"
            >
              {regError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{regError}</span>
                </div>
              )}

              {/* Live Avatar Preview + Name & Age */}
              <div className="flex items-center gap-3 p-3 rounded-2xl bg-[#ECFDF5]/60 border border-emerald-200/80">
                <Avatar
                  name={regName.trim() || 'Sportly TM'}
                  color={regColor}
                  size="lg"
                  className="ring-2 ring-white shadow-sm shrink-0"
                />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#064E3B] truncate">
                    {regName.trim() || 'Profilul tău de jucător'}
                  </p>
                  <p className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1 mt-0.5 truncate">
                    <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>
                      {regNeighborhood} • {regSport}
                    </span>
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Numele tău *
                  </label>
                  <input
                    type="text"
                    autoComplete="name"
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
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="andrei@email.com"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Parolă (minim 6 caractere) *
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Alege o parolă..."
                      className="w-full min-h-[44px] pl-3.5 pr-10 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={
                        showPassword ? 'Ascunde parola' : 'Arată parola'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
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
                    Sportul tău preferat
                  </label>
                  <select
                    value={regSport}
                    onChange={(e) =>
                      setRegSport(e.target.value as SportCategory)
                    }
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
                  Culoare insignă jucător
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
                        aria-label={`Culoare avatar ${pal.label}`}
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
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition-all"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {isSubmitting
                    ? 'Se creează contul...'
                    : 'Creează contul & Intră pe teren'}
                </span>
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => setTab('login')}
                  className="text-xs font-bold text-emerald-700 hover:text-[#064E3B] hover:underline"
                >
                  Ai deja cont? Intră în cont aici →
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={handleLoginSubmit}
              noValidate
              className="space-y-3.5"
            >
              {loginError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Adresa de email *
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="nume@email.com"
                  className="w-full min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {isSupabaseCloudActive && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Parola contului *
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Introdu parola..."
                      className="w-full min-h-[46px] pl-3.5 pr-10 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={
                        showPassword ? 'Ascunde parola' : 'Arată parola'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#10B981] hover:bg-emerald-600 disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-md transition-all"
              >
                <LogIn className="w-4 h-4" />
                <span>
                  {isSubmitting ? 'Se conectează...' : 'Intră în cont'}
                </span>
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => setTab('register')}
                  className="text-xs font-bold text-emerald-700 hover:text-[#064E3B] hover:underline"
                >
                  Ești nou pe SportlyTM? Creează cont în 20 secunde →
                </button>
              </div>

              {/* Offline local dev multi-user switcher ONLY when Supabase Cloud is NOT configured */}
              {!isSupabaseCloudActive && (
                <div className="pt-4 border-t border-slate-200">
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5 mb-2.5">
                    <Users className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Mod local offline – Alege un jucător</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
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
              )}
            </form>
          )}
        </div>

        {/* Soft Browse Footer Option */}
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-t border-slate-200/90 text-center">
          <button
            type="button"
            onClick={closeAuthModal}
            className="text-xs font-bold text-slate-500 hover:text-[#064E3B] inline-flex items-center justify-center gap-1 transition-colors"
          >
            <span>Vreau doar să arunc o privire pe hartă &amp; meciuri</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
