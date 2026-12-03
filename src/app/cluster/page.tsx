"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ExternalLink, Pause, Play, Radio, RefreshCw, Search } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { cn } from "@/lib/utils";
import type { ClusterResponse, ClusterSpot } from "@/app/api/cluster/route";

const REFRESH_MS = 30_000;
const BANDS = ["160m", "80m", "60m", "40m", "30m", "20m", "17m", "15m", "12m", "10m", "6m", "2m"];
const MODES = ["CW", "SSB", "FT8", "FT4", "RTTY", "DIGI"] as const;
const DIGI = new Set(["FT8", "FT4", "RTTY", "PSK", "PSK31", "JT65", "JT9", "MSK144", "Q65", "JS8", "DIGI", "OLIVIA", "SSTV"]);

const BAND_COLORS: Record<string, string> = {
  "160m": "#78350f",
  "80m": "#9333ea",
  "60m": "#0d9488",
  "40m": "#2563eb",
  "30m": "#0891b2",
  "20m": "#0ea5e9",
  "17m": "#65a30d",
  "15m": "#ca8a04",
  "12m": "#ea580c",
  "10m": "#ef4444",
  "6m": "#22c55e",
  "2m": "#f5b301",
};

const DXFLOW_URL = "https://www.thedxflow.com/dashboard/dx-cluster";

function modeMatches(spot: ClusterSpot, mode: string) {
  const m = (spot.mode || "").toUpperCase();
  if (mode === "DIGI") return DIGI.has(m) && m !== "FT8" && m !== "FT4" && m !== "RTTY";
  return m === mode;
}

