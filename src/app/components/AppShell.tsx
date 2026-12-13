import { Navigate, Outlet, ScrollRestoration, useLocation } from "react-router";
import { useAuth } from "../lib/auth";
import { MiniPlayer } from "./MiniPlayer";
import { OfflineBanner } from "./Pwa";
import { TopBar } from "./TopBar";
import { Spinner } from "./ui";

/** Layout halaman yang wajib login. Belum login → /masuk?next=… (§7: URL tetap bisa di-bookmark). */
export function AppShell() {
  const { me, loading, loggedOut } = useAuth();
  const location = useLocation();
  if (loading) return <Spinner />;
  if (!me && loggedOut) return <Navigate to="/masuk" replace />;
  if (!me) return <Navigate to={`/masuk?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return (
    <div className="flex min-h-dvh flex-col">
      <ScrollRestoration />
      <TopBar />
      <OfflineBanner />
      <div className="flex-1 pb-[var(--player-space)]">
        <Outlet />
      </div>
      <MiniPlayer />
    </div>
  );
}

/** Penjaga halaman admin: selain admin diarahkan ke Beranda (§5). */
export function AdminOnly() {
  const { me } = useAuth();
  if (me?.role !== "admin") return <Navigate to="/beranda" replace />;
  return <Outlet />;
}
