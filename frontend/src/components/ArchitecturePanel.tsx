"use client";

import { useState } from "react";
import { Check, Copy, Database, FileCode2, Lock, Server } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";

const REDIS_LUA_SNIPPET = `-- Atomic One-Time Nonce Lock (lua/nonce_lock.lua)
local result = redis.call("SET", KEYS[1], "1", "NX", "PX", tonumber(ARGV[1]))
if result then return 1 end
return 0

-- Atomic Token Bucket Rate Limiter (lua/token_bucket.lua)
local bucket = redis.call("HMGET", KEYS[1], "tokens", "last_refill")
-- Refills elapsed tokens & enforces burst capacity in <0.2ms`;

const CASSANDRA_CQL_SNIPPET = `CREATE TABLE sentinella_drm.security_threat_events (
    bucket_day  text,
    shard_id    int,
    event_time  timestamp,
    event_id    uuid,
    device_id   text,
    threat_type text,
    severity    text,
    latency_ms  double,
    PRIMARY KEY ((bucket_day, shard_id), event_time, event_id)
) WITH CLUSTERING ORDER BY (event_time DESC, event_id DESC)
  AND default_time_to_live = 2592000;`;

const ENVOY_MTLS_SNIPPET = `transport_socket:
  name: envoy.transport_sockets.tls
  typed_config:
    require_client_certificate: true
    common_tls_context:
      tls_params:
        tls_minimum_protocol_version: TLSv1_3
      validation_context:
        trusted_ca:
          filename: "/etc/envoy/certs/ca.crt"`;

export function ArchitecturePanel() {
  const [activeTab, setActiveTab] = useState<"lua" | "cql" | "envoy">("lua");
  const [copied, setCopied] = useState(false);

  const snippet =
    activeTab === "lua"
      ? REDIS_LUA_SNIPPET
      : activeTab === "cql"
      ? CASSANDRA_CQL_SNIPPET
      : ENVOY_MTLS_SNIPPET;

  async function copyCode() {
    await navigator.clipboard.writeText(snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card>
          <CardContent className="pt-5 space-y-2">
            <div className="flex items-center justify-between">
              <Server className="h-5 w-5 text-sky-600 dark:text-sky-400" />
              <Badge variant="info">Edge TLS 1.3</Badge>
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Envoy mTLS Gateway</div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Terminates mutual TLS using ECDSA P-256 Root CA and forwards verified X.509 serial headers to Spring Boot.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 space-y-2">
            <div className="flex items-center justify-between">
              <Lock className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <Badge variant="success">Java 21 + BouncyCastle</Badge>
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">FairPlay-Style License &amp; HKDF</div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Virtual Threads process non-blocking license grants while HashiCorp Vault Transit protects master seeds.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5 space-y-2">
            <div className="flex items-center justify-between">
              <Database className="h-5 w-5 text-purple-600 dark:text-purple-400" />
              <Badge variant="neutral">Time-Bucketed</Badge>
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Cassandra + Redis + Kafka</div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Redis handles atomic Lua nonces &amp; CRL sets; Cassandra persists sharded audit logs; Redpanda streams live events.
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex-wrap gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <FileCode2 className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Production Infrastructure Blueprints</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Inspect the live Redis Lua, Cassandra CQL, and Envoy mTLS configurations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "lua", label: "Redis Lua" },
                { id: "cql", label: "Cassandra CQL" },
                { id: "envoy", label: "Envoy mTLS" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                  activeTab === t.id
                    ? "bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-500/30"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200 border border-transparent"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <div className="relative">
            <button
              onClick={copyCode}
              className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-lg border border-white/10 bg-slate-800 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
            <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-900 p-4 font-mono text-xs text-sky-100 leading-relaxed dark:border-white/10 dark:bg-[#05070C]">
              {snippet}
            </pre>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
