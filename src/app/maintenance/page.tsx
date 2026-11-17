import Link from "next/link";
import { Radio } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_LOCKDOWN, type LockdownSettings } from "@/lib/siteSettings";

export const dynamic = "force-dynamic";
export const metadata = { title: "Maintenance · QRZ" };

async function getMessage() {
  try {
    const { data } = await createAdminClient()
      .from("site_settings")
      .select("value")
      .eq("key", "lockdown")
      .maybeSingle();
    return (data?.value as LockdownSettings | undefined)?.message || DEFAULT_LOCKDOWN.message;
  } catch {
    return DEFAULT_LOCKDOWN.message;
  }
}

export default async function MaintenancePage() {
  const message = await getMessage();
  return (
    <main className="app-bg min-h-screen flex items-center justify-center px-4 py-16">
      <div className="qrz-card w-full max-w-md p-8 text-center">
        <span className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary/15 text-cyan ring-1 ring-primary/40">
          <Radio className="h-7 w-7" />
        </span>
        <h1 className="font-display text-2xl font-semibold text-light-text">We&apos;ll be right back</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-text">{message}</p>
        <p className="mt-6 text-xs text-muted-text">73 de QRZ</p>
        <Link href="/admin" className="qrz-link mt-6 inline-block text-xs">
          Admin sign in
        </Link>
      </div>
    </main>
  );
}
