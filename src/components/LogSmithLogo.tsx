import { cn } from "@/lib/utils";

/** eQSL.info's Log Smith page (Windows logger download). */
export const LOGSMITH_URL = `${(process.env.NEXT_PUBLIC_EQSL_URL || "https://www.eqsl.info").replace(/\/+$/, "")}/logsmith`;

/** The Log Smith "LS" badge — same mark as on eQSL.info. */
export function LogSmithBadge({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-[28%] bg-gradient-to-br from-sky-400 to-blue-700 font-black leading-none text-white shadow shadow-sky-900/50",
        className
      )}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.45) }}
    >
      LS
    </span>
  );
}

/** Badge + "LOG SMITH" wordmark. */
export function LogSmithLogo({ size = 36, className }: { size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogSmithBadge size={size} />
      <span className="flex flex-col leading-tight">
        <span className="font-display text-base font-bold tracking-wide text-light-text">LOG SMITH</span>
        <span className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-text">Logger for Windows</span>
      </span>
    </span>
  );
}
