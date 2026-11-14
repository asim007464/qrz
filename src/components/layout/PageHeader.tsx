"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

type PageHeaderProps = {
  title: string;
  subtitle?: string;
  backHref?: string;
  action?: React.ReactNode;
  className?: string;
};

export function PageHeader({ title, subtitle, backHref, action, className }: PageHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-3 mb-6 md:mb-8", className)}>
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {backHref && (
          <Link
            href={backHref}
            className="w-9 h-9 inline-flex items-center justify-center rounded-full border border-slate-ui/70 bg-navy/60 hover:border-primary/60 transition-colors shrink-0"
            aria-label="Go back"
          >
            <ArrowLeft className="w-4 h-4 text-gray-700" />
          </Link>
        )}
        <div className="min-w-0">
          <h1 className="font-display text-2xl md:text-3xl font-semibold text-light-text truncate">{title}</h1>
          {subtitle && <p className="text-sm text-muted-text mt-1">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </div>
  );
}
