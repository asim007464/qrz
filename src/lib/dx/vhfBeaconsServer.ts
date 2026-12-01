/**
 * VHF/UHF beacons for the QRZ.info map: the bundled IARU Region 1 beacon list
 * (QRZ.info has no beacon table of its own).
 */
import seed from "@/data/vhf-beacons-iaru-r1.json";
import type { VhfBeacon } from "./vhfBeacons";

export const IARU_R1_SOURCE_URL = "https://github.com/IARU-R1-C5/beacons";

type SeedRow = Omit<VhfBeacon, "id" | "source_url">;

let cached: VhfBeacon[] | null = null;

export function seedBeacons(): VhfBeacon[] {
  cached ??= (seed as SeedRow[]).map((b, i) => ({ ...b, id: `seed-${i}`, source_url: IARU_R1_SOURCE_URL }));
  return cached;
}

export type BeaconLoad = { beacons: VhfBeacon[]; origin: "database" | "bundled"; notice: string | null };

export async function loadVhfBeacons(): Promise<BeaconLoad> {
  return { beacons: seedBeacons(), origin: "bundled", notice: null };
}
