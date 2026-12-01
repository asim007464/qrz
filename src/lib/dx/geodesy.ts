/**
 * Shared location + geodesic engine for DX Tools (Beam Heading, beacons, FT8).
 *
 * Distances and initial bearings use Vincenty's inverse formula on the WGS84
 * ellipsoid (T. Vincenty, Survey Review XXIII 176, 1975; see
 * https://www.movable-type.co.uk/scripts/latlong-vincenty.html). Vincenty can
 * fail to converge for nearly antipodal points; we then fall back to the
 * spherical great-circle solution, which is the documented behaviour.
 *
 * No imports: this file must stay runnable directly by `node` for tests.
 */

const WGS84_A = 6378137;
const WGS84_F = 1 / 298.257223563;
const WGS84_B = WGS84_A * (1 - WGS84_F);
/** IUGG mean Earth radius, used for spherical fallbacks and route drawing. */
export const MEAN_RADIUS_KM = 6371.0088;
export const KM_PER_MILE = 1.609344;

const toRad = (d: number) => (d * Math.PI) / 180;
const toDeg = (r: number) => (r * 180) / Math.PI;
const norm360 = (d: number) => ((d % 360) + 360) % 360;

export type LatLon = { lat: number; lon: number };

export type GeoPoint = LatLon & {
  /** Human label, e.g. "K1ABC (FN42)" or "48.85, 2.35". */
  label: string;
  grid: string;
};

/* --------------------------------------------------------------------- */
/* Maidenhead                                                             */
/* --------------------------------------------------------------------- */

const GRID_RE = /^[A-R]{2}\d{2}([A-X]{2}(\d{2})?)?$/;

export function isValidGrid(grid: string) {
  return GRID_RE.test(grid.trim().toUpperCase());
}

/** Centre of a 4-, 6- or 8-character Maidenhead locator, or null if invalid. */
export function gridToLatLon(grid: string): LatLon | null {
  const g = grid.trim().toUpperCase();
  if (!GRID_RE.test(g)) return null;
  let lon = (g.charCodeAt(0) - 65) * 20 - 180 + Number(g[2]) * 2;
  let lat = (g.charCodeAt(1) - 65) * 10 - 90 + Number(g[3]);
  let w = 2;
  let h = 1;
  if (g.length >= 6) {
    lon += (g.charCodeAt(4) - 65) * (2 / 24);
    lat += (g.charCodeAt(5) - 65) * (1 / 24);
    w = 2 / 24;
    h = 1 / 24;
  }
  if (g.length >= 8) {
    lon += Number(g[6]) * (2 / 240);
    lat += Number(g[7]) * (1 / 240);
    w = 2 / 240;
    h = 1 / 240;
  }
  return { lat: lat + h / 2, lon: lon + w / 2 };
}

/** 6-character Maidenhead locator (e.g. "LL59ab") for a coordinate. */
export function latLonToGrid(lat: number, lon: number, precision: 4 | 6 = 6): string {
  const la = Math.min(89.999999, Math.max(-90, lat)) + 90;
  const lo = norm360(lon + 180);
  const A = "ABCDEFGHIJKLMNOPQR";
  const a = "abcdefghijklmnopqrstuvwx";
  let g =
    A[Math.floor(lo / 20)] +
    A[Math.floor(la / 10)] +
    String(Math.floor((lo % 20) / 2)) +
    String(Math.floor(la % 10));
  if (precision === 6) {
    g += a[Math.floor(((lo % 2) * 60) / 5)] + a[Math.floor(((la % 1) * 60) / 2.5)];
  }
  return g;
}

/* --------------------------------------------------------------------- */
/* Parsing user input                                                     */
/* --------------------------------------------------------------------- */

export type ParseResult = { ok: true; point: GeoPoint } | { ok: false; error: string };

/**
 * Accepts a Maidenhead locator ("FN42", "JN45ab") or "lat, lon" in decimal
 * degrees ("48.85, 2.35", "-33.9 151.2"). Optional leading callsign is kept as
 * the label: "K1ABC FN42".
 */
