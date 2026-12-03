"use client";

import { useEffect, useRef, useState } from "react";
import { ExternalLink, Loader2, Maximize2, Minimize2, Navigation } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { cn } from "@/lib/utils";

/** Live APRS map, embedded from eAPRS.org. */
const EAPRS_URL = (process.env.NEXT_PUBLIC_EAPRS_URL || "https://www.eaprs.org").replace(/\/+$/, "");

export default function AprsPage() {
  const [loaded, setLoaded] = useState(false);
  const [full, setFull] = useState(false);
  const frameWrap = useRef<HTMLDivElement>(null);

  // Keep our state in step with the browser's own fullscreen (Esc key etc.).
  useEffect(() => {
    const onChange = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);

  const toggleFull = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await frameWrap.current?.requestFullscreen();
    } catch {
      /* fullscreen not allowed — ignore */
    }
  };

  return (
    <AppShell wide>
      <div className="py-6 md:py-8">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-light-text md:text-3xl">
              <Navigation className="h-6 w-6 text-cyan" />
              APRS
            </h1>
            <p className="mt-1 text-sm text-muted-text">
              Live APRS stations, positions, weather and messages worldwide, from eAPRS.org.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" onClick={() => void toggleFull()} className="qrz-btn qrz-btn--ghost qrz-btn--sm">
              {full ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              {full ? "Exit full screen" : "Full screen"}
            </button>
            <a href={EAPRS_URL} target="_blank" rel="noopener noreferrer" className="qrz-btn qrz-btn--primary qrz-btn--sm">
              Open eAPRS.org <ExternalLink className="h-4 w-4" />
            </a>
          </div>
        </div>

        <div
          ref={frameWrap}
          className={cn(
            "relative overflow-hidden rounded-2xl border border-slate-ui/60 bg-navy shadow-2xl shadow-black/40",
            full ? "h-screen rounded-none border-0" : "h-[calc(100dvh-230px)] min-h-[480px]"
          )}
        >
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

        <p className="mt-3 text-center text-xs text-muted-text">
          Map and data by{" "}
          <a href={EAPRS_URL} target="_blank" rel="noopener noreferrer" className="text-cyan hover:underline">
            eAPRS.org
          </a>
          . Click a station on the map for its details.
        </p>
      </div>
    </AppShell>
  );
}
