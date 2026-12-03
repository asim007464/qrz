import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Live DX cluster spots for the QRZ.info Cluster page, read from theDXflow's
 * DXSpider node (public API). Cached here so every QRZ.info visitor shares one
 * upstream request (theDXflow rate-limits per IP).
 */
const DXFLOW_URL = (process.env.DXFLOW_SITE_URL || "https://www.thedxflow.com").replace(/\/+$/, "");
const TTL_MS = 20_000;

export type ClusterSpot = {
  id: string;
  ts: number;
  time: string;
  freq: string;
  call: string;
  band: string | null;
  mode: string | null;
  spotter: string;
  message: string | null;
  tag?: string | null;
  loc?: string | null;
  spottedEntity?: string | null;
  spottedContinent?: string | null;
  spotterContinent?: string | null;
};

export type ClusterResponse = {
  spots: ClusterSpot[];
  node: string | null;
  live: boolean;
  fetchedAt: string;
  source: string;
  error?: string;
};

let cache: { at: number; body: ClusterResponse } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < TTL_MS) {
    return NextResponse.json(cache.body, { headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40" } });
  }
  try {
    const res = await fetch(`${DXFLOW_URL}/api/dx-cluster/spots?limit=200`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      headers: { Accept: "application/json", "User-Agent": "QRZ.info cluster" },
    });
    if (!res.ok) throw new Error(`theDXflow responded ${res.status}`);
    const json = (await res.json()) as {
      data?: ClusterSpot[];
      meta?: { node?: string; live?: boolean; fetchedAt?: string };
    };
    const body: ClusterResponse = {
      spots: Array.isArray(json.data) ? json.data : [],
      node: json.meta?.node ?? null,
      live: Boolean(json.meta?.live),
      fetchedAt: json.meta?.fetchedAt ?? new Date().toISOString(),
      source: "theDXflow",
    };
    cache = { at: Date.now(), body };
    return NextResponse.json(body, { headers: { "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40" } });
  } catch (e) {
    // Serve the last good list rather than an empty page.
    if (cache) return NextResponse.json({ ...cache.body, error: "Showing the last spots received." });
    return NextResponse.json(
      {
        spots: [],
        node: null,
        live: false,
        fetchedAt: new Date().toISOString(),
        source: "theDXflow",
        error: e instanceof Error ? e.message : "Cluster unavailable",
      } satisfies ClusterResponse,
      { status: 502 }
    );
  }
}
