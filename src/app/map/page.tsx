"use client";

import { useEffect, useMemo, useState } from "react";
import { Skeleton, OperatorRowSkeleton } from "@/components/ui/Skeleton";
import dynamic from "next/dynamic";
import { ExternalLink, Globe2, Grid3x3, Moon, Navigation, Radio, Search, Map as MapIcon } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Avatar } from "@/components/home/HomeSections";
import type { MapOperator } from "@/app/api/operators/route";
import type { MapStyle } from "@/components/home/OperatorsMap";
import { cn } from "@/lib/utils";
import { EaprsMap, EAPRS_URL } from "@/components/map/EaprsMap";

const OperatorsMap = dynamic(
  () => import("@/components/home/OperatorsMap").then((m) => m.OperatorsMap),
  {
    ssr: false,
    loading: () => <Skeleton className="h-[560px] sm:h-[640px] lg:h-[720px] rounded-2xl" />,
  }
);

type Filter = "all" | "live";
type View = "qrz" | "aprs";

export default function LiveMapPage() {
  const [operators, setOperators] = useState<MapOperator[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [mapStyle, setMapStyle] = useState<MapStyle>("satellite");
  const [showGrid, setShowGrid] = useState(false);
  const [focus, setFocus] = useState<{ lat: number; lng: number } | null>(null);
  const [view, setView] = useState<View>("qrz");

  // ?view=aprs opens straight on the APRS map; keep the URL in step when switching.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("view") === "aprs") setView("aprs");
  }, []);
  const switchView = (v: View) => {
    setView(v);
    const url = new URL(window.location.href);
    if (v === "aprs") url.searchParams.set("view", "aprs");
    else url.searchParams.delete("view");
    window.history.replaceState(null, "", url.toString());
  };

  useEffect(() => {
    let cancelled = false;
    fetch("/api/operators?limit=200")
      .then((r) => (r.ok ? r.json() : []))
      .then((d: MapOperator[]) => !cancelled && setOperators(Array.isArray(d) ? d : []))
      .catch(() => undefined)
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return operators.filter((o) => {
      if (filter === "live" && !o.onAir) return false;
      if (!q) return true;
      return [o.callsign, o.name, o.location, o.country].some((v) => v?.toLowerCase().includes(q));
    });
  }, [operators, query, filter]);

  const onAir = operators.filter((o) => o.onAir).length;
  const countries = new Set(operators.map((o) => o.country).filter(Boolean)).size;

  return (
    <AppShell wide>
      <div className="pt-8 sm:pt-10">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <span className="qrz-chip">
              <span className="qrz-live-dot" />
              Live
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-light-text mt-3">
              {view === "aprs" ? "APRS map" : "Live map"}
            </h1>
            <p className="text-sm text-muted-text mt-1">
              {view === "aprs"
                ? "Live APRS stations, positions, weather and messages worldwide, from eAPRS.org."
                : "Every operator reporting a location — with DX Circle, FT8, beacons, repeaters, satellites, beam heading and radar."}
            </p>
          </div>

          {/* Map switch: QRZ.info operators ⇄ eAPRS */}
          <div className="flex w-full gap-1 rounded-full border border-slate-ui/70 bg-midnight/70 p-1 sm:w-auto" role="tablist" aria-label="Choose map">
            {(
              [
                ["qrz", "QRZ map", Globe2],
                ["aprs", "APRS map", Navigation],
              ] as const
            ).map(([v, label, Icon]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => switchView(v)}
                className={cn(
                  "inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-colors sm:flex-none",
                  view === v ? "bg-primary text-white shadow-lg shadow-primary/30" : "text-muted-text hover:text-white"
                )}
              >
                <Icon className="h-4 w-4" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {view === "aprs" ? (
          <>
            <EaprsMap className="h-[560px] sm:h-[640px] lg:h-[720px] shadow-2xl shadow-black/40" />
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted-text mt-4">
              <Navigation className="w-3.5 h-3.5" />
              Map and data by eAPRS.org. Click a station for its details.
              <a href={EAPRS_URL} target="_blank" rel="noopener noreferrer" className="ml-auto inline-flex items-center gap-1 text-cyan hover:underline">
                Open eAPRS.org <ExternalLink className="w-3 h-3" />
              </a>
            </p>
          </>
        ) : (
        <>
        <dl className="flex gap-8 mb-6">
            {[
              { k: "Operators", v: operators.length },
              { k: "Countries", v: countries },
              { k: "On air", v: onAir },
            ].map((s) => (
              <div key={s.k}>
                <dd className="font-display text-2xl font-semibold text-light-text">{loading ? "—" : s.v}</dd>
                <dt className="text-xs text-muted-text">{s.k}</dt>
              </div>
            ))}
          </dl>

        <div className="grid lg:grid-cols-[320px_1fr] gap-4">
          <aside className="qrz-card p-4 flex flex-col lg:h-[720px] order-2 lg:order-1">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Find callsign, city, country…"
                className="w-full h-10 rounded-full bg-midnight/70 border border-slate-ui/70 pl-10 pr-4 text-sm text-light-text placeholder:text-gray-400 focus:outline-none focus:border-primary"
              />
            </div>
            <div className="flex gap-1 p-1 mt-3 rounded-full bg-midnight/60 border border-slate-ui/60">
              {(["all", "live"] as Filter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={cn(
                    "flex-1 h-8 rounded-full text-xs font-medium transition-colors",
                    filter === f ? "bg-primary text-white" : "text-muted-text hover:text-white"
                  )}
                >
                  {f === "all" ? `All (${operators.length})` : `On air (${onAir})`}
                </button>
              ))}
            </div>
            <div className="mt-3 -mx-1 flex-1 overflow-y-auto max-h-[360px] lg:max-h-none">
              {visible.map((op) => (
                <button
                  key={op.id}
                  type="button"
                  onClick={() => setFocus({ lat: op.latitude, lng: op.longitude })}
                  className="w-full flex items-center gap-3 px-2 py-2.5 rounded-xl text-left hover:bg-white/[0.04]"
                >
                  <Avatar src={op.avatar} callsign={op.callsign} size={34} />
                  <div className="flex-1 min-w-0">
                    <p className="font-display text-sm font-semibold text-light-text truncate">{op.callsign}</p>
                    <p className="text-xs text-muted-text truncate">{op.location || op.country}</p>
                  </div>
                  {op.onAir && <span className="qrz-live-dot" />}
                </button>
              ))}
              {loading && Array.from({ length: 7 }).map((_, i) => <OperatorRowSkeleton key={i} />)}
              {!loading && visible.length === 0 && (
                <p className="text-sm text-muted-text text-center py-10">No operators match.</p>
              )}
            </div>
          </aside>

          <div className="relative order-1 lg:order-2">
            <OperatorsMap
              operators={visible}
              mapStyle={mapStyle}
              showGrid={showGrid}
              focus={focus}
              scrollWheelZoom
              dxTools
              className="h-[560px] sm:h-[640px] lg:h-[720px]"
            />
            <div className="absolute top-3 left-3 z-[500] flex gap-1 p-1 rounded-full bg-midnight/85 border border-slate-ui/70 backdrop-blur">
              <button
                type="button"
                onClick={() => setMapStyle("satellite")}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5",
                  mapStyle === "satellite" ? "bg-primary text-white" : "text-muted-text hover:text-white"
                )}
              >
                <Globe2 className="w-3.5 h-3.5" /> Satellite
              </button>
              <button
                type="button"
                onClick={() => setMapStyle("night")}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5",
                  mapStyle === "night" ? "bg-primary text-white" : "text-muted-text hover:text-white"
                )}
              >
                <Moon className="w-3.5 h-3.5" /> Night
              </button>
              <button
                type="button"
                onClick={() => setMapStyle("dark")}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5",
                  mapStyle === "dark" ? "bg-primary text-white" : "text-muted-text hover:text-white"
                )}
              >
                <MapIcon className="w-3.5 h-3.5" /> Streets
              </button>
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={cn(
                  "h-8 px-3 rounded-full text-xs font-medium inline-flex items-center gap-1.5",
                  showGrid ? "bg-cyan/20 text-cyan" : "text-muted-text hover:text-white"
                )}
                aria-pressed={showGrid}
              >
                <Grid3x3 className="w-3.5 h-3.5" /> Grid
              </button>
            </div>
          </div>
        </div>

        <p className="flex items-center gap-2 text-xs text-muted-text mt-4">
          <Radio className="w-3.5 h-3.5" />
          Set your location in your profile to appear on the map. Turn on “Go Live” to glow cyan.
        </p>
        </>
        )}
      </div>
    </AppShell>
  );
}
