"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Code2,
  Database,
  Fingerprint,
  KeyRound,
  Play,
  Repeat,
  ShieldCheck,
  Sparkles,
  Terminal,
  Zap,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { loadStoredOperator, type OperatorSession } from "@/lib/auth";
import type { DashboardOverview } from "@/types/sentinella";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8080";

const SWIFT_SNIPPET = `import SentinellaClient

let client = SentinellaClient(config: .init(
    baseURL: URL(string: "https://edge.sentinella.apple")!,
    deviceId: "iphone-17-pro-001",
    certSerial: "91D03DD29D5274D7",
    masterSeed: vaultSeed
))

// Derives HKDF-SHA256 key + signs canonical payload
let ckc = try await client.requestFairPlayLicense(
    contentId: "apple-vision-spatial-demo",
    spcData: fairPlaySpcPayload
)`;

const CURL_SNIPPET = `curl -X POST https://edge.sentinella.apple:8443/api/v1/drm/license \\
  --cert iphone-17-pro-001.crt --key iphone-17-pro-001.key \\
  -H "X-Device-Id: iphone-17-pro-001" \\
  -H "X-Timestamp: 1796653532" \\
  -H "X-Nonce: 8a1f-44c0-9b3e" \\
  -H "X-Signature: $HMAC_SHA256_HEX" \\
  -d '{"contentId":"apple-vision-spatial-demo","drmScheme":"FAIRPLAY_FPS"}'`;

const STACK_LOGOS = [
  "Apple FairPlay FPS",
  "Secure Enclave P-256",
  "Envoy TLS 1.3 mTLS",
  "Java 21 Virtual Threads",
  "BouncyCastle Crypto",
  "Redis 7 Lua",
  "Apache Cassandra",
  "HashiCorp Vault",
  "Redpanda Kafka",
  "Grafana k6",
];

const WATERFALL = [
  { stage: "01", name: "Redis Lua Token Bucket", time: "0.14 ms", status: "PASS" },
  { stage: "02", name: "Timestamp Skew Guard (±30s)", time: "0.02 ms", status: "PASS" },
  { stage: "03", name: "X.509 Chain & Redis CRL", time: "0.11 ms", status: "PASS" },
  { stage: "04", name: "Atomic Nonce Lock (SET NX)", time: "0.16 ms", status: "PASS" },
  { stage: "05", name: "Constant-Time HMAC-SHA256", time: "0.28 ms", status: "PASS" },
  { stage: "06", name: "FairPlay KSM AES-256-GCM", time: "0.95 ms", status: "CKC" },
];

