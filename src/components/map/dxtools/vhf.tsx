"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import { Marker, Popup, useMap } from "react-leaflet";
import { Antenna, Loader2, Search } from "lucide-react";
import {
  BEACON_STATUS_TONE,
  beaconStatus,
  sortBands,
  type BeaconStatusLabel,
  type VhfBeacon,
} from "@/lib/dx/vhfBeacons";
import { GlassPanel, PointBeamButton, field, selectField, useMapTick } from "./shared";

export type VhfFilter = { q: string; band: string; region: string; status: "all" | BeaconStatusLabel; hideStale: boolean };
export const DEFAULT_VHF_FILTER: VhfFilter = { q: "", band: "all", region: "all", status: "all", hideStale: false };

type Load = { beacons: VhfBeacon[]; origin: string | null; loading: boolean; error: string | null };

/** Fetches the beacon directory once the layer is first enabled. */
export function useVhfBeacons(enabled: boolean): Load {
  const [state, setState] = useState<Load>({ beacons: [], origin: null, loading: false, error: null });
  const loaded = useRef(false);
  useEffect(() => {
    if (!enabled || loaded.current) return;
    loaded.current = true;
    setState((s) => ({ ...s, loading: true }));
    fetch("/api/dxtools/vhf-beacons")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
        setState({ beacons: d.beacons ?? [], origin: d.origin ?? null, loading: false, error: null });
      })
      .catch((e: Error) => {
        loaded.current = false; // allow retry on next enable
        setState((s) => ({ ...s, loading: false, error: e.message }));
      });
  }, [enabled]);
  return state;
}

export function filterVhf(beacons: VhfBeacon[], f: VhfFilter) {
  const q = f.q.trim().toUpperCase();
  return beacons.filter((b) => {
    if (f.band !== "all" && b.band !== f.band) return false;
    if (f.region !== "all" && (b.region ?? "Unknown") !== f.region) return false;
    const st = beaconStatus(b);
    if (f.status !== "all" && st.label !== f.status) return false;
    if (f.hideStale && st.stale) return false;
    if (!q) return true;
    return (
      b.callsign.includes(q) ||
      (b.grid ?? "").toUpperCase().startsWith(q) ||
      (b.country ?? "").toUpperCase().includes(q) ||
      (b.location ?? "").toUpperCase().includes(q) ||
      String(b.freq_mhz).startsWith(q)
    );
  });
}

const fmtFreq = (mhz: number) => (mhz >= 1000 ? `${(mhz / 1000).toFixed(4)} GHz` : `${mhz.toFixed(3)} MHz`);

function beaconIcon(b: VhfBeacon, focused: boolean) {
  const st = beaconStatus(b);
  const color = BEACON_STATUS_TONE[st.label];
  return L.divIcon({
    className: "vhf-bcn-wrap",
    iconSize: [16, 16],
    iconAnchor: [8, 8],
    html: `<span class="vhf-bcn ${focused ? "is-focus" : ""} ${st.stale ? "is-stale" : ""}" style="--c:${color}"></span>`,
  });
}

