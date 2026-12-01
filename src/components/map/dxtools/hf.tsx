"use client";

import { useMemo } from "react";
import L from "leaflet";
import { Marker, Popup } from "react-leaflet";
import { RadioTower } from "lucide-react";
import {
  HF_BEACON_BANDS,
  HF_BEACONS,
  scheduleAt,
  secondsUntil,
  type HfBeacon,
} from "@/lib/dx/hfBeacons";
import { GlassPanel, PointBeamButton, fmtUtc, selectField, useNow } from "./shared";

export const HF_BAND_COLORS: Record<string, string> = {
  "20m": "#4f8ff7",
  "17m": "#14b8a6",
  "15m": "#22c55e",
  "12m": "#f59e0b",
  "10m": "#ef4444",
};

export type HfFilter = { band: "all" | string; country: "all" | string };

export const HF_COUNTRIES = [...new Set(HF_BEACONS.map((b) => b.country))].sort();

const fmtWait = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `${s}s`);

function hfIcon(b: HfBeacon, onBand: string | null) {
  const color = onBand ? HF_BAND_COLORS[onBand] : "#94a3b8";
  return L.divIcon({
    className: "hf-bcn-wrap",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `<div class="hf-bcn ${onBand ? "is-on" : ""}" style="--c:${color}">
      <span class="hf-bcn-dot"><svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"><path d="M4.9 16.1C1 12.2 1 5.8 4.9 1.9"/><path d="M7.8 4.7a6.14 6.14 0 0 0-.8 7.5"/><circle cx="12" cy="9" r="2"/><path d="M16.2 4.8c2 2 2.26 5.11.8 7.47"/><path d="M19.1 1.9a9.96 9.96 0 0 1 0 14.1"/><path d="M9.5 18h5"/><path d="m8 22 4-11 4 11"/></svg></span>
      <span class="hf-bcn-label">${b.callsign}${onBand ? ` · ${onBand}` : ""}</span>
    </div>`,
  });
}

