import { createAdminClient } from "@/lib/supabase/admin";

const QSL_SELECT =
  "id, template_id, from_user_id, to_user_id, from_callsign, to_callsign, from_name, from_address, from_country, itu_zone, qso_date, qso_utc, mhz, mode, rst, qsl_via, status, background_image, created_at, qsl_templates(id, name)";

const CARD_FIELDS =
  "callsign, name, bio, avatar_url, location, country, phone, website, qrz, itu_zone, cq_zone, grid, active_band, active_frequency, active_mode, station_setup, antenna_setup, qsl_info, on_air, social_links, bio_image, station_setup_image, antenna_setup_image, qsl_info_image";

type QslRow = {
  id: string;
  template_id: string | null;
  from_user_id: string | null;
  to_user_id: string | null;
  from_callsign: string;
  to_callsign: string;
  from_name: string | null;
  from_address: string | null;
  from_country: string | null;
  itu_zone: string | null;
  qso_date: string | null;
  qso_utc: string | null;
  mhz: string | null;
  mode: string | null;
  rst: string | null;
  qsl_via: string | null;
  status: string;
  background_image: string | null;
  created_at: string | null;
  qsl_templates?: { id: string; name: string } | { id: string; name: string }[] | null;
};

export type WalletCard = {
  id: string;
  template_id: string | null;
  template_name: string;
  from_callsign: string;
  to_callsign: string;
  from_name: string;
  from_address: string;
  from_country: string;
  itu_zone: string;
  date: string;
  utc: string;
  mhz: string;
  mode: string;
  rst: string;
  qsl_via: string;
  status: string;
  background_image: string;
  created_at: string;
  direction: "sent" | "received";
};

function text(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
}

function templateName(row: QslRow): string {
  const template = row.qsl_templates;
  if (!template) return "";
  if (Array.isArray(template)) return template[0]?.name ?? "";
  return template.name ?? "";
}

export function toWalletCard(row: QslRow, userId: string): WalletCard {
  return {
    id: row.id,
    template_id: row.template_id,
    template_name: templateName(row),
    from_callsign: row.from_callsign ?? "",
    to_callsign: row.to_callsign ?? "",
    from_name: row.from_name ?? "",
    from_address: row.from_address ?? "",
    from_country: row.from_country ?? "",
    itu_zone: row.itu_zone ?? "",
    date: row.qso_date ?? "",
    utc: row.qso_utc ?? "",
    mhz: row.mhz ?? "",
    mode: row.mode ?? "",
    rst: row.rst ?? "",
    qsl_via: row.qsl_via ?? "",
    status: row.status,
    background_image: row.background_image ?? "",
    created_at: row.created_at ?? "",
    direction: row.from_user_id === userId ? "sent" : "received",
  };
}

export async function listWallet(userId: string, direction: string) {
  const admin = createAdminClient();
  let query = admin.from("qsl_cards").select(QSL_SELECT).order("created_at", { ascending: false });
  if (direction === "sent") query = query.eq("from_user_id", userId);
  else if (direction === "received") query = query.eq("to_user_id", userId);
  else query = query.or(`from_user_id.eq.${userId},to_user_id.eq.${userId}`);

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return ((data ?? []) as QslRow[]).map((row) => toWalletCard(row, userId));
}

export async function listQslTemplates() {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("qsl_templates")
    .select("id, name, background_color, accent_color, border_color")
    .eq("is_active", true)
    .order("name");
  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function submitQsl(userId: string, body: Record<string, unknown>) {
  const toCallsign = text(body.to_callsign ?? body.toCallsign, 20).toUpperCase();
  if (!/^[A-Z0-9/]{1,20}$/.test(toCallsign)) {
    return { error: "Recipient callsign is required. Use letters, numbers, or /." };
  }

  const date = text(body.qso_date ?? body.qsoDate ?? body.date, 10);
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { error: "Date must be YYYY-MM-DD." };
  }

  const templateId = text(body.template_id ?? body.templateId, 40);
  const admin = createAdminClient();

  if (templateId) {
    const { data: template } = await admin
      .from("qsl_templates")
      .select("id")
      .eq("id", templateId)
      .eq("is_active", true)
      .maybeSingle();
    if (!template) return { error: "QSL template was not found." };
  }

  const { data: sender } = await admin
    .from("profiles")
    .select("id, name, callsign, location, country, itu_zone, cards_sent")
    .eq("id", userId)
    .single();
  if (!sender) return { error: "Sender profile not found.", status: 404 };
  if (sender.callsign && sender.callsign.toUpperCase() === toCallsign) {
    return { error: "You cannot send a QSL card to your own callsign." };
  }

  const { data: matches } = await admin
    .from("profiles")
    .select("id, callsign, cards_received")
    .ilike("callsign", toCallsign.replace(/[%_]/g, ""))
    .limit(5);
  const recipient = (matches ?? []).find((row) => String(row.callsign ?? "").toUpperCase() === toCallsign) ?? null;

  const { data, error } = await admin
    .from("qsl_cards")
    .insert({
      template_id: templateId || null,
      from_user_id: userId,
      to_user_id: recipient?.id ?? null,
      from_callsign: sender.callsign || sender.name || "",
      to_callsign: toCallsign,
      from_name: text(body.from_name ?? body.fromName, 80) || sender.name || "",
      from_address: text(body.from_address ?? body.fromAddress, 160) || sender.location || "",
      from_country: text(body.from_country ?? body.fromCountry, 80) || sender.country || "",
      itu_zone: text(body.itu_zone ?? body.ituZone, 20) || sender.itu_zone || "",
      qso_date: date || null,
      qso_utc: text(body.qso_utc ?? body.qsoUtc ?? body.utc, 20),
      mhz: text(body.mhz, 20),
      mode: text(body.mode, 20),
      rst: text(body.rst, 20),
      qsl_via: text(body.qsl_via ?? body.qslVia, 40),
      status: "pending",
      background_image: text(body.background_image ?? body.backgroundImage, 500) || null,
    })
    .select(QSL_SELECT)
    .single();

  if (error) return { error: error.message };
  const card = data as QslRow;

  await admin.from("profiles").update({ cards_sent: (sender.cards_sent ?? 0) + 1 }).eq("id", userId);
  if (recipient?.id) {
    await admin
      .from("profiles")
      .update({ cards_received: (recipient.cards_received ?? 0) + 1 })
      .eq("id", recipient.id);
  }

  return { card: toWalletCard(card, userId) };
}

