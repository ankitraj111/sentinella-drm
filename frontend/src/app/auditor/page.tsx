"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Eye,
  FileCheck2,
  Gauge,
  Lock,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { TelemetryCharts } from "@/components/TelemetryCharts";
import { ThreatFeed } from "@/components/ThreatFeed";
import { InspectorDrawer } from "@/components/InspectorDrawer";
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

export default function SentinellaAuditorPage() {
  const router = useRouter();
  const [operator, setOperator] = useState<OperatorSession | null>(null);
  const [overview, setOverview] = useState<DashboardOverview>(EMPTY_OVERVIEW);
  const [devices, setDevices] = useState<DeviceRecord[]>([]);
  const [sessions, setSessions] = useState<DrmSessionRecord[]>([]);
  const [events, setEvents] = useState<SecurityThreatEvent[]>([]);
  const [series, setSeries] = useState<TelemetryPoint[]>([]);
  const [backendOnline, setBackendOnline] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);
  const [streamPaused, setStreamPaused] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<SecurityThreatEvent | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setOperator(loadStoredOperator());
    }, 0);
    return () => clearTimeout(t);
  }, []);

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
      if (!streamPaused) {
        setEvents(ovData.recentEvents ?? []);
      }
      setBackendOnline(true);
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
  }, [streamPaused]);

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
      if (streamPaused) return;
      try {
        const event: SecurityThreatEvent = JSON.parse((msg as MessageEvent).data);
        setEvents((prev) => [event, ...prev].slice(0, 50));
        void fetchSnapshot();
      } catch {
        // ignore
      }
    });
    es.onerror = () => setStreamConnected(false);
    return () => {
      es.close();
      setStreamConnected(false);
    };
  }, [fetchSnapshot, streamPaused]);

  function handleSignOut() {
    saveStoredOperator(null);
    setOperator(null);
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#05070C]">
      {/* Auditor Top Header */}
      <header className="sticky top-0 z-30 border-b border-amber-500/25 bg-white/85 backdrop-blur-2xl dark:bg-[#070A12]/85">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-600 dark:text-amber-400"
            >
              <Eye className="h-5 w-5" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Sentinella Compliance &amp; Audit Portal
                </h1>
                <Badge variant="warning">READ-ONLY AUDITOR</Badge>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Forensic Threat Inspection, SLA Telemetry &amp; Compliance Exports (Mutations Disabled)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle />
            <Badge variant={backendOnline ? "success" : "danger"}>
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  backendOnline ? "bg-emerald-500 animate-pulse" : "bg-rose-500"
                }`}
              />
              {backendOnline ? `Live (${overview.infraMode})` : "Offline"}
            </Badge>

            {operator ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline font-mono text-[11px] text-slate-600 dark:text-slate-300">
                  {operator.email}
                </span>
                <button
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 cursor-pointer"
                >
                  <LogOut className="h-3 w-3" /> Switch Role
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-700 dark:text-amber-300"
              >
                Sign In
              </Link>
            )}

            <button
              onClick={() => void fetchSnapshot()}
              aria-label="Refresh"
              className="rounded-xl border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/5 dark:text-slate-300"
            >
              Showcase <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        {/* Read-Only Compliance Notice */}
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-900 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Lock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>
              <strong>Auditor Governance Mode:</strong> Device enrollment, CRL certificate revocation, and attack simulations are locked for `ROLE_AUDITOR`. You have full read &amp; forensic export access.
            </span>
          </div>
          <Link
            href="/login"
            className="shrink-0 font-semibold text-amber-700 underline dark:text-amber-300"
          >
            Sign in as SecOps Admin →
          </Link>
        </div>

        {/* Compliance KPI Row */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Verified Grants</span>
                <FileCheck2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white">
                {overview.licensesIssued}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">Out of {overview.totalRequests} requests</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Violations Blocked</span>
                <ShieldAlert className="h-4 w-4 text-rose-500 dark:text-rose-400" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white">
                {overview.threatsBlocked}
              </div>
              <p className="mt-1 text-[11px] text-rose-600 dark:text-rose-400">
                {overview.replayAttacksBlocked} replay · {overview.invalidHmacBlocked} HMAC
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Edge Filter p99</span>
                <Gauge className="h-4 w-4 text-amber-500 dark:text-amber-400" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white">
                {overview.p99LatencyMs.toFixed(2)} ms
              </div>
              <p className="mt-1 text-[11px] text-slate-500">Avg {overview.avgLatencyMs.toFixed(2)} ms</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Device Posture</span>
                <Smartphone className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 dark:text-white">
                {overview.activeDevices} Active
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                {overview.revokedDevices} revoked · {overview.activeSessions} sessions
              </p>
            </CardContent>
          </Card>
        </section>

        {/* Telemetry Charts */}
        <TelemetryCharts series={series} overview={overview} />

        {/* Live Forensic Threat Stream with CSV / JSON Export */}
        <ThreatFeed
          events={events}
          streamConnected={streamConnected}
          paused={streamPaused}
          onTogglePause={() => setStreamPaused((p) => !p)}
          onSelectEvent={(ev) => setSelectedEvent(ev)}
        />

        {/* Read-Only X.509 Device Posture & Active Sessions */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                <CardTitle>Enrolled Apple Devices (Read-Only)</CardTitle>
              </div>
              <Badge variant="neutral">{devices.length} devices</Badge>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-white/[0.07]">
                    <th className="py-2 pr-3">Device</th>
                    <th className="py-2 pr-3">Serial</th>
                    <th className="py-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                  {devices.map((d) => (
                    <tr key={d.deviceId}>
                      <td className="py-2.5 pr-3 font-mono text-slate-900 dark:text-slate-100">
                        {d.deviceId}
                        <span className="block text-[10px] text-slate-500">{d.modelIdentifier}</span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                        {d.certSerial}
                      </td>
                      <td className="py-2.5 text-right">
                        <Badge variant={d.status === "REVOKED" ? "danger" : "success"}>
                          {d.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Issued FairPlay Sessions (Audit Trail)</CardTitle>
              <Badge variant="info">{sessions.length} recent</Badge>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              {sessions.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-white/5 dark:bg-[#060910]">
                  No sessions recorded yet.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-white/[0.07]">
                      <th className="py-2 pr-3">Device</th>
                      <th className="py-2 pr-3">Content</th>
                      <th className="py-2 text-right">Scheme</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                    {sessions.map((s) => (
                      <tr key={s.sessionId}>
                        <td className="py-2.5 pr-3 font-mono text-slate-900 dark:text-slate-100">{s.deviceId}</td>
                        <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-600 dark:text-slate-300">{s.contentId}</td>
                        <td className="py-2.5 text-right">
                          <Badge variant="info">{s.drmScheme}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </CardContent>
          </Card>
        </div>
      </main>

      <InspectorDrawer
        selectedEvent={selectedEvent}
        selectedDevice={null}
        onClose={() => setSelectedEvent(null)}
        onToggleRevoke={async () => {}}
      />
    </div>
  );
}
