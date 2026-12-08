"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/ThemeToggle";
import { saveStoredOperator } from "@/lib/auth";

const API_BASE = process.env.NEXT_PUBLIC_API_BASE || "http://127.0.0.1:8080";

export default function SentinellaLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("secops@sentinella.apple");
  const [password, setPassword] = useState("Sentinella!2026");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        setError("Invalid operator credentials. Select a demo role below or check your password.");
        setLoading(false);
        return;
      }
      const data = await res.json();
      saveStoredOperator({
        token: data.token,
        email: data.email,
        role: data.role,
      });
      if (data.role === "AUDITOR") {
        router.push("/auditor");
      } else {
        router.push("/console");
      }
    } catch {
      setError("Cannot reach Sentinella Auth Engine on :8080. Start the Spring Boot backend first.");
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-12">
      {/* Left Showcase Panel */}
      <div className="relative hidden lg:flex lg:col-span-6 flex-col justify-between overflow-hidden border-r border-slate-200 bg-gradient-to-br from-sky-50 via-white to-indigo-50 p-10 dark:border-white/[0.08] dark:from-[#091122] dark:via-[#060911] dark:to-[#05070C]">
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-sky-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-indigo-500/15 blur-3xl" />

        <div className="relative z-10 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-sky-500/30 bg-sky-500/15 text-sky-600 dark:text-sky-300">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                Sentinella <span className="text-sky-600 dark:text-sky-400">DRM</span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">Zero-Trust Control Plane</div>
            </div>
          </Link>
          <Badge variant="info">RBAC · HS256 JWT</Badge>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="relative z-10 space-y-6"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            Apple FairPlay &amp; X.509 Certificate Authority
          </div>
          <h2 className="text-4xl font-semibold tracking-tight text-slate-900 dark:text-white leading-tight">
            Cryptographic governance for every Apple device on your edge.
          </h2>
          <p className="max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Authenticate as a SecOps Administrator to issue ECDSA P-256 device certificates, push instant Redis CRL revocations, and inspect real-time FairPlay KSM forensic traces.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 backdrop-blur-xl dark:border-white/[0.08] dark:bg-white/[0.03]">
              <Fingerprint className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <div className="mt-2.5 text-xs font-semibold text-slate-900 dark:text-white">ROLE_SECOPS_ADMIN</div>
              <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                Full X.509 enrollment, Redis CRL revocation &amp; key lifecycle control
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white/80 p-4 backdrop-blur-xl dark:border-white/[0.08] dark:bg-white/[0.03]">
              <Lock className="h-5 w-5 text-purple-600 dark:text-purple-400" />
              <div className="mt-2.5 text-xs font-semibold text-slate-900 dark:text-white">ROLE_AUDITOR</div>
              <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                Read-only forensic inspection, CSV/JSON compliance exports &amp; telemetry
              </div>
            </div>
          </div>
        </motion.div>

        <div className="relative z-10 flex items-center justify-between border-t border-slate-200 pt-5 text-xs text-slate-500 dark:border-white/[0.08]">
          <span>Protected by Envoy mTLS + Java 21 Spring Security</span>
          <span className="font-mono text-slate-600 dark:text-slate-400">TLSv1.3 · P-256</span>
        </div>
      </div>

      {/* Right Login Card */}
      <div className="flex lg:col-span-6 flex-col justify-center px-6 py-12 sm:px-12">
        <div className="mx-auto w-full max-w-md space-y-7">
          <div className="flex items-center justify-between gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Showcase
            </Link>
            <div className="flex items-center gap-2.5">
              <ThemeToggle />
              <Link
                href="/auditor"
                className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline"
              >
                Auditor View →
              </Link>
            </div>
          </div>

          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Sign in to Sentinella SOC
            </h1>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">
              Attach your operator identity for X.509 certificate issuance and CRL enforcement.
            </p>
          </div>

          {/* 1-Click Role Switcher Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setEmail("secops@sentinella.apple");
                setPassword("Sentinella!2026");
                setError(null);
              }}
              className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                email === "secops@sentinella.apple"
                  ? "border-sky-500/50 bg-sky-500/15"
                  : "border-slate-200 bg-white hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.02] dark:hover:bg-white/[0.05]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">SecOps Admin</span>
                <Badge variant="info">Full Access</Badge>
              </div>
              <div className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                secops@sentinella.apple
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setEmail("auditor@sentinella.apple");
                setPassword("Auditor!2026");
                setError(null);
              }}
              className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                email === "auditor@sentinella.apple"
                  ? "border-amber-500/50 bg-amber-500/15"
                  : "border-slate-200 bg-white hover:bg-slate-50 dark:border-white/10 dark:bg-white/[0.02] dark:hover:bg-white/[0.05]"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">SOC Auditor</span>
                <Badge variant="warning">Read Only</Badge>
              </div>
              <div className="mt-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate">
                auditor@sentinella.apple
              </div>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Operator Login ID (Email)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 outline-none focus:border-sky-500/60 dark:border-white/10 dark:bg-[#0A0E17] dark:text-white transition"
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 pr-10 font-mono text-xs text-slate-900 outline-none focus:border-sky-500/60 dark:border-white/10 dark:bg-[#0A0E17] dark:text-white transition"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label="Toggle password visibility"
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 py-3 text-xs font-semibold text-white shadow-lg shadow-sky-500/20 dark:shadow-sky-950/50 hover:brightness-110 transition cursor-pointer disabled:opacity-60"
            >
              <KeyRound className="h-4 w-4" />
              {loading ? "Verifying Credentials..." : "Sign In & Enter SOC Console"}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <p className="text-center text-[11px] text-slate-500">
            Session token is signed with HKDF-HMAC-SHA256 and expires in 60 minutes.
          </p>
        </div>
      </div>
    </div>
  );
}
