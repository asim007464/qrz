import { PageSkeleton } from "@/components/ui/Skeleton";

/** Shown instantly while the next page's code loads. */
export default function Loading() {
  return (
    <div className="app-bg min-h-[100dvh]">
      <div className="h-16 border-b border-slate-ui/40" />
      <PageSkeleton />
    </div>
  );
}
