"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  Command,
  Cpu,
  Database,
  FlaskConical,
  Gauge,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Zap,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ToastStack, type ToastMessage } from "@/components/ui/toast";
import { TelemetryCharts } from "@/components/TelemetryCharts";
import { AttackSimulator } from "@/components/AttackSimulator";
import { DeviceRegistryTable } from "@/components/DeviceRegistryTable";
import { ThreatFeed } from "@/components/ThreatFeed";
import { PipelineStrip } from "@/components/PipelineStrip";
import { InspectorDrawer } from "@/components/InspectorDrawer";
import { ArchitecturePanel } from "@/components/ArchitecturePanel";
import { CommandPalette } from "@/components/CommandPalette";
import { AuthModal } from "@/components/AuthModal";
import { EnrollDeviceModal } from "@/components/EnrollDeviceModal";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  loadStoredOperator,
  saveStoredOperator,
  type OperatorSession,
} from "@/lib/auth";
import type {
  DashboardOverview,
  DeviceRecord,
  DrmSessionRecord,
  SecurityThreatEvent,
  SimulatorResult,
  TelemetryPoint,
} from "@/types/sentinella";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8080";

const EMPTY_OVERVIEW: DashboardOverview = {
  totalRequests: 0,
  licensesIssued: 0,
  threatsBlocked: 0,
  replayAttacksBlocked: 0,
  invalidHmacBlocked: 0,
  revokedCertBlocked: 0,
  rateLimitBlocked: 0,
  avgLatencyMs: 0,
  p99LatencyMs: 0,
  activeDevices: 0,
  revokedDevices: 0,
  activeSessions: 0,
  infraMode: "offline",
  generatedAt: new Date().toISOString(),
  recentEvents: [],
};

type NavTab = "overview" | "lab" | "devices" | "architecture";

function MiniSparkline({ color, values }: { color: string; values: number[] }) {
  const max = Math.max(...values, 1);
  return (
    <div className="mt-2.5 flex h-5 items-end gap-1">
      {values.map((v, idx) => (
        <div
          key={idx}
          className="flex-1 rounded-sm opacity-85"
          style={{
            height: `${Math.max(20, Math.round((v / max) * 100))}%`,
            backgroundColor: color,
          }}
        />
      ))}
    </div>
  );
}

