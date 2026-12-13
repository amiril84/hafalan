/** PWA (§13.2): pendaftaran service worker, cache data pribadi, dan ajakan pasang ke layar utama. */

/** Nama cache data pribadi di public/sw.js — dihapus saat keluar. */
const PRIVATE_CACHE = "hk-data-v1";
const HINT_KEY = "hafalanku:install-hint";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* tanpa SW aplikasi tetap berjalan normal */
    });
  });
  // Chrome/Edge/Android: simpan event agar bisa ditawarkan lewat tombol "Pasang".
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    dismissInstallHint();
  });
}

/** Hapus data pribadi yang tersimpan untuk offline (dipanggil saat keluar). */
export async function clearPrivateCache(): Promise<void> {
  try {
    if ("caches" in window) await caches.delete(PRIVATE_CACHE);
  } catch {
    /* abaikan */
  }
}

export function isStandalone(): boolean {
  return window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

export function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

export function installHintDismissed(): boolean {
  try {
    return localStorage.getItem(HINT_KEY) === "dismissed";
  } catch {
    return true;
  }
}

export function dismissInstallHint(): void {
  try {
    localStorage.setItem(HINT_KEY, "dismissed");
  } catch {
    /* abaikan */
  }
  notify();
}

export function canPromptInstall(): boolean {
  return deferredPrompt !== null;
}

/** Tampilkan dialog pasang bawaan browser (Chrome/Edge/Android). */
export async function promptInstall(): Promise<boolean> {
  const e = deferredPrompt;
  if (!e) return false;
  deferredPrompt = null;
  await e.prompt();
  const { outcome } = await e.userChoice;
  if (outcome === "accepted") dismissInstallHint();
  notify();
  return outcome === "accepted";
}

export function subscribeInstall(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
