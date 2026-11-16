import { avatarForCallsign } from "@/lib/profileDefaults";

/**
 * Images are stored in the database as base64 data URLs. Embedding them in
 * JSON makes list responses megabytes large, so APIs hand out short,
 * cacheable URLs to /api/img instead. The version segment changes whenever
 * the image changes, which lets the browser cache each URL forever.
 */
function imageVersion(data: string): string {
  let h = 2166136261;
  const step = Math.max(1, Math.floor(data.length / 4096));
  for (let i = 0; i < data.length; i += step) {
    h ^= data.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${(h >>> 0).toString(36)}${data.length.toString(36)}`;
}

export function publicAvatarUrl(id: string, callsign: string, avatarUrl?: string | null): string {
  if (avatarUrl && avatarUrl.startsWith("data:") && id) {
    return `/api/img/avatar/${id}/${imageVersion(avatarUrl)}`;
  }
  return avatarForCallsign(callsign, avatarUrl);
}

export function publicPostImageUrl(postId: string, imageUrl?: string | null): string | null {
  if (!imageUrl) return null;
  if (imageUrl.startsWith("data:")) return `/api/img/post/${postId}/${imageVersion(imageUrl)}`;
  return imageUrl;
}
