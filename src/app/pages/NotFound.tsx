import { Link } from "react-router";
import { LogoMark } from "../components/Logo";

export function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      <LogoMark size={44} className="text-accent" />
      <h1 className="text-2xl font-extrabold">Halaman tidak ditemukan</h1>
      <p className="text-muted">Alamat yang Anda buka tidak tersedia.</p>
      <Link
        to="/"
        className="inline-flex h-11 items-center rounded-full bg-primary px-5 font-bold text-primary-ink hover:opacity-90"
      >
        Kembali ke awal
      </Link>
    </main>
  );
}
