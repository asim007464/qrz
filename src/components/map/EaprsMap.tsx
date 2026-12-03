"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** eAPRS.org — live APRS map, embedded. */
export const EAPRS_URL = (process.env.NEXT_PUBLIC_EAPRS_URL || "https://www.eaprs.org").replace(/\/+$/, "");

export function EaprsMap({ className }: { className?: string }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-slate-ui/60 bg-navy", className)}>
      {!loaded && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-sm text-muted-text">
          <Loader2 className="h-6 w-6 animate-spin text-cyan" />
          Loading the live APRS map…
        </div>
      )}
      <iframe
        src={EAPRS_URL}
        title="eAPRS live APRS map"
        onLoad={() => setLoaded(true)}
        allow="geolocation; fullscreen"
        referrerPolicy="strict-origin-when-cross-origin"
        className={cn("h-full w-full border-0 transition-opacity", loaded ? "opacity-100" : "opacity-0")}
      />
    </div>
  );
}
