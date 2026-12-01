/**
 * "Type anything" destination lookup for Beam Heading and the QSO log.
 *
 * Accepts, in this order:
 *  1. coordinates            "48.85, 2.35"
 *  2. a Maidenhead grid      "FN42", "JN45ab", or "K1ABC FN42"
 *  3. a callsign             exact position if the station is known from the
 *                            operator's QSOs/spots, else the DXCC entity's
 *                            reference grid (approximate)
 *  4. a DXCC country name or capital from the master list (approximate)
 *
 * No "@/" imports: also run directly by the node tests.
 */
import { gridToLatLon, isValidGrid, latLonToGrid, parseLocation, type GeoPoint } from "./geodesy";
import { DXCC_ENTITIES, looksLikeCallsign, resolveCallsign, type DxccEntity } from "./dxcc";

export type KnownStation = {
  callsign: string;
  lat: number;
  lon: number;
  grid?: string | null;
  city?: string | null;
};

export type Destination = GeoPoint & {
  /** True when the point is a country reference point, not the station itself. */
  approx: boolean;
  /** Human explanation shown under the result. */
  note: string | null;
  callsign?: string;
  country?: string;
};

export type LookupResult = { ok: true; dest: Destination } | { ok: false; error: string };

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // "Asunción" → "asuncion"
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

function entityPoint(e: DxccEntity, label: string, extraNote?: string): Destination {
  return {
    lat: e.lat,
    lon: e.lon,
    grid: e.grid,
    label,
    approx: true,
    country: e.name,
    note: `Approximate — ${e.name} reference point (${e.grid.slice(0, 4).toUpperCase()}).${extraNote ? " " + extraNote : ""}`,
  };
}

/** Countries/capitals whose normalised name matches the query (exact, then starts-with, then contains). */
export function findEntities(query: string, limit = 6) {
  const q = norm(query);
  if (q.length < 2) return [];
  const scored: { e: DxccEntity; score: number; via: "country" | "capital" }[] = [];
  for (const e of DXCC_ENTITIES) {
    const n = norm(e.name);
    const c = e.capital ? norm(e.capital) : "";
    let score = 99;
    let via: "country" | "capital" = "country";
    if (n === q) score = 0;
    else if (c && c === q) [score, via] = [1, "capital"];
    else if (n.startsWith(q)) score = 2;
    else if (c && c.startsWith(q)) [score, via] = [3, "capital"];
    else if (n.split(" ").some((w) => w.startsWith(q))) score = 4;
    else if (q.length >= 4 && n.includes(q)) score = 5;
    else if (q.length >= 4 && c.includes(q)) [score, via] = [6, "capital"];
    if (score < 99) scored.push({ e, score, via });
  }
  return scored.sort((a, b) => a.score - b.score || a.e.name.length - b.e.name.length).slice(0, limit);
}

export function lookupDestination(input: string, known: Map<string, KnownStation> = new Map()): LookupResult {
  const raw = input.trim();
  if (!raw) return { ok: false, error: "Type a callsign, grid, country or city." };

  // 1–2. coordinates, grid, or "CALL GRID"
  const geo = parseLocation(raw);
  if (geo.ok) {
    const call = raw.toUpperCase().split(/[\s,()]+/).find((p) => p && !isValidGrid(p) && looksLikeCallsign(p));
    const country = call ? resolveCallsign(call).entity?.name : undefined;
    return { ok: true, dest: { ...geo.point, approx: false, note: null, callsign: call, country } };
  }

  // 3. callsign
  const callToken = raw.toUpperCase().replace(/\s+/g, "");
  if (looksLikeCallsign(callToken) && /\d/.test(callToken)) {
    const k = known.get(callToken) ?? known.get(callToken.split("/").sort((a, b) => b.length - a.length)[0]);
    const r = resolveCallsign(callToken);
    if (k) {
      const grid = k.grid && isValidGrid(k.grid) ? k.grid : latLonToGrid(k.lat, k.lon);
      return {
        ok: true,
        dest: {
          lat: k.lat,
          lon: k.lon,
          grid,
          label: `${callToken} (${grid.slice(0, 4).toUpperCase()})`,
          approx: false,
          note: k.city ? `From your log · ${k.city}` : "From your log",
          callsign: callToken,
          country: r.entity?.name,
        },
      };
    }
    if (r.entity) {
      const d = entityPoint(r.entity, `${callToken} · ${r.entity.name}`, "Add the station's grid for an exact heading.");
      return { ok: true, dest: { ...d, callsign: callToken } };
    }
    if ("reason" in r && r.reason === "maritime") return { ok: false, error: `${callToken} is maritime mobile — no fixed location.` };
  }

  // 4. country or capital
  const hits = findEntities(raw, 1);
  if (hits.length) {
    const { e, via } = hits[0];
    const label = via === "capital" && e.capital ? `${e.capital}, ${e.name}` : e.name;
    return { ok: true, dest: entityPoint(e, label) };
  }

  return {
    ok: false,
    error: geo.error.startsWith('"')
      ? geo.error
      : "Not found. Try a callsign (K1ABC), grid (FN42), country (Japan), capital (Tokyo) or lat, lon.",
  };
}

export type Suggestion = { value: string; label: string; detail: string };

/** Dropdown suggestions: your known stations first, then countries/capitals. */
export function suggestDestinations(input: string, known: Map<string, KnownStation> = new Map(), limit = 7): Suggestion[] {
  const q = input.trim().toUpperCase();
  if (q.length < 2) return [];
  const out: Suggestion[] = [];
  for (const k of known.values()) {
    if (k.callsign.startsWith(q)) {
      const grid = k.grid ?? latLonToGrid(k.lat, k.lon);
      out.push({
        value: k.callsign,
        label: k.callsign,
        detail: [grid.slice(0, 6), k.city, resolveCallsign(k.callsign).entity?.name].filter(Boolean).join(" · "),
      });
    }
    if (out.length >= 3) break;
  }
  for (const { e, via } of findEntities(input, limit)) {
    const name = via === "capital" && e.capital ? e.capital : e.name;
    out.push({
      value: name,
      label: name,
      detail: via === "capital" ? `Capital of ${e.name} · ${e.grid.slice(0, 4).toUpperCase()}` : `${e.prefix.replace(/\(\d+\)|[#^]/g, "")} · ${e.grid.slice(0, 4).toUpperCase()}`,
    });
  }
  return out.slice(0, limit);
}

/** Lat/lon for a grid if valid (used by the QSO form). */
export function gridPoint(grid: string) {
  return isValidGrid(grid) ? gridToLatLon(grid) : null;
}
