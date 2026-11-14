import { cn } from "@/lib/utils";

const fieldClass =
  "w-full rounded-xl border border-slate-ui/80 bg-midnight/60 px-4 py-2.5 text-sm text-light-text placeholder:text-gray-400 transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25";

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
};

export function Input({ label, className, ...props }: InputProps) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-medium text-gray-600">{label}</label>}
      <input className={cn(fieldClass, className)} {...props} />
    </div>
  );
}

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & {
  label?: string;
};

export function Textarea({ label, className, ...props }: TextareaProps) {
  return (
    <div className="space-y-1.5">
      {label && <label className="block text-xs font-medium text-gray-600">{label}</label>}
      <textarea className={cn(fieldClass, "resize-none", className)} {...props} />
    </div>
  );
}
