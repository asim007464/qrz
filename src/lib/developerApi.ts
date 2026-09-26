import { randomBytes, randomUUID } from "crypto";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { consumeRateLimit, rateLimitHeaders, type RateLimitResult } from "@/lib/rateLimit";

/** 60 requests per minute for each API key. */
export const API_RATE_LIMIT = 60;
export const API_RATE_WINDOW_MS = 60_000;
export const MAX_DETAILS = 50;
export const MAX_TITLE = 120;
export const MAX_CONTENT = 4000;
export const MAX_URL = 500;

// Stored in site_settings. The public read policy only exposes lockdown and site_copy.
const USER_PREFIX = "uapi:user:";
const KEY_PREFIX = "uapi:key:";
const DETAILS_PREFIX = "uapi:details:";

const PUBLIC_PROFILE_FIELDS =
  "id, name, callsign, bio, avatar_url, location, country, itu_zone, active_band, active_frequency, active_mode, cq_zone, grid, station_setup, antenna_setup, qsl_info, website, qrz, hrdlog_callsign, on_air, is_blocked";

export type ApiDetail = {
  id: string;
  title: string;
  content: string;
  url: string;
  created_at: string;
  updated_at: string;
};

export type PublicProfile = {
  callsign: string;
  name: string;
  bio: string;
  avatar_url: string;
  location: string;
  country: string;
  itu_zone: string;
  cq_zone: string;
  grid: string;
  active_band: string;
  active_frequency: string;
  active_mode: string;
  station_setup: string;
  antenna_setup: string;
  qsl_info: string;
  website: string;
  qrz: string;
  hrdlog_callsign: string;
  on_air: boolean;
};

type UserApiRecord = {
  api_key: string;
  created_at: string;
  last_used_at: string | null;
};

type ProfileRow = {
  id: string;
  is_blocked?: boolean | null;
  [key: string]: unknown;
};

export function apiCorsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-API-Key",
    "Access-Control-Max-Age": "86400",
    "Cache-Control": "no-store",
  };
}

export function optionsResponse() {
  return new NextResponse(null, { status: 204, headers: apiCorsHeaders() });
}

export function apiJson(body: unknown, status = 200, extra?: Record<string, string>) {
  return NextResponse.json(body, {
    status,
    headers: { ...apiCorsHeaders(), ...extra },
  });
}

export function rateLimitedResponse(result: RateLimitResult) {
  return apiJson(
    {
      error: `Rate limit exceeded. Maximum ${result.limit} requests per minute.`,
      limit: result.limit,
      window_seconds: API_RATE_WINDOW_MS / 1000,
    },
    429,
    rateLimitHeaders(result)
  );
}

export function readApiKey(request: Request): string | null {
  const header = request.headers.get("x-api-key")?.trim();
  if (header) return header;
  const auth = request.headers.get("authorization") ?? "";
  if (/^bearer\s+/i.test(auth)) {
    const token = auth.replace(/^bearer\s+/i, "").trim();
    if (token.startsWith("qrz_")) return token;
  }
  return null;
}

export function generateApiKey() {
  return `qrz_${randomBytes(32).toString("base64url")}`;
}

function isApiKeyShape(value: string) {
  return /^qrz_[A-Za-z0-9_-]{20,128}$/.test(value);
}

async function readSetting<T>(key: string): Promise<T | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("site_settings").select("value").eq("key", key).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.value as T | undefined) ?? null;
}

