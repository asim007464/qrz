import { cn } from "@/lib/utils";

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
};

export function Button({
  className,
  variant = "primary",
  size = "md",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-full font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/60 disabled:opacity-50 disabled:cursor-not-allowed",
        {
          "bg-primary text-white shadow-lg shadow-primary/30 hover:brightness-110": variant === "primary",
          "bg-dark-blue text-light-text border border-slate-ui hover:border-primary/60": variant === "secondary",
          "border border-slate-ui text-light-text bg-navy/60 hover:border-primary/70": variant === "outline",
          "text-gray-600 hover:text-white hover:bg-white/5": variant === "ghost",
          "bg-red-500/90 text-white hover:bg-red-500": variant === "danger",
          "h-8 px-3.5 text-xs": size === "sm",
          "h-10 px-5 text-sm": size === "md",
          "h-12 px-6 text-base w-full": size === "lg",
        },
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
