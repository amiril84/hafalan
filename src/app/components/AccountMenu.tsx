import { Inbox, Library, LogOut, Monitor, Moon, Sun, UserRound } from "lucide-react";
import { Link } from "react-router";
import { useEffect, useId, useRef, useState } from "react";
import { useAuth } from "../lib/auth";
import { getThemePref, setThemePref, type ThemePref } from "../lib/theme";
import { cx } from "./ui";
import { QariPicker } from "./AudioControls";

const THEMES: Array<{ value: ThemePref; label: string; icon: typeof Sun }> = [
  { value: "light", label: "Terang", icon: Sun },
  { value: "dark", label: "Gelap", icon: Moon },
  { value: "system", label: "Sistem", icon: Monitor },
];

/** Menu avatar di pojok kanan atas (§4.8). */
export function AccountMenu() {
  const { me, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemePref>(getThemePref());
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  if (!me) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Akun"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className="flex size-11 items-center justify-center rounded-full border border-white/25 text-primary-ink hover:bg-white/10"
      >
        <UserRound size={19} aria-hidden="true" />
      </button>
      {open && (
        <div
          id={menuId}
          className="absolute right-0 top-[calc(100%+8px)] z-50 w-72 overflow-hidden rounded-2xl border border-border bg-surface text-ink shadow-xl"
        >
          <div className="border-b border-border px-4 py-3">
            <p className="truncate font-bold" data-testid="account-name">
              {me.name}
            </p>
            <p className="truncate text-sm text-muted">{me.email}</p>
          </div>
          {me.role !== "admin" && (
            <Link
              to="/master"
              onClick={() => setOpen(false)}
              className="flex min-h-12 items-center gap-3 border-b border-border px-4 font-semibold hover:bg-bg"
            >
              <Library size={18} aria-hidden="true" />
              Master Hafalan
            </Link>
          )}
          {me.role !== "admin" && (
            <Link
              to="/permintaan"
              onClick={() => setOpen(false)}
              className="flex min-h-12 items-center gap-3 border-b border-border px-4 font-semibold hover:bg-bg"
            >
              <Inbox size={18} aria-hidden="true" />
              Permintaan saya
            </Link>
          )}
          <div className="border-b border-border px-4 py-3">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-muted">Tema</p>
            <div role="radiogroup" aria-label="Tema" className="grid grid-cols-3 gap-1 rounded-xl bg-bg p-1">
              {THEMES.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={theme === value}
                  onClick={() => {
                    setTheme(value);
                    setThemePref(value);
                  }}
                  className={cx(
                    "flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-lg text-xs font-semibold",
                    theme === value ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
                  )}
                >
                  <Icon size={16} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <QariPicker className="border-b border-border px-4 py-3" />
          <button
            type="button"
            onClick={async () => {
              setOpen(false);
              await logout(); // AppShell mengarahkan ke /masuk
            }}
            className="flex min-h-12 w-full items-center gap-3 px-4 text-left font-semibold text-rejected hover:bg-bg"
          >
            <LogOut size={18} aria-hidden="true" />
            Keluar
          </button>
        </div>
      )}
    </div>
  );
}
