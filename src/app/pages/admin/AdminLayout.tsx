import { NavLink, Outlet } from "react-router";
import { cx } from "../../components/ui";
import { useAuth } from "../../lib/auth";

const TABS = [
  { to: "/admin/master", label: "Master Hafalan" },
  { to: "/admin/permintaan", label: "Permintaan", badge: true },
  { to: "/admin/undangan", label: "Undangan" },
  { to: "/admin/pengguna", label: "Pengguna" },
];

/** Halaman Admin dengan empat tab (§5). */
export function AdminLayout() {
  const { me } = useAuth();
  const pending = me?.pendingRequests ?? 0;
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-16 pt-5 sm:px-6">
      <h1 className="text-2xl font-extrabold tracking-tight">Admin</h1>
      <nav aria-label="Tab admin" className="-mx-4 mt-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul className="flex w-max gap-1 rounded-2xl border border-border bg-surface p-1">
          {TABS.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                className={({ isActive }) =>
                  cx(
                    "flex h-10 items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 text-sm font-bold transition",
                    isActive ? "bg-primary text-primary-ink dark:bg-accent dark:text-[#0F3D2E]" : "text-muted hover:text-ink",
                  )
                }
              >
                {t.label}
                {t.badge && pending > 0 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-rejected px-1 text-[11px] font-bold text-white">
                    {pending}
                  </span>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <div className="mt-5">
        <Outlet />
      </div>
    </div>
  );
}

/** Tab yang belum dibangun pada tahap ini. */
export function AdminPlaceholder({ title, stage }: { title: string; stage: number }) {
  return (
    <div className="rounded-2xl border border-dashed border-pending-border bg-surface p-6 text-center text-muted">
      <p className="font-bold text-ink">{title}</p>
      <p className="mt-1 text-sm">Tab ini dibangun di Tahap {stage}.</p>
    </div>
  );
}
