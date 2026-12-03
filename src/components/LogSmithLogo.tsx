/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/utils";

/** Installers are served by this website from public/downloads. */
/** Log Smith is hosted on eQSL (its home site). */
const LOGSMITH_HOST = "https://www.eqsl.info/downloads";

export const DOWNLOADS_BASE = (
  process.env.NEXT_PUBLIC_DOWNLOADS_BASE || "/downloads"
).replace(/\/+$/, "");

/** Direct download of the Log Smith installer. */
export const LOGSMITH_URL = `${LOGSMITH_HOST}/LogSmith-Setup.exe`;
/** Direct download of this website's desktop app. */
export const SITE_APP_URL = `${DOWNLOADS_BASE}/QRZinfo-Setup.exe`;

/** The LOG SMITH logo on a white chip (the blue logo needs a light background). */
export function LogSmithLogo({ height = 18, className }: { height?: number; className?: string }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center rounded-md bg-white", className)}
      style={{ padding: `${Math.max(2, Math.round(height * 0.22))}px ${Math.max(4, Math.round(height * 0.4))}px` }}
    >
      <img src="/logsmith-logo.png" alt="LOG SMITH" style={{ height, width: "auto" }} className="block" />
    </span>
  );
}
