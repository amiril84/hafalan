import { useSyncExternalStore } from "react";
import { DEFAULT_QARI, isQariId, QARIS, type QariId } from "../../shared/qari";

/**
 * Pemutar audio murattal (§6). Singleton di luar React:
 * - satu elemen <audio> dipakai ulang untuk semua pemutaran (iOS: tetap berlanjut saat layar terkunci);
 * - tetap berjalan saat pindah halaman (SPA);
 * - ayat berikutnya diunduh lebih dulu ke memori (Blob) sehingga perpindahan antar-ayat mulus,
 *   dengan jeda hening pendek di antaranya;
 * - Media Session untuk lock screen / Control Center.
 */

export type Repeat = 1 | 2 | 3;
export const REPEATS: Repeat[] = [1, 2, 3];
/** Jeda hening antar-ayat / antar-ulangan. */
export const GAP_SECONDS = 0.35;

export interface Track {
  n: number;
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
  qari: QariId;
  status: PlayerStatus;
  /** Antrian selesai (berhenti di akhir); ⏯ akan memutar ulang. */
  finished: boolean;
}

const REPEAT_KEY = "hafalanku:repeat";
const QARI_KEY = "hafalanku:qari";

function readPref<T>(key: string, ok: (v: unknown) => v is T, fallback: T, parse: (s: string) => unknown = (s) => s): T {
  try {
    const raw = localStorage.getItem(key);
    const v = raw === null ? null : parse(raw);
    return ok(v) ? v : fallback;
  } catch {
    return fallback;
  }
}
const isRepeat = (v: unknown): v is Repeat => REPEATS.includes(v as Repeat);
function writePref(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* abaikan */
  }
}

const browser = typeof window !== "undefined";
let state: PlayerState = {
  queue: null,
  index: 0,
  mode: "single",
  rep: 1,
  repeat: browser ? readPref(REPEAT_KEY, isRepeat, 1, Number) : 1,
  qari: browser ? readPref(QARI_KEY, isQariId, DEFAULT_QARI) : DEFAULT_QARI,
  status: "idle",
  finished: false,
};
const listeners = new Set<() => void>();

function set(patch: Partial<PlayerState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
  updateMediaSession();
}

export function audioUrl(qari: QariId, surah: number, ayat: number) {
  return `/api/audio/${qari}/${surah}/${ayat}`;
}

/* ───────────────────────── Unduhan awal (Blob) ───────────────────────── */

const MAX_BLOBS = 16;
/** URL proxy → blob: URL yang sudah siap di memori (urutan Map = LRU). */
const blobs = new Map<string, string>();
const inflight = new Map<string, Promise<void>>();

function prefetch(url: string) {
  if (blobs.has(url) || inflight.has(url)) return;
  const p = fetch(url, { credentials: "same-origin" })
    .then(async (res) => {
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      blobs.set(url, URL.createObjectURL(blob));
      while (blobs.size > MAX_BLOBS) {
        const [oldest, obj] = blobs.entries().next().value as [string, string];
        if (audio?.src === obj) break; // jangan cabut yang sedang diputar
        blobs.delete(oldest);
        URL.revokeObjectURL(obj);
      }
    })
    .catch(() => {
      /* gagal unduh awal: pemutaran tetap langsung dari URL proxy */
    })
    .finally(() => inflight.delete(url));
  inflight.set(url, p);
}

/** URL siap putar: blob di memori bila ada, selain itu streaming dari proxy. */
function sourceFor(url: string): string {
  const b = blobs.get(url);
  if (b) {
    blobs.delete(url);
    blobs.set(url, b); // tandai baru dipakai
    return b;
  }
  return url;
}

/** Unduh ayat saat ini dan (untuk Putar Semua) beberapa ayat berikutnya. */
function prefetchAhead() {
  const q = state.queue;
  if (!q) return;
  const ahead = state.mode === "all" ? 3 : 0;
  for (let i = state.index; i <= Math.min(q.tracks.length - 1, state.index + ahead); i++) {
    prefetch(audioUrl(state.qari, q.surah, q.tracks[i].n));
  }
}

let silence: string | null = null;
/** WAV hening pendek untuk jeda antar-ayat (diputar di elemen yang sama, aman untuk layar terkunci). */
function silenceUrl(): string {
  if (silence) return silence;
  const rate = 8000;
  const samples = Math.round(GAP_SECONDS * rate);
  const buf = new ArrayBuffer(44 + samples * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, samples * 2, true);
  silence = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  return silence;
}

