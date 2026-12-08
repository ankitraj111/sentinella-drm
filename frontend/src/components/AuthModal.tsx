"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { KeyRound, ShieldCheck, X } from "lucide-react";

export interface OperatorSession {
  token: string;
  email: string;
  role: string;
}

export function AuthModal({
  open,
  onClose,
  onLogin,
}: {
  open: boolean;
  onClose: () => void;
  onLogin: (email: string, password: string) => Promise<boolean>;
}) {
  const [email, setEmail] = useState("secops@sentinella.apple");
  const [password, setPassword] = useState("Sentinella!2026");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    const ok = await onLogin(email, password);
    setSubmitting(false);
    if (ok) {
      onClose();
    } else {
      setError("Invalid credentials. Use secops@sentinella.apple / Sentinella!2026.");
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 px-4 backdrop-blur-sm dark:bg-black/70"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/15 dark:bg-[#090D16]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">SecOps Operator Sign In</h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    RBAC JWT required to enroll or revoke X.509 certificates
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={submit} className="mt-5 space-y-3.5 text-xs">
              <div>
                <label className="mb-1 block text-slate-600 dark:text-slate-400">Operator Email</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 outline-none focus:border-sky-500/50 dark:border-white/10 dark:bg-[#05070C] dark:text-slate-100"
                  required
                />
              </div>

              <div>
                <label className="mb-1 block text-slate-600 dark:text-slate-400">Password</label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 outline-none focus:border-sky-500/50 dark:border-white/10 dark:bg-[#05070C] dark:text-slate-100"
                  required
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-white/[0.06] dark:bg-white/[0.02] dark:text-slate-400">
                <span>Demo roles:</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEmail("secops@sentinella.apple");
                      setPassword("Sentinella!2026");
                    }}
                    className="text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                  >
                    Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmail("auditor@sentinella.apple");
                      setPassword("Auditor!2026");
                    }}
                    className="text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                  >
                    Auditor
                  </button>
                </div>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 py-2.5 font-semibold text-white dark:text-slate-950 hover:bg-sky-600 dark:hover:bg-sky-400 transition cursor-pointer disabled:opacity-60"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {submitting ? "Signing JWT..." : "Authenticate Operator"}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
