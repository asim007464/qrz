/**
 * FT8 reception reports from PSKReporter (https://pskreporter.info/pskdev.html).
 * Pure helpers (band table, XML parsing, filtering) — safe for client and tests.
 * Fetching/caching lives in ft8Server.ts.
 */
import { gridToLatLon, isValidGrid } from "./geodesy";

export const FT8_BANDS = [
  { band: "160m", lo: 1_800_000, hi: 2_000_000 },
  { band: "80m", lo: 3_500_000, hi: 4_000_000 },
  { band: "60m", lo: 5_300_000, hi: 5_410_000 },
  { band: "40m", lo: 7_000_000, hi: 7_300_000 },
  { band: "30m", lo: 10_100_000, hi: 10_150_000 },
  { band: "20m", lo: 14_000_000, hi: 14_350_000 },
  { band: "17m", lo: 18_068_000, hi: 18_168_000 },
  { band: "15m", lo: 21_000_000, hi: 21_450_000 },
  { band: "12m", lo: 24_890_000, hi: 24_990_000 },
  { band: "10m", lo: 28_000_000, hi: 29_700_000 },
  { band: "6m", lo: 50_000_000, hi: 54_000_000 },
  { band: "4m", lo: 70_000_000, hi: 71_000_000 },
  { band: "2m", lo: 144_000_000, hi: 148_000_000 },
] as const;

export type Ft8Band = (typeof FT8_BANDS)[number]["band"];

export const FT8_WINDOWS = [15, 30, 60] as const;

export type Ft8Report = {
  id: string;
  sender: string;
  senderGrid: string;
  senderLat: number;
  senderLon: number;
  senderCountry: string | null;
  receiver: string;
  receiverGrid: string;
  receiverLat: number;
  receiverLon: number;
  freqHz: number;
  band: string;
  mode: string;
  snr: number | null;
  /** Unix seconds (UTC). */
  t: number;
};

export function bandForHz(hz: number) {
  return FT8_BANDS.find((b) => hz >= b.lo && hz <= b.hi)?.band ?? null;
}

function attrs(tag: string) {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/(\w+)="([^"]*)"/g)) out[m[1]] = m[2];
  return out;
}

const decode = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Grid as reported, trimmed to a valid 4/6/8-char locator; PSKReporter mixes case. */
function cleanGrid(raw: string | undefined) {
  if (!raw) return null;
  const g = raw.trim().toUpperCase();
  for (const len of [8, 6, 4]) {
    if (g.length >= len && isValidGrid(g.slice(0, len))) return g.slice(0, len);
  }
  return null;
}

/**
 * Parse PSKReporter XML into validated reports. Reports without a usable
 * locator on both ends cannot be drawn and are dropped (counted in `skipped`).
 */
export function parsePskXml(xml: string): { reports: Ft8Report[]; skipped: number } {
  const reports: Ft8Report[] = [];
  let skipped = 0;
  for (const m of xml.matchAll(/<receptionReport\b([^>]*)\/?>/g)) {
    const a = attrs(m[1]);
    const sGrid = cleanGrid(a.senderLocator);
    const rGrid = cleanGrid(a.receiverLocator);
    const freqHz = Number(a.frequency);
    const t = Number(a.flowStartSeconds);
    const sender = decode(a.senderCallsign ?? "").trim().toUpperCase();
    const receiver = decode(a.receiverCallsign ?? "").trim().toUpperCase();
    if (!sGrid || !rGrid || !sender || !receiver || !Number.isFinite(freqHz) || !Number.isFinite(t)) {
      skipped++;
      continue;
    }
    const s = gridToLatLon(sGrid)!;
    const r = gridToLatLon(rGrid)!;
    const snr = a.sNR != null && a.sNR !== "" ? Number(a.sNR) : null;
    reports.push({
      id: `${sender}>${receiver}@${t}:${freqHz}`,
      sender,
      senderGrid: sGrid,
      senderLat: s.lat,
      senderLon: s.lon,
      senderCountry: a.senderDXCC ? decode(a.senderDXCC) : null,
      receiver,
      receiverGrid: rGrid,
      receiverLat: r.lat,
      receiverLon: r.lon,
      freqHz,
      band: bandForHz(freqHz) ?? "?",
      mode: a.mode || "FT8",
      snr: Number.isFinite(snr) ? snr : null,
      t,
    });
  }
  return { reports, skipped };
}

export type Ft8Filter = {
  minutes: number;
  call?: string;
  grid?: string;
  nowSec?: number;
};

/** Window / callsign / grid filtering, newest first. Callsign and grid match either end. */
export function filterReports(reports: Ft8Report[], f: Ft8Filter) {
  const now = f.nowSec ?? Math.floor(Date.now() / 1000);
  const since = now - f.minutes * 60;
  const call = f.call?.trim().toUpperCase() || "";
  const grid = f.grid?.trim().toUpperCase() || "";
  return reports
    .filter(
      (r) =>
        r.t >= since &&
        (!call || r.sender.includes(call) || r.receiver.includes(call)) &&
        (!grid || r.senderGrid.startsWith(grid) || r.receiverGrid.startsWith(grid))
    )
    .sort((a, b) => b.t - a.t);
}
