import { cn } from "@/lib/utils";

/** Shimmering placeholder block shown while content loads. */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div aria-hidden className={cn("qrz-skeleton rounded-lg", className)} style={style} />;
}

export function OperatorCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      aria-busy
      aria-label="Loading operator card"
      className={cn(
        "rounded-[28px] p-5 sm:p-6 border border-slate-ui/70 bg-[linear-gradient(160deg,rgba(23,35,60,0.95)_0%,rgba(11,21,42,0.98)_55%,rgba(5,10,26,1)_100%)]",
        className
      )}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-4">
          <Skeleton className="w-14 h-14 sm:w-16 sm:h-16 rounded-full" />
          <div className="space-y-2.5">
            <Skeleton className="h-6 w-28" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-4 w-14 rounded-full" />
          </div>
        </div>
        <Skeleton className="w-[68px] h-[68px] sm:w-20 sm:h-20 rounded-xl" />
      </div>
      <div className="flex gap-2 mt-5">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="w-9 h-9 rounded-full" />
        ))}
      </div>
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3 mt-5">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-[82px] sm:h-[92px] rounded-2xl" />
        ))}
      </div>
      <div className="flex justify-between items-center mt-5">
        <Skeleton className="w-9 h-9 rounded-full" />
        <Skeleton className="h-3 w-32" />
        <Skeleton className="w-9 h-9 rounded-full" />
      </div>
      <div className="flex justify-end gap-2 mt-4">
        <Skeleton className="h-6 w-14 rounded-full" />
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
    </div>
  );
}

export function FeedCardSkeleton() {
  return (
    <div aria-hidden className="qrz-card p-5">
      <div className="flex items-center gap-3">
        <Skeleton className="w-9 h-9 rounded-full" />
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-2.5 w-16" />
        </div>
      </div>
      <div className="space-y-2 mt-5">
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-11/12" />
        <Skeleton className="h-3 w-2/3" />
      </div>
      <div className="flex gap-5 mt-6 pt-4 border-t border-slate-ui/50">
        <Skeleton className="h-3 w-10" />
        <Skeleton className="h-3 w-14" />
      </div>
    </div>
  );
}

export function OperatorRowSkeleton() {
  return (
    <div aria-hidden className="flex items-center gap-3 px-2 py-3">
      <Skeleton className="w-9 h-9 rounded-full" />
      <div className="flex-1 space-y-1.5">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-2.5 w-20" />
      </div>
      <Skeleton className="h-2.5 w-16" />
    </div>
  );
}

export function GramTileSkeleton() {
  return <Skeleton className="aspect-[4/5] rounded-2xl border border-slate-ui/40" />;
}

/** Generic page placeholder used by route-level loading screens. */
export function PageSkeleton() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 md:py-10" aria-busy aria-label="Loading">
      <div className="flex items-center gap-3 mb-8">
        <Skeleton className="w-9 h-9 rounded-full" />
        <div className="space-y-2">
          <Skeleton className="h-7 w-48" />
          <Skeleton className="h-3 w-64" />
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <FeedCardSkeleton />
        <FeedCardSkeleton />
        <FeedCardSkeleton />
        <FeedCardSkeleton />
      </div>
    </div>
  );
}
