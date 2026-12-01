"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { Circle, Marker, Polyline, useMap } from "react-leaflet";
import { Bell, BellOff, ChevronRight, Crosshair, Loader2, MessageCircle, Satellite, Search, X } from "lucide-react";
import type { SatRec } from "satellite.js";
import type { SatGroup, SatInfo, SatTle, SatTransmitter } from "@/lib/dx/satellites";
import {
  FEATURED_SATS,
  featuredMode,
  footprintKm,
  groundTrack,
  lookAngles,
  nextPasses,
  orbitLabel,
  satState,
  shortName,
  toSatrec,
  type Observer,
  type Pass,
  type SatState,
} from "@/lib/dx/satelliteMath";
import { GlassPanel, field, useNow } from "./shared";

export type SatFilter = { group: "all" | SatGroup; q: string; featuredOnly: boolean };
export const DEFAULT_SAT_FILTER: SatFilter = { group: "all", q: "", featuredOnly: true };

export type TrackedSat = { tle: SatTle; rec: SatRec };
type Load = { sats: TrackedSat[]; loading: boolean; error: string | null };

export const SAT_COLORS: Record<SatGroup, string> = { amateur: "#f59e0b", weather: "#25c0e6" };

const isFeatured = (name: string) => FEATURED_SATS.some((f) => f.match.test(name));

/** Fetches TLEs once the layer is first enabled, then refreshes every 6 h. */
export function useSatellites(enabled: boolean): Load {
  const [state, setState] = useState<Load>({ sats: [], loading: false, error: null });
  const loaded = useRef(false);
  useEffect(() => {
    if (!enabled || loaded.current) return;
    loaded.current = true;
    let cancelled = false;
    const load = () => {
      setState((s) => ({ ...s, loading: s.sats.length === 0 }));
      fetch("/api/dxtools/satellites")
        .then(async (r) => {
          const d = await r.json();
          if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
          const sats = ((d.sats ?? []) as SatTle[])
            .map((tle) => ({ tle, rec: toSatrec(tle) }))
            .filter((s): s is TrackedSat => s.rec !== null);
          if (!cancelled) setState({ sats, loading: false, error: sats.length ? null : (d.errors?.[0] ?? "No satellite data") });
        })
        .catch((e: Error) => {
          loaded.current = false;
          if (!cancelled) setState((s) => ({ ...s, loading: false, error: e.message }));
        });
    };
    load();
    const id = setInterval(load, 6 * 3600_000);
    return () => {
      cancelled = true;
      clearInterval(id);
      // Allow a fresh load when the effect re-runs (React dev double-invokes effects,
      // and toggling the layer off/on should load again if the first fetch was cut short).
      loaded.current = false;
    };
  }, [enabled]);
  return state;
}

export function filterSats(sats: TrackedSat[], f: SatFilter) {
  const q = f.q.trim().toUpperCase();
  return sats.filter((s) => {
    if (f.group !== "all" && s.tle.group !== f.group) return false;
    if (q) return s.tle.name.toUpperCase().includes(q) || String(s.tle.norad).startsWith(q);
    if (f.featuredOnly && !isFeatured(s.tle.name)) return false;
    return true;
  });
}

// Icons are cached: positions update every 5 s, and handing Leaflet a new icon
// object each time would rebuild every marker's DOM on every tick.
const iconCache = new Map<string, L.DivIcon>();
function satIcon(name: string, group: SatGroup, selected: boolean) {
  const key = `${name}|${group}|${selected}`;
  let icon = iconCache.get(key);
  if (!icon) {
    icon = buildSatIcon(name, group, selected);
    iconCache.set(key, icon);
  }
  return icon;
}

function buildSatIcon(name: string, group: SatGroup, selected: boolean) {
  const c = SAT_COLORS[group];
  return L.divIcon({
    className: "sat-wrap",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `<div class="sat-icon ${selected ? "is-selected" : ""}" style="--c:${c}"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 7 9 3 5 7l4 4"/><path d="m17 11 4 4-4 4-4-4"/><path d="m8 12 4 4 6-6-4-4Z"/><path d="m16 8 3-3"/><path d="M9 21a6 6 0 0 0-6-6"/></svg><span class="sat-label">${name}</span></div>`,
  });
}

