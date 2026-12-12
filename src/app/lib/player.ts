import { useSyncExternalStore } from "react";

/**
 * Pemutar audio murattal (§6). Singleton di luar React:
 * - satu elemen <audio> dipakai ulang untuk semua pemutaran (iOS mewajibkan pemutaran pertama dari interaksi user);
 * - tetap berjalan saat pindah halaman (SPA);
 * - Media Session untuk lock screen / Control Center.
 */

export const QARI = "Syaikh Abdurrahman as-Sudais";
export type Repeat = 1 | 2 | 3;
export const REPEATS: Repeat[] = [1, 2, 3];

export interface Track {
  n: number;
  url: string;
}

/** Antrian = satu hafalan (rentang ayat). */
export interface Queue {
  /** Identitas hafalan, mis. "2/183-188". */
  key: string;
  surah: number;
  surahName: string;
  /** Tautan ke Detail Hafalan. */
  path: string;
  tracks: Track[];
}

export type PlayerStatus = "idle" | "loading" | "playing" | "paused" | "error";

export interface PlayerState {
  queue: Queue | null;
  index: number;
  /** single = putar satu ayat N kali; all = Putar Semua. */
  mode: "single" | "all";
  /** Ulangan ke-berapa untuk ayat saat ini (1..repeat). */
  rep: number;
  repeat: Repeat;
  status: PlayerStatus;
  /** Antrian selesai (berhenti di akhir); ⏯ akan memutar ulang. */
  finished: boolean;
}

const REPEAT_KEY = "hafalanku:repeat";

function readRepeat(): Repeat {
  try {
    const v = Number(localStorage.getItem(REPEAT_KEY));
    return REPEATS.includes(v as Repeat) ? (v as Repeat) : 1;
  } catch {
    return 1;
  }
}

let state: PlayerState = { queue: null, index: 0, mode: "single", rep: 1, repeat: typeof window === "undefined" ? 1 : readRepeat(), status: "idle", finished: false };
const listeners = new Set<() => void>();

function set(patch: Partial<PlayerState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  updateMediaSession();
}

let audio: HTMLAudioElement | null = null;
let preloader: HTMLAudioElement | null = null;
/** Sedang mengganti ayat: abaikan event pause sesaat dari pergantian src. */
let switching = false;

function el(): HTMLAudioElement {
  if (audio) return audio;
  const a = new Audio();
  a.preload = "auto";
  a.addEventListener("playing", () => {
    switching = false;
    set({ status: "playing" });
  });
  a.addEventListener("waiting", () => state.status === "playing" && set({ status: "loading" }));
  a.addEventListener("pause", () => {
    if (state.queue && !a.ended && !switching && state.status !== "error") set({ status: "paused" });
  });
  a.addEventListener("ended", onEnded);
  a.addEventListener("error", () => {
    switching = false;
    if (state.queue && a.getAttribute("src")) set({ status: "error" });
  });
  audio = a;
  initMediaSession();
  return a;
}

function current(): Track | null {
  return state.queue?.tracks[state.index] ?? null;
}

function start(a: HTMLAudioElement) {
  a.play().catch((err: unknown) => {
    const name = err instanceof DOMException ? err.name : "";
    if (name === "AbortError") return; // src diganti sebelum sempat diputar
    switching = false;
    if (name === "NotAllowedError") return set({ status: "paused" }); // diblokir autoplay: tunggu ketukan user
    set({ status: "error" });
  });
}

function load(index: number) {
  const q = state.queue;
  if (!q) return;
  const a = el();
  set({ index, rep: 1, finished: false, status: "loading" });
  switching = true;
  a.src = q.tracks[index].url;
  start(a);
  preloadNext();
}

/** Muat ayat berikutnya lebih awal (elemen terpisah yang tidak pernah memutar suara). */
function preloadNext() {
  const q = state.queue;
  const next = q && state.mode === "all" ? q.tracks[state.index + 1] : null;
  if (!next) return;
  preloader ??= Object.assign(new Audio(), { preload: "auto", muted: true });
  if (preloader.getAttribute("src") !== next.url) {
    preloader.src = next.url;
    preloader.load();
  }
}

