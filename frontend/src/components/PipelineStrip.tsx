"use client";

import { useState } from "react";
import { ArrowRight, Database, KeyRound, Lock, Shield, Zap } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";

const STAGES = [
  {
    step: "01",
    title: "Envoy mTLS",
    detail: "TLS 1.3 + X.509 Chain",
    tone: "text-sky-700 dark:text-sky-300 border-sky-500/30 bg-sky-500/10",
    spec: "Terminates TLS 1.3 with ECDSA P-256 Root CA and injects verified X-Client-Cert-Serial header.",
    sla: "< 0.4 ms edge",
  },
  {
    step: "02",
    title: "Rate Limiter",
    detail: "Redis Lua Token Bucket",
    tone: "text-amber-700 dark:text-amber-300 border-amber-500/30 bg-amber-500/10",
    spec: "Executes lua/token_bucket.lua per device+IP before touching crypto CPU. Rejects bursts with HTTP 429.",
    sla: "< 0.2 ms",
  },
  {
    step: "03",
    title: "Timestamp Guard",
    detail: "±30s Replay Skew",
    tone: "text-orange-700 dark:text-orange-300 border-orange-500/30 bg-orange-500/10",
    spec: "Validates X-Timestamp epoch seconds within ±30s window so expired requests never reach Redis.",
    sla: "< 0.02 ms",
  },
  {
    step: "04",
    title: "X.509 + CRL",
    detail: "Redis Revoked Serials",
    tone: "text-indigo-700 dark:text-indigo-300 border-indigo-500/30 bg-indigo-500/10",
    spec: "Checks serial against Redis Set crl:revoked and Cassandra device_registry status. Blocks with HTTP 403.",
    sla: "< 0.2 ms",
  },
  {
    step: "05",
    title: "Nonce Lock",
    detail: "Atomic SET NX EX 60",
    tone: "text-rose-700 dark:text-rose-300 border-rose-500/30 bg-rose-500/10",
    spec: "Executes lua/nonce_lock.lua (SET nonce:{dev}:{nonce} 1 NX PX 60000). Duplicate nonces trigger HTTP 401.",
    sla: "< 0.2 ms",
  },
  {
    step: "06",
    title: "HMAC-SHA256",
    detail: "Constant-Time Verify",
    tone: "text-purple-700 dark:text-purple-300 border-purple-500/30 bg-purple-500/10",
    spec: "Derives device secret via HKDF-SHA256 and verifies METHOD+URI+TS+NONCE+DEVICE+BODY_SHA256 via MessageDigest.isEqual.",
    sla: "< 0.3 ms",
  },
  {
    step: "07",
    title: "FairPlay-style License",
    detail: "AES-256-GCM CKC Grant",
    tone: "text-emerald-700 dark:text-emerald-300 border-emerald-500/30 bg-emerald-500/10",
    spec: "Wraps 256-bit Content Encryption Key with BouncyCastle AES-256-GCM, caches token in Redis, logs to Cassandra & Kafka (simulated in demo mode).",
    sla: "~1.6 ms (local)",
  },
];

export function PipelineStrip({ infraMode }: { infraMode: string }) {
  const [selectedStep, setSelectedStep] = useState<string>("05");
  const activeStage = STAGES.find((s) => s.step === selectedStep) ?? STAGES[0];

  return (
    <Card>
      <CardHeader className="flex-wrap gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
            <Shield className="h-4 w-4" />
          </div>
          <div>
            <CardTitle>Sentinella Defense-in-Depth Filter Pipeline</CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any stage to inspect its enforcement rule and latency budget
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="info">Java 21 Virtual Threads</Badge>
          <Badge variant="neutral">Mode: {infraMode}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {STAGES.map((stage, idx) => {
            const selected = stage.step === selectedStep;
            return (
              <div key={stage.step} className="flex items-center gap-2">
                <button
                  onClick={() => setSelectedStep(stage.step)}
                  className={`rounded-xl border px-3 py-2 text-left transition-all cursor-pointer ${stage.tone} ${
                    selected ? "ring-2 ring-sky-500/60 scale-[1.02]" : "opacity-85 hover:opacity-100"
                  }`}
                >
                  <div className="font-mono text-[10px] opacity-75">STAGE {stage.step}</div>
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">{stage.title}</div>
                  <div className="text-[11px] opacity-90">{stage.detail}</div>
                </button>
                {idx < STAGES.length - 1 && (
                  <ArrowRight className="hidden h-3.5 w-3.5 text-slate-400 dark:text-slate-600 sm:block" />
                )}
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs dark:border-white/[0.08] dark:bg-[#060910] sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-mono text-sky-600 dark:text-sky-400">STAGE {activeStage.step} · {activeStage.title}: </span>
            <span className="text-slate-700 dark:text-slate-300">{activeStage.spec}</span>
          </div>
          <Badge variant="info" className="shrink-0 font-mono">
            SLA {activeStage.sla}
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-0.5 text-xs md:grid-cols-4">
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-white/[0.06] dark:bg-white/[0.02]">
            <Zap className="h-4 w-4 text-rose-500 dark:text-rose-400" />
            <div>
              <div className="font-medium text-slate-800 dark:text-slate-200">Redis 7 + Lua</div>
              <div className="text-[11px] text-slate-500">Nonces, Rate Limit, CRL</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-white/[0.06] dark:bg-white/[0.02]">
            <Database className="h-4 w-4 text-sky-600 dark:text-sky-400" />
            <div>
              <div className="font-medium text-slate-800 dark:text-slate-200">Apache Cassandra</div>
              <div className="text-[11px] text-slate-500">Devices, Sessions, Audit</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-white/[0.06] dark:bg-white/[0.02]">
            <KeyRound className="h-4 w-4 text-purple-600 dark:text-purple-400" />
            <div>
              <div className="font-medium text-slate-800 dark:text-slate-200">HashiCorp Vault</div>
              <div className="text-[11px] text-slate-500">KV v2 + Transit KEK</div>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 dark:border-white/[0.06] dark:bg-white/[0.02]">
            <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <div>
              <div className="font-medium text-slate-800 dark:text-slate-200">BouncyCastle</div>
              <div className="text-[11px] text-slate-500">X.509, HKDF, AES-GCM</div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
