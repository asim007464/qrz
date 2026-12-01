import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Read-only bridge to OpenRepeater's "Repeater Clusters". Both tables are
 * publicly readable there, so only the public anon key is used.
 */

type ClusterRow = {
  id: string;
  operator_callsign: string;
  repeater_callsign: string;
  user_grid: string | null;
  distance_km: number | null;
  signal: string | null;
  status: string | null;
  created_at: string;
};

type RepeaterRow = {
  callsign: string;
  output_freq: string | null;
  band: string | null;
  mode: string | null;
  lat: number | null;
  lng: number | null;
};

let _client: SupabaseClient | null = null;

function client(): SupabaseClient | null {
  const url = process.env.OPENREPEATER_SUPABASE_URL;
  const key = process.env.OPENREPEATER_SUPABASE_ANON_KEY || process.env.OPENREPEATER_SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  if (!_client) {
    _client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return _client;
}

/** "2m (144 MHz)" → "2m", "70cm (430 MHz)" → "70cm". */
function normalizeBand(band: string | null) {
  if (!band) return "—";
  const m = band.trim().match(/^(\d+(?:\.\d+)?\s*c?m)\b/i);
  return m ? m[1].replace(/\s+/g, "").toLowerCase() : band.trim();
}

/** "FM (analog)" → "FM", "FM / DMR" → "FM/DMR", "Relaisstation 2m" → "FM". */
function normalizeMode(mode: string | null) {
  if (!mode) return null;
  const m = mode.trim();
  if (/^relaisstation/i.test(m)) return "FM";
  return m.replace(/\s*\(.*?\)\s*/g, "").replace(/\s*\/\s*/g, "/").toUpperCase() || null;
}

function bandFromFreq(freq: string | null) {
  const f = Number(freq);
  if (!Number.isFinite(f)) return null;
  if (f >= 28 && f < 30) return "10m";
  if (f >= 50 && f < 54) return "6m";
  if (f >= 144 && f < 148) return "2m";
  if (f >= 420 && f < 450) return "70cm";
  if (f >= 1240 && f < 1300) return "23cm";
  return null;
}

export type MapRepeater = {
  callsign: string;
  freq: string | null;
  offset: string | null;
  band: string;
  mode: string;
  city: string | null;
  country: string | null;
  ctcss: string | null;
  dcs: string | null;
  coverage: string | null;
  owner: string | null;
  website: string | null;
  status: string;
  lat: number;
  lon: number;
};

type DirectoryRow = {
  callsign: string;
  output_freq: string | null;
  freq_offset: string | null;
  band: string | null;
  mode: string | null;
  city: string | null;
  country: string | null;
  ctcss: string | null;
  dcs: string | null;
  coverage: string | null;
  owner: string | null;
  website: string | null;
  status: string | null;
  lat: number | string | null;
  lng: number | string | null;
  is_public: boolean | null;
};

const REPEATER_TTL_MS = 10 * 60 * 1000;
let repeaterCache: { at: number; value: MapRepeater[] } | null = null;

/**
 * Every public, non-rejected repeater with a position, as listed on openrepeater.org.
 * Cached for 10 minutes; on failure the last good list is served.
 */
export async function fetchOpenRepeaterRepeaters(): Promise<{ repeaters: MapRepeater[]; error: string | null }> {
  if (repeaterCache && Date.now() - repeaterCache.at < REPEATER_TTL_MS) {
    return { repeaters: repeaterCache.value, error: null };
  }
  const db = client();
  if (!db) return { repeaters: [], error: "OpenRepeater is not configured (OPENREPEATER_SUPABASE_URL / ANON_KEY)." };

  const out: MapRepeater[] = [];
  const PAGE = 1000;
  try {
    for (let from = 0; from < 20000; from += PAGE) {
      const { data, error } = await db
        .from("repeaters")
        .select("callsign, output_freq, freq_offset, band, mode, city, country, ctcss, dcs, coverage, owner, website, status, lat, lng, is_public")
        .neq("review_status", "rejected")
        .not("lat", "is", null)
        .not("lng", "is", null)
        .order("callsign", { ascending: true })
        .range(from, from + PAGE - 1);
      if (error) throw new Error(error.message);
      const rows = (data ?? []) as DirectoryRow[];
      for (const r of rows) {
        if (r.is_public === false) continue;
        const lat = Number(r.lat);
        const lon = Number(r.lng);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) continue;
        const freq = r.output_freq?.trim() || null;
        out.push({
          callsign: r.callsign.trim().toUpperCase(),
          freq,
          offset: r.freq_offset?.trim() || null,
          band: r.band ? normalizeBand(r.band) : bandFromFreq(freq) ?? "—",
          mode: normalizeMode(r.mode) ?? "FM",
          city: r.city?.trim() || null,
          country: r.country?.trim() || null,
          ctcss: r.ctcss?.trim() || null,
          dcs: r.dcs?.trim() || null,
          coverage: r.coverage?.trim() || null,
          owner: r.owner?.trim() || null,
          website: r.website?.trim() || null,
          status: (r.status ?? "active").toLowerCase(),
          lat,
          lon,
        });
      }
      if (rows.length < PAGE) break;
    }
    repeaterCache = { at: Date.now(), value: out };
    return { repeaters: out, error: null };
  } catch (err) {
    const message = err instanceof Error ? err.message : "OpenRepeater unavailable";
    console.error("[openrepeater] directory:", message);
    return { repeaters: repeaterCache?.value ?? [], error: message };
  }
}
