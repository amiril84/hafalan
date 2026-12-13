import { ArrowLeft, House, ShieldCheck } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { useAuth } from "../lib/auth";
import { AccountMenu } from "./AccountMenu";
import { LogoMark } from "./Logo";

/** Induk logis sebuah path, dipakai tombol Kembali saat halaman dibuka langsung dari link (§7). */
export function parentPath(pathname: string): string {
  if (pathname.startsWith("/admin/pengguna/")) return "/admin/pengguna";
  if (pathname.startsWith("/admin/")) return "/admin";
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] === "hafalan" && parts.length > 3) return `/${parts.slice(0, 3).join("/")}`;
  return "/beranda";
}

/** Top bar semua halaman setelah login (§7). */
export function TopBar() {
  const { me } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === "/beranda";

  function goBack() {
    // location.key "default" = halaman pertama di riwayat (dibuka langsung dari link).
    if (location.key !== "default" && window.history.length > 1) navigate(-1);
    else navigate(parentPath(location.pathname));
  }

  return (
    <header className="sticky top-0 z-40 bg-primary pt-[env(safe-area-inset-top)] text-primary-ink shadow-[0_1px_0_rgba(0,0,0,0.08)]">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center gap-1 px-3 sm:px-6">
        {!isHome && (
          <button
            type="button"
            onClick={goBack}
            aria-label="Kembali"
            className="flex size-11 flex-none items-center justify-center rounded-full hover:bg-white/10"
          >
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
        )}
        <Link to="/beranda" className="flex min-h-11 items-center gap-2 rounded-lg px-1.5" aria-label="Hafalan Ku — Beranda">
          <LogoMark size={28} className="text-accent" />
          <span className="whitespace-nowrap text-lg font-extrabold tracking-tight max-[360px]:hidden">Hafalan Ku</span>
        </Link>
        <div className="flex-1" />
        <nav aria-label="Navigasi utama" className="flex items-center gap-1.5">
          {!isHome && (
            <Link to="/beranda" aria-label="Beranda" className="flex size-11 items-center justify-center rounded-full hover:bg-white/10">
              <House size={19} aria-hidden="true" />
            </Link>
          )}
          {me?.role === "admin" && (
            <Link
              to="/admin"
              className="relative inline-flex h-9 items-center gap-1.5 rounded-full bg-accent-soft px-3.5 text-[13px] font-bold text-[#0F3D2E] max-sm:size-11 max-sm:justify-center max-sm:px-0"
            >
              <ShieldCheck size={17} aria-hidden="true" />
              <span className="max-sm:sr-only">Admin</span>
              {me.pendingRequests > 0 && (
                <span
                  className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-rejected px-1 text-[11px] font-bold text-white"
                  aria-label={`${me.pendingRequests} permintaan menunggu`}
                >
                  {me.pendingRequests}
                </span>
              )}
            </Link>
          )}
          <AccountMenu />
        </nav>
      </div>
    </header>
  );
}
