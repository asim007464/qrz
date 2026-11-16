"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  Earth,
  Globe,
  Grid3x3,
  Mail,
  MapPin,
  Radio,
  Signal,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getSiteUrl } from "@/lib/siteUrl";

export type CardOperator = {
  id: string;
  callsign: string;
  name?: string;
  avatar?: string | null;
  location?: string;
  onAir?: boolean;
  band?: string | null;
  frequency?: string | null;
  mode?: string | null;
  cqZone?: string | null;
  ituZone?: string | null;
  grid?: string | null;
  socialLinks?: Record<string, string> | null;
  email?: string | null;
  cardsReceived?: number;
  profileViews?: number;
};

function initials(callsign: string) {
  return (callsign || "QRZ").replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase();
}

function formatZone(prefix: string, v?: string | null) {
  if (!v) return "—";
  return /zone/i.test(v) ? v : `${prefix} ${v}`;
}

/* Small brand glyphs (lucide no longer ships brand icons) */
const BrandIcons: Record<string, React.ReactNode> = {
  facebook: (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden>
      <path d="M14 8h3V4h-3c-2.8 0-4.5 1.7-4.5 4.6V11H7v4h2.5v7h4v-7h3l.5-4h-3.5V8.8c0-.5.3-.8.5-.8z" />
    </svg>
  ),
  instagram: (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  ),
  youtube: (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="2.5" y="5" width="19" height="14" rx="4" />
      <path d="M10 9.5v5l4.5-2.5z" fill="currentColor" stroke="none" />
    </svg>
  ),
  twitter: (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden>
      <path d="M17.5 3h3.1l-6.8 7.8L21.8 21h-6.3l-4.9-6.4L5 21H1.9l7.3-8.3L1.5 3h6.4l4.4 5.9L17.5 3zm-1.1 16.2h1.7L6.6 4.7H4.8l11.6 14.5z" />
    </svg>
  ),
  linkedin: (
    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden>
      <path d="M4.5 3.5a2 2 0 110 4 2 2 0 010-4zM3 9h3v12H3zM9 9h2.9v1.7c.4-.8 1.5-1.9 3.4-1.9 3.2 0 3.7 2.1 3.7 4.8V21h-3v-6.6c0-1.6 0-3.1-1.9-3.1s-2.1 1.4-2.1 3V21H9z" />
    </svg>
  ),
};

function socialHref(key: string, value: string) {
  if (/^https?:\/\//i.test(value)) return value;
  const map: Record<string, string> = {
    facebook: "https://facebook.com/",
    instagram: "https://instagram.com/",
    youtube: "https://youtube.com/@",
    twitter: "https://x.com/",
    linkedin: "https://linkedin.com/in/",
  };
  return map[key] ? `${map[key]}${value.replace(/^@/, "")}` : `https://${value}`;
}

function QrBlock({ callsign }: { callsign: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let cancelled = false;
    const href = `${getSiteUrl()}/profile/${encodeURIComponent(callsign)}`;
    import("qrcode")
      .then((m) =>
        m.default.toDataURL(href, {
          margin: 1,
          width: 240,
          color: { dark: "#050a1a", light: "#ffffff" },
        })
      )
      .then((url) => !cancelled && setSrc(url))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [callsign]);

  return (
    <div className="flex flex-col items-center gap-1.5 shrink-0">
      <div className="w-[68px] h-[68px] sm:w-20 sm:h-20 rounded-xl bg-white p-1.5 shadow-lg shadow-black/40">
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={`QR code for ${callsign}`} className="w-full h-full" />
        ) : (
          <div className="w-full h-full rounded-md bg-[#e8edf5] animate-pulse" />
        )}
      </div>
      <span className="text-[10px] text-muted-text">Scan to connect</span>
    </div>
  );
}

type OperatorCardProps = {
  operator: CardOperator;
  index?: number;
  total?: number;
  onPrev?: () => void;
  onNext?: () => void;
  className?: string;
};