async function writeSetting(key: string, value: unknown) {
  const admin = createAdminClient();
  const { error } = await admin.from("site_settings").upsert({
    key,
    value,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

async function deleteSetting(key: string) {
  const admin = createAdminClient();
  const { error } = await admin.from("site_settings").delete().eq("key", key);
  if (error) throw new Error(error.message);
}

function asRecord(value: unknown): UserApiRecord | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<UserApiRecord>;
  if (typeof row.api_key !== "string" || !row.api_key) return null;
  return {
    api_key: row.api_key,
    created_at: typeof row.created_at === "string" ? row.created_at : new Date().toISOString(),
    last_used_at: typeof row.last_used_at === "string" ? row.last_used_at : null,
  };
}

function asDetails(value: unknown): ApiDetail[] {
  if (!value || typeof value !== "object") return [];
  const items = (value as { items?: unknown }).items;
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is ApiDetail => {
    if (!item || typeof item !== "object") return false;
    const row = item as Partial<ApiDetail>;
    return typeof row.id === "string" && typeof row.title === "string" && typeof row.content === "string";
  }).map((item) => ({
    id: item.id,
    title: item.title,
    content: item.content,
    url: typeof item.url === "string" ? item.url : "",
    created_at: item.created_at || new Date().toISOString(),
    updated_at: item.updated_at || item.created_at || new Date().toISOString(),
  }));
}

export async function getOrCreateUserApiKey(userId: string): Promise<UserApiRecord> {
  const existing = asRecord(await readSetting(`${USER_PREFIX}${userId}`));
  if (existing) {
    const linked = await readSetting<{ user_id?: string }>(`${KEY_PREFIX}${existing.api_key}`);
    if (linked?.user_id === userId) return existing;
    await writeSetting(`${KEY_PREFIX}${existing.api_key}`, { user_id: userId });
    return existing;
  }

  const created: UserApiRecord = {
    api_key: generateApiKey(),
    created_at: new Date().toISOString(),
    last_used_at: null,
  };
  await writeSetting(`${USER_PREFIX}${userId}`, created);
  await writeSetting(`${KEY_PREFIX}${created.api_key}`, { user_id: userId });
  return created;
}

export async function resetUserApiKey(userId: string): Promise<UserApiRecord> {
  const existing = asRecord(await readSetting(`${USER_PREFIX}${userId}`));
  if (existing?.api_key) {
    await deleteSetting(`${KEY_PREFIX}${existing.api_key}`);
  }
  const created: UserApiRecord = {
    api_key: generateApiKey(),
    created_at: new Date().toISOString(),
    last_used_at: null,
  };
  await writeSetting(`${USER_PREFIX}${userId}`, created);
  await writeSetting(`${KEY_PREFIX}${created.api_key}`, { user_id: userId });
  return created;
}

export async function authenticateApiKey(request: Request): Promise<
  | { ok: true; userId: string; record: UserApiRecord; limit: RateLimitResult }
  | { ok: false; response: NextResponse }
> {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const ipLimit = consumeRateLimit(`user-api-ip:${ip}`, API_RATE_LIMIT * 2, API_RATE_WINDOW_MS);
  if (!ipLimit.ok) return { ok: false, response: rateLimitedResponse(ipLimit) };

  const apiKey = readApiKey(request);
  if (!apiKey || !isApiKeyShape(apiKey)) {
    return { ok: false, response: apiJson({ error: "Missing or invalid API key. Send Authorization: Bearer <key> or X-API-Key." }, 401) };
  }

  const keyLimit = consumeRateLimit(`user-api:${apiKey}`, API_RATE_LIMIT, API_RATE_WINDOW_MS);
  if (!keyLimit.ok) return { ok: false, response: rateLimitedResponse(keyLimit) };

  const linked = await readSetting<{ user_id?: string }>(`${KEY_PREFIX}${apiKey}`);
  if (!linked?.user_id) {
    return { ok: false, response: apiJson({ error: "Invalid API key." }, 401) };
  }

  const record = asRecord(await readSetting(`${USER_PREFIX}${linked.user_id}`));
  if (!record || record.api_key !== apiKey) {
    return { ok: false, response: apiJson({ error: "Invalid API key." }, 401) };
  }

  const profile = await loadProfileById(linked.user_id);
  if (!profile) return { ok: false, response: apiJson({ error: "Profile not found." }, 404) };
  if (profile.is_blocked) return { ok: false, response: apiJson({ error: "Account blocked." }, 403) };

  const used: UserApiRecord = { ...record, last_used_at: new Date().toISOString() };
  await writeSetting(`${USER_PREFIX}${linked.user_id}`, used).catch(() => null);

  return { ok: true, userId: linked.user_id, record: used, limit: keyLimit };
}

export function enforcePublicRateLimit(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const result = consumeRateLimit(`user-api-public:${ip}`, API_RATE_LIMIT, API_RATE_WINDOW_MS);
  if (!result.ok) return { ok: false as const, response: rateLimitedResponse(result) };
  return { ok: true as const, limit: result };
}

async function loadProfileById(userId: string): Promise<ProfileRow | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.from("profiles").select(PUBLIC_PROFILE_FIELDS).eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function loadProfileByCallsign(callsign: string): Promise<ProfileRow | null> {
  const normalized = callsign.trim();
  if (!/^[A-Za-z0-9/]{1,20}$/.test(normalized)) return null;
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("profiles")
    .select(PUBLIC_PROFILE_FIELDS)
    .ilike("callsign", normalized.replace(/[%_]/g, ""))
    .limit(5);
  if (error) throw new Error(error.message);
  const match = (data ?? []).find((row) => String(row.callsign ?? "").toLowerCase() === normalized.toLowerCase());
  return match ?? null;
}

export function toPublicProfile(row: ProfileRow): PublicProfile {
  const text = (key: string) => (typeof row[key] === "string" ? (row[key] as string) : "");
  return {
    callsign: text("callsign"),
    name: text("name"),
    bio: text("bio"),
    avatar_url: text("avatar_url"),
    location: text("location"),
    country: text("country"),
    itu_zone: text("itu_zone"),
    cq_zone: text("cq_zone"),
    grid: text("grid"),
    active_band: text("active_band"),
    active_frequency: text("active_frequency"),
    active_mode: text("active_mode"),
    station_setup: text("station_setup"),
    antenna_setup: text("antenna_setup"),
    qsl_info: text("qsl_info"),
    website: text("website"),
    qrz: text("qrz"),
    hrdlog_callsign: text("hrdlog_callsign"),
    on_air: Boolean(row.on_air),
  };
}

export async function listDetails(userId: string): Promise<ApiDetail[]> {
  return asDetails(await readSetting(`${DETAILS_PREFIX}${userId}`));
}

async function saveDetails(userId: string, items: ApiDetail[]) {
  await writeSetting(`${DETAILS_PREFIX}${userId}`, { items });
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

function cleanUrl(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null || value === "") return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (trimmed.length > MAX_URL) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return trimmed;
  } catch {
    return null;
  }
}

