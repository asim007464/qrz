/**
 * Satellite orbital elements (CelesTrak) and radio transmitters (SatNOGS DB).
 * Server-side, cached in memory so every visitor shares one upstream request:
 * CelesTrak asks clients not to download the same group more than every 2 h.
 */

export type SatGroup = "amateur" | "weather";

export type SatTle = {
  name: string;
  norad: number;
  line1: string;
  line2: string;
  group: SatGroup;
};

export type SatTransmitter = {
  description: string;
  type: string;
  mode: string | null;
  uplinkMhz: number | null;
  uplinkHighMhz: number | null;
  downlinkMhz: number | null;
  downlinkHighMhz: number | null;
  invert: boolean;
  baud: number | null;
  /** SatNOGS: "active" | "inactive" | "invalid" */
  status: string;
  alive: boolean;
};

const CELESTRAK = "https://celestrak.org/NORAD/elements/gp.php";
const TLE_TTL_MS = 6 * 60 * 60 * 1000;
const GROUPS: Record<SatGroup, string> = { amateur: "amateur", weather: "weather" };

const tleCache = new Map<SatGroup, { at: number; sats: SatTle[] }>();

function parseTle(text: string, group: SatGroup): SatTle[] {
  const lines = text.split(/\r?\n/).map((l) => l.trimEnd()).filter(Boolean);
  const out: SatTle[] = [];
  for (let i = 1; i + 1 < lines.length; i++) {
    const l1 = lines[i];
    const l2 = lines[i + 1];
    if (!l1.startsWith("1 ") || !l2.startsWith("2 ")) continue;
    const name = lines[i - 1].startsWith("2 ") ? `NORAD ${l1.slice(2, 7).trim()}` : lines[i - 1].trim();
    out.push({ name, norad: Number(l1.slice(2, 7)), line1: l1, line2: l2, group });
    i++;
  }
  return out;
}

async function loadGroup(group: SatGroup): Promise<SatTle[]> {
  const hit = tleCache.get(group);
  if (hit && Date.now() - hit.at < TLE_TTL_MS) return hit.sats;
  try {
    const res = await fetch(`${CELESTRAK}?GROUP=${GROUPS[group]}&FORMAT=tle`, {
      headers: { "User-Agent": "DXPATH/1.0 (+https://dxpath.org)" },
      signal: AbortSignal.timeout(20_000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`CelesTrak ${res.status}`);
    const sats = parseTle(await res.text(), group);
    if (sats.length === 0) throw new Error("CelesTrak returned no elements");
    tleCache.set(group, { at: Date.now(), sats });
    return sats;
  } catch (err) {
    console.error(`[satellites] ${group}:`, err instanceof Error ? err.message : err);
    if (hit) return hit.sats; // serve stale data rather than nothing
    throw err;
  }
}

/** Amateur + weather satellites. A satellite in both groups is listed once (as amateur). */
export async function fetchSatelliteTles(): Promise<{ sats: SatTle[]; errors: string[] }> {
  const errors: string[] = [];
  const results = await Promise.all(
    (Object.keys(GROUPS) as SatGroup[]).map((g) =>
      loadGroup(g).catch((e: Error) => {
        errors.push(`${g}: ${e.message}`);
        return [] as SatTle[];
      })
    )
  );
  const seen = new Set<number>();
  const sats: SatTle[] = [];
  for (const s of results.flat()) {
    if (seen.has(s.norad)) continue;
    seen.add(s.norad);
    sats.push(s);
  }
  return { sats, errors };
}

/* ---------------- SatNOGS transmitters ---------------- */

const TX_TTL_MS = 24 * 60 * 60 * 1000;
const txCache = new Map<number, { at: number; tx: SatTransmitter[] }>();

/* ---------------- SatNOGS satellite record (photo, names, status) ---------------- */

export type SatInfo = {
  name: string;
  names: string | null;
  imageUrl: string | null;
  /** SatNOGS: "alive" | "dead" | "re-entered" | "future" | "in orbit" … */
  status: string;
  launched: string | null;
  website: string | null;
  countries: string | null;
};

const infoCache = new Map<number, { at: number; info: SatInfo | null }>();
const SATNOGS_MEDIA = "https://db-satnogs.freetls.fastly.net/media/";

export async function fetchSatelliteInfo(norad: number): Promise<SatInfo | null> {
  const hit = infoCache.get(norad);
  if (hit && Date.now() - hit.at < TX_TTL_MS) return hit.info;
  const res = await fetch(`https://db.satnogs.org/api/satellites/?norad_cat_id=${norad}&format=json`, {
    headers: { "User-Agent": "DXPATH/1.0 (+https://dxpath.org)" },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) {
    if (hit) return hit.info;
    throw new Error(`SatNOGS ${res.status}`);
  }
  const r = ((await res.json()) as Record<string, unknown>[])[0];
  const str = (v: unknown) => (typeof v === "string" && v.trim() && v !== "None" ? v.trim() : null);
  const image = str(r?.image);
  const info: SatInfo | null = r
    ? {
        name: String(r.name ?? ""),
        names: str(r.names),
        imageUrl: image ? (/^https?:/.test(image) ? image : SATNOGS_MEDIA + image.replace(/^\/+/, "")) : null,
        status: String(r.status ?? "unknown"),
        launched: str(r.launched),
        website: str(r.website),
        countries: str(r.countries),
      }
    : null;
  infoCache.set(norad, { at: Date.now(), info });
  return info;
}

const mhz = (hz: unknown) => (typeof hz === "number" && hz > 0 ? Math.round(hz / 1000) / 1000 : null);

export async function fetchTransmitters(norad: number): Promise<SatTransmitter[]> {
  const hit = txCache.get(norad);
  if (hit && Date.now() - hit.at < TX_TTL_MS) return hit.tx;
  const res = await fetch(`https://db.satnogs.org/api/transmitters/?satellite__norad_cat_id=${norad}&format=json`, {
    headers: { "User-Agent": "DXPATH/1.0 (+https://dxpath.org)" },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) {
    if (hit) return hit.tx;
    throw new Error(`SatNOGS ${res.status}`);
  }
  const rows = (await res.json()) as Record<string, unknown>[];
  const tx: SatTransmitter[] = rows
    .map((r) => ({
      description: String(r.description ?? ""),
      type: String(r.type ?? ""),
      mode: (r.mode as string | null) ?? null,
      uplinkMhz: mhz(r.uplink_low),
      uplinkHighMhz: mhz(r.uplink_high),
      downlinkMhz: mhz(r.downlink_low),
      downlinkHighMhz: mhz(r.downlink_high),
      invert: Boolean(r.invert),
      baud: typeof r.baud === "number" ? r.baud : null,
      status: String(r.status ?? "unknown"),
      alive: r.alive !== false,
    }))
    .filter((t) => t.status !== "invalid")
    // Active first, then those with an uplink (usable for QSOs).
    .sort((a, b) => Number(b.status === "active") - Number(a.status === "active") || Number(!!b.uplinkMhz) - Number(!!a.uplinkMhz));
  txCache.set(norad, { at: Date.now(), tx });
  return tx;
}
