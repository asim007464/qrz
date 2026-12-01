"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Circle,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import { CloudRain, Grid3x3, Layers, Route, Sun, X } from "lucide-react";
import type { MapOperator } from "@/app/api/operators/route";
import { MaidenheadGridLayer } from "@/components/home/MaidenheadGridLayer";
import { latLngToMaidenhead } from "@/lib/maidenhead";
import { nightPolygon, terminatorLine } from "@/lib/solar";
import { cn } from "@/lib/utils";
import { createClient } from "@/lib/supabase/client";
import { DxToolsMapLayers, DxToolsOverlay, useQrzDxTools, type DxStation } from "@/components/map/QrzDxTools";
import { GlassPanel } from "@/components/map/dxtools/shared";
import "leaflet/dist/leaflet.css";

export type MapStyle = "satellite" | "night" | "dark";

type OperatorsMapProps = {
  operators: MapOperator[];
  className?: string;
  /** "satellite" = real imagery (DXPATH style), "night" = NASA city lights, "dark" = dark streets */
  mapStyle?: MapStyle;
  showGrid?: boolean;
  showArcs?: boolean;
  showCaption?: boolean;
  /** Fit the whole world instead of centring on operators */
  worldView?: boolean;
  scrollWheelZoom?: boolean;
  focus?: { lat: number; lng: number } | null;
  /** Full DXPATH-style map tools: DX Circle, FT8, beacons, repeaters, satellites, beam heading, radar. */
  dxTools?: boolean;
};

const RAD = Math.PI / 180;
const R_KM = 6371;
const RINGS_KM = [1000, 2500, 5000];

function distanceKm(a: [number, number], b: [number, number]) {
  const h =
    Math.sin(((b[0] - a[0]) * RAD) / 2) ** 2 +
    Math.cos(a[0] * RAD) *
      Math.cos(b[0] * RAD) *
      Math.sin(((b[1] - a[1]) * RAD) / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.sqrt(h));
}

function destination(
  lat: number,
  lon: number,
  bearing: number,
  km: number,
): [number, number] {
  const d = km / R_KM;
  const t = bearing * RAD;
  const p1 = lat * RAD;
  const p2 = Math.asin(
    Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(t),
  );
  const l2 =
    lon * RAD +
    Math.atan2(
      Math.sin(t) * Math.sin(d) * Math.cos(p1),
      Math.cos(d) - Math.sin(p1) * Math.sin(p2),
    );
  return [p2 / RAD, ((l2 / RAD + 540) % 360) - 180];
}

/** True great-circle path, split where it crosses the date line. */
function greatCircle(
  a: [number, number],
  b: [number, number],
  n = 48,
): [number, number][][] {
  const [p1, l1, p2, l2] = [a[0] * RAD, a[1] * RAD, b[0] * RAD, b[1] * RAD];
  const d =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((p2 - p1) / 2) ** 2 +
          Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2,
      ),
    );
  if (!d) return [];
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    pts.push([Math.atan2(z, Math.hypot(x, y)) / RAD, Math.atan2(y, x) / RAD]);
  }
  const segs: [number, number][][] = [[]];
  pts.forEach((p, i) => {
    if (i && Math.abs(p[1] - pts[i - 1][1]) > 180) segs.push([]);
    segs[segs.length - 1].push(p);
  });
  return segs.filter((s) => s.length > 1);
}

const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );

/** DXPATH-style station: glowing dot + callsign tag, in QRZ.info colours. */
function stationIcon(
  callsign: string,
  live: boolean,
  selected: boolean,
  showLabel: boolean,
) {
  return L.divIcon({
    className: "qrz-station",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    popupAnchor: [0, -10],
    html: `<div class="qrz-station__inner${selected ? " is-selected" : ""}"><span class="qrz-glow-marker__dot${live ? " qrz-glow-marker__dot--live" : ""}"></span>${
      showLabel
        ? `<span class="qrz-station__label${live ? " is-live" : ""}">${esc(callsign)}</span>`
        : ""
    }</div>`,
  });
}

const chip = (text: string) =>
  L.divIcon({
    className: "qrz-station",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `<span class="qrz-chip">${esc(text)}</span>`,
  });

