"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Fingerprint,
  Flame,
  KeyRound,
  Play,
  Repeat,
  ShieldAlert,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import type { DeviceRecord, SimulatorResult } from "@/types/sentinella";

const SCENARIOS = [
  {
    id: "VALID_FAIRPLAY",
    label: "FairPlay License Request",
    sub: "Valid X.509 + Nonce + HMAC-SHA256",
    icon: CheckCircle2,
    tone: "border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300",
  },
  {
    id: "REPLAY_ATTACK",
    label: "Simulate Replay Attack",
    sub: "Duplicate X-Nonce -> Redis SET NX Block",
    icon: Repeat,
    tone: "border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300",
  },
  {
    id: "INVALID_HMAC",
    label: "Tampered HMAC Signature",
    sub: "Modified payload -> Constant-Time Reject",
    icon: KeyRound,
    tone: "border-amber-500/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-300",
  },
  {
    id: "TIMESTAMP_SKEW",
    label: "Timestamp Skew (>30s)",
    sub: "Stale X-Timestamp -> Edge Reject",
    icon: Clock,
    tone: "border-orange-500/35 bg-orange-500/10 hover:bg-orange-500/20 text-orange-700 dark:text-orange-300",
  },
  {
    id: "INVALID_CERT",
    label: "Forged X.509 Serial",
    sub: "Unrecognized Device Cert -> Filter Block",
    icon: Fingerprint,
    tone: "border-purple-500/35 bg-purple-500/10 hover:bg-purple-500/20 text-purple-700 dark:text-purple-300",
  },
] as const;

export function AttackSimulator({
  devices,
  backendOnline,
  externalResult,
  onDispatch,
  onRunBurst,
}: {
  devices: DeviceRecord[];
  backendOnline: boolean;
  externalResult?: SimulatorResult | null;
  onDispatch: (scenario: string, deviceId: string) => Promise<SimulatorResult>;
  onRunBurst: (deviceId: string) => Promise<void>;
}) {
  const [selectedDevice, setSelectedDevice] = useState<string>(
    devices[0]?.deviceId ?? "iphone-17-pro-001"
  );
  const [running, setRunning] = useState<string | null>(null);
  const [localResult, setLocalResult] = useState<SimulatorResult | null>(null);
  const [copied, setCopied] = useState(false);

  const lastResult = externalResult ?? localResult ?? null;
  const activeDevice =
    devices.find((d) => d.deviceId === selectedDevice)?.deviceId ??
    devices[0]?.deviceId ??
    "iphone-17-pro-001";

  async function runScenario(scenario: string) {
    setRunning(scenario);
    try {
      const res = await onDispatch(scenario, activeDevice);
      setLocalResult({ ...res, executedAt: new Date().toLocaleTimeString() });
    } finally {
      setRunning(null);
    }
  }

  async function triggerBurst() {
    setRunning("BURST");
    try {
      await onRunBurst(activeDevice);
    } finally {
      setRunning(null);
    }
  }

  async function copyResponse() {
    if (!lastResult) return;
    await navigator.clipboard.writeText(lastResult.response);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <Card>
      <CardHeader className="flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <CardTitle>5-Stage Security Filter &amp; FairPlay Attack Simulator</CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Fire live signed requests or adversarial attacks through Spring Security + BouncyCastle
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Target Apple Device"
            value={activeDevice}
            onChange={(e) => setSelectedDevice(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-mono text-slate-800 outline-none focus:border-sky-500/50 dark:border-white/10 dark:bg-[#070A11] dark:text-slate-200"
          >
            {devices.map((d) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.deviceId} ({d.modelIdentifier})
              </option>
            ))}
          </select>
          <button
            onClick={triggerBurst}
            disabled={!backendOnline || running !== null}
            className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/35 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-700 hover:bg-sky-500/25 dark:text-sky-200 disabled:opacity-50 transition cursor-pointer"
          >
            <Flame className={`h-3.5 w-3.5 text-amber-500 dark:text-amber-400 ${running === "BURST" ? "animate-spin" : ""}`} />
            {running === "BURST" ? "Running 10x Burst..." : "Run 10x Mixed Burst"}
          </button>
          <Badge variant={backendOnline ? "success" : "warning"}>
            {backendOnline ? "Live Spring Boot" : "Preview Mode"}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {SCENARIOS.map((s) => {
            const Icon = s.icon;
            const isRunning = running === s.id;
            return (
              <button
                key={s.id}
                onClick={() => runScenario(s.id)}
                disabled={running !== null}
                className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition-all cursor-pointer disabled:opacity-50 ${s.tone}`}
              >
                <div className="flex items-center justify-between">
                  <Icon className="h-4 w-4" />
                  <Play className={`h-3.5 w-3.5 opacity-60 group-hover:opacity-100 ${isRunning ? "animate-pulse" : ""}`} />
                </div>
                <div className="mt-3">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{s.label}</div>
                  <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400 leading-snug">{s.sub}</div>
                </div>
              </button>
            );
          })}
        </div>

        {lastResult && (
          <div className="rounded-xl border border-slate-200 bg-slate-900 p-3.5 font-mono text-xs text-slate-100 dark:border-white/10 dark:bg-[#05070C]">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-slate-400">
                <span>
                  Scenario: <span className="text-slate-100">{lastResult.scenario}</span>
                </span>
                {lastResult.executedAt && (
                  <span className="text-[11px] text-slate-500">· {lastResult.executedAt}</span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={copyResponse}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-white/10 cursor-pointer"
                >
                  {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copied ? "Copied" : "Copy"}
                </button>
                <Badge variant={lastResult.httpStatus === 200 ? "success" : "danger"}>
                  HTTP {lastResult.httpStatus}
                </Badge>
              </div>
            </div>
            <pre className="overflow-x-auto whitespace-pre-wrap break-all text-[11px] text-slate-200">
              {lastResult.response}
            </pre>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
