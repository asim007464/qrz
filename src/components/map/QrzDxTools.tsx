"use client";

/**
 * QRZ.info map tools: the same panels and layers as the DXPATH map (DX Circle,
 * DX Tools — FT8 Live Map, HF Beacons, VHF/UHF Beacons, Repeaters, Satellites,
 * Beam Heading — plus weather radar), in QRZ.info colours and with QRZ.info's
 * own operators. Nothing here is linked to DXPATH; data comes from public feeds
 * through QRZ.info's /api/dxtools routes.
 *
 * Usage: const dx = useQrzDxTools(...) in the map component, then
 * <DxToolsMapLayers dx={dx} /> inside <MapContainer> and <DxToolsOverlay dx={dx} /> beside it.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import L from "leaflet";
import { Circle, Marker, Polygon, Polyline, TileLayer, useMap } from "react-leaflet";
import { CloudRain, Minus, Plus } from "lucide-react";
import { destinationPoint, formatKm, greatCirclePoints } from "@/lib/dx/geo";
import { latLonToGrid, routePoints, solveBeam, travel, type GeoPoint } from "@/lib/dx/geodesy";
import { lookupDestination, type KnownStation } from "@/lib/dx/beamLookup";
import { DxToolsMenu, type DxToolId, type DxToolState } from "./dxtools/DxToolsMenu";
import { BeamHeadingPanel, type BeamState } from "./dxtools/BeamHeadingPanel";
import { HfBeaconsLayer, HfBeaconsPanel, type HfFilter } from "./dxtools/hf";
import { DEFAULT_VHF_FILTER, VhfBeaconsLayer, VhfBeaconsPanel, filterVhf, useVhfBeacons, type VhfFilter } from "./dxtools/vhf";
import { DEFAULT_FT8_QUERY, Ft8Layer, Ft8Panel, useFt8, type Ft8Query } from "./dxtools/ft8";
import { DEFAULT_REPEATER_FILTER, RepeatersLayer, RepeatersPanel, filterRepeaters, useRepeaters, type RepeaterFilter } from "./dxtools/repeaters";
import {
  DEFAULT_SAT_FILTER,
  SatelliteInfoPanel,
  SatellitesLayer,
  SatellitesPanel,
  UpcomingPassesPanel,
  filterSats,
  useSatellites,
  type SatFilter,
} from "./dxtools/satellites";
import { GlassPanel } from "./dxtools/shared";

export type DxStation = { id: string; callsign: string; lat: number; lon: number };

const DX_PRESETS = [250, 500, 1000, 1500];
const DX_MIN = 50;
const DX_MAX = 5000;
const DX_STEP = 250;
const DEFAULT_HOME: [number, number] = [25, 10];

const startOpen = () => typeof window === "undefined" || window.innerWidth >= 640;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const chip = (text: string) =>
  L.divIcon({ className: "qrz-station", iconSize: [0, 0], iconAnchor: [0, 0], html: `<span class="qrz-chip">${esc(text)}</span>` });

const targetIcon = (label: string) =>
  L.divIcon({
    className: "qrz-station",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `<div class="qrz-station__inner is-selected"><span class="qrz-glow-marker__dot qrz-glow-marker__dot--live"></span><span class="qrz-station__label is-live">${esc(label)}</span></div>`,
  });

/** Antenna beam sector: ±halfWidth° around `bearing`, out to `km`. */
function beamSector(from: GeoPoint, bearing: number, km: number, halfWidth = 15): [number, number][] {
  const pts: [number, number][] = [[from.lat, from.lon]];
  let prev = from.lon;
  for (let a = -halfWidth; a <= halfWidth; a += 2.5) {
    const p = travel(from, bearing + a, km);
    let lon = p.lon;
    while (lon - prev > 180) lon -= 360;
    while (lon - prev < -180) lon += 360;
    prev = lon;
    pts.push([p.lat, lon]);
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/* State                                                               */
/* ------------------------------------------------------------------ */

export function useQrzDxTools({
  stations,
  home: homeStation,
  selected,
}: {
  /** QRZ.info operators on the map (exact positions for beam lookups). */
  stations: DxStation[];
  /** The signed-in operator's own station, when known. */
  home: DxStation | null;
  /** Operator clicked on the map — the beam points at it. */
  selected: DxStation | null;
}) {
  const [dxCircleKm, setDxCircleKm] = useState(500);
  const [dxOpen, setDxOpen] = useState(startOpen);
  const [toolsOpen, setToolsOpen] = useState(startOpen);
  const [tools, setTools] = useState<DxToolState>({ ft8: false, hf: false, vhf: false, repeaters: false, sats: false, beam: true });
  const [radar, setRadar] = useState(false);
  const [beamOpen, setBeamOpen] = useState(false);
  const [hfOpen, setHfOpen] = useState(true);
  const [vhfOpen, setVhfOpen] = useState(true);
  const [ft8Open, setFt8Open] = useState(true);
  const [rptOpen, setRptOpen] = useState(true);
  const [satOpen, setSatOpen] = useState(startOpen);
  const [passesOpen, setPassesOpen] = useState(false);
  const [hfFilter, setHfFilter] = useState<HfFilter>({ band: "all", country: "all" });
  const [vhfFilter, setVhfFilter] = useState<VhfFilter>(DEFAULT_VHF_FILTER);
  const [vhfFocus, setVhfFocus] = useState<string | null>(null);
  const [ft8Query, setFt8Query] = useState<Ft8Query>(DEFAULT_FT8_QUERY);
  const [rptFilter, setRptFilter] = useState<RepeaterFilter>(DEFAULT_REPEATER_FILTER);
  const [rptFocus, setRptFocus] = useState<string | null>(null);
  const [satFilter, setSatFilter] = useState<SatFilter>(DEFAULT_SAT_FILTER);
  const [satSelected, setSatSelected] = useState<number | null>(null);
  const [satTracking, setSatTracking] = useState(false);

  const home = useMemo<[number, number]>(() => (homeStation ? [homeStation.lat, homeStation.lon] : DEFAULT_HOME), [homeStation]);
  const homePoint = useMemo<GeoPoint>(() => {
    const g = latLonToGrid(home[0], home[1]);
    return { lat: home[0], lon: home[1], grid: g, label: homeStation ? `${homeStation.callsign} (${g.slice(0, 4)})` : `Map centre (${g.slice(0, 4)})` };
  }, [home, homeStation]);

  const [beam, setBeam] = useState<BeamState>(() => ({ from: homePoint, to: null, showPath: true, showLongPath: false, antenna: false, pick: null }));
  const patchBeam = useCallback((p: Partial<BeamState>) => setBeam((b) => ({ ...b, ...p })), []);
  const skipFlyRef = useRef(false);

  // Follow the home station once it is known, while the start is still "home".
  const prevHome = useRef(homePoint.label);
  useEffect(() => {
    const was = prevHome.current;
    prevHome.current = homePoint.label;
    setBeam((b) => (b.from.label === was ? { ...b, from: homePoint } : b));
  }, [homePoint]);

  const known = useMemo(() => {
    const m = new Map<string, KnownStation>();
    for (const s of stations) m.set(s.callsign.toUpperCase(), { callsign: s.callsign.toUpperCase(), lat: s.lat, lon: s.lon });
    return m;
  }, [stations]);

  // Clicking an operator points the beam at it (like DXPATH).
  useEffect(() => {
    if (!selected || (homeStation && selected.id === homeStation.id)) return;
    const r = lookupDestination(selected.callsign, known);
    if (!r.ok) return;
    setTools((t) => (t.beam ? t : { ...t, beam: true }));
    setBeam((b) => ({ ...b, to: r.dest, pick: null }));
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const solution = useMemo(() => (beam.to ? solveBeam(beam.from, beam.to) : null), [beam.from, beam.to]);

  const pointBeamAt = useCallback(
    (lat: number, lon: number, call: string, grid?: string) => {
      const g = grid && grid.length >= 4 ? grid : latLonToGrid(lat, lon);
      setTools((t) => ({ ...t, beam: true }));
      setBeamOpen(true);
      patchBeam({ to: { lat, lon, grid: g, label: `${call} (${g.slice(0, 4).toUpperCase()})` }, pick: null });
    },
    [patchBeam]
  );

  useEffect(() => {
    if (!beam.pick) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && patchBeam({ pick: null });
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [beam.pick, patchBeam]);

  const vhf = useVhfBeacons(tools.vhf);
  const vhfShown = useMemo(() => filterVhf(vhf.beacons, vhfFilter), [vhf.beacons, vhfFilter]);
  const ft8 = useFt8(tools.ft8, ft8Query);
  const rpt = useRepeaters(tools.repeaters);
  const rptShown = useMemo(() => filterRepeaters(rpt.repeaters, rptFilter), [rpt.repeaters, rptFilter]);
  const sats = useSatellites(tools.sats);
  const satsShown = useMemo(() => {
    const list = filterSats(sats.sats, satFilter);
    const sel = satSelected != null ? sats.sats.find((s) => s.tle.norad === satSelected) : undefined;
    return sel && !list.includes(sel) ? [...list, sel] : list;
  }, [sats.sats, satFilter, satSelected]);
  const selectedSat = satSelected != null ? sats.sats.find((s) => s.tle.norad === satSelected) ?? null : null;

  const toggleTool = (id: DxToolId) => setTools((t) => ({ ...t, [id]: !t[id] }));

  return {
    home, homePoint, dxCircleKm, setDxCircleKm, dxOpen, setDxOpen, toolsOpen, setToolsOpen, tools, toggleTool, radar, setRadar,
    beam, setBeam, patchBeam, solution, skipFlyRef, beamOpen, setBeamOpen, known, pointBeamAt,
    hfOpen, setHfOpen, hfFilter, setHfFilter,
    vhf, vhfShown, vhfOpen, setVhfOpen, vhfFilter, setVhfFilter, vhfFocus, setVhfFocus,
    ft8, ft8Open, setFt8Open, ft8Query, setFt8Query,
    rpt, rptShown, rptOpen, setRptOpen, rptFilter, setRptFilter, rptFocus, setRptFocus,
    sats, satsShown, satOpen, setSatOpen, passesOpen, setPassesOpen, satFilter, setSatFilter, satSelected, setSatSelected, satTracking, setSatTracking, selectedSat,
  };
}

export type QrzDxTools = ReturnType<typeof useQrzDxTools>;

/* ------------------------------------------------------------------ */
/* Inside <MapContainer>                                               */
/* ------------------------------------------------------------------ */

function BeamFocus({ from, to, skipRef }: { from: GeoPoint; to: GeoPoint | null; skipRef: { current: boolean } }) {
  const map = useMap();
  const key = to ? `${to.lat.toFixed(4)},${to.lon.toFixed(4)}` : null;
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!to || !key || key === last.current) {
      if (!to) last.current = null;
      return;
    }
    last.current = key;
    if (skipRef.current) {
      skipRef.current = false;
      return;
    }
    map.flyToBounds(L.latLngBounds([[from.lat, from.lon], [to.lat, to.lon]]), { padding: [90, 90], maxZoom: 7, duration: 0.8 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key]);
  return null;
}

/** Map click while picking a beam endpoint. Returns true when the click was used. */
function PickClicks({ dx }: { dx: QrzDxTools }) {
  const map = useMap();
  const ref = useRef(dx);
  ref.current = dx;
  useEffect(() => {
    const h = (e: L.LeafletMouseEvent) => {
      const d = ref.current;
      if (!d.beam.pick) return;
      const p = { lat: e.latlng.lat, lon: ((((e.latlng.lng + 180) % 360) + 360) % 360) - 180 };
      const g = latLonToGrid(p.lat, p.lon);
      d.skipFlyRef.current = d.beam.pick === "to";
      d.patchBeam({ [d.beam.pick]: { ...p, grid: g, label: `Map point (${g})` }, pick: null });
    };
    map.on("click", h);
    return () => {
      map.off("click", h);
    };
  }, [map]);
  useEffect(() => {
    map.getContainer().classList.toggle("vhf-picking", Boolean(dx.beam.pick));
  }, [map, dx.beam.pick]);
  return null;
}

function RainRadarLayer({ opacity = 0.7 }: { opacity?: number }) {
  const [tileUrl, setTileUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("https://api.rainviewer.com/public/weather-maps.json");
        const json = (await res.json()) as { host: string; radar?: { past?: { path: string }[] } };
        const latest = json.radar?.past?.at(-1);
        if (!cancelled && latest) setTileUrl(`${json.host}${latest.path}/256/{z}/{x}/{y}/2/1_1.png`);
      } catch {
        /* radar is optional */
      }
    }
    void load();
    const id = setInterval(load, 10 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);
  if (!tileUrl) return null;
  return <TileLayer key={tileUrl} url={tileUrl} opacity={opacity} maxNativeZoom={7} attribution='Radar &copy; <a href="https://www.rainviewer.com">RainViewer</a>' zIndex={350} />;
}

export function DxToolsMapLayers({ dx }: { dx: QrzDxTools }) {
  const { beam, solution, tools } = dx;
  const rings = [1, 2, 3].map((m) => dx.dxCircleKm * m).filter((km) => km <= 15000);
  const showRoute = tools.beam && beam.showPath && beam.to && solution?.ok;

  return (
    <>
      <PickClicks dx={dx} />
      <BeamFocus from={beam.from} to={tools.beam ? beam.to : null} skipRef={dx.skipFlyRef} />
      {dx.radar && <RainRadarLayer />}

      {/* DX Circle around the start station */}
      {rings.map((km, i) => {
        const lbl = destinationPoint(beam.from.lat, beam.from.lon, 300, km);
        return (
          <Fragment key={km}>
            <Circle
              center={[beam.from.lat, beam.from.lon]}
              radius={km * 1000}
              interactive={false}
              pathOptions={{
                color: i === 0 ? "#25c0e6" : "#4f8ff7",
                weight: i === 0 ? 2 : 1.2,
                opacity: 0.85,
                dashArray: "5 6",
                fillColor: "#0a58ea",
                fillOpacity: i === 0 ? 0.08 : 0,
              }}
            />
            <Marker position={[lbl.lat, lbl.lon]} icon={chip(formatKm(km))} interactive={false} keyboard={false} />
          </Fragment>
        );
      })}

      {/* Beam Heading: antenna sector, long path, short path */}
      {tools.beam && beam.antenna && solution?.ok && (
        <Polygon
          positions={beamSector(beam.from, solution.shortPath, Math.min(Math.max(solution.km * 1.1, 1500), 8000))}
          interactive={false}
          pathOptions={{ color: "#25c0e6", weight: 1, opacity: 0.8, fillColor: "#0a58ea", fillOpacity: 0.2 }}
        />
      )}
      {showRoute && beam.showLongPath && solution?.ok && (
        <Polyline
          positions={routePoints(beam.from, solution.longPath, solution.longPathKm)}
          interactive={false}
          pathOptions={{ color: "#e8652a", weight: 2.5, opacity: 0.9, dashArray: "8 7" }}
        />
      )}
      {showRoute &&
        solution?.ok &&
        (() => {
          const pts = greatCirclePoints(beam.from.lat, beam.from.lon, beam.to!.lat, beam.to!.lon, 64);
          const mid = pts[Math.floor(pts.length / 2)];
          return (
            <>
              <Polyline positions={pts} interactive={false} pathOptions={{ color: "#050a1a", weight: 6, opacity: 0.45 }} />
              <Polyline positions={pts} interactive={false} pathOptions={{ color: "#25c0e6", weight: 3.5, opacity: 1 }} />
              <Marker position={mid} icon={chip(formatKm(solution.km))} interactive={false} keyboard={false} />
            </>
          );
        })()}
      {tools.beam && beam.to && (
        <Marker
          position={[beam.to.lat, beam.to.lon]}
          icon={targetIcon(beam.to.approx ? `≈ ${beam.to.label}` : beam.to.label.replace(/ \(.*\)$/, ""))}
          zIndexOffset={950}
          interactive={false}
        />
      )}

      {tools.ft8 && <Ft8Layer reports={dx.ft8.reports} minutes={dx.ft8Query.minutes} onBeam={(e) => dx.pointBeamAt(e.lat, e.lon, e.call, e.grid)} />}
      {tools.hf && <HfBeaconsLayer filter={dx.hfFilter} onBeam={(b) => dx.pointBeamAt(b.lat, b.lon, b.callsign, b.grid)} />}
      {tools.vhf && (
        <VhfBeaconsLayer
          beacons={dx.vhfShown}
          focusId={dx.vhfFocus}
          onBeam={(b) => b.lat != null && b.lon != null && dx.pointBeamAt(b.lat, b.lon, b.callsign, b.grid ?? undefined)}
        />
      )}
      {tools.repeaters && <RepeatersLayer repeaters={dx.rptShown} focus={dx.rptFocus} onBeam={(r) => dx.pointBeamAt(r.lat, r.lon, r.callsign)} />}
      {tools.sats && (
        <SatellitesLayer
          sats={dx.satsShown}
          selected={dx.satSelected}
          tracking={dx.satTracking}
          onSelect={(n) => {
            dx.setSatSelected(n);
            dx.setSatOpen(true);
          }}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Beside <MapContainer>: floating glass panels                        */
/* ------------------------------------------------------------------ */

export function DxToolsOverlay({ dx, extraPanels }: { dx: QrzDxTools; extraPanels?: ReactNode }) {
  const [draft, setDraft] = useState(String(dx.dxCircleKm));
  useEffect(() => setDraft(String(dx.dxCircleKm)), [dx.dxCircleKm]);
  const observer = { lat: dx.home[0], lon: dx.home[1] };
  const satCardRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (dx.satSelected == null) return;
    const t = setTimeout(() => satCardRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 80);
    return () => clearTimeout(t);
  }, [dx.satSelected]);

  const commit = () => {
    const n = Math.round(Number(draft));
    if (Number.isFinite(n) && n > 0) dx.setDxCircleKm(Math.min(DX_MAX, Math.max(DX_MIN, n)));
    else setDraft(String(dx.dxCircleKm));
  };

  const layerPanels = (
    <>
      {dx.tools.ft8 && <Ft8Panel query={dx.ft8Query} onQueryChange={dx.setFt8Query} data={dx.ft8} open={dx.ft8Open} onOpenChange={dx.setFt8Open} />}
      {dx.tools.hf && (
        <HfBeaconsPanel
          filter={dx.hfFilter}
          onFilterChange={dx.setHfFilter}
          open={dx.hfOpen}
          onOpenChange={dx.setHfOpen}
          onBeam={(b) => dx.pointBeamAt(b.lat, b.lon, b.callsign, b.grid)}
        />
      )}
      {dx.tools.vhf && (
        <VhfBeaconsPanel
          load={dx.vhf}
          filter={dx.vhfFilter}
          onFilterChange={dx.setVhfFilter}
          open={dx.vhfOpen}
          onOpenChange={dx.setVhfOpen}
          onFocus={(b) => dx.setVhfFocus(b.id)}
        />
      )}
      {dx.tools.repeaters && (
        <RepeatersPanel
          load={dx.rpt}
          filter={dx.rptFilter}
          onFilterChange={dx.setRptFilter}
          open={dx.rptOpen}
          onOpenChange={dx.setRptOpen}
          onFocus={(r) => dx.setRptFocus(`${r.callsign}-${r.freq}`)}
        />
      )}
      {dx.tools.sats && dx.sats.sats.length > 0 && (
        <UpcomingPassesPanel
          sats={dx.satsShown}
          observer={observer}
          open={dx.passesOpen}
          onOpenChange={dx.setPassesOpen}
          onSelect={(n) => {
            dx.setSatSelected(n);
            dx.setSatTracking(false);
          }}
        />
      )}
    </>
  );

  return (
    <>
      {/* Right column: DX Circle, DX Tools, Beam Heading, Satellites */}
      <div className="vhf-scrollbar pointer-events-none absolute right-3 top-3 z-[1000] flex max-h-[calc(100%-5.5rem)] w-[min(300px,calc(100%-1.5rem))] flex-col gap-2 overflow-y-auto pb-1">
        <GlassPanel title={<>DX Circle <span className="normal-case">(km)</span></>} open={dx.dxOpen} onToggle={() => dx.setDxOpen(!dx.dxOpen)}>
          <div className="flex items-center overflow-hidden rounded-lg border border-white/15 bg-black/25 text-white">
            <button
              type="button"
              onClick={() => dx.setDxCircleKm(Math.max(DX_MIN, dx.dxCircleKm - DX_STEP))}
              className="flex h-9 w-10 items-center justify-center hover:bg-white/10"
              aria-label="Decrease DX circle"
            >
              <Minus className="h-4 w-4" />
            </button>
            <input
              value={draft}
              inputMode="numeric"
              onChange={(e) => setDraft(e.target.value.replace(/[^\d]/g, ""))}
              onBlur={commit}
              onKeyDown={(e) => e.key === "Enter" && commit()}
              className="h-9 w-full min-w-0 border-x border-white/15 bg-transparent text-center text-sm font-semibold outline-none"
              aria-label="DX circle radius in km"
            />
            <button
              type="button"
              onClick={() => dx.setDxCircleKm(Math.min(DX_MAX, dx.dxCircleKm + DX_STEP))}
              className="flex h-9 w-10 items-center justify-center hover:bg-white/10"
              aria-label="Increase DX circle"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {DX_PRESETS.map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => dx.setDxCircleKm(km)}
                className={`rounded-md py-1.5 text-[11px] font-semibold ${dx.dxCircleKm === km ? "bg-[#0a58ea] text-white" : "bg-white/10 hover:bg-white/15"}`}
              >
                {km.toLocaleString("en-US")}
              </button>
            ))}
          </div>
        </GlassPanel>

        <DxToolsMenu tools={dx.tools} onToggle={dx.toggleTool} open={dx.toolsOpen} onOpenChange={dx.setToolsOpen} />

        {extraPanels}

        {dx.tools.beam && (
          <BeamHeadingPanel
            beam={dx.beam}
            solution={dx.solution}
            open={dx.beamOpen}
            onOpenChange={dx.setBeamOpen}
            known={dx.known}
            onChange={dx.patchBeam}
            onSwap={() => dx.setBeam((b) => (b.to ? { ...b, from: b.to, to: b.from } : b))}
            onReset={() => dx.setBeam((b) => ({ ...b, from: dx.homePoint, to: null, antenna: false, pick: null }))}
          />
        )}

        {dx.tools.sats && (
          <SatellitesPanel
            load={dx.sats}
            filter={dx.satFilter}
            onFilterChange={dx.setSatFilter}
            open={dx.satOpen}
            onOpenChange={dx.setSatOpen}
            selected={dx.satSelected}
            onSelect={(n) => {
              dx.setSatSelected(n);
              dx.setSatTracking(false);
            }}
          />
        )}
        {dx.tools.sats && dx.selectedSat && (
          <div ref={satCardRef} className="pointer-events-auto">
            <SatelliteInfoPanel
              sat={dx.selectedSat}
              observer={observer}
              tracking={dx.satTracking}
              onTrack={() => dx.setSatTracking(!dx.satTracking)}
              onClose={() => {
                dx.setSatSelected(null);
                dx.setSatTracking(false);
              }}
            />
          </div>
        )}

        {/* Phones: layer panels stack in this column. */}
        <div className="flex flex-col gap-2 sm:hidden">{layerPanels}</div>
      </div>

      {/* Left column (tablet/desktop): FT8, beacons, repeaters, passes */}
      <div className="vhf-scrollbar pointer-events-none absolute left-3 top-16 z-[1000] hidden max-h-[calc(100%-8rem)] w-[min(284px,calc(100%-340px))] min-w-[230px] flex-col gap-2 overflow-y-auto pb-1 sm:flex">
        {layerPanels}
      </div>
    </>
  );
}

/** Radar toggle row for the map's Layers panel. */
export const RadarIcon = CloudRain;