function onEnded() {
  const a = el();
  if (state.rep < state.repeat) {
    set({ rep: state.rep + 1, status: "loading" });
    a.currentTime = 0;
    start(a);
  } else if (state.mode === "all" && state.queue && state.index < state.queue.tracks.length - 1) {
    load(state.index + 1);
  } else {
    set({ finished: true, status: "paused" });
  }
}

function sameQueue(q: Queue) {
  return state.queue?.key === q.key && state.queue.tracks.length === q.tracks.length;
}

export const player = {
  getState: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },

  /** Putar satu ayat N kali lalu berhenti. */
  playAyat(q: Queue, n: number) {
    const i = q.tracks.findIndex((t) => t.n === n);
    if (i < 0) return;
    state = { ...state, queue: sameQueue(q) ? state.queue : q, mode: "single" };
    load(i);
  },

  /** Putar Semua: setiap ayat N kali, berhenti di akhir rentang. */
  playAll(q: Queue) {
    state = { ...state, queue: sameQueue(q) ? state.queue : q, mode: "all" };
    load(0);
  },

  toggle() {
    if (!state.queue) return;
    const a = el();
    if (state.status === "error") return load(state.index);
    if (state.finished) return load(state.mode === "all" ? 0 : state.index);
    if (a.paused) {
      set({ status: "loading" });
      start(a);
    } else a.pause();
  },

  pause() {
    audio?.pause();
  },

  next() {
    if (state.queue && state.index < state.queue.tracks.length - 1) load(state.index + 1);
  },

  prev() {
    if (!state.queue) return;
    if (state.index > 0) load(state.index - 1);
    else load(0);
  },

  stop() {
    switching = false;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    if (preloader) {
      preloader.removeAttribute("src");
      preloader.load();
    }
    set({ queue: null, index: 0, rep: 1, status: "idle", finished: false });
  },

  setRepeat(r: Repeat) {
    try {
      localStorage.setItem(REPEAT_KEY, String(r));
    } catch {
      /* abaikan */
    }
    set({ repeat: r, rep: Math.min(state.rep, r) });
  },

  /** Posisi pemutaran ayat saat ini (0..1). */
  progress() {
    return audio && audio.duration > 0 ? audio.currentTime / audio.duration : 0;
  },
  element: () => audio,
};

export function usePlayer(): PlayerState {
  return useSyncExternalStore(player.subscribe, player.getState, player.getState);
}

export function currentAyat(s: PlayerState): number | null {
  return s.queue?.tracks[s.index]?.n ?? null;
}

/* ───────────────────────── Media Session ───────────────────────── */

function initMediaSession() {
  if (!("mediaSession" in navigator)) return;
  const ms = navigator.mediaSession;
  const handlers: [MediaSessionAction, MediaSessionActionHandler][] = [
    ["play", () => player.toggle()],
    ["pause", () => player.pause()],
    ["previoustrack", () => player.prev()],
    ["nexttrack", () => player.next()],
    ["stop", () => player.stop()],
  ];
  for (const [action, h] of handlers) {
    try {
      ms.setActionHandler(action, h);
    } catch {
      /* aksi tidak didukung */
    }
  }
}

let lastMeta = "";
function updateMediaSession() {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  const ms = navigator.mediaSession;
  const t = current();
  if (!state.queue || !t) {
    ms.metadata = null;
    ms.playbackState = "none";
    lastMeta = "";
    return;
  }
  const title = `${state.queue.surahName} · Ayat ${t.n}${state.repeat > 1 ? ` (${state.rep}/${state.repeat})` : ""}`;
  if (title !== lastMeta && typeof MediaMetadata !== "undefined") {
    lastMeta = title;
    ms.metadata = new MediaMetadata({
      title,
      artist: QARI,
      album: "Hafalan Ku",
      artwork: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
    });
  }
  ms.playbackState = state.status === "playing" || state.status === "loading" ? "playing" : "paused";
}
