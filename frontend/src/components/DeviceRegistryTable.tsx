"use client";

import { Ban, ChevronRight, Laptop, Plus, RotateCcw, ShieldCheck, Smartphone, Tv } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import type { DeviceRecord } from "@/types/sentinella";

function PlatformIcon({ platform }: { platform: string }) {
  switch (platform.toUpperCase()) {
    case "IOS":
      return <Smartphone className="h-4 w-4 text-sky-600 dark:text-sky-400" />;
    case "MACOS":
      return <Laptop className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />;
    case "TVOS":
      return <Tv className="h-4 w-4 text-purple-600 dark:text-purple-400" />;
    default:
      return <ShieldCheck className="h-4 w-4 text-slate-500 dark:text-slate-400" />;
  }
}

export function DeviceRegistryTable({
  devices,
  onToggleRevoke,
  onInspectDevice,
  onOpenEnroll,
}: {
  devices: DeviceRecord[];
  onToggleRevoke: (deviceId: string, currentlyRevoked: boolean) => Promise<void>;
  onInspectDevice: (device: DeviceRecord) => void;
  onOpenEnroll: () => void;
}) {
  return (
    <Card>
      <CardHeader className="flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div>
            <CardTitle>Apple Device &amp; X.509 Certificate Registry (Cassandra + Redis CRL)</CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any device to inspect Secure Enclave SHA-256 fingerprint &amp; Vault KEK
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="neutral">{devices.length} enrolled</Badge>
          <button
            onClick={onOpenEnroll}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-200 transition cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Enroll Apple Device
          </button>
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 dark:border-white/[0.07]">
              <th className="py-2.5 pr-4 font-medium">Device</th>
              <th className="py-2.5 pr-4 font-medium">Model</th>
              <th className="py-2.5 pr-4 font-medium">Attestation</th>
              <th className="py-2.5 pr-4 font-medium">X.509 Serial</th>
              <th className="py-2.5 pr-4 font-medium">Status</th>
              <th className="py-2.5 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
            {devices.map((device) => {
              const isRevoked = device.status === "REVOKED";
              return (
                <tr
                  key={device.deviceId}
                  onClick={() => onInspectDevice(device)}
                  className="hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                >
                  <td className="py-3 pr-4">
                    <div className="flex items-center gap-2.5">
                      <PlatformIcon platform={device.platform} />
                      <div>
                        <div className="font-mono font-medium text-slate-900 dark:text-slate-100">{device.deviceId}</div>
                        <div className="text-[11px] text-slate-500">{device.platform}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-700 dark:text-slate-300">{device.modelIdentifier}</td>
                  <td className="py-3 pr-4">
                    <Badge variant="info">{device.attestationLevel}</Badge>
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-700 dark:text-slate-300">{device.certSerial}</td>
                  <td className="py-3 pr-4">
                    <Badge variant={isRevoked ? "danger" : "success"}>{device.status}</Badge>
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => onToggleRevoke(device.deviceId, isRevoked)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                          isRevoked
                            ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                            : "border-rose-500/35 bg-rose-500/10 text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                        }`}
                      >
                        {isRevoked ? (
                          <>
                            <RotateCcw className="h-3 w-3" /> Restore Cert
                          </>
                        ) : (
                          <>
                            <Ban className="h-3 w-3" /> Revoke Cert
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => onInspectDevice(device)}
                        aria-label={`Inspect ${device.deviceId}`}
                        className="rounded-lg border border-slate-200 bg-slate-100 p-1 text-slate-500 hover:text-slate-900 dark:border-white/10 dark:bg-white/5 dark:text-slate-400 dark:hover:text-white cursor-pointer"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
