import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  UserPlus,
  LogIn,
  Check,
  AlertCircle,
  Users,
  LogOut,
  Eye,
  EyeOff,
  Plus,
  User,
  ArrowRight,
  ArrowLeft,
  Camera,
  Trash2,
  KeyRound,
  MailCheck,
} from 'lucide-react';
import type { AvatarColor, SportCategory } from '../types';
import { useSportly } from '../context/SportlyContext';
import { processAvatarImageFile } from '../utils/avatarUpload';
import { AVATAR_PALETTE, SPORT_CATEGORIES } from '../utils/sportConfig';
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
    isPasswordRecoveryMode,
    openPasswordChangeModal,
    cancelPasswordRecoveryMode,
    requestPasswordResetEmail,
    updateAccountPassword,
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

  // Forgot Password State
  const [forgotMode, setForgotMode] = useState<boolean>(false);
  const [resetEmail, setResetEmail] = useState<string>('');
  const [resetEmailSent, setResetEmailSent] = useState<boolean>(false);
  const [resetError, setResetError] = useState<string>('');

  // Set New Password (Recovery / Change Password) State
  const [newPassword, setNewPassword] = useState<string>('');
  const [confirmNewPassword, setConfirmNewPassword] = useState<string>('');
  const [newPassError, setNewPassError] = useState<string>('');

  // Register State
  const [regName, setRegName] = useState<string>('');
  const [regEmail, setRegEmail] = useState<string>('');
  const [regPassword, setRegPassword] = useState<string>('');
  const [regAge, setRegAge] = useState<string>('24');
  const [regSport, setRegSport] = useState<SportCategory>('Fotbal Sintetic');
  const [regColor, setRegColor] = useState<AvatarColor>('emerald');
  const [regAvatarFile, setRegAvatarFile] = useState<File | undefined>(
    undefined
  );
  const [regAvatarPreview, setRegAvatarPreview] = useState<string | undefined>(
    undefined
  );
  const [regError, setRegError] = useState<string>('');
  const regFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleRegPhotoSelect = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const processed = await processAvatarImageFile(file);
      setRegAvatarFile(file);
      setRegAvatarPreview(processed.dataUrl);
      setRegError('');
    } catch (err) {
      setRegError(
        err instanceof Error
          ? err.message
          : 'Nu s-a putut încărca această imagine.'
      );
    }
  };

  useEffect(() => {
    if (authModalOpen) {
      setTab(authModalInitialTab);
      setLoginError('');
      setRegError('');
      setForgotMode(false);
      setResetEmailSent(false);
      setResetError('');
      setNewPassword('');
      setConfirmNewPassword('');
      setNewPassError('');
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
      favoriteSport: regSport,
      avatarColor: regColor,
      avatarFile: regAvatarFile,
    });
    setIsSubmitting(false);
    if (ok) {
      setRegAvatarFile(undefined);
      setRegAvatarPreview(undefined);
      closeAuthModal();
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    const targetEmail = resetEmail.trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      setResetError('Introdu o adresă de email validă.');
      return;
    }

    setIsSubmitting(true);
    const ok = await requestPasswordResetEmail(targetEmail);
    setIsSubmitting(false);
    if (ok) {
      setResetEmailSent(true);
    } else {
      setResetError(
        'Nu s-a putut trimite linkul. Verifică emailul sau încearcă peste câteva minute.'
      );
    }
  };

  const handleUpdatePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewPassError('');
    if (newPassword.length < 6) {
      setNewPassError('Parola nouă trebuie să conțină cel puțin 6 caractere.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setNewPassError('Parolele introduse nu coincid.');
      return;
    }

    setIsSubmitting(true);
    const ok = await updateAccountPassword(newPassword);
    setIsSubmitting(false);
    if (ok) {
      setNewPassword('');
      setConfirmNewPassword('');
      closeAuthModal();
    }
  };

  // Password Recovery / Change Password View
  if (isPasswordRecoveryMode) {
    return (
      <div
        className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
        onClick={closeAuthModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-recovery-title"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-md bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
        >
          <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800 flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="auth-recovery-title"
                  className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 leading-tight"
                >
                  Setează o parolă nouă
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">
                  {currentUser.email || 'Alege parola nouă pentru contul tău'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Închide fereastra"
              className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form
            onSubmit={handleUpdatePasswordSubmit}
            noValidate
            className="p-5 sm:p-6 space-y-3.5"
          >
            {newPassError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{newPassError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Parolă nouă (minim 6 caractere) *
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Introdu parola nouă..."
                  className="w-full min-h-[44px] pl-3.5 pr-10 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Ascunde parola' : 'Arată parola'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  {showPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                Confirmă parola nouă *
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder="Repetă parola nouă..."
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={cancelPasswordRecoveryMode}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs sm:text-sm font-semibold transition-colors"
              >
                Înapoi
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all"
              >
                <Check className="w-4 h-4" />
                <span>
                  {isSubmitting ? 'Se salvează...' : 'Salvează parola'}
                </span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Authenticated Account Summary View (when logged into Supabase Cloud)
  if (isSupabaseCloudActive && isCloudAuthenticated) {
    return (
      <div
        className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
        onClick={closeAuthModal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-account-title"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full sm:max-w-md bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
        >
          <div className="px-5 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3.5 min-w-0">
              <Avatar
                name={currentUser.name}
                color={currentUser.avatarColor}
                avatarUrl={currentUser.avatarUrl}
                size="lg"
                className="shrink-0"
              />
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                  <span>Cont activ</span>
                </span>
                <h2
                  id="auth-account-title"
                  className="text-base font-bold text-zinc-900 dark:text-zinc-100 truncate"
                >
                  {currentUser.name}
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                  {currentUser.email || currentUser.favoriteSport}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Închide fereastra"
              className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-2.5">
            <button
              type="button"
              onClick={() => {
                closeAuthModal();
                setActiveTab('create');
              }}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Creează un meci nou</span>
            </button>

            <button
              type="button"
              onClick={() => {
                closeAuthModal();
                setActiveTab('profile');
              }}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <User className="w-4 h-4" />
              <span>Profilul meu</span>
            </button>

            <button
              type="button"
              onClick={openPasswordChangeModal}
              className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <KeyRound className="w-4 h-4 text-zinc-400" />
              <span>Schimbă parola</span>
            </button>

            <div className="pt-2.5 border-t border-zinc-100 dark:border-zinc-800">
              <button
                type="button"
                onClick={async () => {
                  await signOutCloudSession();
                  closeAuthModal();
                }}
                className="w-full min-h-[40px] px-4 py-2 rounded-xl hover:bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                <span>Deconectează-te</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm p-0 sm:p-4"
      onClick={closeAuthModal}
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[94dvh] bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col overflow-hidden"
      >
        {/* Clean Minimalist Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src="/icons/icon-192.png"
                alt="SportlyTM"
                className="w-9 h-9 rounded-xl shrink-0"
              />
              <div>
                <h2
                  id="auth-modal-title"
                  className="text-base sm:text-lg font-bold text-zinc-900 dark:text-zinc-100 leading-tight"
                >
                  Bun venit pe SportlyTM
                </h2>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Meciuri și terenuri sportive în Timișoara
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Închide fereastra"
              className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Segmented 2-Tab Switcher */}
          <div className="grid grid-cols-2 gap-1 bg-zinc-100 dark:bg-zinc-800 p-1 rounded-xl mt-4">
            <button
              type="button"
              onClick={() => {
                setRegError('');
                setForgotMode(false);
                setTab('register');
              }}
              className={`min-h-[36px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                tab === 'register'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Creează cont</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginError('');
                setForgotMode(false);
                setTab('login');
              }}
              className={`min-h-[36px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all ${
                tab === 'login'
                  ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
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
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{regError}</span>
                </div>
              )}

              {/* Live Avatar Preview */}
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="relative shrink-0">
                    <Avatar
                      name={regName.trim() || 'TM'}
                      color={regColor}
                      avatarUrl={regAvatarPreview}
                      size="md"
                    />
                    <button
                      type="button"
                      onClick={() => regFileInputRef.current?.click()}
                      title="Adaugă poză de profil (opțional)"
                      aria-label="Adaugă poză de profil"
                      className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border border-white dark:border-zinc-900 flex items-center justify-center shadow-sm"
                    >
                      <Camera className="w-2.5 h-2.5" />
                    </button>
                    <input
                      ref={regFileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/*"
                      onChange={(e) => void handleRegPhotoSelect(e)}
                      className="hidden"
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                      {regName.trim() || 'Profilul tău'}
                    </p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <button
                        type="button"
                        onClick={() => regFileInputRef.current?.click()}
                        className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        {regAvatarPreview ? 'Schimbă poza' : '+ Adaugă poză'}
                      </button>
                      {regAvatarPreview && (
                        <button
                          type="button"
                          onClick={() => {
                            setRegAvatarFile(undefined);
                            setRegAvatarPreview(undefined);
                          }}
                          className="text-[11px] font-medium text-rose-500 inline-flex items-center gap-0.5 hover:underline"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Șterge</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {!regAvatarPreview && (
                  <div className="flex items-center gap-1 shrink-0">
                    {(Object.keys(AVATAR_PALETTE) as AvatarColor[])
                      .slice(0, 5)
                      .map((col) => {
                        const pal = AVATAR_PALETTE[col];
                        const selected = regColor === col;
                        return (
                          <button
                            key={col}
                            type="button"
                            onClick={() => setRegColor(col)}
                            aria-label={`Culoare avatar ${pal.label}`}
                            className={`w-5 h-5 rounded-full ${pal.bg} flex items-center justify-center text-white transition-transform ${
                              selected
                                ? 'ring-2 ring-offset-1 ring-zinc-900 dark:ring-zinc-100 dark:ring-offset-zinc-900 scale-110'
                                : 'opacity-70 hover:opacity-100'
                            }`}
                          />
                        );
                      })}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Nume *
                  </label>
                  <input
                    type="text"
                    autoComplete="name"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Ex: Andrei Popa"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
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
                    value={regAge}
                    onChange={(e) => setRegAge(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="andrei@email.com"
                    className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Parolă (min. 6 car.) *
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Parolă..."
                      className="w-full min-h-[42px] pl-3.5 pr-9 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={
                        showPassword ? 'Ascunde parola' : 'Arată parola'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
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

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Sport preferat
                </label>
                <select
                  value={regSport}
                  onChange={(e) =>
                    setRegSport(e.target.value as SportCategory)
                  }
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 text-xs font-medium text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                >
                  {SPORT_CATEGORIES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all"
              >
                <span>
                  {isSubmitting ? 'Se creează contul...' : 'Creează contul'}
                </span>
              </button>
            </form>
          ) : forgotMode ? (
            resetEmailSent ? (
              <div className="space-y-4 py-1">
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-center space-y-2">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                    <MailCheck className="w-5 h-5" />
                  </div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    Verifică emailul!
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    Am trimis un link de resetare către{' '}
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {resetEmail.trim()}
                    </span>
                    . Deschide mesajul (verifică și folderul Spam) și apasă pe
                    link pentru a-ți seta parola nouă.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setResetEmailSent(false);
                  }}
                  className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200/70 dark:hover:bg-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Înapoi la autentificare</span>
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleForgotSubmit}
                noValidate
                className="space-y-3.5"
              >
                <div>
                  <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    Ai uitat parola?
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    Introdu emailul contului tău și îți trimitem imediat un link
                    pentru setarea unei parole noi.
                  </p>
                </div>

                {resetError && (
                  <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{resetError}</span>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                    Emailul contului *
                  </label>
                  <input
                    type="email"
                    autoComplete="email"
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="nume@email.com"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all"
                >
                  <span>
                    {isSubmitting
                      ? 'Se trimite linkul...'
                      : 'Trimite link de resetare'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setForgotMode(false);
                    setResetError('');
                  }}
                  className="w-full min-h-[38px] text-xs font-semibold text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 inline-flex items-center justify-center gap-1 transition-colors"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Înapoi la autentificare</span>
                </button>
              </form>
            )
          ) : (
            <form
              onSubmit={handleLoginSubmit}
              noValidate
              className="space-y-3.5"
            >
              {loginError && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-xs font-medium text-rose-600 dark:text-rose-400 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{loginError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1">
                  Email *
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="nume@email.com"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
              </div>

              {isSupabaseCloudActive && (
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                      Parolă *
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(loginEmail);
                        setResetError('');
                        setResetEmailSent(false);
                        setForgotMode(true);
                      }}
                      className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                    >
                      Ai uitat parola?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Introdu parola..."
                      className="w-full min-h-[44px] pl-3.5 pr-10 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-800/50 focus:bg-white dark:focus:bg-zinc-900 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={
                        showPassword ? 'Ascunde parola' : 'Arată parola'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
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
                className="w-full min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all"
              >
                <span>
                  {isSubmitting ? 'Se conectează...' : 'Intră în cont'}
                </span>
              </button>

              {!isSupabaseCloudActive && (
                <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5 mb-2">
                    <Users className="w-3.5 h-3.5" />
                    <span>Mod local – Alege un jucător</span>
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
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
                          className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-all ${
                            active
                              ? 'bg-emerald-500/10 border-emerald-500/40'
                              : 'bg-zinc-50 dark:bg-zinc-800/50 border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Avatar
                              name={u.name}
                              color={u.avatarColor}
                              avatarUrl={u.avatarUrl}
                              size="sm"
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                {u.name}
                              </p>
                              <p className="text-[11px] text-zinc-500 truncate">
                                {u.favoriteSport}
                              </p>
                            </div>
                          </div>
                          {active && (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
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
        <div className="px-5 py-3 bg-zinc-50 dark:bg-zinc-950/60 border-t border-zinc-100 dark:border-zinc-800 text-center">
          <button
            type="button"
            onClick={closeAuthModal}
            className="text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 inline-flex items-center justify-center gap-1 transition-colors"
          >
            <span>Explorează meciurile fără cont</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