/* ───────────────────────── Elemen audio ───────────────────────── */

let audio: HTMLAudioElement | null = null;
/** Sedang mengganti sumber: abaikan event pause sesaat dari pergantian src. */
let switching = false;
/** Sedang memutar jeda hening; ayat berikutnya menyusul saat jeda selesai. */
let inGap = false;

function el(): HTMLAudioElement {
  if (audio) return audio;
  const a = new Audio();
  a.preload = "auto";
  a.addEventListener("playing", () => {
    switching = false;
    set({ status: "playing" });
  });
  a.addEventListener("waiting", () => state.status === "playing" && !inGap && set({ status: "loading" }));
  a.addEventListener("pause", () => {
    if (state.queue && !a.ended && !switching && state.status !== "error") set({ status: "paused" });
  });
  a.addEventListener("ended", onEnded);
  a.addEventListener("error", () => {
    switching = false;
    if (inGap) {
      // Jeda gagal diputar (jarang): langsung lanjut ke ayat.
      inGap = false;
      return playCurrent();
    }
    if (state.queue && a.getAttribute("src")) set({ status: "error" });
  });
  audio = a;
  initMediaSession();
  return a;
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

function setSrc(a: HTMLAudioElement, src: string) {
  switching = true;
  a.src = src;
  start(a);
}

/** Putar ayat saat ini (state.index) dari awal. Dipanggil sinkron dari ketukan user / event ended. */
function playCurrent() {
  const q = state.queue;
  if (!q) return;
  setSrc(el(), sourceFor(audioUrl(state.qari, q.surah, q.tracks[state.index].n)));
  prefetchAhead();
}

/** Mulai ayat ke-index (ulangan 1) karena aksi user. */
function load(index: number) {
  if (!state.queue) return;
  inGap = false;
  set({ index, rep: 1, finished: false, status: "loading" });
  playCurrent();
}

function onEnded() {
  const a = el();
  if (inGap) {
    inGap = false;
    return playCurrent();
  }
  const q = state.queue;
  if (!q) return;
  let next: Partial<PlayerState> | null = null;
  if (state.rep < state.repeat) next = { rep: state.rep + 1 };
  else if (state.mode === "all" && state.index < q.tracks.length - 1) next = { index: state.index + 1, rep: 1 };
  if (!next) return set({ finished: true, status: "paused" });
  // Tampilkan ayat/ulangan berikutnya, lalu putar jeda hening sebelum audionya.
  set(next);
  prefetchAhead();
  inGap = true;
  setSrc(a, silenceUrl());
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
    load(Math.max(0, state.index - 1));
  },

  stop() {
    switching = false;
    inGap = false;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    set({ queue: null, index: 0, rep: 1, status: "idle", finished: false });
  },

  setRepeat(r: Repeat) {
    writePref(REPEAT_KEY, String(r));
    set({ repeat: r, rep: Math.min(state.rep, r) });
  },

  /** Ganti qari; bila sedang memutar, ayat saat ini diulang dengan qari baru. */
  setQari(q: QariId) {
    if (q === state.qari) return;
    writePref(QARI_KEY, q);
    const active = state.queue && !state.finished && (state.status === "playing" || state.status === "loading");
    set({ qari: q });
    if (active) load(state.index);
  },

  /** Posisi pemutaran ayat saat ini (0..1); selama jeda dianggap penuh/kosong. */
  progress() {
    if (!audio || inGap) return 0;
    return audio.duration > 0 ? audio.currentTime / audio.duration : 0;
  },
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
  const n = currentAyat(state);
  if (!state.queue || n === null) {
    ms.metadata = null;
    ms.playbackState = "none";
    lastMeta = "";
    return;
  }
  const title = `${state.queue.surahName} · Ayat ${n}${state.repeat > 1 ? ` (${state.rep}/${state.repeat})` : ""}`;
  const artist = QARIS[state.qari].name;
  if (title + artist !== lastMeta && typeof MediaMetadata !== "undefined") {
    lastMeta = title + artist;
    ms.metadata = new MediaMetadata({
      title,
      artist,
      album: "Hafalan Ku",
      artwork: [
        { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
    });
  }
  ms.playbackState = state.status === "playing" || state.status === "loading" ? "playing" : "paused";
}