export function OperatorCard({ operator, index, total, onPrev, onNext, className }: OperatorCardProps) {
  const tiles = [
    { icon: Signal, label: "Band", value: operator.band || "—" },
    { icon: AudioLines, label: "Frequency", value: operator.frequency || "—" },
    { icon: Radio, label: "Mode", value: operator.mode || "—" },
    { icon: Globe, label: "CQ Zone", value: formatZone("CQ Zone", operator.cqZone) },
    { icon: Earth, label: "ITU Zone", value: formatZone("ITU Zone", operator.ituZone) },
    { icon: Grid3x3, label: "Grid", value: operator.grid || "—" },
  ];

  const socials = Object.entries(operator.socialLinks ?? {}).filter(
    ([k, v]) => v && k in BrandIcons
  );

  const showPager = typeof index === "number" && typeof total === "number" && total > 1;

  return (
    <div
      className={cn(
        "relative rounded-[28px] p-5 sm:p-6 border border-slate-ui/70 overflow-hidden",
        "bg-[linear-gradient(160deg,rgba(23,35,60,0.95)_0%,rgba(11,21,42,0.98)_55%,rgba(5,10,26,1)_100%)]",
        "shadow-[0_30px_80px_-20px_rgba(10,88,234,0.45)]",
        className
      )}
    >
      <div className="pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary/20 blur-3xl" />

      <div className="relative flex items-start justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-4 min-w-0">
          {operator.avatar ? (
            <Image
              src={operator.avatar}
              alt={operator.callsign}
              width={64}
              height={64}
              priority
              unoptimized={!operator.avatar.startsWith("/")}
              className="w-14 h-14 sm:w-16 sm:h-16 rounded-full object-cover ring-2 ring-primary/50"
            />
          ) : (
            <span className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-primary flex items-center justify-center font-display font-semibold text-white">
              {initials(operator.callsign)}
            </span>
          )}
          <div className="min-w-0">
            <Link
              href={`/profile/${operator.callsign}`}
              className="font-display text-xl sm:text-2xl font-semibold text-light-text hover:text-white truncate block"
            >
              {operator.callsign}
            </Link>
            {operator.location && (
              <p className="flex items-center gap-1 text-xs sm:text-sm text-muted-text mt-0.5 truncate">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                {operator.location}
              </p>
            )}
            <span
              className={cn(
                "mt-2 inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase border",
                operator.onAir
                  ? "text-cyan border-cyan/40 bg-cyan/10"
                  : "text-[#4f8ff7] border-primary/40 bg-primary/10"
              )}
            >
              <span className={cn("w-1.5 h-1.5 rounded-full", operator.onAir ? "bg-cyan" : "bg-primary")} />
              {operator.onAir ? "On air" : "Idle"}
            </span>
          </div>
        </div>
        <QrBlock callsign={operator.callsign || "QRZ"} />
      </div>

      <div className="relative flex items-center gap-2 mt-5">
        {socials.length > 0 ? (
          socials.slice(0, 4).map(([k, v]) => (
            <a
              key={k}
              href={socialHref(k, v)}
              target="_blank"
              rel="noreferrer"
              className="w-9 h-9 rounded-full border border-slate-ui/80 bg-navy/70 text-gray-700 hover:text-white hover:border-primary/60 flex items-center justify-center"
              aria-label={k}
            >
              {BrandIcons[k]}
            </a>
          ))
        ) : (
          <>
            {["facebook", "instagram", "youtube"].map((k) => (
              <span
                key={k}
                className="w-9 h-9 rounded-full border border-slate-ui/60 bg-navy/60 text-gray-500 flex items-center justify-center"
                aria-hidden
              >
                {BrandIcons[k]}
              </span>
            ))}
          </>
        )}
        <Link
          href={`/profile/${operator.callsign}`}
          className="w-9 h-9 rounded-full border border-slate-ui/80 bg-navy/70 text-gray-700 hover:text-white hover:border-primary/60 flex items-center justify-center"
          aria-label="Contact operator"
        >
          <Mail className="w-4 h-4" />
        </Link>
      </div>

      <div className="relative grid grid-cols-3 gap-2.5 sm:gap-3 mt-5">
        {tiles.map((t) => (
          <div
            key={t.label}
            className="rounded-2xl border border-slate-ui/60 bg-midnight/50 px-2 py-3 sm:py-4 text-center"
          >
            <t.icon className="w-4 h-4 mx-auto text-[#4f8ff7]" />
            <p className="mt-1.5 text-[10px] font-medium tracking-wider uppercase text-muted-text">
              {t.label}
            </p>
            <p className="mt-0.5 font-display text-xs sm:text-sm font-semibold text-light-text truncate">
              {t.value}
            </p>
          </div>
        ))}
      </div>

      {showPager && (
        <div className="relative flex items-center justify-between mt-5">
          <button
            type="button"
            onClick={onPrev}
            className="w-9 h-9 rounded-full border border-slate-ui/70 bg-navy/70 flex items-center justify-center text-gray-700 hover:text-white hover:border-primary/60"
            aria-label="Previous operator"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div className="text-center">
            <p className="text-xs text-muted-text">Slide to see other users</p>
            <p className="text-xs text-gray-700 mt-0.5 font-medium">
              {(index ?? 0) + 1} / {total}
            </p>
          </div>
          <button
            type="button"
            onClick={onNext}
            className="w-9 h-9 rounded-full border border-slate-ui/70 bg-navy/70 flex items-center justify-center text-gray-700 hover:text-white hover:border-primary/60"
            aria-label="Next operator"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="relative flex justify-end gap-2 mt-4">
        <span className="qrz-chip">{operator.cardsReceived ?? 0} QSLs</span>
        <span className="qrz-chip">{operator.profileViews ?? 0} views</span>
      </div>
    </div>
  );
}
