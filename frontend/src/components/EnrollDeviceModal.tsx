"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Smartphone, X } from "lucide-react";

export function EnrollDeviceModal({
  open,
  onClose,
  onEnroll,
}: {
  open: boolean;
  onClose: () => void;
  onEnroll: (payload: {
    deviceId: string;
    platform: string;
    modelIdentifier: string;
    attestationLevel: string;
  }) => Promise<void>;
}) {
  const [deviceId, setDeviceId] = useState("vision-pro-studio-004");
  const [platform, setPlatform] = useState("VISIONOS");
  const [modelIdentifier, setModelIdentifier] = useState("Reality15,1");
  const [attestationLevel, setAttestationLevel] = useState("SECURE_ENCLAVE");
  const [submitting, setSubmitting] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onEnroll({ deviceId, platform, modelIdentifier, attestationLevel });
      onClose();
    } finally {
      setSubmitting(false);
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
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Enroll Client Device</h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Issues an ECDSA P-256 X.509 certificate via Sentinella Root CA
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
                <label className="mb-1 block text-slate-600 dark:text-slate-400">Device Identifier</label>
                <input
                  type="text"
                  value={deviceId}
                  onChange={(e) => setDeviceId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 outline-none focus:border-sky-500/50 dark:border-white/10 dark:bg-[#05070C] dark:text-slate-100"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-slate-600 dark:text-slate-400">Platform</label>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 outline-none dark:border-white/10 dark:bg-[#05070C] dark:text-slate-100"
                  >
                    <option value="IOS">IOS</option>
                    <option value="MACOS">MACOS</option>
                    <option value="TVOS">TVOS</option>
                    <option value="VISIONOS">VISIONOS</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-600 dark:text-slate-400">Model</label>
                  <input
                    type="text"
                    value={modelIdentifier}
                    onChange={(e) => setModelIdentifier(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 outline-none dark:border-white/10 dark:bg-[#05070C] dark:text-slate-100"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-slate-600 dark:text-slate-400">Hardware Attestation</label>
                <select
                  value={attestationLevel}
                  onChange={(e) => setAttestationLevel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-slate-900 outline-none dark:border-white/10 dark:bg-[#05070C] dark:text-slate-100"
                >
                  <option value="SECURE_ENCLAVE">SIMULATED_SECURE_ENCLAVE</option>
                  <option value="FAIRPLAY_HW">FAIRPLAY_HW</option>
                  <option value="APP_ATTEST">APP_ATTEST</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-2.5 font-semibold text-white dark:text-slate-950 hover:bg-emerald-600 dark:hover:bg-emerald-400 transition cursor-pointer disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {submitting ? "Signing X.509 Certificate..." : "Issue X.509 Cert & Enroll"}
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
