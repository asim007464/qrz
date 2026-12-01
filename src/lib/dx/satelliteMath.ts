/**
 * Client-side orbit maths on top of satellite.js (SGP4): sub-satellite point,
 * ground track, coverage footprint and pass predictions for an observer.
 */
import {
  degreesLat,
  degreesLong,
  ecfToLookAngles,
  eciToEcf,
  eciToGeodetic,
  gstime,
  propagate,
  twoline2satrec,
  type EciVec3,
  type SatRec,
} from "satellite.js";
import type { SatTle } from "./satellites";

const R_EARTH = 6371;
const DEG = 180 / Math.PI;

export type SatState = { lat: number; lon: number; altKm: number; speedKmS: number };
export type Observer = { lat: number; lon: number; heightKm?: number };
export type Pass = {
  aos: number; // ms
  los: number; // ms
  maxEl: number; // degrees
  maxAt: number; // ms
  aosAz: number;
  losAz: number;
  durationMin: number;
};

export function toSatrec(t: SatTle): SatRec | null {
  try {
    const rec = twoline2satrec(t.line1, t.line2);
    return rec.error ? null : rec;
  } catch {
    return null;
  }
}

function eci(rec: SatRec, date: Date): { pos: EciVec3<number>; vel: EciVec3<number> } | null {
  const pv = propagate(rec, date);
  if (!pv || typeof pv.position === "boolean" || !pv.position || typeof pv.velocity === "boolean" || !pv.velocity) return null;
  return { pos: pv.position, vel: pv.velocity };
}

export function satState(rec: SatRec, date: Date): SatState | null {
  const e = eci(rec, date);
  if (!e) return null;
  const gd = eciToGeodetic(e.pos, gstime(date));
  const lat = degreesLat(gd.latitude);
  const lon = degreesLong(gd.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon, altKm: gd.height, speedKmS: Math.hypot(e.vel.x, e.vel.y, e.vel.z) };
}

/** Ground track from `fromMs` to `toMs`, split into segments where it wraps the antimeridian. */
export function groundTrack(rec: SatRec, fromMs: number, toMs: number, stepS = 60): [number, number][][] {
  const segs: [number, number][][] = [];
  let cur: [number, number][] = [];
  let prevLon: number | null = null;
  for (let t = fromMs; t <= toMs; t += stepS * 1000) {
    const s = satState(rec, new Date(t));
    if (!s) continue;
    if (prevLon != null && Math.abs(s.lon - prevLon) > 180) {
      if (cur.length > 1) segs.push(cur);
      cur = [];
    }
    cur.push([s.lat, s.lon]);
    prevLon = s.lon;
  }
  if (cur.length > 1) segs.push(cur);
  return segs;
}

/** Radius (km, along the ground) of the area that can see the satellite at 0° elevation. */
export function footprintKm(altKm: number) {
  return R_EARTH * Math.acos(R_EARTH / (R_EARTH + Math.max(0, altKm)));
}

export function lookAngles(rec: SatRec, obs: Observer, date: Date) {
  const e = eci(rec, date);
  if (!e) return null;
  const la = ecfToLookAngles(
    { latitude: obs.lat / DEG, longitude: obs.lon / DEG, height: obs.heightKm ?? 0 },
    eciToEcf(e.pos, gstime(date))
  );
  return { az: ((la.azimuth * DEG) % 360 + 360) % 360, el: la.elevation * DEG, rangeKm: la.rangeSat };
}

const elAt = (rec: SatRec, obs: Observer, t: number) => lookAngles(rec, obs, new Date(t))?.el ?? -90;

/** Binary search for the moment elevation crosses 0 between lo (below) and hi (above), or vice versa. */
function crossing(rec: SatRec, obs: Observer, lo: number, hi: number) {
  const rising = elAt(rec, obs, lo) < 0;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    const up = elAt(rec, obs, mid) >= 0;
    if (up === rising) hi = mid;
    else lo = mid;
  }
  return (lo + hi) / 2;
}

