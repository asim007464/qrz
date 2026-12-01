"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowUpDown, Check, Copy, Crosshair, Link2, RotateCcw, SatelliteDish } from "lucide-react";
import {
  compassPoint,
  formatBearing,
  parseLocation,
  type BeamSolution,
  type GeoPoint,
} from "@/lib/dx/geodesy";
import { GlassPanel } from "./shared";
import { lookupDestination, suggestDestinations, type Destination, type KnownStation } from "@/lib/dx/beamLookup";

/** A beam endpoint; `approx`/`note` are set when it is a country reference point. */
export type BeamPoint = GeoPoint & Partial<Pick<Destination, "approx" | "note">>;

export type BeamState = {
  from: BeamPoint;
  to: BeamPoint | null;
  showPath: boolean;
  showLongPath: boolean;
  antenna: boolean;
  pick: "from" | "to" | null;
};

type Props = {
  beam: BeamState;
  solution: BeamSolution | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onChange: (patch: Partial<BeamState>) => void;
  onSwap: () => void;
  onReset: () => void;
  /** Stations from the operator's QSOs/spots, so typing their callsign gives the exact position. */
  known: Map<string, KnownStation>;
};

const fmtNum = (n: number) => Math.round(n).toLocaleString("en-US");

function LocationField({
  label,
  value,
  picking,
  known,
  onCommit,
  onPick,
}: {
  label: string;
  value: BeamPoint | null;
  picking: boolean;
  known: Map<string, KnownStation>;
  onCommit: (p: BeamPoint) => void;
  onPick: () => void;
}) {
  const [draft, setDraft] = useState(value?.label ?? "");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [active, setActive] = useState(0);

  // Sync from outside changes (map click, station select, swap). Not on blur,
  // so a rejected entry and its error stay visible for the user to fix.
  useEffect(() => {
    if (!editing) {
      setDraft(value?.label ?? "");
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const suggestions = useMemo(
    () => (editing && draft.trim() !== (value?.label ?? "") ? suggestDestinations(draft, known) : []),
    [editing, draft, known, value?.label]
  );
  useEffect(() => setActive(0), [suggestions.length]);

  function commit(text = draft) {
    setEditing(false);
    if (text.trim() === (value?.label ?? "")) return;
    if (!text.trim()) {
      setDraft(value?.label ?? "");
      return;
    }
    const r = lookupDestination(text, known);
    if (r.ok) {
      setError(null);
      setDraft(r.dest.label);
      onCommit(r.dest);
    } else {
      setError(r.error);
    }
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <span className="w-10 shrink-0 text-xs text-slate-300">{label}:</span>
        <div className="relative min-w-0 flex-1">
          <input
            value={draft}
            onFocus={(e) => {
              setEditing(true);
              e.target.select();
            }}
            onChange={(e) => {
              setDraft(e.target.value);
              setError(null);
            }}
            onBlur={() => commit()}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" && suggestions.length) {
                e.preventDefault();
                setActive((i) => (i + 1) % suggestions.length);
              } else if (e.key === "ArrowUp" && suggestions.length) {
                e.preventDefault();
                setActive((i) => (i - 1 + suggestions.length) % suggestions.length);
              } else if (e.key === "Enter") {
                e.preventDefault();
                const pick = suggestions[active];
                // A suggestion only wins if the typed text is a prefix of it (so "FN42" stays a grid).
                const useSuggestion = pick && pick.value.toUpperCase().startsWith(draft.trim().toUpperCase()) && pick.value.toUpperCase() !== draft.trim().toUpperCase();
                commit(useSuggestion ? pick.value : draft);
                (e.target as HTMLInputElement).blur();
              } else if (e.key === "Escape") {
                setDraft(value?.label ?? "");
                setError(null);
                setEditing(false);
                (e.target as HTMLInputElement).blur();
              }
            }}
            placeholder="Callsign, grid, country or city"
            aria-label={`${label} location`}
            aria-invalid={Boolean(error)}
            aria-autocomplete="list"
            className={`w-full rounded-md border bg-black/30 py-1.5 pl-2.5 pr-7 text-xs text-white outline-none placeholder:text-slate-500 focus:ring-1 ${
              error ? "border-red-400 focus:ring-red-400" : "border-white/15 focus:border-[#4f8ff7] focus:ring-[#4f8ff7]"
            }`}
          />
          <button
            type="button"
            onClick={onPick}
            title={picking ? "Click the map to set this point (Esc to cancel)" : "Pick on map"}
            aria-pressed={picking}
            className={`absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 ${
              picking ? "bg-[#0a58ea] text-white" : "text-slate-400 hover:bg-white/10 hover:text-white"
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
          </button>
          {suggestions.length > 0 && (
            <ul
              role="listbox"
              className="absolute left-0 right-0 top-full z-20 mt-1 max-h-56 overflow-y-auto rounded-md bg-slate-950/95 py-1 text-xs shadow-xl ring-1 ring-white/15"
            >
              {suggestions.map((sg, i) => (
                <li key={`${sg.value}-${i}`} role="option" aria-selected={i === active}>
                  <button
                    type="button"
                    // mousedown fires before the input's blur, so the choice isn't lost
                    onMouseDown={(e) => {
                      e.preventDefault();
                      commit(sg.value);
                    }}
                    onMouseEnter={() => setActive(i)}
                    className={`flex w-full flex-col px-2.5 py-1.5 text-left ${i === active ? "bg-[#0a58ea]/25" : ""}`}
                  >
                    <span className="font-semibold text-white">{sg.label}</span>
                    <span className="truncate text-[10px] text-slate-400">{sg.detail}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {error && <p className="ml-12 mt-1 text-[11px] leading-snug text-red-300">{error}</p>}
    </div>
  );
}

function MiniCompass({ sp, lp }: { sp: number | null; lp: number | null }) {
  const arrow = (deg: number, len: number) => {
    const r = ((deg - 90) * Math.PI) / 180;
    return { x: Math.cos(r) * len, y: Math.sin(r) * len };
  };
  const ticks = Array.from({ length: 36 }, (_, i) => i * 10);
  const s = sp != null ? arrow(sp, 40) : null;
  const l = lp != null ? arrow(lp, 34) : null;
  return (
    <svg viewBox="-60 -60 120 120" className="h-[100px] w-[100px] shrink-0" role="img" aria-label={sp != null ? `Short path ${Math.round(sp)} degrees` : "No heading"}>
      <defs>
        <marker id="bh-sp" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto">
          <path d="M0 0 L10 5 L0 10 z" fill="#4f8ff7" />
        </marker>
      </defs>
      <circle r="57" fill="#0b1626" stroke="#e2e8f0" strokeWidth="2" />
      {ticks.map((d) => {
        const major = d % 90 === 0;
        const a = arrow(d, 55);
        const b = arrow(d, major ? 47 : 51);
        return <line key={d} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={major ? "#fff" : "rgba(226,232,240,.5)"} strokeWidth={major ? 1.8 : 0.8} />;
      })}
      {(
        [
          ["N", 0],
          ["E", 90],
          ["S", 180],
          ["W", 270],
        ] as const
      ).map(([t, d]) => {
        const p = arrow(d, 38);
        return (
          <text key={t} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="700" fill="#fff">
            {t}
          </text>
        );
      })}
      {l && <line x1="0" y1="0" x2={l.x} y2={l.y} stroke="#f59e0b" strokeWidth="2" strokeDasharray="3 3" opacity="0.85" />}
      {s && <line x1={-s.x * 0.45} y1={-s.y * 0.45} x2={s.x} y2={s.y} stroke="#4f8ff7" strokeWidth="4" strokeLinecap="round" markerEnd="url(#bh-sp)" />}
      <circle r="4" fill="#fff" />
    </svg>
  );
}

export function beamDetailsText(beam: BeamState, sol: BeamSolution | null) {
  if (!beam.to) return "";
  const lines = [`Beam heading: ${beam.from.label} → ${beam.to.label}`];
  if (sol?.ok) {
    lines.push(
      `Distance: ${fmtNum(sol.km)} km (${fmtNum(sol.miles)} mi)`,
      `Short path: ${formatBearing(sol.shortPath)} (${compassPoint(sol.shortPath)})`,
      `Long path: ${formatBearing(sol.longPath)} (${compassPoint(sol.longPath)}) · ${fmtNum(sol.longPathKm)} km`,
      `From ${beam.from.lat.toFixed(4)}, ${beam.from.lon.toFixed(4)} (${beam.from.grid}) to ${beam.to.lat.toFixed(4)}, ${beam.to.lon.toFixed(4)} (${beam.to.grid})`,
      `Computed on WGS84 (${sol.method === "vincenty" ? "Vincenty" : "spherical"}) — DXPATH`
    );
    if (beam.to.approx && beam.to.note) lines.push(beam.to.note);
  } else if (sol) {
    lines.push(sol.message);
  }
  return lines.join("\n");
}

export function BeamHeadingPanel({ beam, solution, open, onOpenChange, onChange, onSwap, onReset, known }: Props) {
  const [copied, setCopied] = useState(false);
  const sol = solution;

  async function copy() {
    const text = beamDetailsText(beam, sol);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard blocked (http / permissions): fall back to a hidden textarea.
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const row = "flex items-baseline justify-between gap-2 text-xs";
  const btn = (active: boolean) =>
    `flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 py-1.5 text-[11px] font-semibold transition disabled:opacity-40 ${
      active ? "bg-[#0a58ea] text-white hover:bg-[#2f74f0]" : "bg-white/10 text-white hover:bg-white/15"
    }`;

  return (
    <GlassPanel
      title="Beam Heading"
      open={open}
      onToggle={() => onOpenChange(!open)}
      actions={
        <button type="button" onClick={onReset} title="Reset to your station" className="rounded p-0.5 text-slate-300 hover:bg-white/10 hover:text-white">
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      }
    >
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          <LocationField
            label="From"
            value={beam.from}
            picking={beam.pick === "from"}
            known={known}
            onPick={() => onChange({ pick: beam.pick === "from" ? null : "from" })}
            onCommit={(p) => onChange({ from: p })}
          />
          <LocationField
            label="To"
            value={beam.to}
            picking={beam.pick === "to"}
            known={known}
            onPick={() => onChange({ pick: beam.pick === "to" ? null : "to" })}
            onCommit={(p) => onChange({ to: p })}
          />
        </div>
        <button
          type="button"
          onClick={onSwap}
          disabled={!beam.to}
          title="Swap From and To"
          className="flex h-10 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 hover:bg-white/15 disabled:opacity-40"
        >
          <ArrowUpDown className="h-4 w-4" />
        </button>
      </div>

      {beam.pick && (
        <p className="mt-2 rounded-md bg-[#0a58ea]/15 px-2 py-1.5 text-[11px] text-[#c9eef8]">
          Click the map to set the <b>{beam.pick === "from" ? "start" : "destination"}</b>.
        </p>
      )}

      <div className="mt-2.5 space-y-1">
        {!beam.to ? (
          <p className="text-xs text-slate-300">
            Type a callsign, grid, country or city — or click a station / QSO.
          </p>
        ) : sol && !sol.ok ? (
          <p className="rounded-md bg-amber-500/15 px-2 py-1.5 text-[11px] leading-snug text-amber-100">{sol.message}</p>
        ) : sol ? (
          <>
            <div className={row}>
              <span className="text-slate-300">Distance:</span>
              <span className="font-semibold tabular-nums">
                {fmtNum(sol.km)} km <span className="font-normal text-slate-300">({fmtNum(sol.miles)} mi)</span>
              </span>
            </div>
            <div className={row}>
              <span className="text-slate-300">Short Path:</span>
              <span className="font-semibold tabular-nums">
                {formatBearing(sol.shortPath)} <span className="font-normal text-slate-300">({compassPoint(sol.shortPath)})</span>
              </span>
            </div>
            <div className={row}>
              <span className="text-slate-300">Long Path:</span>
              <span className="font-semibold tabular-nums">
                {formatBearing(sol.longPath)} <span className="font-normal text-slate-300">({compassPoint(sol.longPath)})</span>
              </span>
            </div>
            {beam.to.note && (
              <p
                className={`mt-1 text-[10.5px] leading-snug ${beam.to.approx ? "text-amber-200" : "text-slate-400"}`}
                title={beam.to.approx ? "Country reference point from AD1C cty.dat" : undefined}
              >
                {beam.to.note}
              </p>
            )}
          </>
        ) : null}
      </div>

      <div className="mt-2.5 flex items-center gap-2.5">
        <MiniCompass sp={sol?.ok ? sol.shortPath : null} lp={sol?.ok && beam.showLongPath ? sol.longPath : null} />
        <div className="min-w-0 flex-1 space-y-1.5">
          <button
            type="button"
            disabled={!sol?.ok}
            aria-pressed={beam.antenna}
            onClick={() => onChange({ antenna: !beam.antenna })}
            className={btn(beam.antenna)}
            title="Show the antenna beam on the map"
          >
            <SatelliteDish className="h-3.5 w-3.5" /> Point Antenna
          </button>
          <button
            type="button"
            disabled={!beam.to}
            aria-pressed={beam.showPath}
            onClick={() => onChange({ showPath: !beam.showPath })}
            className={btn(beam.showPath)}
          >
            <Link2 className="h-3.5 w-3.5" /> Show Path
          </button>
          <button type="button" disabled={!beam.to} onClick={() => void copy()} className={btn(false)}>
            {copied ? <Check className="h-3.5 w-3.5 text-green-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy Details"}
          </button>
        </div>
      </div>
      <label className="mt-2.5 flex items-center gap-2 text-[11px] text-slate-300">
        <input
          type="checkbox"
          checked={beam.showLongPath}
          onChange={(e) => onChange({ showLongPath: e.target.checked })}
          className="h-3.5 w-3.5 accent-amber-500"
        />
        Draw long path too <span className="inline-block h-0 w-5 border-t-2 border-dashed border-amber-400" />
      </label>
    </GlassPanel>
  );
}