export function parseLocation(input: string): ParseResult {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Enter a grid locator or latitude, longitude." };

  const nums = raw.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (nums) {
    const lat = Number(nums[1]);
    const lon = Number(nums[2]);
    if (!(lat >= -90 && lat <= 90)) return { ok: false, error: "Latitude must be between -90 and 90." };
    if (!(lon >= -180 && lon <= 180)) return { ok: false, error: "Longitude must be between -180 and 180." };
    const grid = latLonToGrid(lat, lon);
    return { ok: true, point: { lat, lon, grid, label: `${lat.toFixed(4)}, ${lon.toFixed(4)}` } };
  }

  // "CALL GRID" or just "GRID"
  const parts = raw.toUpperCase().split(/[\s,()]+/).filter(Boolean);
  const gridPart = parts.find((p) => GRID_RE.test(p));
  if (!gridPart) {
    const looksLikeGrid = parts.some((p) => /^[A-Z]{2}\d{2}/.test(p));
    return {
      ok: false,
      error: looksLikeGrid
        ? `"${parts.find((p) => /^[A-Z]{2}\d{2}/.test(p))}" is not a valid grid locator (fields run A–R, subsquares A–X).`
        : "Use a grid locator like FN42 / JN45ab, or coordinates like 48.85, 2.35.",
    };
  }
  const ll = gridToLatLon(gridPart)!;
  const call = parts.find((p) => p !== gridPart);
  const grid = gridPart.slice(0, 4) + gridPart.slice(4).toLowerCase();
  return { ok: true, point: { ...ll, grid, label: call ? `${call} (${grid})` : grid } };
}

export function pointFromLatLon(lat: number, lon: number, label?: string): GeoPoint {
  const grid = latLonToGrid(lat, lon);
  return { lat, lon, grid, label: label ? `${label} (${grid.slice(0, 4)})` : grid };
}

/* --------------------------------------------------------------------- */
/* Inverse geodesic                                                       */
/* --------------------------------------------------------------------- */