/** Satellites on the map: icons, plus ground track + footprint of the selected one. Inside <MapContainer>. */
export function SatellitesLayer({
  sats,
  selected,
  tracking,
  onSelect,
}: {
  sats: TrackedSat[];
  selected: number | null;
  tracking: boolean;
  onSelect: (norad: number) => void;
}) {
  const map = useMap();
  const now = useNow(5000);
  const positions = useMemo(() => {
    const d = new Date(now);
    return sats
      .map((s) => ({ s, st: satState(s.rec, d) }))
      .filter((x): x is { s: TrackedSat; st: SatState } => x.st !== null);
  }, [sats, now]);

  const sel = positions.find((p) => p.s.tle.norad === selected) ?? null;
  // Ground track: 45 min back, 100 min ahead. Recomputed once a minute.
  const minute = Math.floor(now / 60_000);
  const track = useMemo(() => {
    if (!sel) return { past: [], future: [] };
    const t = minute * 60_000;
    return { past: groundTrack(sel.s.rec, t - 45 * 60_000, t, 60), future: groundTrack(sel.s.rec, t, t + 100 * 60_000, 60) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sel?.s.tle.norad, minute]);

  useEffect(() => {
    if (tracking && sel) map.panTo([sel.st.lat, sel.st.lon], { animate: true, duration: 0.6 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracking, sel?.st.lat, sel?.st.lon, map]);

  return (
    <>
      {sel && (
        <>
          {track.past.map((seg, i) => (
            <Polyline key={`p${i}`} positions={seg} interactive={false} pathOptions={{ color: SAT_COLORS[sel.s.tle.group], weight: 2, opacity: 0.45 }} />
          ))}
          {track.future.map((seg, i) => (
            <Polyline
              key={`f${i}`}
              positions={seg}
              interactive={false}
              pathOptions={{ color: SAT_COLORS[sel.s.tle.group], weight: 2, opacity: 0.9, dashArray: "6 6" }}
            />
          ))}
          <Circle
            center={[sel.st.lat, sel.st.lon]}
            radius={footprintKm(sel.st.altKm) * 1000}
            interactive={false}
            pathOptions={{ color: SAT_COLORS[sel.s.tle.group], weight: 1.5, opacity: 0.8, dashArray: "4 6", fillOpacity: 0.07 }}
          />
        </>
      )}
      {positions.map(({ s, st }) => (
        <Fragment key={s.tle.norad}>
          <Marker
            position={[st.lat, st.lon]}
            icon={satIcon(shortName(s.tle.name), s.tle.group, s.tle.norad === selected)}
            zIndexOffset={s.tle.norad === selected ? 1200 : 600}
            title={`${s.tle.name} · ${Math.round(st.altKm)} km`}
            eventHandlers={{
              click: (e) => {
                L.DomEvent.stopPropagation(e);
                onSelect(s.tle.norad);
              },
            }}
          />
        </Fragment>
      ))}
    </>
  );
}

const fmtTime = (ms: number) =>
  new Date(ms).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
const fmtMhz = (v: number | null, hi?: number | null) => (v == null ? "—" : hi && hi !== v ? `${v.toFixed(3)}–${hi.toFixed(3)}` : v.toFixed(3));
const plTone = (tx: SatTransmitter[]) => tx.map((t) => t.description.match(/(\d{2,3}(?:\.\d)?)\s*Hz/i)?.[1]).find(Boolean) ?? null;

/** Satellite filter + list (right column). */
export function SatellitesPanel({
  load,
  filter,
  onFilterChange,
  open,
  onOpenChange,
  selected,
  onSelect,
}: {
  load: Load;
  filter: SatFilter;
  onFilterChange: (f: SatFilter) => void;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  selected: number | null;
  onSelect: (norad: number) => void;
}) {
  const shown = useMemo(() => filterSats(load.sats, filter), [load.sats, filter]);
  const counts = useMemo(
    () => ({
      all: load.sats.length,
      amateur: load.sats.filter((s) => s.tle.group === "amateur").length,
      weather: load.sats.filter((s) => s.tle.group === "weather").length,
    }),
    [load.sats]
  );
  const groups: { id: SatFilter["group"]; label: string; sub: string; color: string }[] = [
    { id: "all", label: "All Satellites", sub: "Ham + Weather", color: "#a3e635" },
    { id: "amateur", label: "Amateur Radio", sub: "VHF/UHF ham satellites", color: SAT_COLORS.amateur },
    { id: "weather", label: "Weather Satellites", sub: "NOAA, Meteor and more", color: SAT_COLORS.weather },
  ];

  return (
    <GlassPanel
      title="Satellite Filter"
      icon={<Satellite className="h-4 w-4 text-amber-300" />}
      open={open}
      onToggle={() => onOpenChange(!open)}
      actions={<span className="text-[11px] tabular-nums text-slate-300">{load.loading ? "…" : `${shown.length}/${load.sats.length}`}</span>}
    >
      {load.error && load.sats.length === 0 ? (
        <p className="rounded-md bg-red-500/15 px-2 py-1.5 text-[11px] text-red-200">Couldn&apos;t load satellites: {load.error}</p>
      ) : load.loading ? (
        <p className="flex items-center gap-2 text-xs text-slate-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading orbits from CelesTrak…
        </p>
      ) : (
        <>
          <div className="space-y-1">
            {groups.map((g) => {
              const on = filter.group === g.id;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onFilterChange({ ...filter, group: g.id })}
                  aria-pressed={on}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left ring-1 transition ${
                    on ? "bg-[#0a58ea]/20 ring-[#4f8ff7]/60" : "bg-white/5 ring-white/10 hover:bg-white/10"
                  }`}
                >
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: g.color }} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold leading-tight">{g.label}</span>
                    <span className="block text-[10px] text-slate-400">{g.sub}</span>
                  </span>
                  <span className="text-[10px] tabular-nums text-slate-400">{counts[g.id]}</span>
                </button>
              );
            })}
          </div>
          <label className="relative mt-2 block">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={filter.q}
              onChange={(e) => onFilterChange({ ...filter, q: e.target.value })}
              placeholder="Name or NORAD ID"
              className={`${field} pl-7`}
              aria-label="Search satellites"
            />
          </label>
          <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={filter.featuredOnly}
              onChange={(e) => onFilterChange({ ...filter, featuredOnly: e.target.checked })}
              className="h-3.5 w-3.5 accent-[#0a58ea]"
            />
            Popular satellites only (uncheck to show all {filter.group === "all" ? counts.all : counts[filter.group]})
          </label>
          <ul className="vhf-scrollbar mt-2 max-h-40 divide-y divide-white/10 overflow-y-auto rounded-md bg-black/20">
            {shown.slice(0, 250).map((s) => (
              <li key={s.tle.norad}>
                <button
                  type="button"
                  onClick={() => onSelect(s.tle.norad)}
                  className={`flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-white/10 ${
                    s.tle.norad === selected ? "bg-[#0a58ea]/20" : ""
                  }`}
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: SAT_COLORS[s.tle.group] }} />
                  <span className="min-w-0 flex-1 truncate font-semibold">{shortName(s.tle.name)}</span>
                  <span className="shrink-0 text-[10px] tabular-nums text-slate-400">{s.tle.norad}</span>
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="px-2 py-3 text-center text-xs text-slate-400">No satellites match.</li>}
          </ul>
          <p className="mt-1.5 text-[10px] leading-snug text-slate-400">Orbits: CelesTrak (SGP4), frequencies: SatNOGS DB.</p>
        </>
      )}
    </GlassPanel>
  );
}

/** Details card for the selected satellite (like the AO-91 card): orbit, radio, next passes. */
export function SatelliteInfoPanel({
  sat,
  observer,
  tracking,
  onTrack,
  onClose,
  onOpenChat,
}: {
  sat: TrackedSat;
  observer: Observer;
  tracking: boolean;
  onTrack: () => void;
  onClose: () => void;
  onOpenChat?: () => void;
}) {
  const now = useNow(5000);
  const st = satState(sat.rec, new Date(now));
  const look = lookAngles(sat.rec, observer, new Date(now));
  const [tx, setTx] = useState<{ list: SatTransmitter[]; info: SatInfo | null; loading: boolean; error: string | null }>({
    list: [],
    info: null,
    loading: true,
    error: null,
  });
  const [alertOn, setAlertOn] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [imgOk, setImgOk] = useState(true);
  const alerted = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setTx({ list: [], info: null, loading: true, error: null });
    setImgOk(true);
    fetch(`/api/dxtools/satellites/transmitters?norad=${sat.tle.norad}`)
      .then(async (r) => {
        const d = await r.json();
        if (!cancelled)
          setTx({ list: d.transmitters ?? [], info: d.satellite ?? null, loading: false, error: r.ok ? null : d.error ?? `HTTP ${r.status}` });
      })
      .catch((e: Error) => !cancelled && setTx({ list: [], info: null, loading: false, error: e.message }));
    return () => {
      cancelled = true;
    };
  }, [sat.tle.norad]);

  // Passes for the next 48 h, recomputed every 10 minutes.
  const slot = Math.floor(now / 600_000);
  const passes = useMemo(
    () => nextPasses(sat.rec, observer, slot * 600_000, 48, 5, 10, 30),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sat.tle.norad, observer.lat, observer.lon, slot]
  );

  // "Add Alert": browser notification 5 minutes before the next pass.
  useEffect(() => {
    if (!alertOn) return;
    const next = passes.find((p) => p.aos > now);
    if (!next || alerted.current === next.aos) return;
    if (next.aos - now <= 5 * 60_000) {
      alerted.current = next.aos;
      try {
        new Notification(`${shortName(sat.tle.name)} pass in ${Math.max(1, Math.round((next.aos - now) / 60_000))} min`, {
          body: `Max elevation ${Math.round(next.maxEl)}°, AOS azimuth ${Math.round(next.aosAz)}°`,
        });
      } catch {
        /* notifications unavailable */
      }
    }
  }, [alertOn, passes, now, sat.tle.name]);

  const primary = tx.list.find((t) => t.uplinkMhz && t.downlinkMhz) ?? tx.list[0];
  const active = tx.list.some((t) => t.status === "active" && t.alive);
  const tone = plTone(tx.list);
  const color = SAT_COLORS[sat.tle.group];
  const dash = tx.loading ? "…" : "—";

  const rows: [string, string][] = [
    ["NORAD ID", String(sat.tle.norad)],
    ["Orbit", st ? orbitLabel(st.altKm) : "—"],
    ["Mode", primary?.mode ? `${primary.mode}${primary.type ? ` ${primary.type}` : ""}` : featuredMode(sat.tle.name) ?? dash],
    ["Uplink (TX)", primary?.uplinkMhz ? `${fmtMhz(primary.uplinkMhz, primary.uplinkHighMhz)} MHz` : dash],
    ["Downlink (RX)", primary?.downlinkMhz ? `${fmtMhz(primary.downlinkMhz, primary.downlinkHighMhz)} MHz` : dash],
  ];
  if (tone) rows.push(["PL Tone", `${tone} Hz`]);
  if (look) rows.push(["Az / El now", `${Math.round(look.az)}° / ${Math.round(look.el)}°`]);

  const image = tx.info?.imageUrl && imgOk ? tx.info.imageUrl : null;
  const shownPasses = showAll ? passes : passes.slice(0, 4);

  return (
    <section className="dx-glass pointer-events-auto rounded-2xl p-4 text-white">
      <div className="flex items-start gap-2.5">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={`${shortName(sat.tle.name)} satellite`}
            onError={() => setImgOk(false)}
            className="h-14 w-14 shrink-0 rounded-xl bg-black/30 object-cover ring-1 ring-white/15"
          />
        ) : (
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl ring-1" style={{ background: `${color}22`, ["--tw-ring-color" as string]: `${color}66` }}>
            <Satellite className="h-7 w-7" style={{ color }} />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-lg font-bold leading-tight">{shortName(sat.tle.name)}</div>
          <div className="text-[12px] text-slate-300">{sat.tle.group === "amateur" ? "Amateur Radio Satellite" : "Weather Satellite"}</div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white">
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-3">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12px]">
          {rows.map(([k, v]) => (
            <Fragment key={k}>
              <dt className="whitespace-nowrap text-slate-400">{k}</dt>
              <dd className="truncate text-right font-semibold tabular-nums" title={v}>
                {v}
              </dd>
            </Fragment>
          ))}
          <dt className="text-slate-400">Status</dt>
          <dd className="whitespace-nowrap text-right font-semibold">
            {tx.loading ? (
              "…"
            ) : tx.list.length === 0 ? (
              <span className="text-slate-400">{tx.info?.status ? tx.info.status.replace(/^\w/, (c) => c.toUpperCase()) : "Unknown"}</span>
            ) : active ? (
              <span className="text-green-400">● Active</span>
            ) : (
              <span className="text-slate-400">● Inactive</span>
            )}
          </dd>
        </dl>
      </div>
      {tx.error && <p className="mt-1 text-[10px] text-amber-300">Frequencies unavailable: {tx.error}</p>}

      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onTrack}
          aria-pressed={tracking}
          className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-xl px-1 py-2 text-[11.5px] font-semibold ${tracking ? "dx-pill-active" : "dx-pill-active opacity-85 hover:opacity-100"}`}
        >
          <Crosshair className="h-4 w-4" /> {tracking ? "Tracking" : "Track"}
        </button>
        <button
          type="button"
          onClick={async () => {
            if (!alertOn && typeof Notification !== "undefined" && Notification.permission === "default") {
              await Notification.requestPermission();
            }
            setAlertOn((v) => !v);
          }}
          aria-pressed={alertOn}
          className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-xl px-1 py-2 text-[11.5px] font-semibold ${alertOn ? "bg-amber-500/30 ring-1 ring-amber-300/50" : "dx-pill"}`}
          title="Notify me 5 minutes before the next pass"
        >
          {alertOn ? <BellOff className="h-4 w-4" /> : <Bell className="h-4 w-4" />} {alertOn ? "Alert on" : "Add Alert"}
        </button>
        <button
          type="button"
          onClick={onOpenChat}
          disabled={!onOpenChat}
          className="dx-pill flex items-center justify-center gap-1 whitespace-nowrap rounded-xl px-1 py-2 text-[11.5px] font-semibold disabled:opacity-40"
        >
          <MessageCircle className="h-4 w-4" /> Open Chat
        </button>
      </div>

      <div className="mt-3.5 flex items-baseline justify-between">
        <div className="text-[13px] font-semibold">
          Next Passes <span className="font-normal text-slate-400">(your location)</span>
        </div>
        {passes.length > 4 && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="text-[11px] font-semibold text-[#25c0e6] hover:underline">
            {showAll ? "Show less" : "View All"}
          </button>
        )}
      </div>
      {passes.length === 0 ? (
        <p className="mt-1 text-[11px] text-slate-400">No passes above 5° in the next 48 hours.</p>
      ) : (
        <table className="mt-1.5 w-full text-[12px] tabular-nums">
          <thead className="text-[11px] text-slate-400">
            <tr className="border-b border-white/10">
              <th className="py-1 text-left font-medium">Date / Time</th>
              <th className="py-1 text-right font-medium">Az</th>
              <th className="py-1 text-right font-medium">El</th>
              <th className="py-1 text-right font-medium">Duration</th>
            </tr>
          </thead>
          <tbody>
            {shownPasses.map((p, i) => (
              <tr key={p.aos} className={i === 0 ? "bg-green-500/10 text-green-300" : "border-t border-white/[0.06]"}>
                <td className="rounded-l-md py-1 pl-1">{fmtTime(p.aos)}</td>
                <td className="py-1 text-right">{Math.round(p.aosAz)}°</td>
                <td className="py-1 text-right">{Math.round(p.maxEl)}°</td>
                <td className="rounded-r-md py-1 pr-1 text-right">{p.durationMin} min</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

type PassRow = Pass & { name: string; group: SatGroup; norad: number; mode: string | null };

/** "Upcoming Satellite Passes (Next 24 Hours)" for the popular satellites in the current filter. */
export function UpcomingPassesPanel({
  sats,
  observer,
  open,
  onOpenChange,
  onSelect,
}: {
  sats: TrackedSat[];
  observer: Observer;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onSelect: (norad: number) => void;
}) {
  const slot = Math.floor(Date.now() / 900_000);
  const [passes, setPasses] = useState<PassRow[] | null>(null);
  const featured = useMemo(() => sats.filter((s) => isFeatured(s.tle.name)), [sats]);
  const key = featured.map((s) => s.tle.norad).join(",");

  useEffect(() => {
    if (!open) return;
    setPasses(null);
    // Let the map paint first; pass prediction is a few hundred ms of maths.
    const t = setTimeout(() => {
      const start = Date.now();
      const all = featured.flatMap((s) =>
        nextPasses(s.rec, observer, start, 24, 10, 4, 60).map((p) => ({
          ...p,
          name: shortName(s.tle.name),
          group: s.tle.group,
          norad: s.tle.norad,
          mode: featuredMode(s.tle.name),
        }))
      );
      setPasses(all.sort((a, b) => a.aos - b.aos).slice(0, 12));
    }, 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key, observer.lat, observer.lon, slot]);

  return (
    <GlassPanel
      title={
        <>
          Upcoming Satellite Passes <span className="font-normal text-slate-400">(Next 24 Hours)</span>
        </>
      }
      icon={<Satellite className="h-4 w-4 text-[#25c0e6]" />}
      open={open}
      onToggle={() => onOpenChange(!open)}
    >
      {featured.length === 0 ? (
        <p className="text-[11px] text-slate-400">No popular satellites in this filter.</p>
      ) : passes == null ? (
        <p className="flex items-center gap-2 text-xs text-slate-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Predicting passes…
        </p>
      ) : passes.length === 0 ? (
        <p className="text-[11px] text-slate-400">No passes above 10° from your station in the next 24 hours.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-[12px] tabular-nums">
            <thead className="text-[11px] text-slate-400">
              <tr className="border-b border-white/10">
                <th className="py-1.5 text-left font-medium">Satellite</th>
                <th className="py-1.5 text-left font-medium">Type</th>
                <th className="py-1.5 text-left font-medium">Mode</th>
                <th className="py-1.5 text-left font-medium">AOS</th>
                <th className="py-1.5 text-right font-medium">Max El</th>
                <th className="py-1.5 text-right font-medium">Duration</th>
                <th className="w-6" />
              </tr>
            </thead>
            <tbody>
              {passes.map((p) => (
                <tr
                  key={`${p.norad}-${p.aos}`}
                  onClick={() => onSelect(p.norad)}
                  className="cursor-pointer border-t border-white/[0.06] hover:bg-white/5"
                  title={`Show ${p.name} on the map`}
                >
                  <td className="py-1.5 pr-2 font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Satellite className="h-3.5 w-3.5" style={{ color: SAT_COLORS[p.group] }} />
                      {p.name}
                    </span>
                  </td>
                  <td className="py-1.5 pr-2" style={{ color: SAT_COLORS[p.group] }}>
                    {p.group === "amateur" ? "Amateur" : "Weather"}
                  </td>
                  <td className="py-1.5 pr-2 text-slate-200">{p.mode ?? "—"}</td>
                  <td className="py-1.5 pr-2 text-slate-200">{fmtTime(p.aos)}</td>
                  <td className="py-1.5 text-right">{Math.round(p.maxEl)}°</td>
                  <td className="py-1.5 text-right">{p.durationMin} min</td>
                  <td className="py-1.5 text-right text-slate-400">
                    <ChevronRight className="ml-auto h-4 w-4" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-1.5 text-[10px] text-slate-400">Passes above 10° from your station, in your local time. Click a row to show that satellite.</p>
        </div>
      )}
    </GlassPanel>
  );
}