function FocusController({
  focus,
}: {
  focus?: { lat: number; lng: number } | null;
}) {
  const map = useMap();
  useEffect(() => {
    if (focus)
      map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 5), {
        duration: 0.8,
      });
  }, [focus, map]);
  return null;
}

function ResizeFix({ dep }: { dep: number }) {
  const map = useMap();
  useEffect(() => {
    const t = setTimeout(() => map.invalidateSize(), 60);
    return () => clearTimeout(t);
  }, [dep, map]);
  return null;
}

type LL = [number, number];
const shift = (pts: LL[], off: number): LL[] =>
  off ? pts.map(([a, b]) => [a, b + off] as LL) : pts;

/** Longitude offsets (…, -360, 0, 360, …) of every copy of the world on screen, so overlays repeat. */
function useWorldOffsets() {
  const map = useMap();
  const calc = () => {
    const b = map.getBounds();
    const out: number[] = [];
    for (
      let k = Math.floor((b.getWest() + 180) / 360);
      k <= Math.floor((b.getEast() + 180) / 360);
      k++
    )
      out.push(k * 360);
    return out;
  };
  const [offsets, setOffsets] = useState<number[]>(calc);
  useMapEvents({
    moveend: () =>
      setOffsets((prev) => {
        const next = calc();
        return next.join() === prev.join() ? prev : next;
      }),
  });
  return offsets;
}

function DayNight({
  night,
  term,
  fill,
}: {
  night: LL[];
  term: LL[];
  fill: number;
}) {
  const offsets = useWorldOffsets();
  return (
    <>
      {offsets.map((off) => (
        <Fragment key={off}>
          <Polygon
            positions={shift(night, off)}
            interactive={false}
            pathOptions={{
              stroke: false,
              fillColor: "#020617",
              fillOpacity: fill,
            }}
          />
          <Polyline
            positions={shift(term, off)}
            interactive={false}
            pathOptions={{ color: "#25c0e6", weight: 14, opacity: 0.12 }}
          />
          <Polyline
            positions={shift(term, off)}
            interactive={false}
            pathOptions={{ color: "#7dd8f0", weight: 1.2, opacity: 0.6 }}
          />
        </Fragment>
      ))}
    </>
  );
}

function useZoom() {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  return zoom;
}

function ClearOnMapClick({ onClear, skip }: { onClear: () => void; skip?: { current: boolean } }) {
  useMapEvents({ click: () => !skip?.current && onClear() });
  return null;
}

