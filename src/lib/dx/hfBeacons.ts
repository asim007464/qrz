/**
 * NCDXF/IARU International Beacon Project — station list + transmit schedule.
 *
 * Station data transcribed from https://www.ncdxf.org/beacon/beaconlocations.html
 * (read 2026-10-17). Attribution: Northern California DX Foundation / IARU.
 * Re-check the source before each release; the operators move and repair
 * beacons. Positions are the centre of the published 6-character grid square.
 *
 * Schedule: every beacon sends for 10 s on 14.100 MHz, then steps to the next
 * band; a full cycle is 18 slots × 10 s = 3 minutes, aligned to 00:00:00 UTC
 * with 4U1UN on 14.100 MHz. So beacon i is on band b during slot (i + b) mod 18.
 *
 * No imports from "@/…": this file is also run directly by the node tests.
 */
import { gridToLatLon } from "./geodesy";

export type HfBeaconStatus = "Reported Operational" | "Reported Offline" | "Unknown";

export type HfBeacon = {
  slot: number; // 1–18
  callsign: string;
  country: string;
  site: string;
  grid: string;
  lat: number;
  lon: number;
  /** Long-term operating status from a reception source. "Scheduled" is never stored here. */
  status: HfBeaconStatus;
  source: string;
};

export const HF_BEACON_BANDS = [
  { band: "20m", mhz: 14.1 },
  { band: "17m", mhz: 18.11 },
  { band: "15m", mhz: 21.15 },
  { band: "12m", mhz: 24.93 },
  { band: "10m", mhz: 28.2 },
] as const;

export const SLOT_SECONDS = 10;
export const CYCLE_SECONDS = 180;
const SOURCE = "NCDXF/IARU (ncdxf.org/beacon)";

const RAW: [string, string, string, string][] = [
  ["4U1UN", "United Nations", "New York City", "FN30as"],
  ["VE8AT", "Canada", "Inuvik, NT", "CP38gh"],
  ["W6WX", "United States", "Mt. Umunhum", "CM97bd"],
  ["KH6RS", "Hawaii", "Maui", "BL10ts"],
  ["ZL6B", "New Zealand", "Masterton", "RE78tw"],
  ["VK6RBP", "Australia", "Rolystone", "OF87av"],
  ["JA2IGY", "Japan", "Mt. Asama", "PM84jk"],
  ["RR9O", "Russia", "Novosibirsk", "NO14kx"],
  ["VR2B", "Hong Kong", "Hong Kong", "OL72bg"],
  ["4S7B", "Sri Lanka", "Colombo", "MJ96wv"],
  ["ZS6DN", "South Africa", "Pretoria", "KG33xi"],
  ["5Z4B", "Kenya", "Kikuyu", "KI88hr"],
  ["4X6TU", "Israel", "Tel Aviv", "KM72jb"],
  ["OH2B", "Finland", "Lohja", "KP20eh"],
  ["CS3B", "Madeira", "São Jorge", "IM12jt"],
  ["LU4AA", "Argentina", "Buenos Aires", "GF05tj"],
  ["OA4B", "Peru", "Lima", "FH17mw"],
  ["YV5B", "Venezuela", "Caracas", "FK60nd"],
];

export const HF_BEACONS: HfBeacon[] = RAW.map(([callsign, country, site, grid], i) => {
  const ll = gridToLatLon(grid)!;
  return { slot: i + 1, callsign, country, site, grid, lat: ll.lat, lon: ll.lon, status: "Unknown", source: SOURCE };
});

export type ScheduleNow = {
  /** 0–17: position within the 3-minute cycle. */
  slotIndex: number;
  /** Seconds until the next 10-second step. */
  secondsLeft: number;
  /** One entry per beacon band: who is scheduled on it right now and next. */
  bands: { band: string; mhz: number; beacon: HfBeacon; next: HfBeacon }[];
};

/** Which beacon is scheduled on each band at UTC time `ms`. */
export function scheduleAt(ms: number): ScheduleNow {
  const secs = Math.floor(ms / 1000);
  const inCycle = ((secs % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  const slotIndex = Math.floor(inCycle / SLOT_SECONDS);
  const secondsLeft = SLOT_SECONDS - (inCycle % SLOT_SECONDS);
  const n = HF_BEACONS.length;
  return {
    slotIndex,
    secondsLeft,
    bands: HF_BEACON_BANDS.map((b, bandIdx) => ({
      ...b,
      beacon: HF_BEACONS[(((slotIndex - bandIdx) % n) + n) % n],
      next: HF_BEACONS[(((slotIndex + 1 - bandIdx) % n) + n) % n],
    })),
  };
}

/** Bands a given beacon is scheduled on at `ms` (one at most). */
export function bandFor(beacon: HfBeacon, ms: number) {
  return scheduleAt(ms).bands.find((b) => b.beacon.callsign === beacon.callsign) ?? null;
}

/** Seconds until `beacon` next starts on `band` (0 if on air now). */
export function secondsUntil(beacon: HfBeacon, bandIdx: number, ms: number) {
  const secs = Math.floor(ms / 1000);
  const inCycle = ((secs % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  const startSlot = (beacon.slot - 1 + bandIdx) % HF_BEACONS.length;
  const start = startSlot * SLOT_SECONDS;
  if (inCycle >= start && inCycle < start + SLOT_SECONDS) return 0;
  return (start - inCycle + CYCLE_SECONDS) % CYCLE_SECONDS;
}
