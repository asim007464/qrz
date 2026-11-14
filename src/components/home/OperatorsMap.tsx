"use client";

import { useEffect, useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  ZoomControl,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import type { MapOperator } from "@/app/api/operators/route";
import { MaidenheadGridLayer } from "@/components/home/MaidenheadGridLayer";
import { latLngToMaidenhead } from "@/lib/maidenhead";
import { cn } from "@/lib/utils";
import "leaflet/dist/leaflet.css";

const idleIcon = L.divIcon({
  className: "qrz-glow-marker",
  html: `<div class="qrz-glow-marker__dot"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
  popupAnchor: [0, -10],
});

const liveIcon = L.divIcon({
  className: "qrz-glow-marker",
  html: `<div class="qrz-glow-marker__dot qrz-glow-marker__dot--live"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
  popupAnchor: [0, -10],
});

export type MapStyle = "night" | "dark";

type OperatorsMapProps = {
  operators: MapOperator[];
  className?: string;
  /** "night" = NASA Black Marble city lights, "dark" = dark street map */
  mapStyle?: MapStyle;
  showGrid?: boolean;
  showArcs?: boolean;
  showCaption?: boolean;
  /** Fit the whole world instead of centring on operators */
  worldView?: boolean;
  scrollWheelZoom?: boolean;
  focus?: { lat: number; lng: number } | null;
};

/** Great-circle-ish arc: a quadratic curve bowed toward the pole. */
function arcPoints(a: [number, number], b: [number, number], segments = 48): [number, number][] {
  const [lat1, lng1] = a;
  let [lat2, lng2] = b;
  if (Math.abs(lng2 - lng1) > 180) lng2 += lng2 > lng1 ? -360 : 360;
  const midLat = (lat1 + lat2) / 2;
  const midLng = (lng1 + lng2) / 2;
  const dist = Math.hypot(lat2 - lat1, lng2 - lng1);
  const bow = Math.min(dist * 0.25, 30);
  const ctrl: [number, number] = [midLat + (midLat >= 0 ? bow : -bow), midLng];
  const pts: [number, number][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const lat = (1 - t) ** 2 * lat1 + 2 * (1 - t) * t * ctrl[0] + t ** 2 * lat2;
    const lng = (1 - t) ** 2 * lng1 + 2 * (1 - t) * t * ctrl[1] + t ** 2 * lng2;
    pts.push([lat, lng]);
  }
  return pts;
}

function FocusController({ focus }: { focus?: { lat: number; lng: number } | null }) {
  const map = useMap();
  useEffect(() => {
    if (focus) map.flyTo([focus.lat, focus.lng], Math.max(map.getZoom(), 6), { duration: 0.8 });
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

export function OperatorsMap({
  operators,
  className,
  mapStyle = "night",
  showGrid = false,
  showArcs = true,
  showCaption = true,
  worldView = true,
  scrollWheelZoom = false,
  focus = null,
}: OperatorsMapProps) {
  const { center, zoom } = useMemo(() => {
    if (worldView || operators.length === 0) return { center: [25, 10] as [number, number], zoom: 2 };
    const lat = operators.reduce((s, o) => s + o.latitude, 0) / operators.length;
    const lng = operators.reduce((s, o) => s + o.longitude, 0) / operators.length;
    return { center: [lat, lng] as [number, number], zoom: operators.length === 1 ? 6 : 3 };
  }, [operators, worldView]);

  const onAirCount = operators.filter((o) => o.onAir).length;

  // Connect on-air operators (or the most recent ones) to a hub, like live QSO paths.
  const arcs = useMemo(() => {
    if (!showArcs || operators.length < 2) return [] as [number, number][][];
    const live = operators.filter((o) => o.onAir);
    const pool = (live.length >= 2 ? live : operators).slice(0, 8);
    const hub = pool[0];
    return pool
      .slice(1)
      .map((o) => arcPoints([hub.latitude, hub.longitude], [o.latitude, o.longitude]));
  }, [operators, showArcs]);

  return (
    <div
      className={cn(
        "qrz-map maidenhead-map relative rounded-2xl overflow-hidden border border-slate-ui/60 z-0",
        className ?? "h-80"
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
        <ZoomControl position="topright" />
        <ResizeFix dep={operators.length} />
        <FocusController focus={focus} />

        {mapStyle === "night" ? (
          <>
            {/* NASA GIBS Black Marble: real night-time satellite imagery */}
            <TileLayer
              attribution='Imagery &copy; <a href="https://earthdata.nasa.gov">NASA EOSDIS GIBS</a>'
              url="https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_Black_Marble/default/2016-01-01/GoogleMapsCompatible_Level8/{z}/{y}/{x}.png"
              maxNativeZoom={8}
              className="qrz-tiles-night"
            />
            {/* Dark streets fade in once you zoom past the imagery's native detail */}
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

        {showGrid && <MaidenheadGridLayer />}

        {arcs.map((pts, i) => (
          <Polyline
            key={`arc-${i}`}
            positions={pts}
            pathOptions={{ color: "#4f8ff7", weight: 1.4, opacity: 0.75, className: "qrz-arc" }}
            interactive={false}
          />
        ))}

        {operators.map((op) => {
          const grid = latLngToMaidenhead(op.latitude, op.longitude, 6);
          return (
            <Marker
              key={op.id}
              position={[op.latitude, op.longitude]}
              icon={op.onAir ? liveIcon : idleIcon}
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
                    <p className="text-xs text-muted-text truncate">{op.location || op.country}</p>
                    <p className="text-[11px] text-gray-600 mt-0.5">Grid {grid}</p>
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
      </MapContainer>

      {showCaption && (
        <div className="maidenhead-map__caption">
          <span className="qrz-live-dot" />
          Users map · {onAirCount} operator{onAirCount === 1 ? "" : "s"} on air
        </div>
      )}
    </div>
  );
}
