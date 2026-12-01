/**
 * Shared PSKReporter adapter. All visitors are served from one in-memory cache
 * per band; the upstream service is queried at most once per band every
 * 5 minutes, as its usage guidance asks. On upstream failure the last good
 * data is served with an `error` flag so the UI can show a stale-data state.
 */
import { FT8_BANDS, parsePskXml, type Ft8Report } from "./ft8";

const UPSTREAM = "https://retrieve.pskreporter.info/query";
export const MIN_UPSTREAM_INTERVAL_MS = 5 * 60 * 1000;
/** Fetch the widest UI window once; narrower windows are filtered from it. */
const FETCH_WINDOW_SECONDS = 60 * 60;
const REPORT_LIMIT = 2000;

type Entry = {
  reports: Ft8Report[];
  fetchedAt: number; // ms, last successful fetch
  attemptedAt: number; // ms, last upstream attempt
  error: string | null;
  skipped: number;
};

const cache = new Map<string, Entry>();
const inflight = new Map<string, Promise<Entry>>();

async function fetchBand(band: string): Promise<Entry> {
  const def = FT8_BANDS.find((b) => b.band === band)!;
  const params = new URLSearchParams({
    flowStartSeconds: String(-FETCH_WINDOW_SECONDS),
    mode: "FT8",
    rronly: "1",
    noactive: "1",
    frange: `${def.lo}-${def.hi}`,
    rptlimit: String(REPORT_LIMIT),
  });
  const contact = process.env.PSKREPORTER_APP_CONTACT;
  if (contact) params.set("appcontact", contact);

  const prev = cache.get(band);
  const now = Date.now();
  try {
    const res = await fetch(`${UPSTREAM}?${params}`, {
      headers: { "User-Agent": "DXPATH/1.0 (+https://dxpath.org)" },
      signal: AbortSignal.timeout(30_000),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`PSKReporter responded ${res.status}`);
    const xml = await res.text();
    if (!xml.includes("<receptionReports")) throw new Error("Unexpected response from PSKReporter");
    const { reports, skipped } = parsePskXml(xml);
    const entry: Entry = { reports, fetchedAt: now, attemptedAt: now, error: null, skipped };
    cache.set(band, entry);
    return entry;
  } catch (err) {
    const message = err instanceof Error ? err.message : "PSKReporter unavailable";
    const entry: Entry = prev
      ? { ...prev, attemptedAt: now, error: message }
      : { reports: [], fetchedAt: 0, attemptedAt: now, error: message, skipped: 0 };
    cache.set(band, entry);
    return entry;
  }
}

/** Cached reports for `band`; refreshes from upstream only when the cache is older than 5 minutes. */
export async function getBandReports(band: string): Promise<Entry & { nextRefreshAt: number }> {
  const hit = cache.get(band);
  const fresh = hit && Date.now() - hit.attemptedAt < MIN_UPSTREAM_INTERVAL_MS;
  let entry = hit;
  if (!fresh) {
    let p = inflight.get(band);
    if (!p) {
      p = fetchBand(band).finally(() => inflight.delete(band));
      inflight.set(band, p);
    }
    entry = await p;
  }
  return { ...entry!, nextRefreshAt: entry!.attemptedAt + MIN_UPSTREAM_INTERVAL_MS };
}
