"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { Marker, Popup, useMap } from "react-leaflet";
import { Loader2, RadioReceiver, Search } from "lucide-react";
import type { MapRepeater } from "@/lib/dx/openrepeater";
import { GlassPanel, PointBeamButton, field, selectField, useMapTick } from "./shared";

export type RepeaterFilter = { q: string; band: string; mode: string; activeOnly: boolean };
export const DEFAULT_REPEATER_FILTER: RepeaterFilter = { q: "", band: "all", mode: "all", activeOnly: false };

type Load = { repeaters: MapRepeater[]; loading: boolean; error: string | null };

const BAND_ORDER = ["10m", "6m", "4m", "2m", "1.25m", "70cm", "33cm", "23cm"];

/** Colour by mode family: analog FM green, DMR blue, D-STAR orange, C4FM/YSF purple, other grey. */
export function repeaterColor(mode: string) {
  const m = mode.toUpperCase();
  if (m.includes("DMR")) return "#0a58ea";
  if (m.includes("D-STAR") || m.includes("DSTAR")) return "#ea580c";
  if (m.includes("YSF") || m.includes("FUSION") || m.includes("C4FM")) return "#9333ea";
  if (m.includes("FM")) return "#16a34a";
  return "#64748b";
}
const MODE_LEGEND: [string, string][] = [
  ["FM", "#16a34a"],
  ["DMR", "#0a58ea"],
  ["D-STAR", "#ea580c"],
  ["C4FM", "#9333ea"],
  ["Other", "#64748b"],
];

/** Loads the openrepeater.org directory once the layer is first switched on. */
export function useRepeaters(enabled: boolean): Load {
  const [state, setState] = useState<Load>({ repeaters: [], loading: false, error: null });
  const loaded = useRef(false);
  useEffect(() => {
    if (!enabled || loaded.current) return;
    loaded.current = true;
    setState((s) => ({ ...s, loading: true }));
    fetch("/api/dxtools/repeaters")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
        setState({ repeaters: d.repeaters ?? [], loading: false, error: d.repeaters?.length ? null : d.error ?? null });
      })
      .catch((e: Error) => {
        loaded.current = false;
        setState((s) => ({ ...s, loading: false, error: e.message }));
      });
  }, [enabled]);
  return state;
}

export function filterRepeaters(list: MapRepeater[], f: RepeaterFilter) {
  const q = f.q.trim().toUpperCase();
  return list.filter((r) => {
    if (f.band !== "all" && r.band !== f.band) return false;
    if (f.mode !== "all" && !r.mode.toUpperCase().includes(f.mode)) return false;
    if (f.activeOnly && r.status !== "active") return false;
    if (!q) return true;
    return (
      r.callsign.includes(q) ||
      (r.city ?? "").toUpperCase().includes(q) ||
      (r.country ?? "").toUpperCase().includes(q) ||
      (r.freq ?? "").startsWith(q)
    );
  });
}

function pinIcon(r: MapRepeater) {
  return L.divIcon({
    className: "rpt-pin-wrap",
    iconSize: [18, 18],
    iconAnchor: [9, 9],
    html: `<span class="rpt-pin ${r.status !== "active" ? "is-off" : ""}" style="--c:${repeaterColor(r.mode)}">R</span>`,
  });
}

