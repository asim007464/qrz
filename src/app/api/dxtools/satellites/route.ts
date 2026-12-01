import { NextResponse } from "next/server";
import { fetchSatelliteTles } from "@/lib/dx/satellites";

export const dynamic = "force-dynamic";

/** Amateur + weather satellite TLEs (CelesTrak), cached server-side for 6 h. */
export async function GET() {
  const { sats, errors } = await fetchSatelliteTles();
  return NextResponse.json(
    { sats, errors, source: "CelesTrak (celestrak.org)" },
    { headers: { "Cache-Control": "public, max-age=1800" } }
  );
}
