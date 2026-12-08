"use client";

import { useState } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SkipForward,
  X,
  XCircle,
} from "lucide-react";
import { Badge } from "./ui/badge";
import type { DeviceRecord, SecurityThreatEvent, ThreatType } from "@/types/sentinella";

const PIPELINE_STEPS = [
  { id: "RATE_LIMIT", label: "Stage 1 · Redis Lua Token Bucket" },
  { id: "TIMESTAMP_SKEW", label: "Stage 2 · Timestamp Skew Guard (±30s)" },
  { id: "REVOKED_CERT", label: "Stage 3 · X.509 & Redis CRL Check" },
  { id: "REPLAY_ATTACK", label: "Stage 4 · Atomic Nonce Lock (SET NX)" },
  { id: "INVALID_HMAC", label: "Stage 5 · Constant-Time HMAC-SHA256" },
] as const;

function getFailureStageIndex(type: ThreatType): number {
  switch (type) {
    case "RATE_LIMIT":
      return 0;
    case "TIMESTAMP_SKEW":
      return 1;
    case "REVOKED_CERT":
    case "INVALID_CERT":
      return 2;
    case "REPLAY_ATTACK":
      return 3;
    case "INVALID_HMAC":
      return 4;
    default:
      return -1;
  }
}

export function InspectorDrawer({
  selectedEvent,
  selectedDevice,
  onClose,
  onToggleRevoke,
}: {
  selectedEvent: SecurityThreatEvent | null;
  selectedDevice: DeviceRecord | null;
  onClose: () => void;
  onToggleRevoke: (deviceId: string, currentlyRevoked: boolean) => Promise<void>;
}) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!selectedEvent && !selectedDevice) return null;

  async function copyText(key: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // clipboard unavailable
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm">
      <div className="flex h-full w-full max-w-lg flex-col border-l border-slate-200 bg-white dark:border-white/10 dark:bg-[#080B12] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-white/[0.08]">
          <div className="flex items-center gap-2.5">
            {selectedEvent ? (
              <ShieldAlert className="h-5 w-5 text-sky-600 dark:text-sky-400" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            )}
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {selectedEvent ? "Forensic Event Inspector" : "Apple Device X.509 Inspector"}
              </h2>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {selectedEvent ? selectedEvent.eventId : selectedDevice?.deviceId}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close inspector"
            className="rounded-lg border border-slate-200 bg-slate-100 p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {selectedEvent && (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-white/10 dark:bg-white/[0.02]">
                <div className="flex items-center justify-between">
                  <Badge
                    variant={
                      selectedEvent.threatType === "LICENSE_ISSUED"
                        ? "success"
                        : selectedEvent.severity === "CRITICAL" || selectedEvent.severity === "HIGH"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {selectedEvent.threatType}
                  </Badge>
                  <span className="font-mono text-sky-600 dark:text-sky-300">
                    {selectedEvent.latencyMs.toFixed(2)} ms
                  </span>
                </div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{selectedEvent.message}</p>
                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <div>
                    <span className="block text-slate-400 dark:text-slate-500">Device ID</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">{selectedEvent.deviceId}</span>
                  </div>
                  <div>
                    <span className="block text-slate-400 dark:text-slate-500">Source IP</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">{selectedEvent.ipAddress}</span>
                  </div>
                  <div>
                    <span className="block text-slate-400 dark:text-slate-500">Endpoint</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">{selectedEvent.endpoint}</span>
                  </div>
                  <div>
                    <span className="block text-slate-400 dark:text-slate-500">Timestamp</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {new Date(selectedEvent.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  5-Stage Filter Execution Trace
                </div>
                <div className="space-y-1.5">
                  {PIPELINE_STEPS.map((stage, index) => {
                    const failIdx = getFailureStageIndex(selectedEvent.threatType);
                    const isFailed = failIdx === index;
                    const isSkipped = failIdx !== -1 && index > failIdx;
                    return (
                      <div
                        key={stage.id}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2.5 ${
                          isFailed
                            ? "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-200"
                            : isSkipped
                            ? "border-slate-200 bg-slate-50 text-slate-400 dark:border-white/5 dark:bg-white/[0.01] dark:text-slate-500"
                            : "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          {isFailed ? (
                            <XCircle className="h-4 w-4 text-rose-500 dark:text-rose-400 shrink-0" />
                          ) : isSkipped ? (
                            <SkipForward className="h-4 w-4 text-slate-400 dark:text-slate-600 shrink-0" />
                          ) : (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                          )}
                          <span className="font-medium">{stage.label}</span>
                        </div>
                        <span className="font-mono text-[10px] uppercase">
                          {isFailed ? "BLOCKED" : isSkipped ? "SHORT-CIRCUITED" : "PASSED"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Forensic Payload
                  </span>
                  <button
                    onClick={() => copyText("event", JSON.stringify(selectedEvent, null, 2))}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 px-2 py-1 text-[11px] text-slate-700 hover:bg-slate-200 dark:border-white/10 dark:bg-white/5 dark:text-slate-300 dark:hover:bg-white/10 cursor-pointer"
                  >
                    {copiedKey === "event" ? <Check className="h-3 w-3 text-emerald-500" /> : <Copy className="h-3 w-3" />}
                    {copiedKey === "event" ? "Copied" : "Copy JSON"}
                  </button>
                </div>
                <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-xl border border-slate-200 bg-slate-900 p-3 font-mono text-[11px] text-slate-200 dark:border-white/10 dark:bg-[#05070C] dark:text-slate-300">
                  {JSON.stringify(selectedEvent, null, 2)}
                </pre>
              </div>
            </>
          )}

          {selectedDevice && (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-white/10 dark:bg-white/[0.02]">
                <div className="flex items-center justify-between">
                  <Badge variant={selectedDevice.status === "REVOKED" ? "danger" : "success"}>
                    {selectedDevice.status}
                  </Badge>
                  <Badge variant="info">{selectedDevice.attestationLevel}</Badge>
                </div>
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <span className="text-[11px] text-slate-500">Platform</span>
                    <div className="font-mono font-medium text-slate-900 dark:text-slate-100">{selectedDevice.platform}</div>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500">Model Identifier</span>
                    <div className="font-mono font-medium text-slate-900 dark:text-slate-100">{selectedDevice.modelIdentifier}</div>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 dark:border-white/10 dark:bg-[#05070C]">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>X.509 Certificate Serial</span>
                    <button
                      onClick={() => copyText("serial", selectedDevice.certSerial)}
                      className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {copiedKey === "serial" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      Copy
                    </button>
                  </div>
                  <div className="font-mono text-slate-900 dark:text-slate-100">{selectedDevice.certSerial}</div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 dark:border-white/10 dark:bg-[#05070C]">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>SHA-256 Certificate Fingerprint</span>
                    <button
                      onClick={() => copyText("fp", selectedDevice.certFingerprint)}
                      className="inline-flex items-center gap-1 text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                    >
                      {copiedKey === "fp" ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                      Copy
                    </button>
                  </div>
                  <div className="break-all font-mono text-[11px] text-slate-700 dark:text-slate-300">
                    {selectedDevice.certFingerprint}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1.5 dark:border-white/10 dark:bg-[#05070C]">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <KeyRound className="h-3.5 w-3.5 text-purple-600 dark:text-purple-400" />
                    <span>HashiCorp Vault Transit KEK Reference</span>
                  </div>
                  <div className="font-mono text-[11px] text-purple-700 dark:text-purple-300">
                    {selectedDevice.hmacKeyId}
                  </div>
                </div>
              </div>

              <button
                onClick={() =>
                  onToggleRevoke(selectedDevice.deviceId, selectedDevice.status === "REVOKED")
                }
                className={`flex w-full items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-semibold transition cursor-pointer ${
                  selectedDevice.status === "REVOKED"
                    ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                    : "border-rose-500/35 bg-rose-500/15 text-rose-700 hover:bg-rose-500/25 dark:text-rose-300"
                }`}
              >
                {selectedDevice.status === "REVOKED" ? (
                  <>
                    <RotateCcw className="h-4 w-4" /> Restore Certificate in Redis CRL
                  </>
                ) : (
                  <>
                    <Ban className="h-4 w-4" /> Revoke Certificate Immediately (CRL Push)
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