function clusterIcon(n: number) {
  const size = n < 10 ? 30 : n < 50 ? 36 : 44;
  return L.divIcon({
    className: "vhf-cluster-wrap",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span class="vhf-cluster" style="width:${size}px;height:${size}px">${n}</span>`,
  });
}

/** Simple screen-space grid clustering (no plugin): beacons within one cell merge. */
function useClusters(beacons: VhfBeacon[]) {
  const { map, tick } = useMapTick();
  return useMemo(() => {
    const zoom = map.getZoom();
    const pts = beacons.filter((b) => b.lat != null && b.lon != null);
    const cell = 52;
    const groups = new Map<string, VhfBeacon[]>();
    for (const b of pts) {
      const p = map.project([b.lat!, b.lon!], zoom);
      // Zoomed in: only beacons sharing one site stay grouped.
      const k = zoom >= 9 ? `${b.lat!.toFixed(5)}:${b.lon!.toFixed(5)}` : `${Math.floor(p.x / cell)}:${Math.floor(p.y / cell)}`;
      const g = groups.get(k);
      if (g) g.push(b);
      else groups.set(k, [b]);
    }
    return [...groups.entries()].map(([key, items]) => ({ key, items }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [beacons, map, tick]);
}

function BeaconPopup({ b }: { b: VhfBeacon }) {
  const st = beaconStatus(b);
  return (
    <div className="text-[12px] leading-snug text-slate-800">
      <div className="text-sm font-bold text-slate-900">{b.callsign}</div>
      <div className="font-semibold tabular-nums">
        {fmtFreq(b.freq_mhz)} · {b.band}
      </div>
      <div className="mt-0.5">{[b.location, b.country].filter(Boolean).join(", ") || "—"}</div>
      <div className="text-slate-600">
        {b.grid ? `Grid ${b.grid} · ` : ""}
        {b.lat?.toFixed(3)}, {b.lon?.toFixed(3)}
      </div>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-2 text-[11px]">
        {b.mode && (
          <>
            <dt className="text-slate-500">Mode</dt>
            <dd>{b.mode}</dd>
          </>
        )}
        {b.power && (
          <>
            <dt className="text-slate-500">Power</dt>
            <dd>{b.power}</dd>
          </>
        )}
        {b.antenna && (
          <>
            <dt className="text-slate-500">Antenna</dt>
            <dd>{b.antenna}</dd>
          </>
        )}
        <dt className="text-slate-500">Status</dt>
        <dd>
          <span style={{ color: BEACON_STATUS_TONE[st.label] }} className="font-semibold">
            {st.label}
          </span>
          {st.note ? ` · ${st.note}` : ""}
        </dd>
        <dt className="text-slate-500">Verified</dt>
        <dd>
          {b.last_verified ?? "never"}
          {st.stale && <span className="ml-1 font-semibold text-amber-700">· stale record</span>}
        </dd>
        <dt className="text-slate-500">Source</dt>
        <dd>
          {b.source_url ? (
            <a href={b.source_url} target="_blank" rel="noreferrer">
              {b.source}
            </a>
          ) : (
            b.source
          )}
        </dd>
      </dl>
    </div>
  );
}

/** Map markers + clusters. Must be inside <MapContainer>. */
export function VhfBeaconsLayer({
  beacons,
  focusId,
  onBeam,
}: {
  beacons: VhfBeacon[];
  focusId: string | null;
  onBeam: (b: VhfBeacon) => void;
}) {
  const map = useMap();
  const clusters = useClusters(beacons);
  const refs = useRef(new Map<string, L.Marker>());

  // Directory click → fly to the beacon and open its popup.
  useEffect(() => {
    if (!focusId) return;
    const b = beacons.find((x) => x.id === focusId);
    if (!b || b.lat == null || b.lon == null) return;
    map.flyTo([b.lat, b.lon], Math.max(map.getZoom(), 9), { duration: 0.8 });
    const open = () => refs.current.get(focusId)?.openPopup();
    map.once("moveend", () => setTimeout(open, 50));
  }, [focusId, beacons, map]);

  return (
    <>
      {clusters.map((c) =>
        c.items.length === 1 ? (
          <Marker
            key={c.items[0].id}
            position={[c.items[0].lat!, c.items[0].lon!]}
            icon={beaconIcon(c.items[0], c.items[0].id === focusId)}
            title={`${c.items[0].callsign} ${fmtFreq(c.items[0].freq_mhz)}`}
            ref={(m) => {
              if (m) refs.current.set(c.items[0].id, m);
              else refs.current.delete(c.items[0].id);
            }}
          >
            <Popup minWidth={230}>
              <BeaconPopup b={c.items[0]} />
              <PointBeamButton onClick={() => onBeam(c.items[0])} />
            </Popup>
          </Marker>
        ) : c.items.every((b) => b.lat === c.items[0].lat && b.lon === c.items[0].lon) ? (
          <Marker
            key={`s-${c.key}`}
            position={[c.items[0].lat!, c.items[0].lon!]}
            icon={clusterIcon(c.items.length)}
            title={`${c.items.length} beacons at one site`}
            ref={(m) => {
              for (const b of c.items) {
                if (m) refs.current.set(b.id, m);
                else refs.current.delete(b.id);
              }
            }}
          >
            <Popup minWidth={240} maxHeight={320}>
              <div className="mb-1 text-[11px] font-semibold uppercase text-slate-500">{c.items.length} beacons at this site</div>
              {c.items.map((b) => (
                <div key={b.id} className="border-t border-slate-200 py-1.5 first:border-t-0">
                  <BeaconPopup b={b} />
                  <PointBeamButton onClick={() => onBeam(b)} />
                </div>
              ))}
            </Popup>
          </Marker>
        ) : (
          <Marker
            key={`c-${c.key}`}
            position={[
              c.items.reduce((s, b) => s + b.lat!, 0) / c.items.length,
              c.items.reduce((s, b) => s + b.lon!, 0) / c.items.length,
            ]}
            icon={clusterIcon(c.items.length)}
            title={`${c.items.length} beacons — click to zoom in`}
            eventHandlers={{
              click: () => {
                const bounds = L.latLngBounds(c.items.map((b) => [b.lat!, b.lon!] as [number, number]));
                if (bounds.getNorthEast().equals(bounds.getSouthWest())) map.flyTo(bounds.getCenter(), 10);
                else map.flyToBounds(bounds, { padding: [40, 40], maxZoom: 12 });
              },
            }}
          />
        )
      )}
    </>
  );
}

export function VhfBeaconsPanel({
  load,
  filter,
  onFilterChange,
  open,
  onOpenChange,
  onFocus,
}: {
  load: Load;
  filter: VhfFilter;
  onFilterChange: (f: VhfFilter) => void;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onFocus: (b: VhfBeacon) => void;
}) {
  const { beacons } = load;
  const bands = useMemo(() => sortBands([...new Set(beacons.map((b) => b.band))], beacons), [beacons]);
  const regions = useMemo(() => [...new Set(beacons.map((b) => b.region ?? "Unknown"))].sort(), [beacons]);
  const shown = useMemo(() => filterVhf(beacons, filter), [beacons, filter]);
  const staleCount = useMemo(() => beacons.filter((b) => beaconStatus(b).stale).length, [beacons]);

  return (
    <GlassPanel
      title="VHF/UHF Beacons"
      icon={<Antenna className="h-4 w-4 text-[#25c0e6]" />}
      open={open}
      onToggle={() => onOpenChange(!open)}
      actions={
        <span className="text-[11px] tabular-nums text-slate-300">
          {load.loading ? "…" : `${shown.length}/${beacons.length}`}
        </span>
      }
    >
      {load.error ? (
        <p className="rounded-md bg-red-500/15 px-2 py-1.5 text-[11px] text-red-200">Couldn&apos;t load beacons: {load.error}</p>
      ) : load.loading ? (
        <p className="flex items-center gap-2 text-xs text-slate-300">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading directory…
        </p>
      ) : (
        <>
          <label className="relative block">
            <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={filter.q}
              onChange={(e) => onFilterChange({ ...filter, q: e.target.value })}
              placeholder="Callsign, grid, country, MHz"
              className={`${field} pl-7`}
              aria-label="Search beacons"
            />
          </label>
          <div className="mt-2 grid grid-cols-3 gap-1.5">
            <select value={filter.band} onChange={(e) => onFilterChange({ ...filter, band: e.target.value })} className={selectField} aria-label="Band">
              <option value="all">All bands</option>
              {bands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <select value={filter.region} onChange={(e) => onFilterChange({ ...filter, region: e.target.value })} className={selectField} aria-label="Region">
              <option value="all">All regions</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select
              value={filter.status}
              onChange={(e) => onFilterChange({ ...filter, status: e.target.value as VhfFilter["status"] })}
              className={selectField}
              aria-label="Status"
            >
              <option value="all">Any status</option>
              {(Object.keys(BEACON_STATUS_TONE) as BeaconStatusLabel[]).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <label className="mt-2 flex items-center gap-2 text-[11px] text-slate-300">
            <input
              type="checkbox"
              checked={filter.hideStale}
              onChange={(e) => onFilterChange({ ...filter, hideStale: e.target.checked })}
              className="h-3.5 w-3.5 accent-[#0a58ea]"
            />
            Hide stale records ({staleCount} not re-verified in 3+ years)
          </label>

          <ul className="vhf-scrollbar mt-2 max-h-48 divide-y divide-white/10 overflow-y-auto rounded-md bg-black/20">
            {shown.slice(0, 200).map((b) => {
              const st = beaconStatus(b);
              return (
                <li key={b.id}>
                  <button
                    type="button"
                    onClick={() => onFocus(b)}
                    disabled={b.lat == null}
                    className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-xs hover:bg-white/10 disabled:opacity-50"
                  >
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: BEACON_STATUS_TONE[st.label] }} title={st.label} />
                    <span className="w-16 shrink-0 truncate font-semibold">{b.callsign}</span>
                    <span className="min-w-0 flex-1 truncate tabular-nums text-slate-300">{fmtFreq(b.freq_mhz)}</span>
                    <span className="shrink-0 text-[10px] text-slate-400">{b.grid?.slice(0, 6) ?? ""}</span>
                  </button>
                </li>
              );
            })}
            {shown.length === 0 && <li className="px-2 py-3 text-center text-xs text-slate-400">No beacons match.</li>}
          </ul>

          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-300">
            {(Object.entries(BEACON_STATUS_TONE) as [BeaconStatusLabel, string][]).map(([s, c]) => (
              <span key={s} className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: c }} />
                {s}
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-[10px] leading-snug text-slate-400">
            Directory status as reported by the source — never a live signal check. Source: IARU Region 1 VHF/UHF
            beacon list{load.origin === "bundled" ? " (bundled snapshot)" : ""}. Region 1 only so far.
          </p>
        </>
      )}
    </GlassPanel>
  );
}
