import React from 'react';
import { CheckCircle2, Info, AlertCircle, X } from 'lucide-react';
import { useSportly } from '../context/SportlyContext';

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useSportly();

  if (toasts.length === 0) return null;

  return (
    <div
      className="fixed top-16 sm:top-20 right-4 left-4 sm:left-auto sm:w-96 z-[60] flex flex-col gap-2 pointer-events-none"
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const isSuccess = toast.variant === 'success';
        const isWarning = toast.variant === 'warning';

        return (
          <div
            key={toast.id}
            className="pointer-events-auto flex items-start gap-3 p-3.5 rounded-2xl border border-zinc-200/90 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 text-zinc-900 dark:text-zinc-100 shadow-xl backdrop-blur-md transition-all"
          >
            <div className="mt-0.5 shrink-0">
              {isSuccess ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : isWarning ? (
                <AlertCircle className="w-4 h-4 text-amber-500" />
              ) : (
                <Info className="w-4 h-4 text-zinc-500 dark:text-zinc-400" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs sm:text-sm font-semibold leading-snug">
                {toast.title}
              </p>
              {toast.description && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              aria-label="Închide notificarea"
              className="p-1 -mr-1 -mt-1 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
