import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { forwardRef, useId } from "react";

export function cx(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

type Variant = "primary" | "secondary" | "ghost" | "danger" | "gold";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-primary text-primary-ink hover:brightness-110 dark:bg-accent dark:text-[#0F3D2E]",
  secondary: "border border-border bg-surface text-ink hover:bg-bg",
  ghost: "text-ink hover:bg-ink/5",
  danger: "bg-rejected text-white hover:brightness-110 dark:text-[#1F2A24]",
  gold: "bg-accent-soft text-[#0F3D2E] hover:brightness-105",
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  loading?: boolean;
  size?: "md" | "lg" | "sm";
  icon?: ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "primary", loading, size = "md", icon, className, children, disabled, type = "button", ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      className={cx(
        "inline-flex select-none items-center justify-center gap-2 rounded-full font-bold transition duration-150 disabled:cursor-not-allowed disabled:opacity-60",
        size === "lg" && "h-12 px-6 text-base",
        size === "md" && "h-11 px-5 text-[15px]",
        size === "sm" && "h-9 min-w-9 px-3.5 text-sm",
        VARIANTS[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
});

export interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field({ label, hint, error, className, id, ...rest }, ref) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descId = `${inputId}-desc`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-sm font-bold">
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? descId : undefined}
        className={cx(
          "h-12 w-full rounded-xl border bg-surface px-4 text-base text-ink outline-none transition placeholder:text-muted/70 focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:border-accent dark:focus:ring-accent/20",
          error ? "border-rejected" : "border-border",
          className,
        )}
        {...rest}
      />
      {(error || hint) && (
        <p id={descId} className={cx("text-sm", error ? "text-rejected" : "text-muted")}>
          {error || hint}
        </p>
      )}
    </div>
  );
});

export function Spinner({ label = "Memuat…" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-10 text-muted">
      <LoaderCircle size={20} className="animate-spin" aria-hidden="true" />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function Alert({ tone = "error", children }: { tone?: "error" | "info" | "success"; children: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx(
        "rounded-xl px-4 py-3 text-sm",
        tone === "error" && "bg-rejected-bg text-rejected",
        tone === "info" && "bg-todo-bg text-todo",
        tone === "success" && "bg-done-bg text-done",
      )}
    >
      {children}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-2xl border border-border bg-surface", className)}>{children}</div>;
}