function useMinute() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Markers + paths, inside the map so labels can react to the zoom level. */
function Stations({
  operators,
  showArcs,
  selected,
  onSelect,
  showRings = true,
}: {
  operators: MapOperator[];
  showArcs: boolean;
  showRings?: boolean;
  selected: MapOperator | null;
  onSelect: (op: MapOperator) => void;
}) {
  const map = useMap();
  const zoom = useZoom();
  const offsets = useWorldOffsets();
  // Callsign tags that would overlap a nearby tag are hidden (dot stays); on-air first.
  const labelled = useMemo(() => {
    const kept: { x: number; y: number }[] = [];
    const ids = new Set<string>();
    const order = [...operators].sort(
      (a, b) => Number(b.onAir) - Number(a.onAir),
    );
    for (const op of order) {
      const p = map.project([op.latitude, op.longitude], zoom);
      if (
        kept.some((k) => Math.abs(k.x - p.x) < 86 && Math.abs(k.y - p.y) < 22)
      )
        continue;
      kept.push({ x: p.x, y: p.y });
      ids.add(op.id);
    }
    return ids;
  }, [operators, zoom, map]);

  // Paths like the DXPATH station paths: from the selected operator (or the
  // first on-air operator) to the other on-air / most recent operators.
  const paths = useMemo(() => {
    if (!showArcs || operators.length < 2) return [];
    const live = operators.filter((o) => o.onAir);
    const pool = (live.length >= 2 ? live : operators).slice(0, 10);
    const hub = selected ?? pool[0];
    return pool
      .filter((o) => o.id !== hub.id)
      .map((o) => {
        const a: [number, number] = [hub.latitude, hub.longitude];
        const b: [number, number] = [o.latitude, o.longitude];
        const segs = greatCircle(a, b);
        const mid = segs.flat()[Math.floor(segs.flat().length / 2)];
        return { id: o.id, segs, mid, km: distanceKm(a, b) };
      });
  }, [operators, showArcs, selected]);

  return (
    <>
      {offsets.map((off) => (
        <Fragment key={off}>
          {selected &&
            showRings &&
            RINGS_KM.map((km) => (
              <Fragment key={km}>
                <Circle
                  center={[selected.latitude, selected.longitude + off]}
                  radius={km * 1000}
                  interactive={false}
                  pathOptions={{
                    color: "#25c0e6",
                    weight: 1.2,
                    opacity: 0.7,
                    dashArray: "5 7",
                    fillColor: "#0a58ea",
                    fillOpacity: km === RINGS_KM[0] ? 0.08 : 0,
                  }}
                />
                <Marker
                  position={
                    shift(
                      [
                        destination(
                          selected.latitude,
                          selected.longitude,
                          135,
                          km,
                        ),
                      ],
                      off,
                    )[0]
                  }
                  icon={chip(`${km.toLocaleString("en-US")} km`)}
                  interactive={false}
                  keyboard={false}
                />
              </Fragment>
            ))}

          {paths.map((p) =>
            p.segs.map((seg, i) => (
              <Polyline
                key={`${p.id}-${i}`}
                positions={shift(seg, off)}
                interactive={false}
                pathOptions={{
                  color: selected ? "#25c0e6" : "#4f8ff7",
                  weight: selected ? 2 : 1.4,
                  opacity: 0.85,
                  className: "qrz-arc qrz-arc--flow",
                }}
              />
            )),
          )}
          {selected &&
            paths.map(
              (p) =>
                p.mid && (
                  <Marker
                    key={`d-${p.id}`}
                    position={shift([p.mid], off)[0]}
                    icon={chip(
                      `${Math.round(p.km).toLocaleString("en-US")} km`,
                    )}
                    interactive={false}
                    keyboard={false}
                  />
                ),
            )}

          {operators.map((op) => {
            const grid = latLngToMaidenhead(op.latitude, op.longitude, 6);
            const isSel = selected?.id === op.id;
            const showLabel = isSel || labelled.has(op.id);
            return (
              <Marker
                key={`${op.id}-${isSel}-${showLabel}`}
                position={[op.latitude, op.longitude + off]}
                icon={stationIcon(op.callsign, op.onAir, isSel, showLabel)}
                zIndexOffset={isSel ? 1000 : op.onAir ? 500 : 0}
                eventHandlers={{ click: () => onSelect(op) }}
              >
                <Popup>
                  <div className="flex items-center gap-3 min-w-[190px]">
                    <Image
                      src={op.avatar}
                      alt={op.callsign}
                      width={40}
                      height={40}
                      className="w-10 h-10 rounded-full object-cover"
                    />
                    <div className="min-w-0">
                      <p className="font-display font-semibold text-sm text-light-text leading-tight">
                        {op.callsign}
                      </p>
                      <p className="text-xs text-muted-text truncate">
                        {op.location || op.country}
                      </p>
                      <p className="text-[11px] text-gray-600 mt-0.5">
                        Grid {grid}
                        {op.onAir ? " · On air" : ""}
                      </p>
                    </div>
                  </div>
                  <Link
                    href={`/profile/${op.callsign}`}
                    className="mt-3 flex items-center justify-center h-8 rounded-full bg-primary text-white text-xs font-semibold"
                  >
                    View profile
                  </Link>
                </Popup>
              </Marker>
            );
          })}
        </Fragment>
      ))}
    </>
  );
}

type LayerRow = readonly [string, boolean, (v: boolean) => void, typeof Sun];

