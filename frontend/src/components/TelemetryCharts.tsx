"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Activity, Cpu, Shield } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { useSentinellaTheme } from "./ThemeToggle";
import type { DashboardOverview, TelemetryPoint } from "@/types/sentinella";

export function TelemetryCharts({
  series,
  overview,
}: {
  series: TelemetryPoint[];
  overview: DashboardOverview;
}) {
  const theme = useSentinellaTheme();
  const isDark = theme === "dark";

  const gridStroke = isDark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.08)";
  const tickColor = isDark ? "#64748b" : "#475569";
  const tooltipStyle = {
    backgroundColor: isDark ? "#0B1120" : "#FFFFFF",
    borderColor: isDark ? "rgba(255,255,255,0.12)" : "#E2E8F0",
    borderRadius: "12px",
    fontSize: "12px",
    color: isDark ? "#f8fafc" : "#0f172a",
  };

  const threatBreakdown = [
    { name: "Replay", count: overview.replayAttacksBlocked },
    { name: "HMAC", count: overview.invalidHmacBlocked },
    { name: "Revoked", count: overview.revokedCertBlocked },
    { name: "RateLimit", count: overview.rateLimitBlocked },
  ];

  const postureSplit = [
    { name: "FairPlay Grants", value: Math.max(overview.licensesIssued, 1), color: "#0ea5e9" },
    { name: "Replay Blocks", value: overview.replayAttacksBlocked, color: "#f43f5e" },
    { name: "HMAC / Certs", value: overview.invalidHmacBlocked + overview.revokedCertBlocked, color: "#a855f7" },
  ].filter((d) => d.value > 0);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
      <Card className="lg:col-span-6">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>License Throughput vs Blocked Threats</CardTitle>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time SSE telemetry across Envoy mTLS &amp; FairPlay-style license server
              </p>
            </div>
          </div>
          <Badge variant="info">p99: {overview.p99LatencyMs.toFixed(2)} ms</Badge>
        </CardHeader>
        <CardContent>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={series} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradGranted" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0ea5e9" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#0ea5e9" stopOpacity={0.0} />
                  </linearGradient>
                  <linearGradient id="gradBlocked" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f43f5e" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#f43f5e" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="time"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="granted"
                  name="Licenses Granted"
                  stroke="#0ea5e9"
                  strokeWidth={2}
                  fill="url(#gradGranted)"
                />
                <Area
                  type="monotone"
                  dataKey="blocked"
                  name="Threats Blocked"
                  stroke="#f43f5e"
                  strokeWidth={2}
                  fill="url(#gradBlocked)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card className="lg:col-span-3">
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400">
              <Cpu className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>Threat Vectors</CardTitle>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Filter rejections</p>
            </div>
          </div>
          <Badge variant="danger">{overview.threatsBlocked}</Badge>
        </CardHeader>
        <CardContent>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={threatBreakdown} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
                <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: tickColor, fontSize: 10 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  allowDecimals={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="count" name="Blocked" fill="#f43f5e" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card className="lg:col-span-3">
        <CardHeader>
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <CardTitle>DRM Posture</CardTitle>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Traffic share</p>
            </div>
          </div>
          <Badge variant="neutral">FPS</Badge>
        </CardHeader>
        <CardContent>
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={postureSplit}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={44}
                  outerRadius={66}
                  paddingAngle={4}
                >
                  {postureSplit.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} stroke="none" />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-1 text-[11px]">
            {postureSplit.map((item) => (
              <div key={item.name} className="flex items-center justify-between text-slate-700 dark:text-slate-300">
                <span className="flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: item.color }}
                  />
                  {item.name}
                </span>
                <span className="font-mono text-slate-500 dark:text-slate-400">{item.value}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
