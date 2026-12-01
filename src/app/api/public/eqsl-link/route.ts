import { NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { createClient } from "@supabase/supabase-js";

export const dynamic = "force-dynamic";

/**
 * Account linking for eQSL.info / Log Smith (server-to-server only).
 * eQSL sends the operator's email-or-callsign + password for THIS site, with
 * `Authorization: Bearer <EQSL_SHARE_KEY>`. We check the password with our own
 * Supabase Auth and return the account id, email and callsign. Nothing is stored.
 */
const hits = new Map<string, number[]>();
function limited(key: string) {
  const now = Date.now();
  const recent = (hits.get(key) ?? []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  hits.set(key, recent);
  return recent.length > 10;
}

function authorised(request: Request) {
  const key = process.env.EQSL_SHARE_KEY;
  const got = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!key || !got) return false;
  const a = Buffer.from(key);
  const b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  if (!authorised(request)) return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) return NextResponse.json({ ok: false, error: "Linking is not configured on this site." }, { status: 503 });

  const body = (await request.json().catch(() => ({}))) as { login?: string; password?: string };
  const login = String(body.login ?? "").trim();
  const password = String(body.password ?? "");
  if (!login || !password) return NextResponse.json({ ok: false, error: "Enter your email or callsign and password." }, { status: 400 });
  if (limited(login.toLowerCase())) return NextResponse.json({ ok: false, error: "Too many attempts. Try again in a few minutes." }, { status: 429 });

  const admin = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });

  // Email, or a callsign → that account's email.
  let email = login.includes("@") ? login.toLowerCase() : null;
  if (!email) {
    const callsign = login.toUpperCase().replace(/[^A-Z0-9/]/g, "");
    const { data } = await admin.from("profiles").select("id").ilike("callsign", callsign).limit(1).maybeSingle();
    if (data?.id) {
      const { data: u } = await admin.auth.admin.getUserById(String(data.id));
      email = u.user?.email?.toLowerCase() ?? null;
    }
    if (!email) return NextResponse.json({ ok: false, error: "No account found for that callsign." }, { status: 401 });
  }

  const client = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) {
    const msg = /confirm/i.test(error?.message ?? "") ? "Verify your email on this site first." : "Wrong email/callsign or password.";
    return NextResponse.json({ ok: false, error: msg }, { status: 401 });
  }
  void client.auth.signOut().catch(() => undefined);

  const { data: profile } = await admin.from("profiles").select("callsign").eq("id", data.user.id).maybeSingle();
  return NextResponse.json({
    ok: true,
    userId: data.user.id,
    email,
    callsign: ((profile?.callsign as string | undefined) || "").toUpperCase() || null,
  });
}