function LayerSwitches({ rows }: { rows: readonly LayerRow[] }) {
  return (
    <>
      {rows.map(([label, on, set, Icon]) => (
        <button
          key={label}
          type="button"
          role="switch"
          aria-checked={on}
          onClick={() => set(!on)}
          className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-xs hover:bg-white/5"
        >
          <Icon className="h-4 w-4 text-cyan" />
          <span className="flex-1 text-left">{label}</span>
          <span className={cn("relative inline-flex h-5 w-9 rounded-full transition", on ? "bg-primary" : "bg-slate-ui")}>
            <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all", on ? "left-[18px]" : "left-0.5")} />
          </span>
        </button>
      ))}
    </>
  );
}

export function OperatorsMap({
  operators,
  className,
  mapStyle = "satellite",
  showGrid = false,
  showArcs = true,
  showCaption = true,
  worldView = true,
  scrollWheelZoom = false,
  focus = null,
  dxTools = false,
}: OperatorsMapProps) {
  const { center, zoom } = useMemo(() => {
    if (worldView || operators.length === 0)
      return { center: [25, 10] as [number, number], zoom: 2 };
    const lat =
      operators.reduce((s, o) => s + o.latitude, 0) / operators.length;
    const lng =
      operators.reduce((s, o) => s + o.longitude, 0) / operators.length;
    return {
      center: [lat, lng] as [number, number],
      zoom: operators.length === 1 ? 6 : 3,
    };
  }, [operators, worldView]);

  const [dayNight, setDayNight] = useState(true);
  const [paths, setPaths] = useState(showArcs);
  const [grid, setGrid] = useState(showGrid);
  const [panelOpen, setPanelOpen] = useState(false);
  const [selected, setSelected] = useState<MapOperator | null>(null);
  useEffect(() => setGrid(showGrid), [showGrid]);
  useEffect(() => setPaths(showArcs), [showArcs]);
  useEffect(() => {
    if (selected && !operators.some((o) => o.id === selected.id))
      setSelected(null);
  }, [operators, selected]);

  const now = useMinute();
  const night = useMemo(() => (now ? nightPolygon(now) : null), [now]);
  const term = useMemo(() => (now ? terminatorLine(now) : null), [now]);
  const onAirCount = operators.filter((o) => o.onAir).length;

  // DX tools: the signed-in operator is "home"; a clicked operator is the beam target.
  const [myId, setMyId] = useState<string | null>(null);
  useEffect(() => {
    if (!dxTools) return;
    createClient()
      .auth.getUser()
      .then(({ data }) => setMyId(data.user?.id ?? null))
      .catch(() => undefined);
  }, [dxTools]);
  const dxStations = useMemo<DxStation[]>(
    () => operators.map((o) => ({ id: o.id, callsign: o.callsign, lat: o.latitude, lon: o.longitude })),
    [operators],
  );
  const dx = useQrzDxTools({
    stations: dxStations,
    home: dxStations.find((s) => s.id === myId) ?? null,
    selected: selected ? (dxStations.find((s) => s.id === selected.id) ?? null) : null,
  });
  const pickingRef = useRef(false);
  pickingRef.current = Boolean(dx.beam.pick);
  const [layersOpen, setLayersOpen] = useState(false);
  const layerRows = [
    ["Day / Night", dayNight, setDayNight, Sun],
    ["Station paths", paths, setPaths, Route],
    ["Maidenhead grid", grid, setGrid, Grid3x3],
    ...(dxTools ? ([["Weather radar", dx.radar, dx.setRadar, CloudRain]] as const) : []),
  ] as const;

  return (
    <div
      className={cn(
        "qrz-map maidenhead-map relative rounded-2xl overflow-hidden border border-slate-ui/60 z-0",
        className ?? "h-80",
      )}
    >
      <MapContainer
        center={center}
        zoom={zoom}
        minZoom={2}
        maxZoom={14}
        worldCopyJump
        scrollWheelZoom={scrollWheelZoom}
        zoomControl={false}
        className="h-full w-full maidenhead-map__leaflet"
        style={{ minHeight: "220px", background: "#050a1a" }}
      >
        <ZoomControl position="bottomright" />
        <ResizeFix dep={operators.length} />
        <FocusController focus={focus} />
        <ClearOnMapClick onClear={() => setSelected(null)} skip={pickingRef} />

        {mapStyle === "satellite" ? (
          <TileLayer
            attribution="Imagery &copy; Esri"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            maxNativeZoom={17}
            className="qrz-tiles-satellite"
          />
        ) : mapStyle === "night" ? (
          <>
            {/* NASA GIBS Black Marble: real night-time satellite imagery */}
            <TileLayer
              attribution='Imagery &copy; <a href="https://earthdata.nasa.gov">NASA EOSDIS GIBS</a>'
              url="https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png"
              maxNativeZoom={8}
              className="qrz-tiles-night"
            />
            <TileLayer
              attribution="Tiles &copy; Esri"
              url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
              minZoom={8}
              maxNativeZoom={16}
              className="qrz-tiles-dark"
            />
          </>
        ) : (
          <TileLayer
            attribution="Tiles &copy; Esri"
            url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
            maxNativeZoom={16}
            className="qrz-tiles-dark"
          />
        )}
        {/* Country borders + place names */}
        <TileLayer
          url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Reference/MapServer/tile/{z}/{y}/{x}"
          maxNativeZoom={16}
          className="qrz-tiles-labels"
        />

        {dayNight && night && term && (
          <DayNight
            night={night}
            term={term}
            fill={mapStyle === "satellite" ? 0.5 : 0.35}
          />
        )}

        {grid && <MaidenheadGridLayer />}

        <Stations
          operators={operators}
          showArcs={paths}
          selected={selected}
          onSelect={setSelected}
          showRings={!dxTools}
        />
        {dxTools && <DxToolsMapLayers dx={dx} />}
      </MapContainer>

      {dxTools && (
        <DxToolsOverlay
          dx={dx}
          extraPanels={
            <GlassPanel title="Map Layers" open={layersOpen} onToggle={() => setLayersOpen((v) => !v)}>
              <LayerSwitches rows={layerRows} />
            </GlassPanel>
          }
        />
      )}

      {/* Layers panel (DXPATH-style glass panel) */}
      {!dxTools && (
      <div className="absolute right-3 top-3 z-[500]">
        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          aria-expanded={panelOpen}
          className="qrz-map-glass inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-light-text"
        >
          <Layers className="h-4 w-4 text-cyan" /> Layers
        </button>
        {panelOpen && (
          <div className="qrz-map-glass mt-2 w-52 rounded-2xl p-2 text-xs text-light-text">
            <LayerSwitches rows={layerRows} />
          </div>
        )}
      </div>
      )}

      {/* Selected operator */}
      {selected && (
        <div className="qrz-map-glass absolute bottom-14 left-3 z-[500] flex max-w-[calc(100%-1.5rem)] items-center gap-3 rounded-2xl px-3 py-2 text-xs text-light-text sm:bottom-14">
          <span
            className={cn(
              "qrz-glow-marker__dot shrink-0",
              selected.onAir && "qrz-glow-marker__dot--live",
            )}
          />
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold">
              {selected.callsign}
            </p>
            <p className="truncate text-muted-text">
              {selected.location || selected.country} · Grid{" "}
              {latLngToMaidenhead(selected.latitude, selected.longitude, 4)} ·{" "}
              {dxTools
                ? `beam ${dx.solution?.ok ? Math.round(dx.solution.shortPath) + "°" : "—"} · DX circle ${dx.dxCircleKm.toLocaleString("en-US")} km`
                : "rings 1,000 / 2,500 / 5,000 km"}
            </p>
          </div>
          <Link
            href={`/profile/${selected.callsign}`}
            className="shrink-0 rounded-full bg-primary px-3 py-1.5 text-[11px] font-semibold text-white"
          >
            Profile
          </Link>
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="shrink-0 rounded-full p-1 text-muted-text hover:text-white"
            aria-label="Clear selection"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {showCaption && (
        <div className="maidenhead-map__caption">
          <span className="qrz-live-dot" />
          Users map · {onAirCount} operator{onAirCount === 1 ? "" : "s"} on air
          · {operators.length} station{operators.length === 1 ? "" : "s"}
          {now && (
            <span className="hidden text-muted-text sm:inline">
              · UTC {now.toISOString().slice(11, 16)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
