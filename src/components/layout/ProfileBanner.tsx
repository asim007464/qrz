import Image from "next/image";
import { Globe, Radio } from "lucide-react";
import type { UserProfile } from "@/types";
import { Badge } from "@/components/ui/Badge";
import { ProfileQRCode } from "@/components/profile/ProfileQRCode";
import { HrdLogWidget } from "@/components/profile/HrdLogWidget";
import { HrdLogBannerSection } from "@/components/home/HrdLogBannerSection";
import { isValidHrdLogCallsign } from "@/lib/hrdlogEmbed";
import { cn } from "@/lib/utils";

type ProfileBannerProps = {
  user: UserProfile;
  showQr?: boolean;
  compact?: boolean;
  className?: string;
  /** Show HRDLOG setup form inside the purple home banner */
  editableHrdlog?: boolean;
  onHrdlogSaved?: (callsign: string) => void;
};

export function ProfileBanner({
  user,
  showQr = true,
  compact = false,
  className,
  editableHrdlog = false,
  onHrdlogSaved,
}: ProfileBannerProps) {
  const bgStyle = user.backgroundImage
    ? {
        backgroundImage: `linear-gradient(rgba(5,10,26,0.82), rgba(11,21,42,0.9)), url(${user.backgroundImage})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
      }
    : undefined;

  const hrdlogCallsign = (user.hrdlogCallsign || "").trim().toUpperCase();
  const showHrdlogReadOnly =
    !compact && !editableHrdlog && isValidHrdLogCallsign(hrdlogCallsign);
  const showHrdlogEditable = !compact && editableHrdlog;

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-[24px] text-white border border-slate-ui/70 shadow-[0_30px_80px_-30px_rgba(10,88,234,0.5)]",
        !user.backgroundImage &&
          "bg-[radial-gradient(600px_300px_at_100%_0%,rgba(10,88,234,0.35),transparent_60%),linear-gradient(160deg,#17233c_0%,#0b152a_60%,#050a1a_100%)]",
        compact ? "p-4" : "p-5 md:p-6",
        (showHrdlogReadOnly || showHrdlogEditable) && "min-h-[640px] md:min-h-[720px]",
        className
      )}
      style={bgStyle}
    >
      <div className="flex flex-col sm:flex-row items-start justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-3 md:gap-4 min-w-0 w-full sm:w-auto">
          <div className="relative">
            <Image
              src={user.avatar}
              alt={user.callsign}
              width={compact ? 56 : 72}
              height={compact ? 56 : 72}
              className={cn(
                "rounded-full ring-2 ring-primary/60 object-cover",
                compact ? "w-14 h-14" : "w-16 h-16 md:w-[72px] md:h-[72px]"
              )}
            />
            {user.onAir && (
              <span className="absolute -bottom-1 -right-1 flex items-center gap-0.5 rounded-full bg-cyan text-midnight px-1.5 py-0.5 text-[10px] font-bold">
                <Radio className="w-2.5 h-2.5" />
                ON AIR
              </span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2
              className={cn(
                "font-display font-semibold tracking-tight truncate",
                compact ? "text-lg sm:text-xl" : "text-xl sm:text-2xl md:text-3xl"
              )}
            >
              {user.callsign}
            </h2>
            <p className="text-white/80 text-sm truncate">{user.name}</p>
            <div className="flex items-center gap-1 mt-1 text-white/70 text-xs md:text-sm min-w-0">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{user.location}</span>
            </div>
          </div>
        </div>

        {showQr && (
          <div className="flex flex-col items-center gap-0.5 shrink-0 self-start sm:self-auto ml-auto sm:ml-0">
            <ProfileQRCode callsign={user.callsign} size={72} />
          </div>
        )}
      </div>

      {!compact && (
        <div className="mt-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-slate-ui/60 bg-midnight/50 p-3 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-text">Band</p>
              <p className="font-display text-sm font-semibold mt-0.5">{user.activeBand || "20m"}</p>
            </div>
            <div className="rounded-2xl border border-slate-ui/60 bg-midnight/50 p-3 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-text">Frequency</p>
              <p className="font-display text-sm font-semibold mt-0.5">{user.activeFrequency || "14.240 MHz"}</p>
            </div>
            <div className="rounded-2xl border border-slate-ui/60 bg-midnight/50 p-3 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-text">Mode</p>
              <p className="font-display text-sm font-semibold mt-0.5">{user.activeMode || "USB"}</p>
            </div>
            <div className="rounded-2xl border border-slate-ui/60 bg-midnight/50 p-3 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-text">CQ Zone</p>
              <p className="font-display text-sm font-semibold mt-0.5">{user.cqZone || "CQ Zone 22"}</p>
            </div>
            <div className="rounded-2xl border border-slate-ui/60 bg-midnight/50 p-3 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-text">ITU Zone</p>
              <p className="font-display text-sm font-semibold mt-0.5">{user.ituZone}</p>
            </div>
            <div className="rounded-2xl border border-slate-ui/60 bg-midnight/50 p-3 text-center">
              <p className="text-[10px] font-medium uppercase tracking-wider text-muted-text">Grid</p>
              <p className="font-display text-sm font-semibold mt-0.5">{user.grid || "—"}</p>
            </div>
          </div>

          {showHrdlogEditable && (
            <HrdLogBannerSection
              initialCallsign={hrdlogCallsign}
              editable
              onSaved={onHrdlogSaved}
            />
          )}

          {showHrdlogReadOnly && (
            <div className="mt-4">
              <HrdLogWidget
                callsign={hrdlogCallsign}
                lastQsoCount={25}
                variant="dark"
                className="min-h-[480px]"
              />
            </div>
          )}

          <div className="mt-4 flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
            <div className="flex gap-2 flex-wrap">
              {Object.entries(user.socialLinks)
                .slice(0, 4)
                .map(([key]) => (
                  <span
                    key={key}
                    className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center text-xs uppercase font-bold hover:bg-white/25 transition-colors cursor-pointer"
                    title={key}
                  >
                    {key[0]}
                  </span>
                ))}
            </div>
            <div className="flex gap-2 sm:ml-auto flex-wrap">
              <Badge variant="default" className="bg-white/15 text-white border-0">
                {user.cardsReceived} QSLs
              </Badge>
              <Badge variant="default" className="bg-white/15 text-white border-0">
                {user.profileViews} views
              </Badge>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