function clusterIcon(n: number) {
  const size = n < 10 ? 30 : n < 100 ? 36 : 44;
  return L.divIcon({
    className: "vhf-cluster-wrap",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span class="vhf-cluster rpt-cluster" style="width:${size}px;height:${size}px">${n}</span>`,
  });
}

function useClusters(list: MapRepeater[]) {
  const { map, tick } = useMapTick();
  return useMemo(() => {
    const zoom = map.getZoom();
    const cell = 56;
    const groups = new Map<string, MapRepeater[]>();
    for (const r of list) {
      const p = map.project([r.lat, r.lon], zoom);
      const k = zoom >= 10 ? `${r.lat.toFixed(5)}:${r.lon.toFixed(5)}` : `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`;
      const g = groups.get(k);
      if (g) g.push(r);
      else groups.set(k, [r]);
    }
    return [...groups.entries()].map(([key, items]) => ({ key, items }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, map, tick]);
}

function RepeaterPopup({ r }: { r: MapRepeater }) {
  const rows: [string, string | null][] = [
    ["Mode", r.mode],
    ["Offset", r.offset],
    ["CTCSS", r.ctcss],
    ["DCS", r.dcs],
    ["Coverage", r.coverage],
    ["Owner", r.owner],
  ];
  return (
    <div className="text-[12px] leading-snug text-slate-800">
      <div className="text-sm font-bold text-slate-900">{r.callsign}</div>
      <div className="font-semibold tabular-nums">
        {r.freq ? `${r.freq} MHz` : "—"} · {r.band}
      </div>
      <div className="mt-0.5">{[r.city, r.country].filter(Boolean).join(", ") || "—"}</div>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-2 text-[11px]">
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <Fragment2 key={k} k={k} v={v!} />
          ))}
        <dt className="text-slate-500">Status</dt>
        <dd className={r.status === "active" ? "font-semibold text-green-700" : "font-semibold text-slate-500"}>{r.status}</dd>
        <dt className="text-slate-500">Source</dt>
        <dd>
          <a href={`https://openrepeater.org/repeaters?q=${encodeURIComponent(r.callsign)}`} target="_blank" rel="noreferrer">
            openrepeater.org
          </a>
        </dd>
      </dl>
    </div>
  );
}

function Fragment2({ k, v }: { k: string; v: string }) {
  return (
    <>
      <dt className="text-slate-500">{k}</dt>
      <dd>{v}</dd>
    </>
  );
}

/** Map markers + clusters. Must be inside <MapContainer>. */
export function RepeatersLayer({
  repeaters,
  focus,
  onBeam,
}: {
  repeaters: MapRepeater[];
  focus: string | null;
  onBeam: (r: MapRepeater) => void;
}) {
  const map = useMap();
  const clusters = useClusters(repeaters);
  const refs = useRef(new Map<string, L.Marker>());

  useEffect(() => {
    if (!focus) return;
    const r = repeaters.find((x) => `${x.callsign}-${x.freq}` === focus);
    if (!r) return;
    map.flyTo([r.lat, r.lon], Math.max(map.getZoom(), 10), { duration: 0.8 });
    map.once("moveend", () => setTimeout(() => refs.current.get(focus)?.openPopup(), 50));
  }, [focus, repeaters, map]);

  return (
    <>
      {clusters.map((c) => {
        if (c.items.length === 1) {
          const r = c.items[0];
          const id = `${r.callsign}-${r.freq}`;
          return (
            <Marker
              key={id}
              position={[r.lat, r.lon]}
              icon={pinIcon(r)}
              title={`${r.callsign} ${r.freq ?? ""}`}
              ref={(m) => {
                if (m) refs.current.set(id, m);
                else refs.current.delete(id);
              }}
            >
              <Popup minWidth={220}>
                <RepeaterPopup r={r} />
                <PointBeamButton onClick={() => onBeam(r)} />
              </Popup>
            </Marker>
          );
        }
        const sameSite = c.items.every((r) => r.lat === c.items[0].lat && r.lon === c.items[0].lon);
        if (sameSite) {
          return (
            <Marker key={`s-${c.key}`} position={[c.items[0].lat, c.items[0].lon]} icon={clusterIcon(c.items.length)}>
              <Popup minWidth={230} maxHeight={320}>
                <div className="mb-1 text-[11px] font-semibold uppercase text-slate-500">{c.items.length} repeaters at this site</div>
                {c.items.map((r) => (
                  <div key={`${r.callsign}-${r.freq}`} className="border-t border-slate-200 py-1.5 first:border-t-0">
                    <RepeaterPopup r={r} />
                  </div>
                ))}
                <PointBeamButton onClick={() => onBeam(c.items[0])} />
              </Popup>
            </Marker>
          );
        }
        return (
          <Marker
            key={`c-${c.key}`}
            position={[
              c.items.reduce((s, r) => s + r.lat, 0) / c.items.length,
              c.items.reduce((s, r) => s + r.lon, 0) / c.items.length,
            ]}
            icon={clusterIcon(c.items.length)}
            title={`${c.items.length} repeaters — click to zoom in`}
            eventHandlers={{
              click: () => {
                const b = L.latLngBounds(c.items.map((r) => [r.lat, r.lon] as [number, number]));
                map.flyToBounds(b, { padding: [40, 40], maxZoom: 12 });
              },
            }}
          />
        );
      })}
    </>
  );
}

export function RepeatersPanel({
  load,
  filter,
  onFilterChange,
  open,
  onOpenChange,
  onFocus,
}: {
  load: Load;
  filter: RepeaterFilter;
  onFilterChange: (f: RepeaterFilter) => void;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onFocus: (r: MapRepeater) => void;
}) {
  const { repeaters } = load;
  const bands = useMemo(() => {
    const set = [...new Set(repeaters.map((r) => r.band))];
    return set.sort((a, b) => (BAND_ORDER.indexOf(a) + 99) % 99 - (BAND_ORDER.indexOf(b) + 99) % 99 || a.localeCompare(b));
  }, [repeaters]);
  const shown = useMemo(() => filterRepeaters(repeaters, filter), [repeaters, filter]);

  return (
    <GlassPanel
      title="Repeaters (OpenRepeater)"
      icon={<RadioReceiver className="h-4 w-4 text-green-300" />}
      open={open}
      onToggle={() => onOpenChange(!open)}
      actions={<span className="text-[11px] tabular-nums text-slate-300">{load.loading ? "…" : `${shown.length}/${repeaters.length}`}</span>}
    >
      {load.error && repeaters.length === 0 ? (
        <p className="rounded-md bg-red-500/15 px-2 py-1.5 text-[11px] text-red-200">Couldn&apos;t load repeaters: {load.error}</p>
      ) : load.loading ? (
        <p className="flex items-center gap-2 text-xs text-slate-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading openrepeater.org…
        </p>
      ) : (
        <>
          <label className="relative block">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={filter.q}
              onChange={(e) => onFilterChange({ ...filter, q: e.target.value })}
              placeholder="Callsign, city, country, MHz"
              className={`${field} pl-7`}
              aria-label="Search repeaters"
            />
          </label>
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <select value={filter.band} onChange={(e) => onFilterChange({ ...filter, band: e.target.value })} className={selectField} aria-label="Band">
              <option value="all">All bands</option>
              {bands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <select value={filter.mode} onChange={(e) => onFilterChange({ ...filter, mode: e.target.value })} className={selectField} aria-label="Mode">
              <option value="all">All modes</option>
              {["FM", "DMR", "D-STAR", "YSF", "M17", "NXDN", "P25"].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
          <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={filter.activeOnly}
              onChange={(e) => onFilterChange({ ...filter, activeOnly: e.target.checked })}
              className="h-3.5 w-3.5 accent-[#0a58ea]"
            />
            Active repeaters only
          </label>
          <ul className="vhf-scrollbar mt-2 max-h-48 divide-y divide-white/10 overflow-y-auto rounded-md bg-black/20">
            {shown.slice(0, 200).map((r) => (
              <li key={`${r.callsign}-${r.freq}`}>
                <button
                  type="button"
                  onClick={() => onFocus(r)}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-white/10"
                >
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: repeaterColor(r.mode) }} />
                  <span className="w-16 shrink-0 truncate font-semibold">{r.callsign}</span>
                  <span className="w-16 shrink-0 tabular-nums text-slate-300">{r.freq ?? "—"}</span>
                  <span className="min-w-0 flex-1 truncate text-[10px] text-slate-400">{r.city || r.country || ""}</span>
                </button>
              </li>
            ))}
            {shown.length === 0 && <li className="px-2 py-3 text-center text-xs text-slate-400">No repeaters match.</li>}
          </ul>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-300">
            {MODE_LEGEND.map(([m, c]) => (
              <span key={m} className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: c }} />
                {m}
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] leading-snug text-slate-400">Public repeater directory from openrepeater.org, refreshed every 10 min.</p>
        </>
      )}
    </GlassPanel>
  );
}
