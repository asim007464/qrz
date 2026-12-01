"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { CircleMarker, Polyline, Popup } from "react-leaflet";
import { AlertTriangle, Loader2, RefreshCw, Share2 } from "lucide-react";
import { FT8_BANDS, FT8_WINDOWS, type Ft8Report } from "@/lib/dx/ft8";
import { greatCirclePoints } from "@/lib/dx/geo";
import { GlassPanel, PointBeamButton, field, selectField } from "./shared";

export const FT8_BAND_COLORS: Record<string, string> = {
  "160m": "#7c3aed",
  "80m": "#6366f1",
  "60m": "#25c0e6",
  "40m": "#06b6d4",
  "30m": "#14b8a6",
  "20m": "#4f8ff7",
  "17m": "#10b981",
  "15m": "#22c55e",
  "12m": "#eab308",
  "10m": "#f97316",
  "6m": "#ef4444",
  "4m": "#ec4899",
  "2m": "#f43f5e",
};

export type Ft8Query = { band: string; minutes: number; call: string; grid: string };
export const DEFAULT_FT8_QUERY: Ft8Query = { band: "6m", minutes: 30, call: "", grid: "" };

type Ft8State = {
  reports: Ft8Report[];
  total: number;
  truncated: boolean;
  fetchedAt: string | null;
  nextRefreshAt: string | null;
  sourceError: string | null;
  loading: boolean;
  error: string | null;
};

/** Client poll interval. The server only re-queries PSKReporter every 5 minutes per band. */
const CLIENT_REFRESH_MS = 2 * 60 * 1000;

export function useFt8(enabled: boolean, q: Ft8Query) {
  const [state, setState] = useState<Ft8State>({
    reports: [],
    total: 0,
    truncated: false,
    fetchedAt: null,
    nextRefreshAt: null,
    sourceError: null,
    loading: false,
    error: null,
  });
  const [nonce, setNonce] = useState(0);
  // Debounce typed filters so we don't request on every keystroke.
  const [debounced, setDebounced] = useState(q);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 400);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    const params = new URLSearchParams({ band: debounced.band, minutes: String(debounced.minutes) });
    if (debounced.call.trim()) params.set("call", debounced.call.trim());
    if (debounced.grid.trim()) params.set("grid", debounced.grid.trim());
    setState((s) => ({ ...s, loading: true, error: null }));
    fetch(`/api/dxtools/ft8?${params}`, { signal: ctrl.signal, cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
        setState({
          reports: d.reports ?? [],
          total: d.total ?? 0,
          truncated: Boolean(d.truncated),
          fetchedAt: d.fetchedAt,
          nextRefreshAt: d.nextRefreshAt,
          sourceError: d.error ?? null,
          loading: false,
          error: null,
        });
      })
      .catch((e: Error) => {
        if (e.name === "AbortError") return;
        setState((s) => ({ ...s, loading: false, error: e.message }));
      });
    const id = setTimeout(() => setNonce((n) => n + 1), CLIENT_REFRESH_MS);
    return () => {
      ctrl.abort();
      clearTimeout(id);
    };
  }, [enabled, debounced, nonce]);

  return { ...state, refresh: () => setNonce((n) => n + 1) };
}

const fmtMHz = (hz: number) => (hz / 1e6).toFixed(6).replace(/0{1,3}$/, "");
const fmtTime = (t: number) => new Date(t * 1000).toISOString().slice(11, 19) + " UTC";
const ago = (t: number) => {
  const m = Math.round((Date.now() / 1000 - t) / 60);
  return m <= 0 ? "just now" : `${m} min ago`;
};

export type Ft8Endpoint = { call: string; grid: string; lat: number; lon: number };

