import { NextResponse } from "next/server";
import { loadVhfBeacons } from "@/lib/dx/vhfBeaconsServer";

export const dynamic = "force-dynamic";

export async function GET() {
  const { beacons, origin } = await loadVhfBeacons();
  return NextResponse.json(
    { beacons, origin },
    { headers: { "Cache-Control": "public, max-age=300" } }
  );
}