/** Passes above `minEl` degrees in the next `hours`: coarse scan every `stepS` seconds, then refined. */
export function nextPasses(rec: SatRec, obs: Observer, startMs = Date.now(), hours = 24, minEl = 0, max = 8, stepS = 30): Pass[] {
  const out: Pass[] = [];
  const step = stepS * 1000;
  const end = startMs + hours * 3600_000;
  let prevT = startMs;
  let prevEl = elAt(rec, obs, startMs);
  let aos: number | null = prevEl >= 0 ? startMs : null;
  let maxEl = prevEl;
  let maxAt = startMs;
  for (let t = startMs + step; t <= end && out.length < max; t += step) {
    const el = elAt(rec, obs, t);
    if (aos == null && el >= 0 && prevEl < 0) {
      aos = crossing(rec, obs, prevT, t);
      maxEl = el;
      maxAt = t;
    } else if (aos != null && el > maxEl) {
      maxEl = el;
      maxAt = t;
    }
    if (aos != null && el < 0 && prevEl >= 0) {
      const los = crossing(rec, obs, prevT, t);
      if (maxEl >= minEl) {
        out.push({
          aos,
          los,
          maxEl,
          maxAt,
          aosAz: lookAngles(rec, obs, new Date(aos))?.az ?? 0,
          losAz: lookAngles(rec, obs, new Date(los))?.az ?? 0,
          durationMin: Math.max(1, Math.round((los - aos) / 60_000)),
        });
      }
      aos = null;
      maxEl = -90;
    }
    prevT = t;
    prevEl = el;
  }
  return out;
}

/** "LEO (622 km)" style orbit label from the current altitude. */
export function orbitLabel(altKm: number) {
  const kind = altKm < 2000 ? "LEO" : altKm < 35000 ? "MEO" : altKm < 36500 ? "GEO" : "HEO";
  return `${kind} (${Math.round(altKm).toLocaleString("en-US")} km)`;
}

/** Well-known satellites shown in the "Upcoming passes" table. Matched on the CelesTrak name. */
// `mode` is the usual operating mode (uplink band / downlink band) for the passes table;
// the live SatNOGS frequencies in the info card are the authoritative source.
export const FEATURED_SATS: { match: RegExp; label: string; mode: string }[] = [
  { match: /^ISS \(ZARYA\)/, label: "ISS (ARISS)", mode: "Voice / APRS (V)" },
  { match: /\bSO-50\b|SAUDISAT 1C/, label: "SO-50", mode: "FM (V/U)" },
  { match: /\bAO-91\b|FOX-1B/, label: "AO-91", mode: "FM (U/V)" },
  { match: /\bAO-27\b/, label: "AO-27", mode: "FM (V/U)" },
  { match: /\bPO-101\b|DIWATA-2/, label: "PO-101", mode: "FM (U/V)" },
  { match: /\bIO-117\b|GREENCUBE/, label: "IO-117", mode: "Digipeater (U)" },
  { match: /\bRS-44\b|DOSAAF-85/, label: "RS-44", mode: "Linear (V/U)" },
  { match: /\bAO-123\b|ASRTU-1/, label: "AO-123", mode: "FM (V/U)" },
  { match: /\bFO-29\b/, label: "FO-29", mode: "Linear (V/U)" },
  { match: /\bAO-7\b/, label: "AO-7", mode: "Linear (U/V)" },
  { match: /\bJO-97\b/, label: "JO-97", mode: "Linear (U/V)" },
  // NOAA 15/18/19 (APT) were retired in 2025; kept so they still match if listed.
  { match: /^NOAA 15/, label: "NOAA-15", mode: "APT (VHF)" },
  { match: /^NOAA 18/, label: "NOAA-18", mode: "APT (VHF)" },
  { match: /^NOAA 19/, label: "NOAA-19", mode: "APT (VHF)" },
  { match: /^NOAA 20/, label: "NOAA-20", mode: "HRD (X-band)" },
  { match: /^NOAA 21/, label: "NOAA-21", mode: "HRD (X-band)" },
  { match: /^METEOR-M2 3/, label: "METEOR-M2 3", mode: "LRPT (VHF)" },
  { match: /^METEOR-M2 4/, label: "METEOR-M2 4", mode: "LRPT (VHF)" },
];

export const featuredMode = (name: string) => FEATURED_SATS.find((f) => f.match.test(name))?.mode ?? null;

/** Short display name: "AO-91" from "FOX-1B (AO-91)", else the CelesTrak name. */
export function shortName(name: string) {
  const featured = FEATURED_SATS.find((f) => f.match.test(name));
  if (featured) return featured.label;
  const m = name.match(/\(([A-Z]{1,3}-\d{1,3})\)/);
  return m ? m[1] : name;
}
