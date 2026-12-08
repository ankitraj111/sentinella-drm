"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Download, Pause, Play, Radio, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import type { SecurityThreatEvent, Severity } from "@/types/sentinella";

function severityBadge(severity: Severity) {
  switch (severity) {
    case "CRITICAL":
    case "HIGH":
      return "danger" as const;
    case "MEDIUM":
    case "LOW":
      return "warning" as const;
    default:
      return "success" as const;
  }
}

type FilterTab = "ALL" | "GRANTS" | "BLOCKED" | "REPLAY" | "HMAC";

export function ThreatFeed({
  events,
  streamConnected,
  paused,
  onTogglePause,
  onSelectEvent,
}: {
  events: SecurityThreatEvent[];
  streamConnected: boolean;
  paused: boolean;
  onTogglePause: () => void;
  onSelectEvent: (event: SecurityThreatEvent) => void;
}) {
  const [filter, setFilter] = useState<FilterTab>("ALL");
  const [query, setQuery] = useState("");

  const filteredEvents = useMemo(() => {
    return events.filter((ev) => {
      if (filter === "GRANTS" && ev.threatType !== "LICENSE_ISSUED") return false;
      if (filter === "BLOCKED" && ev.threatType === "LICENSE_ISSUED") return false;
      if (filter === "REPLAY" && ev.threatType !== "REPLAY_ATTACK") return false;
      if (filter === "HMAC" && ev.threatType !== "INVALID_HMAC") return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          ev.deviceId.toLowerCase().includes(q) ||
          ev.threatType.toLowerCase().includes(q) ||
          ev.message.toLowerCase().includes(q) ||
          ev.ipAddress.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [events, filter, query]);

  function exportAudit(format: "csv" | "json") {
    const content =
      format === "json"
        ? JSON.stringify(filteredEvents, null, 2)
        : [
            "eventId,timestamp,deviceId,ipAddress,threatType,severity,latencyMs,message",
            ...filteredEvents.map((e) =>
              [
                e.eventId,
                e.timestamp,
                e.deviceId,
                e.ipAddress,
                e.threatType,
                e.severity,
                e.latencyMs,
                `"${e.message.replace(/"/g, '""')}"`,
              ].join(",")
            ),
          ].join("\n");

    const blob = new Blob([content], {
      type: format === "json" ? "application/json" : "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sentinella-audit-${Date.now()}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="flex flex-col">
      <CardHeader className="flex-wrap gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400">
            <Radio className="h-4 w-4" />
          </div>
          <div>
            <CardTitle>Live Security &amp; Threat Event Stream (Kafka / SSE)</CardTitle>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Click any event to inspect its 5-stage filter trace &amp; forensic payload
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => exportAudit("csv")}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <Download className="h-3 w-3 text-sky-600 dark:text-sky-400" /> CSV
          </button>
          <button
            onClick={() => exportAudit("json")}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08] cursor-pointer"
          >
            <Download className="h-3 w-3 text-indigo-600 dark:text-indigo-400" /> JSON
          </button>
          <button
            onClick={onTogglePause}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-300 dark:hover:bg-white/[0.08] cursor-pointer"
          >
            {paused ? <Play className="h-3 w-3 text-emerald-500 dark:text-emerald-400" /> : <Pause className="h-3 w-3 text-amber-500 dark:text-amber-400" />}
            {paused ? "Resume" : "Pause"}
          </button>
          <Badge variant={streamConnected && !paused ? "success" : "neutral"}>
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                streamConnected && !paused ? "bg-emerald-500 dark:bg-emerald-400 animate-pulse" : "bg-slate-400"
              }`}
            />
            {paused ? "Paused" : streamConnected ? "Streaming Live" : "Snapshot"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: "ALL", label: "All Events" },
                { id: "GRANTS", label: "FairPlay Grants" },
                { id: "BLOCKED", label: "Blocked Threats" },
                { id: "REPLAY", label: "Replay" },
                { id: "HMAC", label: "HMAC" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                onClick={() => setFilter(t.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                  filter === t.id
                    ? "border border-sky-500/35 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                    : "border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900 dark:border-white/[0.07] dark:bg-white/[0.02] dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400 dark:text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search device, IP, threat..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-800 placeholder:text-slate-400 outline-none focus:border-sky-500/50 dark:border-white/10 dark:bg-[#060910] dark:text-slate-200 dark:placeholder:text-slate-500 sm:w-56"
            />
          </div>
        </div>

        <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
          {filteredEvents.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500 dark:border-white/5 dark:bg-[#060910]">
              No events match the current filter.
            </div>
          ) : (
            filteredEvents.map((ev) => (
              <button
                key={ev.eventId}
                onClick={() => onSelectEvent(ev)}
                className="flex w-full flex-col gap-1.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-left text-xs transition hover:border-sky-500/40 hover:bg-sky-50/40 dark:border-white/[0.06] dark:bg-[#060910] dark:hover:border-sky-500/30 dark:hover:bg-white/[0.03] sm:flex-row sm:items-center sm:justify-between cursor-pointer"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={severityBadge(ev.severity)}>{ev.threatType}</Badge>
                    <span className="font-mono text-slate-900 dark:text-slate-200">{ev.deviceId}</span>
                    <span className="font-mono text-[11px] text-slate-500">{ev.ipAddress}</span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{ev.message}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-sky-700 dark:border-white/10 dark:bg-white/[0.03] dark:text-sky-300">
                    {ev.latencyMs.toFixed(2)} ms
                  </span>
                  <span>{new Date(ev.timestamp).toLocaleTimeString()}</span>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400 dark:text-slate-600" />
                </div>
              </button>
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}
