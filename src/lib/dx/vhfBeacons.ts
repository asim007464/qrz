/** VHF/UHF beacon records + status rules shared by the map, directory and admin. */

export type VhfBeacon = {
  id: string;
  callsign: string;
  freq_mhz: number;
  band: string;
  grid: string | null;
  lat: number | null;
  lon: number | null;
  country: string | null;
  region: string | null;
  location: string | null;
  mode: string | null;
  power: string | null;
  antenna: string | null;
  reported_status: string | null;
  keeper: string | null;
  last_verified: string | null;
  source: string;
  source_url: string | null;
};

export type BeaconStatusLabel = "Reported Operational" | "Reported Offline" | "Proposed" | "Unknown";

/** Records not re-confirmed by their source for this long are flagged stale. */
export const STALE_AFTER_DAYS = 3 * 365;

/**
 * Maps a source's status text to the labels we show. A directory listing is a
 * report, not a live observation, so nothing here ever says "live" / "on air".
 */
export function beaconStatus(b: Pick<VhfBeacon, "reported_status" | "last_verified">, now = Date.now()) {
  const raw = (b.reported_status ?? "").trim().toLowerCase();
  let label: BeaconStatusLabel = "Unknown";
  let note: string | null = null;
  if (raw === "operational") label = "Reported Operational";
  else if (raw.startsWith("non") || raw === "off" || raw === "offline" || raw === "qrt") label = "Reported Offline";
  else if (raw === "maintenance") {
    label = "Reported Offline";
    note = "Under maintenance";
  } else if (raw === "proposed" || raw === "planned") {
    label = "Proposed";
    note = "Coordinated but not reported on air";
  }
  const verifiedMs = b.last_verified ? Date.parse(b.last_verified) : NaN;
  const stale = !Number.isFinite(verifiedMs) || now - verifiedMs > STALE_AFTER_DAYS * 86_400_000;
  return { label, note, stale };
}

export const BEACON_STATUS_TONE: Record<BeaconStatusLabel, string> = {
  "Reported Operational": "#16a34a",
  "Reported Offline": "#dc2626",
  Proposed: "#a855f7",
  Unknown: "#64748b",
};

/** Order bands by frequency for filters. */
export function sortBands(bands: string[], beacons: Pick<VhfBeacon, "band" | "freq_mhz">[]) {
  const f = new Map<string, number>();
  for (const b of beacons) f.set(b.band, Math.min(f.get(b.band) ?? Infinity, b.freq_mhz));
  return [...bands].sort((a, b) => (f.get(a) ?? 0) - (f.get(b) ?? 0));
}