export async function getWalletCard(userId: string, id: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.from("qsl_cards").select(QSL_SELECT).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return { error: "QSL card not found.", status: 404 };
  const row = data as QslRow;
  if (row.from_user_id !== userId && row.to_user_id !== userId) {
    return { error: "QSL card not found.", status: 404 };
  }
  return { card: toWalletCard(row, userId) };
}

export async function respondToQsl(userId: string, id: string, status: unknown) {
  if (status !== "accepted" && status !== "rejected") {
    return { error: "Status must be accepted or rejected." };
  }
  const admin = createAdminClient();
  const { data } = await admin.from("qsl_cards").select(QSL_SELECT).eq("id", id).maybeSingle();
  if (!data) return { error: "QSL card not found.", status: 404 };
  const row = data as QslRow;
  if (row.to_user_id !== userId) {
    return { error: "Only the recipient can accept or reject this card.", status: 403 };
  }
  if (row.status !== "pending") {
    return { error: "This card has already been reviewed." };
  }

  const { data: updated, error } = await admin
    .from("qsl_cards")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select(QSL_SELECT)
    .single();
  if (error) return { error: error.message };
  return { card: toWalletCard(updated as QslRow, userId) };
}

const EDITABLE_CARD: Record<string, { column: string; max: number }> = {
  name: { column: "name", max: 80 },
  bio: { column: "bio", max: 4000 },
  station_setup: { column: "station_setup", max: 4000 },
  stationSetup: { column: "station_setup", max: 4000 },
  antenna_setup: { column: "antenna_setup", max: 4000 },
  antennaSetup: { column: "antenna_setup", max: 4000 },
  qsl_info: { column: "qsl_info", max: 4000 },
  qslInfo: { column: "qsl_info", max: 4000 },
  phone: { column: "phone", max: 40 },
  location: { column: "location", max: 120 },
  country: { column: "country", max: 80 },
  website: { column: "website", max: 200 },
  grid: { column: "grid", max: 10 },
  itu_zone: { column: "itu_zone", max: 20 },
  ituZone: { column: "itu_zone", max: 20 },
  active_band: { column: "active_band", max: 20 },
  activeBand: { column: "active_band", max: 20 },
  active_frequency: { column: "active_frequency", max: 30 },
  activeFrequency: { column: "active_frequency", max: 30 },
  active_mode: { column: "active_mode", max: 20 },
  activeMode: { column: "active_mode", max: 20 },
};

export async function getDigitalCard(userId: string) {
  const admin = createAdminClient();
  const { data, error } = await admin.from("profiles").select(CARD_FIELDS).eq("id", userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return data;
}

export async function updateDigitalCard(userId: string, body: Record<string, unknown>) {
  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

  for (const [key, spec] of Object.entries(EDITABLE_CARD)) {
    if (body[key] !== undefined) {
      if (typeof body[key] !== "string") return { error: `${key} must be text.` };
      updates[spec.column] = text(body[key], spec.max);
    }
  }

  if (body.on_air !== undefined || body.onAir !== undefined) {
    const value = body.on_air ?? body.onAir;
    if (typeof value !== "boolean") return { error: "on_air must be true or false." };
    updates.on_air = value;
  }

  if (body.social_links !== undefined || body.socialLinks !== undefined) {
    const links = body.social_links ?? body.socialLinks;
    if (!links || typeof links !== "object" || Array.isArray(links)) {
      return { error: "social_links must be an object." };
    }
    const allowed = ["website", "facebook", "youtube", "linkedin", "twitter", "instagram"];
    const cleaned: Record<string, string> = {};
    for (const name of allowed) {
      const value = (links as Record<string, unknown>)[name];
      if (value !== undefined) cleaned[name] = text(value, 200);
    }
    updates.social_links = cleaned;
  }

  if (Object.keys(updates).length === 1) {
    return { error: "Send at least one digital card field to update." };
  }

  const admin = createAdminClient();
  const { data, error } = await admin.from("profiles").update(updates).eq("id", userId).select(CARD_FIELDS).single();
  if (error) return { error: error.message };
  return { card: data };
}
