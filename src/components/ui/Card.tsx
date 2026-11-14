import { cn } from "@/lib/utils";

type CardProps = {
  children: React.ReactNode;
  className?: string;
  padding?: boolean;
};

export function Card({ children, className, padding = true }: CardProps) {
  return (
    <div className={cn("qrz-card", padding && "p-4 sm:p-5", className)}>
      {children}
    </div>
  );
}
