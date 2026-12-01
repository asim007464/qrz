/**
 * QSOs logged on eQSL.info / Log Smith, read from eQSL's partner API (server only).
 * Shown only when the operator linked THIS site's account in Log Smith → Linked Accounts.
 * Needs EQSL_API_URL and EQSL_SHARE_KEY (the same secret as on eQSL.info).
 */
export type EqslQso = {
  id: string;
  callsign: string;
  qso_date: string;
  qso_time: string;
  freq: string | null;
  band: string | null;
  mode: string | null;
  rst_sent: string | null;
  rst_rcvd: string | null;
  grid: string | null;
  entity: string | null;
  status: "PENDING" | "CONFIRMED" | "UNCONF";
};

export type EqslLog = {
  configured: boolean;
  found: boolean;
  linked?: boolean;
  matchedBy?: "account" | "email" | "callsign" | null;
  operator?: { callsign: string; grid: string | null; country: string | null };
  total: number;
  confirmed: number;
  qsos: EqslQso[];
  error?: string;
};

/** This site's key on eQSL.info's Linked Accounts page. */
export const EQSL_SITE_KEY = "qrzinfo";

/** eQSL address shown to visitors (links/buttons) — always the real domain, never the API host. */
export const EQSL_PUBLIC_URL = (process.env.NEXT_PUBLIC_EQSL_URL || "https://www.eqsl.info").replace(/\/+$/, "");

export const EQSL_SITE = (process.env.EQSL_API_URL || "https://www.eqsl.info").replace(/\/+$/, "");

/**
 * fetch() that follows redirects itself, so the Authorization header survives
 * hops like eqsl.info → www.eqsl.info (browsers/Node drop it on cross-origin redirects).
 */
async function fetchKeepingAuth(url: string, init: RequestInit, hops = 3): Promise<Response> {
  const res = await fetch(url, { ...init, redirect: "manual" });
  const loc = res.headers.get("location");
  if (hops > 0 && res.status >= 300 && res.status < 400 && loc) {
    return fetchKeepingAuth(new URL(loc, url).toString(), init, hops - 1);
  }
  return res;
}

export async function fetchEqslLog(who: { userId?: string | null; email?: string | null; callsign?: string | null }, limit = 50): Promise<EqslLog> {
  const key = process.env.EQSL_SHARE_KEY;
  const empty: EqslLog = { configured: Boolean(key), found: false, total: 0, confirmed: 0, qsos: [] };
  if (!key) return empty;
  const params = new URLSearchParams({ site: EQSL_SITE_KEY, limit: String(limit) });
  if (who.userId) params.set("user_id", who.userId);
  if (who.email) params.set("email", who.email);
  if (who.callsign && who.callsign.trim()) params.set("callsign", who.callsign.trim());
  if (!params.has("user_id") && !params.has("email") && !params.has("callsign")) return empty;
  try {
    const res = await fetchKeepingAuth(`${EQSL_SITE}/api/public/partner-logs?${params}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!res.ok) return { ...empty, error: `eQSL.info responded ${res.status}` };
    const d = (await res.json()) as Omit<EqslLog, "configured">;
    return { ...empty, ...d, configured: true };
  } catch (e) {
    return { ...empty, error: e instanceof Error ? e.message : "eQSL.info unavailable" };
  }
}
