import { CloudOff, Download, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { DATA_CACHED_EVENT } from "../lib/api";
import { canPromptInstall, dismissInstallHint, installHintDismissed, isIos, isStandalone, promptInstall, subscribeInstall } from "../lib/pwa";

/**
 * Ajakan pasang ke layar utama (§13.2), sekali tampil sampai ditutup.
 * iPhone/iPad: panduan Bagikan → Tambah ke Layar Utama. Chrome/Edge/Android: tombol "Pasang".
 */
export function InstallHint() {
  const state = useSyncExternalStore(subscribeInstall, () => `${installHintDismissed()}|${canPromptInstall()}`);
  const [dismissed, canPrompt] = state.split("|").map((v) => v === "true");
  if (dismissed || isStandalone()) return null;
  const ios = isIos();
  if (!ios && !canPrompt) return null;

  return (
    <section
      aria-labelledby="install-hint-title"
      data-testid="install-hint"
      className="relative mt-4 flex gap-3 rounded-[20px] border border-accent/60 bg-surface py-4 pl-4 pr-12"
    >
      <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-primary text-accent-soft max-[400px]:hidden">
        <SquarePlus size={20} aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-1">
        <h2 id="install-hint-title" className="text-[15px] font-bold">
          Pasang Hafalan Ku di layar utama
        </h2>
        {ios ? (
          <p className="text-sm text-muted">
            Di Safari, ketuk <Share size={15} aria-hidden="true" className="inline -translate-y-0.5 text-ink" /> <strong className="text-ink">Bagikan</strong>,
            lalu <strong className="text-ink">Tambah ke Layar Utama</strong>. Terbuka layar penuh, tetap bisa dibuka saat sinyal lemah.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted">Buka seperti aplikasi, layar penuh, dan tetap bisa dibuka saat sinyal lemah.</p>
            <button
              type="button"
              onClick={() => void promptInstall()}
              className="mt-1 inline-flex h-10 w-fit items-center gap-2 rounded-full bg-primary px-4 text-sm font-bold text-primary-ink hover:brightness-110 dark:bg-accent dark:text-[#0F3D2E]"
            >
              <Download size={16} aria-hidden="true" />
              Pasang aplikasi
            </button>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={dismissInstallHint}
        aria-label="Sembunyikan panduan pasang"
        className="absolute right-1.5 top-1.5 flex size-11 items-center justify-center rounded-full text-muted hover:bg-bg hover:text-ink"
      >
        <X size={18} aria-hidden="true" />
      </button>
    </section>
  );
}

/** Penanda offline / data tersimpan, di bawah top bar. */
export function OfflineBanner() {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [cached, setCached] = useState(false);

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    const onData = (e: Event) => setCached((e as CustomEvent<boolean>).detail);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener(DATA_CACHED_EVENT, onData);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener(DATA_CACHED_EVENT, onData);
    };
  }, []);

  if (online && !cached) return null;
  return (
    <div role="status" data-testid="offline-banner" className="border-b border-border bg-progress-bg text-progress">
      <p className="mx-auto flex w-full max-w-6xl items-center gap-2 px-4 py-2 text-[13px] font-semibold sm:px-6">
        <CloudOff size={16} aria-hidden="true" className="flex-none" />
        {online ? "Koneksi lambat — menampilkan data yang tersimpan." : "Sedang offline — menampilkan data yang tersimpan. Perubahan belum bisa disimpan."}
      </p>
    </div>
  );
}
