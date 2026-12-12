import { Construction } from "lucide-react";
import { Link } from "react-router";

/** Halaman yang dibangun pada tahap berikutnya. */
export function Placeholder({ title, stage }: { title: string; stage: number }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-pending-border bg-surface p-8 text-center">
        <Construction size={30} className="text-muted" aria-hidden="true" />
        <h1 className="text-xl font-extrabold">{title}</h1>
        <p className="text-muted">Halaman ini sedang dibangun (Tahap {stage}).</p>
        <Link to="/beranda" className="font-bold text-primary underline-offset-4 hover:underline dark:text-accent">
          Kembali ke Beranda
        </Link>
      </div>
    </main>
  );
}
