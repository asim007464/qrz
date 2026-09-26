import { NextResponse } from "next/server";

const globalBuckets = globalThis as unknown as {
  __qrzRateBuckets?: Map<string, { count: number; resetAt: number }>;
};
const buckets = globalBuckets.__qrzRateBuckets ?? new Map<string, { count: number; resetAt: number }>();
globalBuckets.__qrzRateBuckets = buckets;

export type RateLimitResult = {
  ok: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
};

export function consumeRateLimit(bucketKey: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  const entry = buckets.get(bucketKey);
  if (!entry || now > entry.resetAt) {
    const resetAt = now + windowMs;
    buckets.set(bucketKey, { count: 1, resetAt });
    return { ok: true, limit, remaining: Math.max(0, limit - 1), resetAt };
  }
  if (entry.count >= limit) {
    return { ok: false, limit, remaining: 0, resetAt: entry.resetAt };
  }
  entry.count += 1;
  return { ok: true, limit, remaining: Math.max(0, limit - entry.count), resetAt: entry.resetAt };
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(Math.ceil(result.resetAt / 1000)),
  };
  if (!result.ok) {
    headers["Retry-After"] = String(Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000)));
  }
  return headers;
}

export function enforceRateLimit(
  request: Request,
  scope: string,
  limit: number,
  windowMs: number,
  extraKey = ""
): NextResponse | null {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const result = consumeRateLimit(`${scope}:${ip}:${extraKey}`, limit, windowMs);
  if (!result.ok) {
    return NextResponse.json({ error: "Too many requests. Please try again later." }, { status: 429 });
  }
  return null;
}
