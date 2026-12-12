import type { ReactNode } from "react";
import { Link } from "react-router";
import { HeaderOrnament, LogoMark } from "./Logo";

/** Kerangka halaman publik (Masuk / Daftar): header hijau + kartu formulir. */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="relative overflow-hidden bg-primary text-primary-ink">
        <HeaderOrnament className="pointer-events-none absolute -right-6 -top-5 size-32 text-accent opacity-25" />
        <div className="relative mx-auto flex w-full max-w-md flex-col gap-6 px-5 pb-16 pt-[max(2rem,env(safe-area-inset-top))]">
          <Link to="/" className="flex w-fit items-center gap-2.5 rounded-lg">
            <LogoMark className="text-accent" />
            <span className="text-xl font-extrabold tracking-tight">Hafalan Ku</span>
          </Link>
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
            {subtitle && <p className="text-header-muted">{subtitle}</p>}
          </div>
        </div>
      </header>
      <main className="relative mx-auto -mt-10 w-full max-w-md flex-1 px-4 pb-10">
        <div className="rounded-3xl border border-border bg-surface p-5 shadow-sm sm:p-6">{children}</div>
        {footer && <div className="mt-6 text-center text-sm text-muted">{footer}</div>}
      </main>
    </div>
  );
}
