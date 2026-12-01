import React, { useEffect, useState } from 'react';
import {
  Share,
  PlusSquare,
  X,
  Compass,
} from 'lucide-react';
import { useSportly } from '../context/SportlyContext';

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function isRunningStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    nav.standalone === true
  );
}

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
  const [guideModalOpen, setGuideModalOpen] = useState<boolean>(false);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIos =
    /iphone|ipad|ipod/i.test(ua) ||
    (/macintosh/i.test(ua) &&
      typeof navigator !== 'undefined' &&
      navigator.maxTouchPoints > 1);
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
        'SportlyTM a fost instalat!',
        'Poți deschide acum aplicația direct de pe ecran.',
        'success'
      );
    };

    const handleManualTrigger = () => {
      const activePrompt = deferredPrompt || globalDeferredPrompt;
      if (activePrompt) {
        void (async () => {
          try {
            await activePrompt.prompt();
            const choice = await activePrompt.userChoice;
            if (choice.outcome === 'accepted') {
              globalDeferredPrompt = null;
              setDeferredPrompt(null);
            }
          } catch {
            setGuideModalOpen(true);
          }
        })();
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

  if (isStandalone || !guideModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[65] flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
      onClick={() => setGuideModalOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-guide-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-white dark:bg-zinc-900 rounded-t-3xl sm:rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden"
      >
        <div className="px-5 pt-5 pb-4 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src="/icons/icon-192.png"
              alt="SportlyTM"
              className="w-10 h-10 rounded-xl shrink-0"
            />
            <div>
              <h2
                id="pwa-guide-title"
                className="text-base font-bold text-zinc-900 dark:text-zinc-100"
              >
                Instalează SportlyTM
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Acces rapid direct de pe ecranul principal
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setGuideModalOpen(false)}
            aria-label="Închide"
            className="min-h-[36px] min-w-[36px] rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 inline-flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          {isIos ? (
            <>
              {isInAppWebView && (
                <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 flex items-start gap-2.5">
                  <Compass className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs font-medium text-amber-900 dark:text-amber-200 leading-snug">
                    Deschide mai întâi pagina în <strong>Safari</strong> (iconița
                    busolă din dreapta-jos).
                  </p>
                </div>
              )}

              <div className="space-y-2">
                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-800 flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold flex items-center justify-center shrink-0">
                    1
                  </span>
                  <div className="text-xs sm:text-sm">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <span>Apasă butonul Share din Safari</span>
                      <Share className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    </p>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-800 flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold flex items-center justify-center shrink-0">
                    2
                  </span>
                  <div className="text-xs sm:text-sm">
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <span>Alege „Adaugă pe ecranul principal”</span>
                      <PlusSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      (Add to Home Screen), apoi apasă <strong>Adaugă</strong>.
                    </p>
                  </div>
                </div>
              </div>
            </>
          ) : isMacSafari ? (
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-800 flex items-center gap-3">
                <span className="w-6 h-6 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <p className="text-zinc-700 dark:text-zinc-200">
                  În Safari pe Mac, deschide meniul{' '}
                  <strong>Fișier (File)</strong> sus.
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-800 flex items-center gap-3">
                <span className="w-6 h-6 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <p className="text-zinc-700 dark:text-zinc-200">
                  Alege <strong>„Adaugă în Dock...” (Add to Dock)</strong>.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2 text-xs sm:text-sm">
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-800 flex items-center gap-3">
                <span className="w-6 h-6 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <p className="text-zinc-700 dark:text-zinc-200">
                  Deschide meniul browserului Chrome (cele{' '}
                  <strong>3 puncte ⋮</strong> din dreapta-sus).
                </p>
              </div>
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/60 border border-zinc-200/70 dark:border-zinc-800 flex items-center gap-3">
                <span className="w-6 h-6 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <p className="text-zinc-700 dark:text-zinc-200">
                  Apasă pe <strong>„Instalează aplicația”</strong> /{' '}
                  <strong>„Adaugă pe ecranul de pornire”</strong>.
                </p>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => setGuideModalOpen(false)}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white text-white dark:text-zinc-950 text-sm font-semibold transition-colors"
          >
            Am înțeles
          </button>
        </div>
      </div>
    </div>
  );
};
