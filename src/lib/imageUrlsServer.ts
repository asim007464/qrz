import type { SupabaseClient } from "@supabase/supabase-js";
import { avatarForCallsign } from "@/lib/profileDefaults";

/**
 * Build image URLs for many rows WITHOUT downloading the base64 image data
 * from the database. Two tiny queries find which rows hold a stored
 * (data:) image and which hold a normal link; the row's timestamp becomes
 * the cache version so a changed picture gets a new URL.
 */
async function resolve(
  admin: SupabaseClient,
  table: "profiles" | "feed_posts",
  column: "avatar_url" | "image_url",
  versionColumn: "updated_at" | "created_at",
  ids: string[]
) {
  const stored = new Map<string, string>(); // id -> version
  const linked = new Map<string, string>(); // id -> external url
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return { stored, linked };

  const [a, b] = await Promise.all([
    admin.from(table).select(`id, ${versionColumn}`).in("id", unique).like(column, "data:%"),
    admin
      .from(table)
      .select(`id, ${column}`)
      .in("id", unique)
      .not(column, "is", null)
      .not(column, "like", "data:%"),
  ]);

  for (const row of (a.data ?? []) as unknown as Record<string, string | null>[]) {
    const v = row[versionColumn] ? new Date(row[versionColumn] as string).getTime().toString(36) : "0";
    stored.set(row.id as string, v);
  }
  for (const row of (b.data ?? []) as unknown as Record<string, string | null>[]) {
    if (row[column]) linked.set(row.id as string, row[column] as string);
  }
  return { stored, linked };
}

export async function avatarUrlsFor(admin: SupabaseClient, people: { id: string; callsign: string }[]) {
  const { stored, linked } = await resolve(admin, "profiles", "avatar_url", "updated_at", people.map((p) => p.id));
  return (id: string, callsign: string) => {
    const v = stored.get(id);
    if (v) return `/api/img/avatar/${id}/${v}`;
    return avatarForCallsign(callsign, linked.get(id) ?? null);
  };
}

export async function postImageUrlsFor(admin: SupabaseClient, postIds: string[]) {
  const { stored, linked } = await resolve(admin, "feed_posts", "image_url", "created_at", postIds);
  return (id: string): string | null => {
    const v = stored.get(id);
    if (v) return `/api/img/post/${id}/${v}`;
    return linked.get(id) ?? null;
  };
}
