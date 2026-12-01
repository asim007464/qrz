"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useMap } from "react-leaflet";
import { ChevronDown, Navigation } from "lucide-react";

/** Translucent dark panel used by every DX Tools surface (matches the DX Circle box). */
export function GlassPanel({
  title,
  icon,
  open,
  onToggle,
  actions,
  children,
  className = "",
}: {
  title: ReactNode;
  icon?: ReactNode;
  open: boolean;
  onToggle: () => void;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`dx-glass-soft pointer-events-auto rounded-2xl text-white ${className}`}
    >
      <div className="flex items-center gap-2 px-3.5 py-2">
        {icon}
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="min-w-0 flex-1 truncate text-left text-sm font-semibold capitalize"
        >
          {title}
        </button>
        {actions}
        <button
          type="button"
          onClick={onToggle}
          aria-label={open ? "Collapse" : "Expand"}
          className="rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white"
        >
          <ChevronDown className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && <div className="px-3.5 pb-3">{children}</div>}
    </section>
  );
}

/** Current time, re-rendered every `ms` (aligned to wall-clock boundaries). */
export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      timer = setTimeout(tick, ms - (Date.now() % ms) + 5);
    };
    timer = setTimeout(tick, ms - (Date.now() % ms) + 5);
    return () => clearTimeout(timer);
  }, [ms]);
  return now;
}

/** Re-renders when the map stops moving/zooming. */
export function useMapTick() {
  const map = useMap();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const bump = () => setTick((t) => t + 1);
    map.on("moveend zoomend", bump);
    return () => {
      map.off("moveend zoomend", bump);
    };
  }, [map]);
  return { map, tick };
}

export function PointBeamButton({ onClick, label = "Point Beam Here" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[#0a58ea] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#174a92]"
    >
      <Navigation className="h-3.5 w-3.5" /> {label}
    </button>
  );
}

export const fmtUtc = (ms: number) => new Date(ms).toISOString().slice(11, 19) + " UTC";

export const field =
  "w-full rounded-md border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs text-white outline-none placeholder:text-slate-400 focus:border-[#4f8ff7] focus:ring-1 focus:ring-[#4f8ff7]";

export const selectField =
  "rounded-md border border-white/15 bg-slate-900 px-2 py-1.5 text-xs text-white outline-none focus:border-[#4f8ff7]";
