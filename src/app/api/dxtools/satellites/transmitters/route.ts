import { NextResponse } from "next/server";
import { fetchSatelliteInfo, fetchTransmitters } from "@/lib/dx/satellites";

export const dynamic = "force-dynamic";

/** Uplink / downlink frequencies for one satellite, from the SatNOGS DB. */
export async function GET(request: Request) {
  const norad = Number(new URL(request.url).searchParams.get("norad"));
  if (!Number.isInteger(norad) || norad <= 0) return NextResponse.json({ error: "norad required" }, { status: 400 });
  // Frequencies and the satellite record (photo, status) are independent lookups.
  const [tx, info] = await Promise.allSettled([fetchTransmitters(norad), fetchSatelliteInfo(norad)]);
  const satellite = info.status === "fulfilled" ? info.value : null;
  if (tx.status === "rejected") {
    return NextResponse.json({ transmitters: [], satellite, error: (tx.reason as Error).message }, { status: 502 });
  }
  return NextResponse.json(
    { transmitters: tx.value, satellite, source: "SatNOGS DB" },
    { headers: { "Cache-Control": "public, max-age=3600" } }
  );
}