export async function createDetail(userId: string, body: Record<string, unknown>) {
  const title = cleanText(body.title, MAX_TITLE);
  const content = cleanText(body.content, MAX_CONTENT);
  const url = cleanUrl(body.url);
  if (!title) return { error: `Title is required (1–${MAX_TITLE} characters).` };
  if (!content) return { error: `Content is required (1–${MAX_CONTENT} characters).` };
  if (url === null) return { error: "URL must be a valid http or https link." };

  const items = await listDetails(userId);
  if (items.length >= MAX_DETAILS) return { error: `You can store up to ${MAX_DETAILS} details.` };

  const now = new Date().toISOString();
  const detail: ApiDetail = {
    id: randomUUID(),
    title,
    content,
    url: url ?? "",
    created_at: now,
    updated_at: now,
  };
  items.push(detail);
  await saveDetails(userId, items);
  return { detail };
}

export async function updateDetail(userId: string, id: string, body: Record<string, unknown>) {
  const items = await listDetails(userId);
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return { error: "Detail not found.", status: 404 };

  const current = items[index];
  const next = { ...current, updated_at: new Date().toISOString() };

  if (body.title !== undefined) {
    const title = cleanText(body.title, MAX_TITLE);
    if (!title) return { error: `Title must be 1–${MAX_TITLE} characters.` };
    next.title = title;
  }
  if (body.content !== undefined) {
    const content = cleanText(body.content, MAX_CONTENT);
    if (!content) return { error: `Content must be 1–${MAX_CONTENT} characters.` };
    next.content = content;
  }
  if (body.url !== undefined) {
    const url = cleanUrl(body.url);
    if (url === null || url === undefined) return { error: "URL must be a valid http or https link." };
    next.url = url;
  }

  if (body.title === undefined && body.content === undefined && body.url === undefined) {
    return { error: "Send title, content, or url to update." };
  }

  items[index] = next;
  await saveDetails(userId, items);
  return { detail: next };
}

export async function deleteDetail(userId: string, id: string) {
  const items = await listDetails(userId);
  const next = items.filter((item) => item.id !== id);
  if (next.length === items.length) return { error: "Detail not found.", status: 404 };
  await saveDetails(userId, next);
  return { ok: true as const };
}

export async function payloadForUser(userId: string) {
  const profile = await loadProfileById(userId);
  if (!profile) return null;
  return {
    profile: toPublicProfile(profile),
    details: await listDetails(userId),
  };
}

export async function getSessionUser(request: Request) {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token && !token.startsWith("qrz_")) {
      const supabase = createSupabaseClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );
      const { data: { user }, error } = await supabase.auth.getUser(token);
      if (error || !user) return null;
      return user;
    }
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user ?? null;
}

export function keyPayload(record: UserApiRecord, origin: string) {
  return {
    api_key: record.api_key,
    created_at: record.created_at,
    last_used_at: record.last_used_at,
    base_url: `${origin}/api/v1`,
    rate_limit: {
      limit: API_RATE_LIMIT,
      window_seconds: API_RATE_WINDOW_MS / 1000,
    },
  };
}

export function limitHeaders(result: RateLimitResult) {
  return rateLimitHeaders(result);
}