/** Map layer. Must be inside <MapContainer>. Uses a canvas renderer for many paths. */
export function Ft8Layer({
  reports,
  minutes,
  onBeam,
}: {
  reports: Ft8Report[];
  minutes: number;
  onBeam: (e: Ft8Endpoint) => void;
}) {
  const renderer = useRef(L.canvas({ padding: 0.3 })).current;
  const now = Date.now() / 1000;

  const stations = useMemo(() => {
    const m = new Map<string, { call: string; grid: string; lat: number; lon: number; tx: number; rx: number }>();
    for (const r of reports) {
      for (const [call, grid, lat, lon, role] of [
        [r.sender, r.senderGrid, r.senderLat, r.senderLon, "tx"],
        [r.receiver, r.receiverGrid, r.receiverLat, r.receiverLon, "rx"],
      ] as const) {
        const s = m.get(call) ?? { call, grid, lat, lon, tx: 0, rx: 0 };
        s[role]++;
        m.set(call, s);
      }
    }
    return [...m.values()];
  }, [reports]);

  return (
    <>
      {/* Oldest first so the newest paths draw on top. */}
      {[...reports].reverse().map((r) => {
        const age = Math.max(0, now - r.t) / (minutes * 60);
        const opacity = Math.max(0.15, 0.9 - age * 0.75);
        const color = FT8_BAND_COLORS[r.band] ?? "#f97316";
        return (
          <Polyline
            key={r.id}
            positions={greatCirclePoints(r.senderLat, r.senderLon, r.receiverLat, r.receiverLon, 20)}
            pathOptions={{ color, weight: 1.6, opacity, renderer }}
          >
            <Popup minWidth={230}>
              <Ft8ReportPopup r={r} onBeam={onBeam} />
            </Popup>
          </Polyline>
        );
      })}
      {stations.map((s) => (
        <CircleMarker
          key={s.call}
          center={[s.lat, s.lon]}
          radius={s.tx > 0 ? 4 : 3}
          pathOptions={{
            renderer,
            color: "#0f172a",
            weight: 1,
            fillColor: s.tx > 0 ? "#fb923c" : "#ffffff",
            fillOpacity: 0.95,
          }}
        >
          <Popup minWidth={200}>
            <div className="text-[12px] leading-snug text-slate-800">
              <div className="text-sm font-bold text-slate-900">{s.call}</div>
              <div>Grid {s.grid}</div>
              <div className="mt-1 text-slate-600">
                Sent {s.tx} · heard {s.rx} report{s.rx === 1 ? "" : "s"} in this view
              </div>
            </div>
            <PointBeamButton onClick={() => onBeam({ call: s.call, grid: s.grid, lat: s.lat, lon: s.lon })} />
          </Popup>
        </CircleMarker>
      ))}
    </>
  );
}

function Ft8ReportPopup({ r, onBeam }: { r: Ft8Report; onBeam: (e: Ft8Endpoint) => void }) {
  return (
    <div className="text-[12px] leading-snug text-slate-800">
      <div className="text-[11px] font-semibold uppercase text-slate-500">
        {r.mode} reception · {r.band}
      </div>
      <div className="mt-0.5 text-sm">
        <b>{r.sender}</b> <span className="text-slate-500">({r.senderGrid})</span> → <b>{r.receiver}</b>{" "}
        <span className="text-slate-500">({r.receiverGrid})</span>
      </div>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-2 text-[11px]">
        <dt className="text-slate-500">Frequency</dt>
        <dd className="tabular-nums">{fmtMHz(r.freqHz)} MHz</dd>
        <dt className="text-slate-500">SNR</dt>
        <dd className="tabular-nums">{r.snr != null ? `${r.snr} dB` : "—"}</dd>
        <dt className="text-slate-500">Time</dt>
        <dd className="tabular-nums">
          {fmtTime(r.t)} · {ago(r.t)}
        </dd>
        {r.senderCountry && (
          <>
            <dt className="text-slate-500">Sender</dt>
            <dd>{r.senderCountry}</dd>
          </>
        )}
      </dl>
      <p className="mt-1 text-[10px] text-slate-500">A reception report, not a confirmed two-way contact.</p>
      <div className="grid grid-cols-2 gap-1.5">
        <PointBeamButton
          label="Beam → sender"
          onClick={() => onBeam({ call: r.sender, grid: r.senderGrid, lat: r.senderLat, lon: r.senderLon })}
        />
        <PointBeamButton
          label="Beam → receiver"
          onClick={() => onBeam({ call: r.receiver, grid: r.receiverGrid, lat: r.receiverLat, lon: r.receiverLon })}
        />
      </div>
    </div>
  );
}

