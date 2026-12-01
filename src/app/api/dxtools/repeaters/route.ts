import { NextResponse } from "next/server";
import { fetchOpenRepeaterRepeaters } from "@/lib/dx/openrepeater";

export const dynamic = "force-dynamic";

/** Repeater directory from openrepeater.org for the map layer. */
export async function GET() {
  const { repeaters, error } = await fetchOpenRepeaterRepeaters();
  return NextResponse.json(
    { repeaters, error, source: "openrepeater.org" },
    { headers: { "Cache-Control": "public, max-age=300" } }
  );
}