/** Spherical central angle (radians) between two points. */
export function centralAngle(a: LatLon, b: LatLon) {
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const dφ = φ2 - φ1;
  const dλ = toRad(b.lon - a.lon);
  const h = Math.sin(dφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(dλ / 2) ** 2;
  return 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

function sphericalBearing(a: LatLon, b: LatLon) {
  const φ1 = toRad(a.lat);
  const φ2 = toRad(b.lat);
  const dλ = toRad(b.lon - a.lon);
  const y = Math.sin(dλ) * Math.cos(φ2);
  const x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(dλ);
  return norm360(toDeg(Math.atan2(y, x)));
}

/** Vincenty inverse on WGS84. Returns null when it does not converge. */
function vincentyInverse(a: LatLon, b: LatLon): { km: number; bearing: number } | null {
  const L = toRad(b.lon - a.lon);
  const U1 = Math.atan((1 - WGS84_F) * Math.tan(toRad(a.lat)));
  const U2 = Math.atan((1 - WGS84_F) * Math.tan(toRad(b.lat)));
  const sinU1 = Math.sin(U1);
  const cosU1 = Math.cos(U1);
  const sinU2 = Math.sin(U2);
  const cosU2 = Math.cos(U2);

  let λ = L;
  let sinλ = 0;
  let cosλ = 0;
  let sinσ = 0;
  let cosσ = 0;
  let σ = 0;
  let cos2α = 0;
  let cos2σm = 0;
  for (let i = 0; i < 200; i++) {
    sinλ = Math.sin(λ);
    cosλ = Math.cos(λ);
    const t1 = cosU2 * sinλ;
    const t2 = cosU1 * sinU2 - sinU1 * cosU2 * cosλ;
    sinσ = Math.sqrt(t1 * t1 + t2 * t2);
    if (sinσ === 0) return { km: 0, bearing: 0 }; // coincident
    cosσ = sinU1 * sinU2 + cosU1 * cosU2 * cosλ;
    σ = Math.atan2(sinσ, cosσ);
    const sinα = (cosU1 * cosU2 * sinλ) / sinσ;
    cos2α = 1 - sinα * sinα;
    cos2σm = cos2α !== 0 ? cosσ - (2 * sinU1 * sinU2) / cos2α : 0; // equatorial line
    const C = (WGS84_F / 16) * cos2α * (4 + WGS84_F * (4 - 3 * cos2α));
    const λPrev = λ;
    λ = L + (1 - C) * WGS84_F * sinα * (σ + C * sinσ * (cos2σm + C * cosσ * (-1 + 2 * cos2σm * cos2σm)));
    if (Math.abs(λ) > Math.PI) return null; // antipodal-ish: no convergence
    if (Math.abs(λ - λPrev) < 1e-12) {
      const u2 = (cos2α * (WGS84_A * WGS84_A - WGS84_B * WGS84_B)) / (WGS84_B * WGS84_B);
      const A = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
      const B = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
      const Δσ =
        B *
        sinσ *
        (cos2σm +
          (B / 4) *
            (cosσ * (-1 + 2 * cos2σm * cos2σm) -
              (B / 6) * cos2σm * (-3 + 4 * sinσ * sinσ) * (-3 + 4 * cos2σm * cos2σm)));
      const s = WGS84_B * A * (σ - Δσ);
      const α1 = Math.atan2(cosU2 * sinλ, cosU1 * sinU2 - sinU1 * cosU2 * cosλ);
      return { km: s / 1000, bearing: norm360(toDeg(α1)) };
    }
  }
  return null;
}

export type BeamSolution =
  | {
      ok: true;
      /** Short-path initial bearing, 0 ≤ x < 360. */
      shortPath: number;
      /** Long-path initial bearing (opposite of short path). */
      longPath: number;
      km: number;
      miles: number;
      longPathKm: number;
      method: "vincenty" | "spherical";
    }
  | { ok: false; reason: "coincident" | "antipodal"; message: string; km: number };

/** Below this distance start and destination are treated as the same place. */
export const COINCIDENT_KM = 0.05;
/** Within this angle of the antipode, no single heading is meaningful. */
export const ANTIPODAL_TOLERANCE_DEG = 0.5;

export function solveBeam(from: LatLon, to: LatLon): BeamSolution {
  const angle = centralAngle(from, to);
  const sphericalKm = angle * MEAN_RADIUS_KM;

  if (sphericalKm < COINCIDENT_KM) {
    return {
      ok: false,
      reason: "coincident",
      message: "Start and destination are the same location — there is no heading to point at.",
      km: 0,
    };
  }
  if (toDeg(Math.PI - angle) < ANTIPODAL_TOLERANCE_DEG) {
    return {
      ok: false,
      reason: "antipodal",
      message:
        "Destination is (nearly) on the opposite side of the Earth — every direction is about equally short, so no unique beam heading exists.",
      km: Math.PI * MEAN_RADIUS_KM,
    };
  }

  const v = vincentyInverse(from, to);
  const km = v ? v.km : sphericalKm;
  const shortPath = v ? v.bearing : sphericalBearing(from, to);
  const circumference = 2 * Math.PI * MEAN_RADIUS_KM;
  return {
    ok: true,
    shortPath,
    longPath: norm360(shortPath + 180),
    km,
    miles: km / KM_PER_MILE,
    longPathKm: circumference - km,
    method: v ? "vincenty" : "spherical",
  };
}

/* --------------------------------------------------------------------- */
/* Route drawing                                                          */
/* --------------------------------------------------------------------- */

/** Point reached from `start` travelling `km` on initial `bearing` (sphere). */
export function travel(start: LatLon, bearing: number, km: number): LatLon {
  const δ = km / MEAN_RADIUS_KM;
  const θ = toRad(bearing);
  const φ1 = toRad(start.lat);
  const λ1 = toRad(start.lon);
  const φ2 = Math.asin(Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ));
  const λ2 = λ1 + Math.atan2(Math.sin(θ) * Math.sin(δ) * Math.cos(φ1), Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2));
  return { lat: toDeg(φ2), lon: toDeg(λ2) };
}

/**
 * Polyline points following a great circle from `start` on `bearing` for `km`.
 * Longitudes are unwrapped so the line stays continuous across the date line
 * (Leaflet draws lon 190° as 170°W on the next world copy), and the sampling is
 * dense enough to bend correctly over the poles.
 */
export function routePoints(start: LatLon, bearing: number, km: number, step = 100): [number, number][] {
  const n = Math.max(8, Math.min(400, Math.ceil(km / step)));
  const pts: [number, number][] = [];
  let prev = start.lon;
  for (let i = 0; i <= n; i++) {
    const p = travel(start, bearing, (km * i) / n);
    let lon = p.lon;
    while (lon - prev > 180) lon -= 360;
    while (lon - prev < -180) lon += 360;
    prev = lon;
    pts.push([p.lat, lon]);
  }
  return pts;
}

/* --------------------------------------------------------------------- */
/* Formatting                                                             */
/* --------------------------------------------------------------------- */

const POINTS16 = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];

export function compassPoint(deg: number) {
  return POINTS16[Math.round(norm360(deg) / 22.5) % 16];
}

/** "306°" for whole numbers, "306.4°" otherwise. */
export function formatBearing(deg: number) {
  const r = Math.round(deg * 10) / 10;
  return `${Number.isInteger(r) ? r : r.toFixed(1)}°`;
}
