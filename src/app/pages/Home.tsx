import { HeaderOrnament } from "../components/Logo";
import { useAuth } from "../lib/auth";

/** Beranda — sementara (daftar hafalan dibangun di Tahap 3). */
export function Home() {
  const { me } = useAuth();
  return (
    <div>
      <section className="relative overflow-hidden bg-primary text-primary-ink">
        <HeaderOrnament className="pointer-events-none absolute -right-6 -top-10 size-32 text-accent opacity-20" />
        <div className="relative mx-auto max-w-6xl px-5 pb-8 pt-2 sm:px-6">
          <p className="text-sm text-header-muted">Assalamu'alaikum,</p>
          <h1 className="text-2xl font-extrabold tracking-tight" data-testid="greeting">
            {me?.name}
          </h1>
        </div>
      </section>
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="rounded-2xl border border-dashed border-pending-border bg-surface p-6 text-center text-muted">
          Daftar hafalan akan segera hadir.
        </div>
      </main>
    </div>
  );
}
