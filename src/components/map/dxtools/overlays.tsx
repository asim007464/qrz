"use client";

import { useMemo, useState } from "react";
import L from "leaflet";
import { Marker, Polygon, Polyline, useMap, useMapEvents } from "react-leaflet";
import { useNow } from "./shared";

/* ------------------------------------------------------------------ */
/* Day / night terminator                                              */
/* ------------------------------------------------------------------ */

const RAD = Math.PI / 180;

/** Sub-solar point (low-precision almanac, good to ~0.1°). */
export function subSolarPoint(ms: number) {
  const d = ms / 86_400_000 - 10957.5; // days since J2000.0
  const g = (357.529 + 0.98560028 * d) * RAD;
  const q = 280.459 + 0.98564736 * d;
  const lambda = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 0.00000036 * d) * RAD;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / RAD;
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda)) / RAD;
  const gmst = (18.697374558 + 24.06570982441908 * d) % 24;
  const lon = ((((ra - gmst * 15) % 360) + 540) % 360) - 180;
  return { lat: dec, lon };
}

/** Polygon covering the night side, drawn across three world copies for panning. */
function nightPolygon(ms: number): [number, number][] {
  const sun = subSolarPoint(ms);
  // Avoid tan(0) at the equinox.
  const dec = Math.abs(sun.lat) < 0.01 ? 0.01 : sun.lat;
  const pts: [number, number][] = [];
  for (let lon = -540; lon <= 540; lon += 2) {
    const h = (lon - sun.lon) * RAD;
    const lat = Math.atan(-Math.cos(h) / Math.tan(dec * RAD)) / RAD;
    pts.push([lat, lon]);
  }
  const pole = dec > 0 ? -90 : 90; // night wraps the pole facing away from the sun
  return [[pole, -540], ...pts, [pole, 540]];
}

export function DayNightLayer() {
  const now = useNow(60_000);
  const minute = Math.floor(now / 60_000);
  const poly = useMemo(() => nightPolygon(minute * 60_000), [minute]);
  return (
    <Polygon
      positions={poly}
      interactive={false}
      pathOptions={{ stroke: true, color: "#9cc0fb", weight: 1, opacity: 0.35, fillColor: "#020617", fillOpacity: 0.32 }}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Maidenhead grid                                                     */
/* ------------------------------------------------------------------ */

const A = "A".charCodeAt(0);

function gridLabel(icon: string) {
  return L.divIcon({ className: "dx-grid-label", iconSize: [0, 0], html: `<span>${icon}</span>` });
}

/** Fields (20°×10°, "LL") when zoomed out; squares (2°×1°, "LL49") from zoom 5. */
export function GridLinesLayer() {
  const map = useMap();
  const [view, setView] = useState(() => ({ b: map.getBounds(), z: map.getZoom() }));
  useMapEvents({ moveend: () => setView({ b: map.getBounds(), z: map.getZoom() }) });

  const { lines, labels } = useMemo(() => {
    const squares = view.z >= 5;
    const dLon = squares ? 2 : 20;
    const dLat = squares ? 1 : 10;
    const south = Math.max(-90, Math.floor(view.b.getSouth() / dLat) * dLat);
    const north = Math.min(90, Math.ceil(view.b.getNorth() / dLat) * dLat);
    const west = Math.floor(view.b.getWest() / dLon) * dLon;
    const east = Math.ceil(view.b.getEast() / dLon) * dLon;
    const lines: [number, number][][] = [];
    for (let lon = west; lon <= east; lon += dLon) lines.push([[south, lon], [north, lon]]);
    for (let lat = south; lat <= north; lat += dLat) lines.push([[lat, west], [lat, east]]);

    const labels: { pos: [number, number]; text: string }[] = [];
    if ((east - west) / dLon * ((north - south) / dLat) <= 400) {
      for (let lon = west; lon < east; lon += dLon) {
        for (let lat = south; lat < north; lat += dLat) {
          const nLon = ((((lon + 180) % 360) + 360) % 360); // 0..360 from 180°W
          const nLat = lat + 90;
          const field = String.fromCharCode(A + Math.floor(nLon / 20)) + String.fromCharCode(A + Math.floor(nLat / 10));
          const text = squares ? `${field}${Math.floor((nLon % 20) / 2)}${Math.floor(nLat % 10)}` : field;
          labels.push({ pos: [lat + dLat / 2, lon + dLon / 2], text });
        }
      }
    }
    return { lines, labels };
  }, [view]);

  return (
    <>
      {lines.map((p, i) => (
        <Polyline key={i} positions={p} interactive={false} pathOptions={{ color: "#bae6fd", weight: 1, opacity: 0.6, dashArray: "3 4" }} />
      ))}
      {labels.map((l) => (
        <Marker key={`${l.text}${l.pos[1]}`} position={l.pos} icon={gridLabel(l.text)} interactive={false} keyboard={false} />
      ))}
    </>
  );
}
