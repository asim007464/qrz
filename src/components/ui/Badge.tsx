import { cn } from "@/lib/utils";

type BadgeProps = {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "danger" | "new";
  className?: string;
};

export function Badge({ children, variant = "default", className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border",
        {
          "bg-dark-blue text-muted-text border-slate-ui/70": variant === "default",
          "bg-cyan/10 text-cyan border-cyan/30": variant === "success",
          "bg-yellow-500/10 text-yellow-300 border-yellow-500/30": variant === "warning",
          "bg-red-500/10 text-red-300 border-red-500/30": variant === "danger",
          "bg-primary text-white border-primary": variant === "new",
        },
        className
      )}
    >
      {children}
    </span>
  );
}
