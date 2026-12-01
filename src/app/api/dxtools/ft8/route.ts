import { NextResponse } from "next/server";
import { FT8_BANDS, FT8_WINDOWS, filterReports } from "@/lib/dx/ft8";
import { getBandReports } from "@/lib/dx/ft8Server";

export const dynamic = "force-dynamic";

/** Max reports returned to the browser; keeps the map responsive. */
const RESPONSE_LIMIT = 800;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const band = url.searchParams.get("band") ?? "6m";
  if (!FT8_BANDS.some((b) => b.band === band)) {
    return NextResponse.json({ error: `Unknown band ${band}` }, { status: 400 });
  }
  const minutesParam = Number(url.searchParams.get("minutes"));
  const minutes = (FT8_WINDOWS as readonly number[]).includes(minutesParam) ? minutesParam : 30;
  const call = (url.searchParams.get("call") ?? "").replace(/[^A-Za-z0-9/]/g, "").slice(0, 15);
  const grid = (url.searchParams.get("grid") ?? "").replace(/[^A-Za-z0-9]/g, "").slice(0, 8);

  const entry = await getBandReports(band);
  const matched = filterReports(entry.reports, { minutes, call, grid });
  return NextResponse.json({
    band,
    minutes,
    total: matched.length,
    reports: matched.slice(0, RESPONSE_LIMIT),
    truncated: matched.length > RESPONSE_LIMIT,
    fetchedAt: entry.fetchedAt ? new Date(entry.fetchedAt).toISOString() : null,
    nextRefreshAt: new Date(entry.nextRefreshAt).toISOString(),
    error: entry.error,
    source: "PSKReporter (pskreporter.info)",
  });
}
