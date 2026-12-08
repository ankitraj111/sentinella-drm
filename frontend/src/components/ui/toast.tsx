"use client";

import { CheckCircle2, Info, ShieldAlert, X } from "lucide-react";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: "success" | "danger" | "info";
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed right-5 bottom-5 z-50 flex w-full max-w-sm flex-col gap-2.5">
      {toasts.map((t) => {
        const icon =
          t.tone === "success" ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500 dark:text-emerald-400 shrink-0" />
          ) : t.tone === "danger" ? (
            <ShieldAlert className="h-4 w-4 text-rose-500 dark:text-rose-400 shrink-0" />
          ) : (
            <Info className="h-4 w-4 text-sky-500 dark:text-sky-400 shrink-0" />
          );

        const borderTone =
          t.tone === "success"
            ? "border-emerald-500/35"
            : t.tone === "danger"
            ? "border-rose-500/35"
            : "border-sky-500/35";

        return (
          <div
            key={t.id}
            className={`flex items-start gap-3 rounded-2xl border ${borderTone} bg-white/95 dark:bg-[#0B101B]/95 p-3.5 shadow-2xl backdrop-blur-xl transition-all`}
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{t.title}</div>
              {t.description && (
                <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {t.description}
                </div>
              )}
            </div>
            <button
              onClick={() => onDismiss(t.id)}
              aria-label="Dismiss notification"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-white/10 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
