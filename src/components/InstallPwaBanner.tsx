import React, { useEffect, useState } from 'react';
import {
  Smartphone,
  Share,
  PlusSquare,
  X,
  Download,
  Compass,
  CheckCircle2,
  MonitorSmartphone,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const DISMISS_STORAGE_KEY = 'sportlytm_pwa_banner_dismissed_v2';

export function isRunningStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

// Capture beforeinstallprompt as early as module evaluation so we never miss it if it fires before React mounts
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
  });
}

export const InstallPwaBanner: React.FC = () => {
  const { addToast } = useSportly();

  const [isStandalone, setIsStandalone] = useState<boolean>(() =>
    isRunningStandalonePwa()
  );
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(() => globalDeferredPrompt);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [guideModalOpen, setGuideModalOpen] = useState<boolean>(false);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIos =
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) &&
      typeof navigator !== 'undefined' &&
      navigator.maxTouchPoints > 1);
  const isAndroid = /android/i.test(ua);
  const isMacSafari =
    !isIos &&
    /macintosh/i.test(ua) &&
    /safari/i.test(ua) &&
    !/chrome|crios|edg|opr/i.test(ua);
  const isInAppWebView = /WhatsApp|FBAN|FBAV|Instagram|Messenger/i.test(ua);

  useEffect(() => {
    const media = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => setIsStandalone(isRunningStandalonePwa());
    media.addEventListener?.('change', handleDisplayChange);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      const promptEvt = e as BeforeInstallPromptEvent;
      globalDeferredPrompt = promptEvt;
      setDeferredPrompt(promptEvt);
    };

    const handleAppInstalled = () => {
      globalDeferredPrompt = null;
      setIsStandalone(true);
      setDeferredPrompt(null);
      setGuideModalOpen(false);
      addToast(
        'SportlyTM a fost instalat! 🎉',
        'Poți deschide acum aplicația direct din iconița SportlyTM de pe ecran.',
        'success'
      );
    };

    const handleManualTrigger = () => {
      const activePrompt = deferredPrompt || globalDeferredPrompt;
      if (activePrompt) {
        void triggerNativePrompt(activePrompt);
      } else {
        setGuideModalOpen(true);
      }
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    window.addEventListener('sportlytm:open-install', handleManualTrigger);

    return () => {
      media.removeEventListener?.('change', handleDisplayChange);
      window.removeEventListener(
        'beforeinstallprompt',
        handleBeforeInstallPrompt
      );
      window.removeEventListener('appinstalled', handleAppInstalled);
      window.removeEventListener('sportlytm:open-install', handleManualTrigger);
    };
  }, [deferredPrompt, addToast]);

  useEffect(() => {
    if (!guideModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setGuideModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [guideModalOpen]);

  const triggerNativePrompt = async (promptEvt: BeforeInstallPromptEvent) => {
    try {
      await promptEvt.prompt();
      const choice = await promptEvt.userChoice;
      if (choice.outcome === 'accepted') {
        globalDeferredPrompt = null;
        setDeferredPrompt(null);
      }
    } catch {
      setGuideModalOpen(true);
    }
  };

  const handleInstallClick = () => {
    const activePrompt = deferredPrompt || globalDeferredPrompt;
    if (activePrompt) {
      void triggerNativePrompt(activePrompt);
      return;
    }
    setGuideModalOpen(true);
  };

  const handleDismissBanner = () => {
    setBannerDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // ignore
    }
  };

  if (isStandalone) return null;

  return (
    <>
      {!bannerDismissed && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-3">
          <div className="p-3 sm:px-4 rounded-2xl bg-gradient-to-r from-[#064E3B] via-emerald-800 to-[#059669] text-white shadow-sm flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/icons/icon-192.png"
                alt="SportlyTM App"
                className="w-10 h-10 rounded-xl ring-2 ring-white/25 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-extrabold leading-tight truncate">
                  Instalează aplicația SportlyTM
                </p>
                <p className="text-[11px] text-emerald-100 truncate mt-0.5">
                  Pune iconița pe ecran pentru acces rapid full-screen pe telefon
                  sau laptop
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleInstallClick}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#84CC16] hover:bg-lime-400 text-[#064E3B] text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-colors"
              >
                <Download className="w-3.5 h-3.5 stroke-[2.75]" />
                <span>Instalează</span>
              </button>
              <button
                type="button"
                onClick={handleDismissBanner}
                aria-label="Ascunde recomandarea de instalare"
                className="min-h-[40px] min-w-[36px] rounded-xl hover:bg-white/15 text-emerald-100 hover:text-white inline-flex items-center justify-center transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Step-by-Step Install Guide Modal (for iPhone/Safari, Android, or Desktop) */}
      {guideModalOpen && (
        <div
          className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setGuideModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-5 pt-5 pb-4 bg-gradient-to-br from-[#064E3B] via-emerald-800 to-[#10B981] text-white flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/icons/icon-192.png"
                  alt="SportlyTM Icon"
                  className="w-12 h-12 rounded-2xl ring-2 ring-white/40 shadow-md shrink-0"
                />
                <div>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-white/15 border border-white/25 text-lime-200 mb-1">
                    {isIos || isAndroid ? (
                      <Smartphone className="w-3 h-3 text-[#84CC16]" />
                    ) : (
                      <MonitorSmartphone className="w-3 h-3 text-[#84CC16]" />
                    )}
                    <span>Aplicație pe ecranul principal</span>
                  </span>
                  <h2
                    id="pwa-guide-title"
                    className="text-lg font-extrabold leading-tight"
                  >
                    Instalează SportlyTM
                  </h2>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                aria-label="Închide ghidul de instalare"
                className="min-h-[38px] min-w-[38px] rounded-2xl bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              {isIos ? (
                <>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Pe <strong>iPhone / iPad</strong>, aplicația se adaugă pe
                    ecran direct din Safari în 10 secunde:
                  </p>

                  {isInAppWebView && (
                    <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 flex items-start gap-2.5">
                      <Compass className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <p className="text-xs font-bold text-amber-950 leading-snug">
                        Ești în browserul intern din WhatsApp/Instagram: apasă
                        mai întâi iconița <strong>Safari (busolă)</strong> din
                        colțul dreapta-jos ca să deschizi pagina în Safari!
                      </p>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-start gap-3">
                      <span className="w-7 h-7 rounded-xl bg-[#064E3B] text-white text-xs font-black flex items-center justify-center shrink-0">
                        1
                      </span>
                      <div>
                        <p className="text-xs sm:text-sm font-extrabold text-[#064E3B] flex items-center gap-1.5">
                          <span>Apasă butonul Share</span>
                          <Share className="w-4 h-4 text-emerald-600 inline" />
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          Îl găsești în bara de jos (sau sus) a browserului
                          Safari.
                        </p>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-start gap-3">
                      <span className="w-7 h-7 rounded-xl bg-[#064E3B] text-white text-xs font-black flex items-center justify-center shrink-0">
                        2
                      </span>
                      <div>
                        <p className="text-xs sm:text-sm font-extrabold text-[#064E3B] flex items-center gap-1.5">
                          <span>Alege „Adaugă pe ecranul principal”</span>
                          <PlusSquare className="w-4 h-4 text-emerald-600 inline" />
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5">
                          (În engleză: <strong>Add to Home Screen</strong>), apoi
                          apasă <strong>Adaugă</strong> în dreapta-sus.
                        </p>
                      </div>
                    </div>
                  </div>
                </>
              ) : isMacSafari ? (
                <>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    În <strong>Safari pe Mac</strong>, poți pune SportlyTM direct
                    în Dock:
                  </p>
                  <div className="space-y-2.5">
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-start gap-3">
                      <span className="w-7 h-7 rounded-xl bg-[#064E3B] text-white text-xs font-black flex items-center justify-center shrink-0">
                        1
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-slate-800">
                        Apasă pe meniul <strong>Fișier (File)</strong> din bara
                        de sus a Mac-ului (sau butonul <strong>Share</strong> din
                        dreapta-sus).
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-start gap-3">
                      <span className="w-7 h-7 rounded-xl bg-[#064E3B] text-white text-xs font-black flex items-center justify-center shrink-0">
                        2
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-slate-800">
                        Alege <strong>„Adaugă în Dock...” (Add to Dock)</strong>.
                      </p>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                    Instalează <strong>SportlyTM</strong> ca aplicație dedicată
                    pe telefon sau laptop (pe link-ul live{' '}
                    <strong>sportly-tm.vercel.app</strong>):
                  </p>
                  <div className="space-y-2.5">
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-start gap-3">
                      <span className="w-7 h-7 rounded-xl bg-[#064E3B] text-white text-xs font-black flex items-center justify-center shrink-0">
                        1
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-slate-800">
                        În Chrome, apasă iconița de <strong>Instalare</strong>{' '}
                        din capătul din dreapta al barei de adresă (sau meniul cu{' '}
                        <strong>3 puncte ⋮</strong>).
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFC] border border-slate-200 flex items-start gap-3">
                      <span className="w-7 h-7 rounded-xl bg-[#064E3B] text-white text-xs font-black flex items-center justify-center shrink-0">
                        2
                      </span>
                      <p className="text-xs sm:text-sm font-bold text-slate-800">
                        Alege <strong>„Instalează SportlyTM”</strong> /{' '}
                        <strong>„Adaugă pe ecranul de pornire”</strong>.
                      </p>
                    </div>
                  </div>
                </>
              )}

              <button
                type="button"
                onClick={() => setGuideModalOpen(false)}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-2xl bg-[#10B981] hover:bg-emerald-600 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Am înțeles!</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
