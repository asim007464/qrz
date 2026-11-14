"use client";

import { cn } from "@/lib/utils";

type TabsProps = {
  tabs: { id: string; label: string; count?: number }[];
  activeTab: string;
  onTabChange: (id: string) => void;
  className?: string;
};

export function Tabs({ tabs, activeTab, onTabChange, className }: TabsProps) {
  return (
    <div className={cn("overflow-x-auto scrollbar-none", className)}>
      <div className="inline-flex gap-1 p-1 rounded-full bg-navy border border-slate-ui/60 min-w-max">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => onTabChange(tab.id)}
            className={cn(
              "px-4 h-8 rounded-full text-sm font-medium transition-colors whitespace-nowrap",
              activeTab === tab.id
                ? "bg-primary text-white shadow shadow-primary/30"
                : "text-muted-text hover:text-white"
            )}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className={cn("ml-1.5 text-xs", activeTab === tab.id ? "text-white/70" : "text-gray-400")}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