export default function SentinellaConsolePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [overview, setOverview] = useState<DashboardOverview>(EMPTY_OVERVIEW);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [sessions, setSessions] = useState<DrmSessionRecord[]>([]);
  const [events, setEvents] = useState<SecurityThreatEvent[]>([]);
  const [series, setSeries] = useState<TelemetryPoint[]>([]);
  const [backendOnline, setBackendOnline] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);
  const [streamPaused, setStreamPaused] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<SecurityThreatEvent | null>(null);
  const [selectedDevice, setSelectedDevice] = useState<DeviceRecord | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [operator, setOperator] = useState<OperatorSession | null>(null);
  const [lastSimResult, setLastSimResult] = useState<SimulatorResult | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pausedRef = useRef(streamPaused);
  useEffect(() => {
    pausedRef.current = streamPaused;
  }, [streamPaused]);

  useEffect(() => {
    const t = setTimeout(() => {
      const stored = loadStoredOperator();
      if (stored) {
        if (stored.role === "AUDITOR") {
          router.replace("/auditor");
          return;
        }
        setOperator(stored);
      }
    }, 0);
    return () => clearTimeout(t);
  }, [router]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const addToast = useCallback(
    (title: string, description: string, tone: ToastMessage["tone"]) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4000);
    },
    []
  );

  const pushSeriesPoint = useCallback(
    (grantedDelta: number, blockedDelta: number, latencyMs: number) => {
      const label = new Date().toLocaleTimeString([], {
        hour12: false,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
      setSeries((prev) => {
        const next = [
          ...prev,
          { time: label, granted: grantedDelta, blocked: blockedDelta, latencyMs },
        ];
        return next.slice(-24);
      });
    },
    []
  );

  const fetchSnapshot = useCallback(async () => {
    try {
      const [ovRes, devRes, sesRes] = await Promise.all([
        fetch(`${API_BASE}/api/v1/dashboard/overview`, { cache: "no-store" }),
        fetch(`${API_BASE}/api/v1/devices`, { cache: "no-store" }),
        fetch(`${API_BASE}/api/v1/dashboard/sessions`, { cache: "no-store" }),
      ]);
      if (!ovRes.ok || !devRes.ok) {
        setBackendOnline(false);
        return;
      }
      const ovData: DashboardOverview = await ovRes.json();
      const devData: DeviceRecord[] = await devRes.json();
      const sesData: DrmSessionRecord[] = sesRes.ok ? await sesRes.json() : [];

      setOverview(ovData);
      setDevices(devData);
      setSessions(sesData);
      if (!pausedRef.current) {
        setEvents(ovData.recentEvents ?? []);
      }
      setBackendOnline(true);

      setSelectedDevice((prev) =>
        prev ? devData.find((d) => d.deviceId === prev.deviceId) ?? prev : null
      );

      setSeries((prev) =>
        prev.length === 0
          ? [
              {
                time: new Date().toLocaleTimeString([], {
                  hour12: false,
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                }),
                granted: ovData.licensesIssued,
                blocked: ovData.threatsBlocked,
                latencyMs: ovData.p99LatencyMs,
              },
            ]
          : prev
      );
    } catch {
      setBackendOnline(false);
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(() => {
      void fetchSnapshot();
    }, 0);
    const poll = setInterval(() => {
      void fetchSnapshot();
    }, 5000);
    return () => {
      clearTimeout(initial);
      clearInterval(poll);
    };
  }, [fetchSnapshot]);

  useEffect(() => {
    const es = new EventSource(`${API_BASE}/api/v1/stream/threats`);
    es.onopen = () => setStreamConnected(true);
    es.addEventListener("threat", (msg) => {
      if (pausedRef.current) return;
      try {
        const event: SecurityThreatEvent = JSON.parse((msg as MessageEvent).data);
        setEvents((prev) => [event, ...prev].slice(0, 50));
        const isGrant = event.threatType === "LICENSE_ISSUED";
        const isBlocked =
          !isGrant &&
          event.threatType !== "DEVICE_REGISTERED" &&
          event.threatType !== "CERT_REVOKED_ACTION";
        pushSeriesPoint(isGrant ? 1 : 0, isBlocked ? 1 : 0, event.latencyMs);
        void fetchSnapshot();
      } catch {
        // ignore malformed frame
      }
    });
    es.onerror = () => setStreamConnected(false);
    return () => {
      es.close();
      setStreamConnected(false);
    };
  }, [fetchSnapshot, pushSeriesPoint]);

  async function handleSimulatorDispatch(
    scenario: string,
    deviceId: string
  ): Promise<SimulatorResult> {
    if (!backendOnline) {
      return {
        scenario,
        httpStatus: 503,
        response: JSON.stringify({ error: "Backend offline. Start Spring Boot on port 8080." }),
      };
    }
    const res = await fetch(`${API_BASE}/api/v1/simulator/dispatch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scenario, deviceId }),
    });
    const data: SimulatorResult = await res.json();
    const enriched = { ...data, executedAt: new Date().toLocaleTimeString() };
    setLastSimResult(enriched);
    await fetchSnapshot();
    addToast(
      data.httpStatus === 200 ? "FairPlay License Granted" : `Filter Blocked (${data.httpStatus})`,
      `${scenario} executed on ${deviceId}`,
      data.httpStatus === 200 ? "success" : "danger"
    );
    return enriched;
  }

  async function handleOperatorLogin(email: string, password: string): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) return false;
      const data = await res.json();
      const session: OperatorSession = {
        token: data.token,
        email: data.email,
        role: data.role,
      };
      setOperator(session);
      saveStoredOperator(session);
      addToast("SecOps Operator Authenticated", `${data.email} (${data.role})`, "success");
      if (session.role === "AUDITOR") {
        router.push("/auditor");
      }
      return true;
    } catch {
      return false;
    }
  }

  function handleSignOut() {
    setOperator(null);
    saveStoredOperator(null);
    addToast("Signed Out", "Switched to read-only viewer mode.", "info");
  }

  async function handleEnrollDevice(payload: {
    deviceId: string;
    platform: string;
    modelIdentifier: string;
    attestationLevel: string;
  }) {
    if (!operator) {
      setAuthModalOpen(true);
      return;
    }
    const res = await fetch(`${API_BASE}/api/v1/devices/enroll`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${operator.token}`,
      },
      body: JSON.stringify(payload),
    });
    if (res.status === 401 || res.status === 403) {
      addToast("Admin Privileges Required", "Sign in with SECOPS_ADMIN role to enroll devices.", "danger");
      setAuthModalOpen(true);
      return;
    }
    const data = await res.json();
    await fetchSnapshot();
    addToast(
      "Apple Device Enrolled",
      `Issued X.509 serial ${data.device?.certSerial} for ${payload.deviceId}`,
      "success"
    );
  }

  async function handleRunBurst(deviceId: string) {
    const mix = [
      "VALID_FAIRPLAY",
      "VALID_FAIRPLAY",
      "REPLAY_ATTACK",
      "INVALID_HMAC",
      "VALID_FAIRPLAY",
      "TIMESTAMP_SKEW",
      "REPLAY_ATTACK",
      "VALID_FAIRPLAY",
      "INVALID_CERT",
      "VALID_FAIRPLAY",
    ];
    for (const scenario of mix) {
      await fetch(`${API_BASE}/api/v1/simulator/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario, deviceId }),
      });
    }
    await fetchSnapshot();
    addToast(
      "10x Mixed Traffic Burst Complete",
      "Dispatched FairPlay grants + Replay/HMAC/Skew/Cert attacks through 5-stage filter.",
      "info"
    );
  }

  async function handleToggleRevoke(deviceId: string, currentlyRevoked: boolean) {
    if (!operator) {
      addToast("SecOps Sign-In Required", "Authenticate as SECOPS_ADMIN to modify Redis CRL.", "info");
      setAuthModalOpen(true);
      return;
    }
    const action = currentlyRevoked ? "restore" : "revoke";
    const res = await fetch(`${API_BASE}/api/v1/devices/${deviceId}/${action}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${operator.token}` },
    });
    if (res.status === 401 || res.status === 403) {
      addToast("Insufficient Privileges", "ROLE_SECOPS_ADMIN is required to revoke certificates.", "danger");
      return;
    }
    await fetchSnapshot();
    addToast(
      currentlyRevoked ? "Certificate Restored" : "Certificate Revoked",
      `${deviceId} ${currentlyRevoked ? "removed from" : "added to"} Redis CRL.`,
      currentlyRevoked ? "success" : "danger"
    );
  }

  const navTabs: { id: NavTab; label: string; icon: typeof LayoutDashboard; count?: number }[] = [
    { id: "overview", label: "Command Center", icon: LayoutDashboard },
    { id: "lab", label: "Attack & Filter Lab", icon: FlaskConical, count: overview.threatsBlocked },
    { id: "devices", label: "Apple Device Vault", icon: Smartphone, count: devices.length },
    { id: "architecture", label: "Architecture", icon: Cpu },
  ];

  const activeTabLabel = navTabs.find((t) => t.id === activeTab)?.label ?? "Command Center";
  const grantSpark = series.slice(-8).map((p) => Math.max(p.granted, 1));
  const blockSpark = series.slice(-8).map((p) => Math.max(p.blocked, 1));
  const latSpark = series.slice(-8).map((p) => Math.max(p.latencyMs, 0.5));

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-[#05070C]">
      {/* Left Pro Workspace Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:justify-between border-r border-slate-200 bg-white/90 backdrop-blur-2xl dark:border-white/[0.08] dark:bg-[#070A12]/90">
        <div className="p-4 space-y-6">
          <Link href="/" className="flex items-center gap-3 px-2 py-1 group">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-500/35 bg-gradient-to-br from-sky-500/20 to-indigo-500/20 text-sky-600 dark:text-sky-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                Sentinella <span className="text-sky-600 dark:text-sky-400">SOC</span>
              </div>
              <div className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                apple-fairplay-prod
              </div>
            </div>
          </Link>

          <div className="space-y-1">
            <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
              Control Plane
            </div>
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`relative flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium transition cursor-pointer ${
                    active
                      ? "text-sky-900 dark:text-sky-100"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/[0.03] dark:hover:text-slate-100"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="activeSidebarItem"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl border border-sky-500/35 bg-sky-500/15"
                    />
                  )}
                  <span className="relative z-10 flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {tab.label}
                  </span>
                  {tab.count !== undefined && (
                    <span className="relative z-10 rounded-md bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] text-slate-700 dark:bg-white/[0.06] dark:text-slate-300">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2.5 dark:border-white/[0.07] dark:bg-white/[0.02]">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Edge Stack Matrix
            </div>
            <div className="space-y-2 text-[11px]">
              <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5"><Lock className="h-3 w-3 text-sky-600 dark:text-sky-400" />Envoy mTLS</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">TLS 1.3</span>
              </div>
              <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5"><Zap className="h-3 w-3 text-rose-500 dark:text-rose-400" />Redis Lua</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400">&lt;0.2ms</span>
              </div>
              <div className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5"><Database className="h-3 w-3 text-indigo-600 dark:text-indigo-400" />Cassandra</span>
                <span className="font-mono text-sky-600 dark:text-sky-300">{overview.infraMode}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Operator Identity Card */}
        <div className="border-t border-slate-200 p-4 dark:border-white/[0.08]">
          {operator ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.08] p-3 space-y-2.5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 font-mono text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  {operator.email.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-[11px] font-medium text-slate-900 dark:text-white">
                    {operator.email}
                  </div>
                  <div className="text-[10px] text-emerald-700 dark:text-emerald-400">{operator.role}</div>
                </div>
              </div>
              <button
                onClick={handleSignOut}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white py-1.5 text-[11px] text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-black/30 dark:text-slate-300 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <LogOut className="h-3 w-3" /> Sign Out
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2.5 dark:border-white/10 dark:bg-white/[0.03]">
              <div className="text-[11px] font-medium text-slate-800 dark:text-slate-300">
                Guest Viewer (Read-Only)
              </div>
              <p className="text-[10px] text-slate-500 leading-relaxed">
                Sign in with an Operator ID to enroll devices or revoke X.509 certs.
              </p>
              <div className="flex gap-1.5">
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="flex-1 rounded-xl bg-sky-500 py-1.5 text-[11px] font-semibold text-white dark:text-slate-950 hover:bg-sky-600 dark:hover:bg-sky-400 transition cursor-pointer"
                >
                  Quick Sign In
                </button>
                <Link
                  href="/login"
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10 transition"
                >
                  Portal
                </Link>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/80 backdrop-blur-2xl dark:border-white/[0.08] dark:bg-[#05070C]/80">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2 text-xs">
              <Link href="/" className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition lg:hidden font-semibold">
                Sentinella
              </Link>
              <span className="text-slate-400 dark:text-slate-600 lg:hidden">/</span>
              <span className="hidden text-slate-500 dark:text-slate-400 sm:inline">Sentinella Workspace</span>
              <span className="hidden text-slate-400 dark:text-slate-600 sm:inline">/</span>
              <span className="font-semibold text-slate-900 dark:text-white">{activeTabLabel}</span>
            </div>

            <div className="flex items-center gap-1 lg:hidden">
              {navTabs.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    activeTab === t.id
                      ? "bg-sky-500/20 text-sky-700 dark:text-sky-300"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {t.label.split(" ")[0]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <ThemeToggle />

              <button
                onClick={() => setPaletteOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08] transition cursor-pointer"
                title="Command Palette (Cmd+K)"
              >
                <Command className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                <span className="hidden sm:inline">Search</span>
                <kbd className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-white/10 dark:text-slate-400">
                  ⌘K
                </kbd>
              </button>

              <Badge variant={backendOnline ? "success" : "danger"} className="whitespace-nowrap">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    backendOnline ? "bg-emerald-500 dark:bg-emerald-400 animate-pulse" : "bg-rose-500 dark:bg-rose-400"
                  }`}
                />
                {backendOnline ? `Connected (${overview.infraMode})` : "Offline (:8080)"}
              </Badge>

              {operator ? (
                <button
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 transition cursor-pointer lg:hidden"
                >
                  <span>{operator.role === "SECOPS_ADMIN" ? "Admin" : "Auditor"}</span>
                  <LogOut className="h-3 w-3" />
                </button>
              ) : (
                <button
                  onClick={() => setAuthModalOpen(true)}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-[11px] font-medium text-sky-700 hover:bg-sky-500/20 dark:text-sky-300 transition cursor-pointer lg:hidden"
                >
                  <KeyRound className="h-3 w-3" />
                  <span>Sign In</span>
                </button>
              )}

              <button
                onClick={() => void fetchSnapshot()}
                aria-label="Refresh dashboard"
                className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.08] transition cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>

              <Link
                href="/"
                className="hidden sm:inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-white/[0.08] transition"
              >
                Showcase <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          {/* Role Access Control Status Banner */}
          {operator ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-200">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span>
                  <strong>Full SecOps Control Plane Active:</strong> Signed in as{" "}
                  <span className="font-mono">{operator.email}</span> ({operator.role}). X.509 enrollment and Redis CRL mutations unlocked.
                </span>
              </div>
              <Link href="/auditor" className="font-semibold underline hover:opacity-80">
                Preview Auditor Portal →
              </Link>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-xs text-sky-900 dark:text-sky-200">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
                <span>
                  <strong>Guest Preview Mode:</strong> Sign in as <strong>SecOps Admin</strong> for full X.509 enrollment &amp; revocation, or open the Read-Only Auditor Portal.
                </span>
              </div>
              <div className="flex items-center gap-3">
                <Link href="/login" className="font-semibold underline">
                  Operator Sign In →
                </Link>
                <Link href="/auditor" className="font-semibold text-amber-700 dark:text-amber-300 underline">
                  Auditor View →
                </Link>
              </div>
            </div>
          )}

          {(activeTab === "overview" || activeTab === "lab") && (
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <Card className="relative overflow-hidden">
                <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-sky-500/80 to-transparent" />
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Licenses Granted</span>
                    <Activity className="h-4 w-4 text-sky-600 dark:text-sky-400" />
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                      <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-white">
                        {overview.licensesIssued}
                      </span>
                      <span className="text-xs text-slate-500">/ {overview.totalRequests}</span>
                    </div>
                    <Badge variant="success" className="whitespace-nowrap">AES-GCM</Badge>
                  </div>
                  <MiniSparkline color="#0ea5e9" values={grantSpark.length ? grantSpark : [2, 4, 3, 5, 6, 8]} />
                </CardContent>
              </Card>

              <Card className="relative overflow-hidden">
                <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-rose-500/80 to-transparent" />
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Threats Blocked</span>
                    <ShieldAlert className="h-4 w-4 text-rose-500 dark:text-rose-400" />
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                      <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-white">
                        {overview.threatsBlocked}
                      </span>
                      <span className="text-xs text-rose-600 dark:text-rose-400">
                        {overview.replayAttacksBlocked} replays
                      </span>
                    </div>
                    <Badge variant="danger" className="whitespace-nowrap">Zero-Trust</Badge>
                  </div>
                  <MiniSparkline color="#f43f5e" values={blockSpark.length ? blockSpark : [1, 2, 1, 3, 2, 4]} />
                </CardContent>
              </Card>

              <Card className="relative overflow-hidden">
                <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-amber-500/80 to-transparent" />
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Filter Latency (p99)</span>
                    <Gauge className="h-4 w-4 text-amber-500 dark:text-amber-400" />
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                      <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-white">
                        {overview.p99LatencyMs.toFixed(1)}ms
                      </span>
                      <span className="text-[11px] text-slate-500">
                        avg {overview.avgLatencyMs.toFixed(1)}
                      </span>
                    </div>
                    <Badge variant="warning" className="whitespace-nowrap">Java 21</Badge>
                  </div>
                  <MiniSparkline color="#f59e0b" values={latSpark.length ? latSpark : [1.2, 1.8, 1.4, 2.1, 1.5, 1.3]} />
                </CardContent>
              </Card>

              <Card className="relative overflow-hidden">
                <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-emerald-500/80 to-transparent" />
                <CardContent className="pt-5">
                  <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                    <span>Apple Enclave Devices</span>
                    <Smartphone className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <div className="flex items-baseline gap-1.5 whitespace-nowrap">
                      <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-white">
                        {overview.activeDevices}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({overview.revokedDevices} revoked)
                      </span>
                    </div>
                    <Badge variant="info" className="whitespace-nowrap">{overview.activeSessions} sess</Badge>
                  </div>
                  <MiniSparkline color="#10b981" values={[3, 3, 3, 3, 3, 3]} />
                </CardContent>
              </Card>
            </section>
          )}

          {activeTab === "overview" && (
            <motion.div
              key="overview"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              <PipelineStrip infraMode={overview.infraMode} />
              <TelemetryCharts series={series} overview={overview} />
              <ThreatFeed
                events={events}
                streamConnected={streamConnected}
                paused={streamPaused}
                onTogglePause={() => setStreamPaused((p) => !p)}
                onSelectEvent={(ev) => {
                  setSelectedDevice(null);
                  setSelectedEvent(ev);
                }}
              />
            </motion.div>
          )}

          {activeTab === "lab" && (
            <motion.div
              key="lab"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              <AttackSimulator
                devices={devices}
                backendOnline={backendOnline}
                externalResult={lastSimResult}
                onDispatch={handleSimulatorDispatch}
                onRunBurst={handleRunBurst}
              />
              <ThreatFeed
                events={events}
                streamConnected={streamConnected}
                paused={streamPaused}
                onTogglePause={() => setStreamPaused((p) => !p)}
                onSelectEvent={(ev) => {
                  setSelectedDevice(null);
                  setSelectedEvent(ev);
                }}
              />
            </motion.div>
          )}

          {activeTab === "devices" && (
            <motion.div
              key="devices"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              <DeviceRegistryTable
                devices={devices}
                onToggleRevoke={handleToggleRevoke}
                onInspectDevice={(dev) => {
                  setSelectedEvent(null);
                  setSelectedDevice(dev);
                }}
                onOpenEnroll={() => {
                  if (!operator) {
                    addToast("SecOps Sign-In Required", "Authenticate as SECOPS_ADMIN to enroll Apple devices.", "info");
                    setAuthModalOpen(true);
                    return;
                  }
                  setEnrollModalOpen(true);
                }}
              />
              <Card>
                <CardHeader>
                  <div>
                    <CardTitle>Recent FairPlay &amp; AES-256-GCM DRM Sessions</CardTitle>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Active session tokens cached in Redis (15-min TTL) &amp; persisted in Cassandra
                    </p>
                  </div>
                  <Badge variant="neutral">{sessions.length} recent</Badge>
                </CardHeader>
                <CardContent className="overflow-x-auto">
                  {sessions.length === 0 ? (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-white/5 dark:bg-[#060910]">
                      No active sessions yet. Run a FairPlay License Request in the Attack Lab.
                    </div>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 dark:border-white/[0.07]">
                          <th className="py-2 pr-4 font-medium">Session ID</th>
                          <th className="py-2 pr-4 font-medium">Device</th>
                          <th className="py-2 pr-4 font-medium">Content ID</th>
                          <th className="py-2 pr-4 font-medium">Scheme</th>
                          <th className="py-2 text-right font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                        {sessions.map((s) => (
                          <tr key={s.sessionId} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                            <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-700 dark:text-slate-300">
                              {s.sessionId}
                            </td>
                            <td className="py-2.5 pr-4 font-mono text-slate-900 dark:text-slate-200">{s.deviceId}</td>
                            <td className="py-2.5 pr-4 font-mono text-slate-700 dark:text-slate-300">{s.contentId}</td>
                            <td className="py-2.5 pr-4">
                              <Badge variant="info">{s.drmScheme}</Badge>
                            </td>
                            <td className="py-2.5 text-right">
                              <Badge variant="success">{s.status}</Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </CardContent>
              </Card>
            </motion.div>
          )}

          {activeTab === "architecture" && (
            <motion.div
              key="architecture"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
            >
              <ArchitecturePanel />
            </motion.div>
          )}
        </main>
      </div>

      <InspectorDrawer
        selectedEvent={selectedEvent}
        selectedDevice={selectedDevice}
        onClose={() => {
          setSelectedEvent(null);
          setSelectedDevice(null);
        }}
        onToggleRevoke={handleToggleRevoke}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        devices={devices}
        onNavigateTab={(tab) => setActiveTab(tab)}
        onRunQuickScenario={(scenario) => {
          setActiveTab("lab");
          void handleSimulatorDispatch(scenario, devices[0]?.deviceId ?? "iphone-17-pro-001");
        }}
        onRunBurst={() => {
          setActiveTab("lab");
          void handleRunBurst(devices[0]?.deviceId ?? "iphone-17-pro-001");
        }}
        onInspectDevice={(dev) => {
          setActiveTab("devices");
          setSelectedEvent(null);
          setSelectedDevice(dev);
        }}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onLogin={handleOperatorLogin}
      />

      <EnrollDeviceModal
        open={enrollModalOpen}
        onClose={() => setEnrollModalOpen(false)}
        onEnroll={handleEnrollDevice}
      />

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
      />
    </div>
  );
}
