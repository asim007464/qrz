import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getOrCreateUserApiKey, getSessionUser, keyPayload, resetUserApiKey } from "@/lib/developerApi";
import { getSiteUrl } from "@/lib/siteUrl";

async function requireOwner(request: Request) {
  const user = await getSessionUser(request);
  if (!user) return { error: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };

  const admin = createAdminClient();
  const { data, error } = await admin.from("profiles").select("is_blocked").eq("id", user.id).maybeSingle();
  if (error) return { error: NextResponse.json({ error: error.message }, { status: 500 }) };
  if (!data) return { error: NextResponse.json({ error: "Profile not found." }, { status: 404 }) };
  if (data.is_blocked) return { error: NextResponse.json({ error: "Account blocked." }, { status: 403 }) };
  return { user };
}

export async function GET(request: Request) {
  const owner = await requireOwner(request);
  if ("error" in owner && owner.error) return owner.error;

  try {
    const record = await getOrCreateUserApiKey(owner.user.id);
    return NextResponse.json(keyPayload(record, getSiteUrl()));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load API key.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const owner = await requireOwner(request);
  if ("error" in owner && owner.error) return owner.error;

  let body: { action?: string } = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Send JSON with action set to reset." }, { status: 400 });
  }
  if (body.action !== "reset") {
    return NextResponse.json({ error: "Send { \"action\": \"reset\" } to issue a new API key." }, { status: 400 });
  }

  try {
    const record = await resetUserApiKey(owner.user.id);
    return NextResponse.json(keyPayload(record, getSiteUrl()));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not reset API key.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