function ago(ts: number, now: number) {
  const s = Math.max(0, Math.round((now - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.round(m / 60)} h ago`;
}

function BandPill({ band }: { band: string | null }) {
  if (!band) return <span className="text-gray-400">—</span>;
  const c = BAND_COLORS[band] ?? "#64748b";
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold"
      style={{ background: `${c}26`, color: c === "#78350f" ? "#d6a77a" : c, boxShadow: `inset 0 0 0 1px ${c}55` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c }} />
      {band}
    </span>
  );
}

export default function ClusterPage() {
  const [data, setData] = useState<ClusterResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [paused, setPaused] = useState(false);
  const [band, setBand] = useState<string>("all");
  const [mode, setMode] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef<Set<string>>(new Set());
  const [fresh, setFresh] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/cluster", { cache: "no-store" });
      const d = (await res.json()) as ClusterResponse;
      // Highlight spots that arrived since the last refresh (not on first load).
      const first = seen.current.size === 0;
      const added = new Set<string>();
      for (const s of d.spots ?? []) {
        if (!seen.current.has(s.id)) {
          if (!first) added.add(s.id);
          seen.current.add(s.id);
        }
      }
      setFresh(added);
      setData(d);
    } catch {
      setData((cur) => cur ?? { spots: [], node: null, live: false, fetchedAt: new Date().toISOString(), source: "theDXflow", error: "Cluster unavailable" });
    } finally {
      setLoading(false);
      setRefreshing(false);
      setNow(Date.now());
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => clearInterval(id);
  }, [paused, load]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const spots = useMemo(() => {
    const q = query.trim().toUpperCase();
    return (data?.spots ?? []).filter((s) => {
      if (band !== "all" && s.band !== band) return false;
      if (mode !== "all" && !modeMatches(s, mode)) return false;
      if (!q) return true;
      return (
        s.call.toUpperCase().includes(q) ||
        s.spotter.toUpperCase().includes(q) ||
        (s.spottedEntity || "").toUpperCase().includes(q) ||
        (s.message || "").toUpperCase().includes(q)
      );
    });
  }, [data, band, mode, query]);

  const bandCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of data?.spots ?? []) if (s.band) m.set(s.band, (m.get(s.band) ?? 0) + 1);
    return m;
  }, [data]);

  const chip = (active: boolean) =>
    cn(
      "shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
      active ? "bg-primary text-white" : "border border-gray-200 text-gray-600 hover:border-primary/60 hover:text-white"
    );

  return (
    <AppShell>
      <PageHeader
        title="DX Cluster"
        subtitle="Live DX spots from theDXflow cluster — updates every 30 seconds."
        action={
          <>
            <button type="button" onClick={() => setPaused((p) => !p)} className="qrz-btn qrz-btn--ghost qrz-btn--sm" aria-pressed={paused}>
              {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              {paused ? "Resume" : "Pause"}
            </button>
            <button type="button" onClick={() => void load()} disabled={refreshing} className="qrz-btn qrz-btn--primary qrz-btn--sm">
              <RefreshCw className={cn("h-4 w-4", refreshing && "animate-spin")} />
              Refresh
            </button>
          </>
        }
      />

      {/* Status strip */}
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-gray-500">
        <span className="inline-flex items-center gap-1.5">
          <span className={cn("h-2 w-2 rounded-full", data?.live ? "bg-green-400 animate-pulse" : "bg-amber-400")} />
          {data?.live ? "Live" : "Waiting for cluster"} · node <b className="text-gray-700">{data?.node ?? "—"}</b>
        </span>
        <span>{(data?.spots.length ?? 0).toLocaleString("en-US")} spots</span>
        {data?.fetchedAt && <span>Updated {ago(new Date(data.fetchedAt).getTime(), now)}</span>}
        {paused && <span className="font-semibold text-amber-400">Paused</span>}
        <a href={DXFLOW_URL} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-cyan hover:underline">
          Source: theDXflow <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {/* Filters */}
      <Card className="mb-4 space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search callsign, spotter, country or comment…"
            className="w-full rounded-xl border border-gray-200 bg-transparent py-2.5 pl-9 pr-4 text-sm focus:border-ham-accent focus:outline-none focus:ring-2 focus:ring-ham-accent/20"
          />
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button type="button" className={chip(band === "all")} onClick={() => setBand("all")}>
            All bands
          </button>
          {BANDS.map((b) => (
            <button key={b} type="button" className={chip(band === b)} onClick={() => setBand(b)}>
              {b}
              {bandCounts.get(b) ? <span className="ml-1 opacity-60">{bandCounts.get(b)}</span> : null}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          <button type="button" className={chip(mode === "all")} onClick={() => setMode("all")}>
            All modes
          </button>
          {MODES.map((m) => (
            <button key={m} type="button" className={chip(mode === m)} onClick={() => setMode(m)}>
              {m === "DIGI" ? "Other digital" : m}
            </button>
          ))}
        </div>
      </Card>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-12 rounded-xl" />
          ))}
        </div>
      ) : data?.error && !data.spots.length ? (
        <Card className="py-12 text-center">
          <Radio className="mx-auto mb-3 h-12 w-12 text-gray-300" />
          <p className="mb-1 text-gray-600">The cluster can&apos;t be reached right now.</p>
          <p className="text-sm text-gray-500">It will try again automatically. ({data.error})</p>
        </Card>
      ) : spots.length === 0 ? (
        <Card className="py-12 text-center">
          <Radio className="mx-auto mb-3 h-12 w-12 text-gray-300" />
          <p className="text-gray-600">No spots match these filters.</p>
        </Card>
      ) : (
        <>
          {/* Desktop table */}
          <Card padding={false} className="hidden overflow-hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-[11px] uppercase tracking-widest text-gray-500">
                    <th className="px-4 py-3">UTC</th>
                    <th className="px-3 py-3">Freq (MHz)</th>
                    <th className="px-3 py-3">DX</th>
                    <th className="px-3 py-3">Country</th>
                    <th className="px-3 py-3">Band</th>
                    <th className="px-3 py-3">Mode</th>
                    <th className="px-3 py-3">Spotter</th>
                    <th className="px-4 py-3">Comment</th>
                  </tr>
                </thead>
                <tbody>
                  {spots.map((s) => (
                    <tr
                      key={s.id}
                      className={cn(
                        "border-b border-gray-200/60 transition-colors hover:bg-white/[0.03]",
                        fresh.has(s.id) && "bg-primary/10"
                      )}
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-gray-500">{s.time}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 font-mono font-semibold text-cyan">{s.freq}</td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <Link href={`/profile/${encodeURIComponent(s.call)}`} className="font-display font-semibold text-gray-900 hover:text-cyan">
                          {s.call}
                        </Link>
                        {s.tag === "NEW" && (
                          <span className="ml-1.5 rounded bg-green-500/15 px-1 py-0.5 text-[9px] font-bold text-green-400">NEW</span>
                        )}
                      </td>
                      <td className="max-w-[160px] truncate px-3 py-2.5 text-gray-600" title={s.spottedEntity ?? ""}>
                        {s.spottedEntity ?? "—"}
                        {s.spottedContinent ? <span className="ml-1 text-[10px] text-gray-400">{s.spottedContinent}</span> : null}
                      </td>
                      <td className="px-3 py-2.5">
                        <BandPill band={s.band} />
                      </td>
                      <td className="px-3 py-2.5 text-xs font-semibold text-gray-700">{s.mode || "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-gray-600">{s.spotter}</td>
                      <td className="max-w-[260px] truncate px-4 py-2.5 text-xs text-gray-500" title={s.message ?? ""}>
                        {s.message || ""}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Phone cards */}
          <ul className="space-y-2 md:hidden" role="list">
            {spots.map((s) => (
              <li key={s.id}>
                <Card className={cn("!p-3", fresh.has(s.id) && "!border-primary/60")}>
                  <div className="flex items-center gap-2">
                    <Link href={`/profile/${encodeURIComponent(s.call)}`} className="font-display text-base font-semibold text-gray-900">
                      {s.call}
                    </Link>
                    <BandPill band={s.band} />
                    <span className="text-xs font-semibold text-gray-600">{s.mode}</span>
                    <span className="ml-auto font-mono text-xs text-gray-500">{s.time}Z</span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 text-xs text-gray-500">
                    <span className="font-mono font-semibold text-cyan">{s.freq} MHz</span>
                    {s.spottedEntity && <span>{s.spottedEntity}</span>}
                    <span>de {s.spotter}</span>
                  </div>
                  {s.message && <p className="mt-1 truncate text-xs text-gray-500">{s.message}</p>}
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}

      <p className="mt-6 text-center text-xs text-gray-500">
        Spots from the theDXflow DXSpider node{data?.node ? ` ${data.node}` : ""}.{" "}
        <a href={DXFLOW_URL} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-0.5 text-cyan hover:underline">
          Open the full cluster on theDXflow <ExternalLink className="h-3 w-3" />
        </a>
      </p>
    </AppShell>
  );
}