export default function SentinellaLandingPage() {
  const [overview, setOverview] = useState<DashboardOverview | null>(null);
  const [operator, setOperator] = useState<OperatorSession | null>(null);
  const [codeTab, setCodeTab] = useState<"swift" | "curl">("swift");
  const [billing, setBilling] = useState<"monthly" | "annual">("annual");
  const [demoResult, setDemoResult] = useState<{
    scenario: string;
    status: number;
    body: string;
  } | null>(null);
  const [demoRunning, setDemoRunning] = useState<string | null>(null);

  useEffect(() => {
    const syncTimer = setTimeout(() => {
      setOperator(loadStoredOperator());
    }, 0);

    let active = true;
    fetch(`${API_BASE}/api/v1/dashboard/overview`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setOverview(data);
      })
      .catch(() => {});
    return () => {
      clearTimeout(syncTimer);
      active = false;
    };
  }, []);

  async function runLivePlayground(scenario: "VALID_FAIRPLAY" | "REPLAY_ATTACK") {
    setDemoRunning(scenario);
    try {
      const res = await fetch(`${API_BASE}/api/v1/simulator/dispatch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scenario, deviceId: "iphone-17-pro-001" }),
      });
      const data = await res.json();
      setDemoResult({
        scenario,
        status: data.httpStatus,
        body: data.response,
      });
      const ov = await fetch(`${API_BASE}/api/v1/dashboard/overview`, { cache: "no-store" });
      if (ov.ok) setOverview(await ov.json());
    } catch {
      setDemoResult({
        scenario,
        status: 503,
        body: JSON.stringify({ message: "Start Spring Boot on :8080 for live execution." }),
      });
    } finally {
      setDemoRunning(null);
    }
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden">
      {/* Ambient Aurora Backdrop */}
      <div className="pointer-events-none absolute inset-x-0 -top-40 -z-10 flex justify-center">
        <div className="h-[420px] w-[960px] rounded-full bg-gradient-to-r from-sky-500/20 via-indigo-500/20 to-emerald-500/15 blur-[130px]" />
      </div>

      {/* Top Glass Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/80 backdrop-blur-2xl dark:border-white/[0.08] dark:bg-[#05070C]/75">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-sky-500/35 bg-gradient-to-br from-sky-500/20 to-indigo-500/20 text-sky-600 dark:text-sky-300 shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <span className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                Sentinella <span className="text-sky-600 dark:text-sky-400">DRM</span>
              </span>
              <span className="ml-2 hidden rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-400 sm:inline-block">
                v2.4 Enterprise
              </span>
            </div>
          </div>

          <nav className="hidden items-center gap-7 text-xs font-medium text-slate-600 dark:text-slate-400 md:flex">
            <a href="#playground" className="hover:text-slate-950 dark:hover:text-white transition">Live Playground</a>
            <a href="#bento" className="hover:text-slate-950 dark:hover:text-white transition">Architecture</a>
            <a href="#apple" className="hover:text-slate-950 dark:hover:text-white transition">Apple SDK</a>
            <a href="#pricing" className="hover:text-slate-950 dark:hover:text-white transition">Deployment</a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            {operator ? (
              <Link
                href={operator.role === "AUDITOR" ? "/auditor" : "/console"}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300 transition"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400" />
                {operator.email} ({operator.role})
              </Link>
            ) : (
              <Link
                href="/login"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:bg-white/[0.04] dark:text-slate-200 dark:hover:bg-white/[0.09] transition"
              >
                <KeyRound className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                Operator Login
              </Link>
            )}
            <Link
              href={operator?.role === "AUDITOR" ? "/auditor" : "/console"}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-sky-500/20 dark:shadow-sky-950/60 hover:brightness-110 transition"
            >
              {operator?.role === "AUDITOR" ? "Open Auditor Portal" : "Launch SOC Console"}{" "}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-24 pt-14 sm:px-6 lg:px-8">
        {/* Hero */}
        <section className="mx-auto max-w-4xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }}
            className="inline-flex items-center gap-2 rounded-full border border-sky-500/30 bg-sky-500/10 px-4 py-1 text-xs font-medium text-sky-700 dark:text-sky-300 shadow-inner"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Hardware-Rooted DRM Security for Apple FairPlay &amp; Enterprise Media
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08 }}
            className="mt-6 bg-gradient-to-b from-slate-950 via-slate-800 to-slate-500 dark:from-white dark:via-slate-100 dark:to-slate-400 bg-clip-text text-4xl font-semibold tracking-tight text-transparent sm:text-6xl lg:text-[64px] lg:leading-[1.06]"
          >
            Zero-Trust DRM at Sub-Millisecond Scale.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.16 }}
            className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-slate-600 dark:text-slate-400 sm:text-base"
          >
            Authenticate every iPhone, Mac, and Apple TV with Envoy TLS 1.3 mTLS, BouncyCastle X.509 &amp; HMAC-SHA256 verification, atomic Redis Lua nonce locking, and Apache Cassandra audit durability.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.22 }}
            className="mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <Link
              href="/console"
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-3 text-xs font-semibold text-white shadow-xl hover:bg-slate-800 dark:bg-white dark:text-slate-950 dark:shadow-white/10 dark:hover:bg-slate-200 transition"
            >
              Open Live SOC Console <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-2xl border border-sky-500/35 bg-sky-500/10 px-5 py-3 text-xs font-semibold text-sky-700 hover:bg-sky-500/20 dark:text-sky-200 transition"
            >
              <KeyRound className="h-3.5 w-3.5" />
              SecOps Operator Portal
            </Link>
          </motion.div>
        </section>

        {/* Interactive Split-Pane Live Product Console Window */}
        <motion.section
          id="playground"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.28 }}
          className="mt-14 overflow-hidden rounded-3xl border border-slate-200 bg-white/95 shadow-[0_24px_80px_-20px_rgba(15,23,42,0.18)] backdrop-blur-2xl dark:border-white/15 dark:bg-[#080B13]/95 dark:shadow-[0_30px_100px_-20px_rgba(56,189,248,0.22)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/80 px-5 py-3 dark:border-white/[0.08] dark:bg-white/[0.02]">
            <div className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full bg-rose-500/80" />
              <span className="h-3 w-3 rounded-full bg-amber-400/80" />
              <span className="h-3 w-3 rounded-full bg-emerald-400/80" />
              <span className="ml-3 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                sentinella-edge · /api/v1/drm/license
              </span>
            </div>

            <Badge variant={overview ? "success" : "neutral"}>
              <span className={`h-1.5 w-1.5 rounded-full ${overview ? "bg-emerald-500 dark:bg-emerald-400 animate-pulse" : "bg-slate-400"}`} />
              {overview ? `Live Engine · ${overview.licensesIssued} Grants / ${overview.threatsBlocked} Blocks` : "Connecting :8080"}
            </Badge>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Left: Swift SDK / cURL Code */}
            <div className="border-b border-slate-200 p-5 dark:border-white/[0.08] lg:col-span-6 lg:border-b-0 lg:border-r">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-100 p-1 text-[11px] dark:border-white/10 dark:bg-black/40">
                  <button
                    onClick={() => setCodeTab("swift")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition cursor-pointer ${
                      codeTab === "swift"
                        ? "bg-white text-sky-700 shadow-xs dark:bg-sky-500/20 dark:text-sky-300"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    <Code2 className="h-3.5 w-3.5" /> Apple Swift SDK
                  </button>
                  <button
                    onClick={() => setCodeTab("curl")}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-medium transition cursor-pointer ${
                      codeTab === "curl"
                        ? "bg-white text-sky-700 shadow-xs dark:bg-sky-500/20 dark:text-sky-300"
                        : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                    }`}
                  >
                    <Terminal className="h-3.5 w-3.5" /> Envoy mTLS cURL
                  </button>
                </div>
                <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">HKDF-SHA256</span>
              </div>

              <pre className="overflow-x-auto rounded-2xl border border-slate-200 bg-slate-900 p-4 font-mono text-[11px] leading-relaxed text-sky-100 dark:border-white/[0.07] dark:bg-[#04060A]">
                {codeTab === "swift" ? SWIFT_SNIPPET : CURL_SNIPPET}
              </pre>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  onClick={() => void runLivePlayground("VALID_FAIRPLAY")}
                  disabled={demoRunning !== null}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-white dark:text-slate-950 hover:bg-emerald-600 dark:hover:bg-emerald-400 transition cursor-pointer disabled:opacity-60"
                >
                  <Play className="h-3.5 w-3.5" />
                  {demoRunning === "VALID_FAIRPLAY" ? "Issuing FairPlay CKC..." : "Run Live FairPlay Grant"}
                </button>
                <button
                  onClick={() => void runLivePlayground("REPLAY_ATTACK")}
                  disabled={demoRunning !== null}
                  className="inline-flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-500/20 dark:bg-rose-500/15 dark:text-rose-200 transition cursor-pointer disabled:opacity-60"
                >
                  <Repeat className="h-3.5 w-3.5" />
                  {demoRunning === "REPLAY_ATTACK" ? "Testing Replay Block..." : "Simulate Replay Attack"}
                </button>
              </div>
            </div>

            {/* Right: Live 6-Stage Execution Trace & Output */}
            <div className="p-5 lg:col-span-6 space-y-4 bg-slate-50/70 dark:bg-[#060910]/60">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">Real-Time 6-Stage Filter Execution</span>
                <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">p99 &lt; 2.0 ms</span>
              </div>

              <div className="space-y-1.5">
                {WATERFALL.map((w, idx) => {
                  const isReplayBlock = demoResult?.scenario === "REPLAY_ATTACK" && idx === 3;
                  const isSkipped = demoResult?.scenario === "REPLAY_ATTACK" && idx > 3;
                  return (
                    <div
                      key={w.stage}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-[11px] ${
                        isReplayBlock
                          ? "border-rose-500/45 bg-rose-500/15 text-rose-700 dark:text-rose-200"
                          : isSkipped
                          ? "border-slate-200 bg-slate-100/70 text-slate-400 dark:border-white/5 dark:bg-white/[0.01] dark:text-slate-500"
                          : "border-slate-200 bg-white text-slate-800 dark:border-white/[0.07] dark:bg-white/[0.02] dark:text-slate-200"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono text-slate-400 dark:text-slate-500">{w.stage}</span>
                        <span>{w.name}</span>
                      </div>
                      <div className="flex items-center gap-2.5 font-mono">
                        <span className="text-slate-500 dark:text-slate-400">{w.time}</span>
                        <span
                          className={
                            isReplayBlock
                              ? "text-rose-600 dark:text-rose-400 font-semibold"
                              : isSkipped
                              ? "text-slate-400 dark:text-slate-600"
                              : "text-emerald-600 dark:text-emerald-400 font-semibold"
                          }
                        >
                          {isReplayBlock ? "BLOCKED" : isSkipped ? "SKIPPED" : w.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-slate-900 p-3.5 font-mono text-[11px] dark:border-white/10 dark:bg-[#04060A]">
                <div className="mb-1.5 flex items-center justify-between text-slate-400">
                  <span>{demoResult ? `Response · ${demoResult.scenario}` : "Click Run Live FairPlay Grant to inspect CKC payload"}</span>
                  {demoResult && (
                    <Badge variant={demoResult.status === 200 ? "success" : "danger"}>
                      HTTP {demoResult.status}
                    </Badge>
                  )}
                </div>
                <pre className="max-h-28 overflow-auto whitespace-pre-wrap break-all text-slate-200">
                  {demoResult
                    ? demoResult.body
                    : '{"status":"READY","cipherSuite":"AES-256-GCM","attestation":"SECURE_ENCLAVE"}'}
                </pre>
              </div>
            </div>
          </div>
        </motion.section>

        {/* Stack Ecosystem Strip */}
        <section className="mt-14">
          <p className="text-center text-[11px] font-medium uppercase tracking-[0.2em] text-slate-500">
            Powered by Production-Grade Security &amp; Distributed Systems
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            {STACK_LOGOS.map((item) => (
              <span
                key={item}
                className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs dark:border-white/[0.08] dark:bg-white/[0.025] dark:text-slate-300"
              >
                {item}
              </span>
            ))}
          </div>
        </section>

        {/* Bento Architecture Showcase */}
        <section id="bento" className="mt-20 space-y-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <Badge variant="info">Enterprise Bento</Badge>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
                Built like an Apple security control plane.
              </h2>
            </div>
            <Link href="/console" className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline">
              Explore live telemetry in Console →
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="rounded-3xl border border-slate-200 bg-gradient-to-br from-white to-sky-50/70 p-6 shadow-sm dark:border-white/[0.08] dark:from-[#0F172A]/90 dark:to-[#070A12] lg:col-span-7">
              <div className="flex items-center justify-between">
                <Activity className="h-5 w-5 text-sky-600 dark:text-sky-400" />
                <Badge variant="info">Sub-Millisecond Edge</Badge>
              </div>
              <h3 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">
                5-Stage Cheap-to-Expensive Filter Chain
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400 sm:text-sm">
                Rate limiting and timestamp skew reject abusive traffic in microseconds via Redis Lua before BouncyCastle ever computes HMAC-SHA256 or AES-256-GCM wrapping.
              </p>
              <div className="mt-6 grid grid-cols-3 gap-3 text-center">
                <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/[0.07] dark:bg-black/30">
                  <div className="font-mono text-lg font-semibold text-slate-900 dark:text-white">0.11ms</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Replay Block</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/[0.07] dark:bg-black/30">
                  <div className="font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400">256-bit</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">AES-GCM CKC</div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-white/[0.07] dark:bg-black/30">
                  <div className="font-mono text-lg font-semibold text-sky-600 dark:text-sky-400">TLS 1.3</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Envoy mTLS</div>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-[#090D16] lg:col-span-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <KeyRound className="h-5 w-5 text-purple-600 dark:text-purple-400" />
                  <Badge variant="warning">Zero-Trust RBAC</Badge>
                </div>
                <h3 className="mt-4 text-xl font-semibold text-slate-900 dark:text-white">
                  SecOps Operator Authentication
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  Every X.509 enrollment and Redis CRL revocation requires a signed `SECOPS_ADMIN` Bearer JWT with full operator audit attribution.
                </p>
              </div>
              <Link
                href="/login"
                className="mt-6 inline-flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-white dark:hover:bg-white/[0.08] transition"
              >
                <span>Sign In as SecOps Operator</span>
                <ArrowRight className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              </Link>
            </div>

            <div id="apple" className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-[#090D16] lg:col-span-4">
              <Fingerprint className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">Native Apple Swift SDK</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Includes a verified Swift 5.9+ Package using `CryptoKit` HKDF-SHA256 &amp; Secure Enclave `SecKey` ECDSA P-256 hardware key generation.
              </p>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-[#090D16] lg:col-span-4">
              <Database className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">Cassandra + Redis Lua</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Time-bucketed Cassandra partitions store millions of device sessions and sharded audit logs, paired with sub-millisecond Redis Lua scripts.
              </p>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-white/[0.08] dark:bg-[#090D16] lg:col-span-4">
              <Zap className="h-5 w-5 text-amber-500 dark:text-amber-400" />
              <h3 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">Prometheus &amp; Grafana</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Exposes live Micrometer histograms at `/actuator/prometheus` with prebuilt Grafana panels and Grafana `k6` load benchmarks.
              </p>
            </div>
          </div>
        </section>

        {/* Deployment & Pricing */}
        <section id="pricing" className="mt-20 space-y-6">
          <div className="flex flex-col items-center text-center gap-3">
            <Badge variant="neutral">Deployment Tiers</Badge>
            <h2 className="text-2xl font-semibold text-slate-900 dark:text-white sm:text-3xl">
              Scale from Dev Sandbox to Sovereign HSM
            </h2>
            <div className="mt-1 inline-flex rounded-full border border-slate-200 bg-slate-100 p-1 text-xs dark:border-white/10 dark:bg-white/[0.03]">
              <button
                onClick={() => setBilling("monthly")}
                className={`rounded-full px-3.5 py-1 font-medium transition cursor-pointer ${
                  billing === "monthly"
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Monthly
              </button>
              <button
                onClick={() => setBilling("annual")}
                className={`rounded-full px-3.5 py-1 font-medium transition cursor-pointer ${
                  billing === "annual"
                    ? "bg-slate-900 text-white dark:bg-white dark:text-slate-950"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                Annual (Save 20%)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            {[
              {
                name: "Cloud Edge",
                price: billing === "annual" ? "$390" : "$490",
                cadence: "/mo",
                desc: "Envoy mTLS + FairPlay KSM for streaming & spatial video startups.",
                bullets: ["5M FairPlay grants / month", "Redis Lua replay protection", "Real-time SSE threat feed"],
                featured: false,
              },
              {
                name: "Apple Enterprise VPC",
                price: billing === "annual" ? "$1,920" : "$2,400",
                cadence: "/mo",
                desc: "Dedicated Cassandra cluster, Vault Transit HSM & 99.995% SLA.",
                bullets: ["Unlimited Secure Enclave devices", "Kafka + Cassandra audit cluster", "Sub-2ms p99 license issuance"],
                featured: true,
              },
              {
                name: "Air-Gapped Sovereign",
                price: "Custom",
                cadence: "",
                desc: "On-prem FIPS 140-3 Level 3 HSM deployment for studios & OEMs.",
                bullets: ["Dedicated HSM root ceremony", "Custom FairPlay ASK wrapping", "24/7 SecOps engineering support"],
                featured: false,
              },
            ].map((tier) => (
              <div
                key={tier.name}
                className={`flex flex-col justify-between rounded-3xl border p-6 ${
                  tier.featured
                    ? "border-sky-500/45 bg-gradient-to-b from-sky-500/10 to-white shadow-xl dark:to-[#090D16] dark:shadow-2xl dark:shadow-sky-950/40"
                    : "border-slate-200 bg-white shadow-sm dark:border-white/[0.08] dark:bg-[#090D16]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">{tier.name}</h3>
                    {tier.featured && <Badge variant="info">Most Popular</Badge>}
                  </div>
                  <div className="mt-3 flex items-baseline gap-1">
                    <span className="font-mono text-3xl font-semibold text-slate-900 dark:text-white">{tier.price}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">{tier.cadence}</span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{tier.desc}</p>
                  <ul className="mt-5 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                    {tier.bullets.map((b) => (
                      <li key={b} className="flex items-center gap-2">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 dark:text-emerald-400 shrink-0" />
                        {b}
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/console"
                  className={`mt-6 inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold transition ${
                    tier.featured
                      ? "bg-sky-500 text-white dark:text-slate-950 hover:bg-sky-600 dark:hover:bg-sky-400"
                      : "border border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:hover:bg-white/[0.08]"
                  }`}
                >
                  Launch Console <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