export function Ft8Panel({
  query,
  onQueryChange,
  data,
  open,
  onOpenChange,
}: {
  query: Ft8Query;
  onQueryChange: (q: Ft8Query) => void;
  data: ReturnType<typeof useFt8>;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const color = FT8_BAND_COLORS[query.band];
  return (
    <GlassPanel
      title="FT8 Live Map"
      icon={<Share2 className="h-4 w-4 text-[#25c0e6]" />}
      open={open}
      onToggle={() => onOpenChange(!open)}
      actions={
        data.loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-300" />
        ) : (
          <span className="text-[11px] tabular-nums text-slate-300">{data.reports.length} paths</span>
        )
      }
    >
      <div className="grid grid-cols-2 gap-1.5">
        <select
          value={query.band}
          onChange={(e) => onQueryChange({ ...query, band: e.target.value })}
          className={selectField}
          aria-label="FT8 band"
        >
          {FT8_BANDS.map((b) => (
            <option key={b.band} value={b.band}>
              {b.band}
            </option>
          ))}
        </select>
        <div className="flex overflow-hidden rounded-md ring-1 ring-white/15" role="group" aria-label="Time window">
          {FT8_WINDOWS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onQueryChange({ ...query, minutes: m })}
              aria-pressed={query.minutes === m}
              className={`flex-1 py-1.5 text-xs ${query.minutes === m ? "bg-[#0a58ea] font-semibold" : "bg-black/30 hover:bg-white/10"}`}
            >
              {m}m
            </button>
          ))}
        </div>
        <input
          value={query.call}
          onChange={(e) => onQueryChange({ ...query, call: e.target.value.toUpperCase() })}
          placeholder="Callsign"
          className={`${field} uppercase`}
          aria-label="Filter by callsign"
        />
        <input
          value={query.grid}
          onChange={(e) => onQueryChange({ ...query, grid: e.target.value.toUpperCase() })}
          placeholder="Grid (e.g. JN)"
          className={`${field} uppercase`}
          aria-label="Filter by grid"
        />
      </div>

      <div className="mt-2.5 space-y-1 text-[11px] text-slate-300">
        {data.error ? (
          <p className="flex items-start gap-1.5 rounded-md bg-red-500/15 px-2 py-1.5 text-red-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {data.error}
          </p>
        ) : data.sourceError ? (
          <p className="flex items-start gap-1.5 rounded-md bg-amber-500/15 px-2 py-1.5 text-amber-100">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            PSKReporter unavailable ({data.sourceError}).{" "}
            {data.fetchedAt ? "Showing the last good data." : "No data yet."}
          </p>
        ) : null}
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-4 rounded" style={{ background: color }} />
            {data.total > data.reports.length
              ? `${data.reports.length} newest of ${data.total}`
              : `${data.total} report${data.total === 1 ? "" : "s"}`}{" "}
            · {query.minutes} min
          </span>
          <button
            type="button"
            onClick={data.refresh}
            className="inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-white/10"
            title="Reload from the DXPATH cache"
          >
            <RefreshCw className={`h-3 w-3 ${data.loading ? "animate-spin" : ""}`} />
          </button>
        </div>
        <div className="text-slate-400">
          Last refresh: {data.fetchedAt ? `${new Date(data.fetchedAt).toISOString().slice(11, 16)} UTC` : "—"}
          {data.nextRefreshAt && ` · next ${new Date(data.nextRefreshAt).toISOString().slice(11, 16)} UTC`}
        </div>
        <div className="flex items-center gap-3 text-slate-400">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-orange-400 ring-1 ring-slate-900" /> sender
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-white ring-1 ring-slate-900" /> receiver
          </span>
          <span>fades with age</span>
        </div>
        <p className="text-[10px] leading-snug text-slate-400">
          Reception reports from PSKReporter.info, refreshed at most every 5 min. A report means one station heard
          another — not a two-way contact.
        </p>
      </div>
    </GlassPanel>
  );
}
