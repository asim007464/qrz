import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Serves a stored base64 image as a real, long-cached image file. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ kind: string; id: string; v: string }> }
) {
  const { kind, id } = await params;
  if (!UUID_RE.test(id) || (kind !== "avatar" && kind !== "post")) {
    return new NextResponse("Not found", { status: 404 });
  }

  const admin = createAdminClient();
  const { data } =
    kind === "avatar"
      ? await admin.from("profiles").select("avatar_url").eq("id", id).maybeSingle()
      : await admin.from("feed_posts").select("image_url").eq("id", id).maybeSingle();

  const src = (data as { avatar_url?: string | null; image_url?: string | null } | null)?.[
    kind === "avatar" ? "avatar_url" : "image_url"
  ];
  if (!src) return new NextResponse("Not found", { status: 404 });

  if (!src.startsWith("data:")) {
    return NextResponse.redirect(src, 302);
  }

  const match = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(src);
  if (!match) return new NextResponse("Not found", { status: 404 });
  const contentType = match[1] || "image/jpeg";
  // Raster formats only: never serve SVG (it can carry scripts) from our origin.
  if (!/^image\/(jpeg|jpg|png|webp|gif|avif)$/i.test(contentType)) {
    return new NextResponse("Not found", { status: 404 });
  }
  const body = match[2] ? Buffer.from(match[3], "base64") : Buffer.from(decodeURIComponent(match[3]));

  return new NextResponse(body, {
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(body.length),
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
