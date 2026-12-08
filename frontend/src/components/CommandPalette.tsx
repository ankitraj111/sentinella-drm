"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Cpu,
  Flame,
  FlaskConical,
  LayoutDashboard,
  Search,
  ShieldCheck,
  Smartphone,
  Zap,
} from "lucide-react";
import type { DeviceRecord } from "@/types/sentinella";

export interface PaletteAction {
  id: string;
  label: string;
  hint: string;
  category: "Navigation" | "Simulation" | "Apple Devices";
  run: () => void;
}

export function CommandPalette({
  open,
  onClose,
  devices,
  onNavigateTab,
  onRunQuickScenario,
  onRunBurst,
  onInspectDevice,
}: {
  open: boolean;
  onClose: () => void;
  devices: DeviceRecord[];
  onNavigateTab: (tab: "overview" | "lab" | "devices" | "architecture") => void;
  onRunQuickScenario: (scenario: string) => void;
  onRunBurst: () => void;
  onInspectDevice: (device: DeviceRecord) => void;
}) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        if (open) onClose();
      } else if (e.key === "Escape" && open) {
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const actions = useMemo<PaletteAction[]>(() => {
    const base: PaletteAction[] = [
      {
        id: "nav-overview",
        label: "Go to Command Center",
        hint: "Telemetry & live filter pipeline",
        category: "Navigation",
        run: () => onNavigateTab("overview"),
      },
      {
        id: "nav-lab",
        label: "Go to Attack Lab",
        hint: "5-stage simulator & traffic bursts",
        category: "Navigation",
        run: () => onNavigateTab("lab"),
      },
      {
        id: "nav-devices",
        label: "Go to Device Vault",
        hint: "Apple X.509 registry & sessions",
        category: "Navigation",
        run: () => onNavigateTab("devices"),
      },
      {
        id: "nav-arch",
        label: "Go to Architecture",
        hint: "Redis Lua, Cassandra CQL & Envoy mTLS",
        category: "Navigation",
        run: () => onNavigateTab("architecture"),
      },
      {
        id: "sim-grant",
        label: "Issue FairPlay License (Valid mTLS + HMAC)",
        hint: "POST /api/v1/drm/license",
        category: "Simulation",
        run: () => onRunQuickScenario("VALID_FAIRPLAY"),
      },
      {
        id: "sim-replay",
        label: "Simulate Replay Attack (Duplicate Nonce)",
        hint: "Redis SET NX EX 60",
        category: "Simulation",
        run: () => onRunQuickScenario("REPLAY_ATTACK"),
      },
      {
        id: "sim-burst",
        label: "Run 10x Mixed Traffic Burst",
        hint: "Mixed grants + adversarial attacks",
        category: "Simulation",
        run: onRunBurst,
      },
    ];

    const deviceActions: PaletteAction[] = devices.map((d) => ({
      id: `dev-${d.deviceId}`,
      label: `Inspect ${d.deviceId}`,
      hint: `${d.modelIdentifier} · ${d.certSerial} · ${d.status}`,
      category: "Apple Devices",
      run: () => onInspectDevice(d),
    }));

    return [...base, ...deviceActions];
  }, [devices, onInspectDevice, onNavigateTab, onRunBurst, onRunQuickScenario]);

  const filtered = useMemo(() => {
    if (!query.trim()) return actions;
    const q = query.toLowerCase();
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.hint.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );
  }, [actions, query]);

  function iconFor(action: PaletteAction) {
    if (action.id === "nav-overview") return <LayoutDashboard className="h-3.5 w-3.5 text-sky-500 dark:text-sky-400" />;
    if (action.id === "nav-lab") return <FlaskConical className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />;
    if (action.id === "nav-devices") return <Smartphone className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400" />;
    if (action.id === "nav-arch") return <Cpu className="h-3.5 w-3.5 text-purple-500 dark:text-purple-400" />;
    if (action.id === "sim-burst") return <Flame className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400" />;
    if (action.category === "Simulation") return <Zap className="h-3.5 w-3.5 text-rose-500 dark:text-rose-400" />;
    return <ShieldCheck className="h-3.5 w-3.5 text-sky-500 dark:text-sky-300" />;
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/45 px-4 pt-24 backdrop-blur-sm dark:bg-black/70"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-2xl backdrop-blur-2xl dark:border-white/15 dark:bg-[#090D16]/95"
          >
            <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-white/[0.08]">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                autoFocus
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type a command, simulation, or Apple device ID..."
                className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 outline-none dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              <kbd className="rounded-md border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
                ESC
              </kbd>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filtered.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No matching commands.
                </div>
              ) : (
                filtered.map((action) => (
                  <button
                    key={action.id}
                    onClick={() => {
                      action.run();
                      setQuery("");
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs transition hover:bg-slate-100 dark:hover:bg-white/[0.06] cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      {iconFor(action)}
                      <div>
                        <div className="font-medium text-slate-900 dark:text-slate-100">{action.label}</div>
                        <div className="text-[11px] text-slate-500">{action.hint}</div>
                      </div>
                    </div>
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-500 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-400">
                      {action.category}
                    </span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
