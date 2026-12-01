"use client";

import { Antenna, Navigation, RadioReceiver, RadioTower, Satellite, Share2 } from "lucide-react";
import type { ReactNode } from "react";
import { GlassPanel } from "./shared";

export type DxToolId = "ft8" | "hf" | "vhf" | "repeaters" | "sats" | "beam";
export type DxToolState = Record<DxToolId, boolean>;

const TOOLS: { id: DxToolId; label: string; icon: ReactNode; hint: string }[] = [
  { id: "ft8", label: "FT8 Live Map", icon: <Share2 className="h-4 w-4" />, hint: "Recent FT8 reception reports (PSKReporter)" },
  { id: "hf", label: "HF Beacons", icon: <RadioTower className="h-4 w-4" />, hint: "NCDXF/IARU beacon schedule" },
  { id: "vhf", label: "VHF/UHF Beacons", icon: <Antenna className="h-4 w-4" />, hint: "Coordinated beacon directory" },
  { id: "repeaters", label: "Repeaters", icon: <RadioReceiver className="h-4 w-4" />, hint: "Repeater directory from openrepeater.org" },
  { id: "sats", label: "Satellites", icon: <Satellite className="h-4 w-4" />, hint: "Live amateur radio + weather satellite tracking" },
  { id: "beam", label: "Beam Heading", icon: <Navigation className="h-4 w-4" />, hint: "Antenna direction and distance" },
];

export function DxToolsMenu({
  tools,
  onToggle,
  open,
  onOpenChange,
}: {
  tools: DxToolState;
  onToggle: (id: DxToolId) => void;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  return (
    <GlassPanel title="DX Tools" open={open} onToggle={() => onOpenChange(!open)}>
      <ul className="space-y-0.5">
        {TOOLS.map((t) => {
          const on = tools[t.id];
          return (
            <li key={t.id}>
              <button
                type="button"
                role="switch"
                aria-checked={on}
                onClick={() => onToggle(t.id)}
                title={t.hint}
                className="flex w-full items-center gap-2.5 rounded-lg py-0.5 text-left"
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ring-1 ring-white/15 ${
                    on ? "bg-[#0a58ea]/25 text-[#8fdcf0]" : "bg-white/5 text-slate-300"
                  }`}
                >
                  {t.icon}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px]">{t.label}</span>
                <span
                  className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition ${on ? "bg-[#0a58ea]" : "bg-slate-600"}`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition ${on ? "left-[18px]" : "left-0.5"}`}
                  />
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </GlassPanel>
  );
}