/** Map markers. Must be rendered inside <MapContainer>. */
export function HfBeaconsLayer({ filter, onBeam }: { filter: HfFilter; onBeam: (b: HfBeacon) => void }) {
  // Re-render on each 10-second schedule step (aligned to the UTC clock).
  const stepNow = useNow(10_000);
  const sched = useMemo(() => scheduleAt(stepNow), [stepNow]);
  const visible = HF_BEACONS.filter((b) => filter.country === "all" || b.country === filter.country);

  return (
    <>
      {visible.map((b) => {
        const slot = sched.bands.find(
          (x) => x.beacon.callsign === b.callsign && (filter.band === "all" || x.band === filter.band)
        );
        return (
          <Marker
            key={`${b.callsign}-${slot?.band ?? "off"}`}
            position={[b.lat, b.lon]}
            icon={hfIcon(b, slot?.band ?? null)}
            zIndexOffset={slot ? 800 : 300}
            title={`${b.callsign} — ${b.site}, ${b.country}`}
          >
            <Popup minWidth={220}>
              <HfPopup beacon={b} />
              <PointBeamButton onClick={() => onBeam(b)} />
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}

function HfPopup({ beacon: b }: { beacon: HfBeacon }) {
  const now = useNow(1000);
  const onAir = scheduleAt(now).bands.find((x) => x.beacon.callsign === b.callsign);
  return (
    <div className="text-[12px] leading-snug text-slate-800">
      <div className="text-sm font-bold text-slate-900">{b.callsign}</div>
      <div>
        {b.site}, {b.country}
      </div>
      <div className="mt-1 text-slate-600">
        Grid {b.grid} · {b.lat.toFixed(3)}, {b.lon.toFixed(3)}
      </div>
      <table className="mt-1.5 w-full text-[11px]">
        <tbody>
          {HF_BEACON_BANDS.map((band, i) => {
            const wait = secondsUntil(b, i, now);
            return (
              <tr key={band.band} className={wait === 0 ? "font-semibold text-green-700" : ""}>
                <td>{band.band}</td>
                <td className="tabular-nums">{band.mhz.toFixed(3)} MHz</td>
                <td className="text-right tabular-nums">{wait === 0 ? "Scheduled now" : `in ${fmtWait(wait)}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="mt-1.5 text-[11px] text-slate-500">
        Status: {onAir ? "Scheduled" : b.status} — schedule only, not proof of reception.
        <br />
        Source: {b.source}
      </div>
    </div>
  );
}

export function HfBeaconsPanel({
  filter,
  onFilterChange,
  open,
  onOpenChange,
  onBeam,
}: {
  filter: HfFilter;
  onFilterChange: (f: HfFilter) => void;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onBeam: (b: HfBeacon) => void;
}) {
  const now = useNow(1000);
  const sched = scheduleAt(now);
  const rows = sched.bands.filter(
    (r) =>
      (filter.band === "all" || r.band === filter.band) &&
      (filter.country === "all" || r.beacon.country === filter.country)
  );

  return (
    <GlassPanel
      title="HF Beacons"
      icon={<RadioTower className="h-4 w-4 text-[#25c0e6]" />}
      open={open}
      onToggle={() => onOpenChange(!open)}
      actions={<span className="text-[11px] tabular-nums text-slate-300">next {sched.secondsLeft}s</span>}
    >
      <div className="mb-2 flex items-center justify-between text-[11px] text-slate-300">
        <span>NCDXF/IARU schedule</span>
        <span className="tabular-nums">{fmtUtc(now)}</span>
      </div>
      <div className="mb-2.5 h-1 overflow-hidden rounded-full bg-white/10" aria-hidden>
        <div
          className="h-full bg-[#25c0e6] transition-[width] duration-1000 ease-linear"
          style={{ width: `${((10 - sched.secondsLeft) / 10) * 100}%` }}
        />
      </div>
      <table className="w-full text-xs">
        <thead className="text-left text-[10px] uppercase tracking-wide text-slate-400">
          <tr>
            <th className="pb-1 font-medium">Band</th>
            <th className="pb-1 font-medium">MHz</th>
            <th className="pb-1 font-medium">Scheduled now</th>
            <th className="pb-1 font-medium">Next</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.band} className="border-t border-white/10">
              <td className="py-1.5">
                <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: HF_BAND_COLORS[r.band] }} />
                {r.band}
              </td>
              <td className="py-1.5 tabular-nums text-slate-300">{r.mhz.toFixed(3)}</td>
              <td className="py-1.5">
                <button
                  type="button"
                  onClick={() => onBeam(r.beacon)}
                  title={`${r.beacon.site}, ${r.beacon.country} — point beam here`}
                  className="font-semibold text-[#25c0e6] hover:underline"
                >
                  {r.beacon.callsign}
                </button>
              </td>
              <td className="py-1.5 text-slate-400">{r.next.callsign}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={4} className="py-2 text-slate-400">
                {filter.country} isn&apos;t scheduled on {filter.band === "all" ? "any band" : filter.band} right now.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <div className="mt-2.5 grid grid-cols-2 gap-2">
        <select
          value={filter.band}
          onChange={(e) => onFilterChange({ ...filter, band: e.target.value })}
          className={selectField}
          aria-label="Filter HF beacons by band"
        >
          <option value="all">All bands</option>
          {HF_BEACON_BANDS.map((b) => (
            <option key={b.band} value={b.band}>
              {b.band} · {b.mhz.toFixed(3)}
            </option>
          ))}
        </select>
        <select
          value={filter.country}
          onChange={(e) => onFilterChange({ ...filter, country: e.target.value })}
          className={selectField}
          aria-label="Filter HF beacons by country"
        >
          <option value="all">All countries</option>
          {HF_COUNTRIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <p className="mt-2 text-[10px] leading-snug text-slate-400">
        <b className="text-slate-300">Scheduled</b> = timetable only, not proof a signal was received. Source:
        NCDXF/IARU International Beacon Project.
      </p>
    </GlassPanel>
  );
}
