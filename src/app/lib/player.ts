import { useSyncExternalStore } from "react";
import { DEFAULT_QARI, isQariId, QARIS, type QariId } from "../../shared/qari";
import { concatMp3, GAP_SECONDS, parseMp3, type ParsedMp3, type Segment } from "./mp3";

export { GAP_SECONDS };

/**
 * Pemutar audio murattal (§6). Singleton di luar React, satu elemen <audio> dipakai ulang
 * (iOS: tetap berlanjut saat layar terkunci), tetap berjalan saat pindah halaman.
 *
 * - Putar per ayat: satu ayat diulang N kali (N per ayat, diatur di baris ayat), jeda hening pendek di antaranya.
 * - Putar Semua: semua ayat dalam rentang digabung menjadi SATU file MP3 (frame disambung tanpa encode
 *   ulang, jeda hening pendek antar-ayat) lalu seluruh rentang diputar N putaran.
 */

export type Repeat = 1 | 2 | 3;
export const REPEATS: Repeat[] = [1, 2, 3];
/**
 * Ukuran bagian Putar Semua (docs/AUDIO-LESSONS.md §5). Bagian pertama kecil agar cepat mulai;
 * hafalan panjang dipecah per bagian dan diunduh BERTAHAP: paling banyak `ahead` bagian siap
 * di depan posisi putar. Di atas `keep` byte, bagian yang sudah lewat dilepas dari memori.
 * Tes E2E dapat mengecilkan angka ini lewat `window.__HK_AUDIO` agar banyak bagian terbentuk.
 */
const AUDIO_DEFAULTS = { firstPart: 4 * 1024 * 1024, part: 16 * 1024 * 1024, keep: 64 * 1024 * 1024, ahead: 2 };
function audioConfig(): typeof AUDIO_DEFAULTS {
  const o = (globalThis as { __HK_AUDIO?: Partial<typeof AUDIO_DEFAULTS> }).__HK_AUDIO;
  return { ...AUDIO_DEFAULTS, ...o };
}
/** Lompatan lebih jauh dari ini di depan unduhan → bangun ulang dari ayat tujuan. */
const REACH_AHEAD = 8;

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
  /** single = putar satu ayat N kali; all = Putar Semua (rentang N putaran). */
  mode: "single" | "all";
  /** single: ulangan ke-; all: putaran ke- (1..N). */
  rep: number;
  /** Jumlah putaran Putar Semua (disimpan di perangkat). */
  rounds: Repeat;
  /** Jumlah ulangan per ayat ("surah:ayat" → N; tidak ada = 1×). */
  ayatRepeat: Record<string, Repeat>;
  qari: QariId;
  status: PlayerStatus;
  /** Antrian selesai (berhenti di akhir); ⏯ akan memutar ulang. */
  finished: boolean;
  /** Putar Semua: sedang mengunduh & menggabungkan audio. */
  preparing: { done: number; total: number } | null;
}

const ROUNDS_KEY = "hafalanku:repeat";
const AYAT_REPEAT_KEY = "hafalanku:repeat-ayat";
const QARI_KEY = "hafalanku:qari";

const isRepeat = (v: unknown): v is Repeat => REPEATS.includes(v as Repeat);
function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? null : JSON.parse(raw);
  } catch {
    return null;
  }
}
function writePref(key: string, v: unknown) {
  try {
    localStorage.setItem(key, typeof v === "string" ? v : JSON.stringify(v));
  } catch {
    /* abaikan */
  }
}
function readAyatRepeat(): Record<string, Repeat> {
  const raw = readJson(AYAT_REPEAT_KEY);
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(Object.entries(raw).filter(([k, v]) => /^\d+:\d+$/.test(k) && isRepeat(v))) as Record<string, Repeat>;
}
function readQari(): QariId {
  try {
    const v = localStorage.getItem(QARI_KEY);
    return isQariId(v) ? v : DEFAULT_QARI;
  } catch {
    return DEFAULT_QARI;
  }
}

const browser = typeof window !== "undefined";
let state: PlayerState = {
  queue: null,
  index: 0,
  mode: "single",
  rep: 1,
  rounds: browser ? ((v) => (isRepeat(v) ? v : 1))(readJson(ROUNDS_KEY)) : 1,
  ayatRepeat: browser ? readAyatRepeat() : {},
  qari: browser ? readQari() : DEFAULT_QARI,
  status: "idle",
  finished: false,
  preparing: null,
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

export function ayatRepeatOf(s: PlayerState, surah: number, n: number): Repeat {
  return s.ayatRepeat[`${surah}:${n}`] ?? 1;
}

export function currentAyat(s: PlayerState): number | null {
  return s.queue?.tracks[s.index]?.n ?? null;
}

/** Jumlah ulangan yang berlaku sekarang: putaran (Putar Semua) atau ulangan ayat (putar per ayat). */
export function activeRepeat(s: PlayerState): Repeat {
  if (s.mode === "all" || !s.queue) return s.rounds;
  return ayatRepeatOf(s, s.queue.surah, currentAyat(s) ?? 0);
}

/* ───────────────────────── Elemen audio ───────────────────────── */

let audio: HTMLAudioElement | null = null;
/** Sedang mengganti sumber: abaikan event pause sesaat dari pergantian src. */
let switching = false;
/** Putar per ayat: sedang memutar jeda hening; ulangan berikutnya menyusul. */
let inGap = false;

function el(): HTMLAudioElement {
  if (audio) return audio;
  const a = new Audio();
  a.preload = "auto";
  a.addEventListener("playing", () => {
    switching = false;
    if (all.want !== null) return; // hening "pembuka" selama audio gabungan disiapkan
    set({ status: "playing" });
  });
  a.addEventListener("waiting", () => state.status === "playing" && !inGap && set({ status: "loading" }));
  a.addEventListener("pause", () => {
    if (state.queue && !a.ended && !switching && all.want === null && state.status !== "error") set({ status: "paused" });
  });
  a.addEventListener("loadedmetadata", () => {
    if (all.seek !== null) {
      a.currentTime = all.seek;
      all.seek = null;
    }
  });
  a.addEventListener("timeupdate", syncAllIndex);
  a.addEventListener("seeked", syncAllIndex);
  a.addEventListener("ended", () => (state.mode === "all" ? onAllEnded() : onSingleEnded()));
  a.addEventListener("error", () => {
    switching = false;
    if (!state.queue || !a.getAttribute("src")) return;
    if (state.mode === "single" && inGap) {
      inGap = false; // jeda gagal diputar (jarang): langsung lanjut
      return playSingleCurrent();
    }
    if (all.want !== null) return; // hening pembuka gagal: tunggu audio gabungan
    set({ status: "error" });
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
    if (all.want !== null) return;
    if (name === "NotAllowedError") return set({ status: "paused" }); // diblokir autoplay: tunggu ketukan user
    set({ status: "error" });
  });
}

function setSrc(a: HTMLAudioElement, src: string) {
  switching = true;
  a.src = src;
  start(a);
}

let silence: string | null = null;
/** WAV hening pendek (jeda antar-ulangan putar per ayat; juga "membuka" audio iOS saat diketuk). */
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

/* ───────────────────────── Putar per ayat ───────────────────────── */

const MAX_BLOBS = 8;
/** URL proxy → blob: URL ayat di memori (untuk ulangan tanpa unduh ulang). */
const blobs = new Map<string, string>();
const inflight = new Set<string>();

function prefetch(url: string) {
  if (blobs.has(url) || inflight.has(url)) return;
  inflight.add(url);
  fetch(url, { credentials: "same-origin" })
    .then(async (res) => {
      if (!res.ok) throw new Error(String(res.status));
      blobs.set(url, URL.createObjectURL(await res.blob()));
      while (blobs.size > MAX_BLOBS) {
        const [oldest, obj] = blobs.entries().next().value as [string, string];
        if (audio?.src === obj) break;
        blobs.delete(oldest);
        URL.revokeObjectURL(obj);
      }
    })
    .catch(() => {
      /* tetap bisa diputar langsung dari URL proxy */
    })
    .finally(() => inflight.delete(url));
}

function sourceFor(url: string): string {
  return blobs.get(url) ?? url;
}

function playSingleCurrent() {
  const q = state.queue;
  if (!q) return;
  const url = audioUrl(state.qari, q.surah, q.tracks[state.index].n);
  setSrc(el(), sourceFor(url));
  if (activeRepeat(state) > 1) prefetch(url);
}

function loadSingle(index: number) {
  if (!state.queue) return;
  // Audio gabungan Putar Semua (bila ada) disimpan agar bisa dipakai lagi.
  all.want = null;
  all.seek = null;
  inGap = false;
  set({ mode: "single", index, rep: 1, finished: false, status: "loading", preparing: null });
  playSingleCurrent();
}

function onSingleEnded() {
  if (inGap) {
    inGap = false;
    return playSingleCurrent();
  }
  if (!state.queue) return;
  if (state.rep >= activeRepeat(state)) return set({ finished: true, status: "paused" });
  set({ rep: state.rep + 1 });
  inGap = true;
  setSrc(el(), silenceUrl());
}

/* ───────────────────────── Putar Semua (satu file gabungan) ───────────────────────── */

interface Part {
  url: string;
  segs: Array<Segment & { index: number }>;
  bytes: number;
}
interface Job {
  id: number;
  /** Indeks ayat pertama yang dibangun job ini (0, atau ayat tujuan setelah lompat/⏮). */
  from: number;
  /** Indeks ayat yang sedang/berikutnya diunduh. */
  next: number;
  /** Indeks pertama yang belum masuk bagian mana pun. */
  flushedTo: number;
  parts: Part[];
  bytes: number;
  done: boolean;
  error: boolean;
  cfg: typeof AUDIO_DEFAULTS;
  /** Dibangunkan saat posisi putar berpindah (unduhan bertahap sedang menunggu). */
  wake: (() => void) | null;
}

const all: {
  job: Job | null;
  part: number;
  /** Indeks ayat yang ditunggu (bagian audionya belum siap); null = tidak menunggu. */
  want: number | null;
  /** Posisi (detik) yang di-seek setelah bagian baru dimuat. */
  seek: number | null;
} = { job: null, part: 0, want: null, seek: null };
let jobSeq = 0;

async function fetchBuffer(url: string): Promise<ArrayBuffer> {
  const res = await fetch(url, { credentials: "same-origin" });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.arrayBuffer();
}

/** Jumlah bagian siap yang seluruhnya berada di depan posisi putar. */
function partsAhead(job: Job): number {
  const pos = all.want ?? state.index;
  return job.parts.filter((p) => p.url && p.segs[0]!.index > pos).length;
}

function wakeJob() {
  const w = all.job?.wake;
  if (w) {
    all.job!.wake = null;
    w();
  }
}

/**
 * Unduh ayat berurutan mulai `from` (4 sekaligus) dan bangun bagian-bagian MP3 gabungan.
 * Unduhan berhenti sementara bila sudah ada `ahead` bagian siap di depan posisi putar.
 */
function buildJob(q: Queue, qari: QariId, from = 0): Job {
  const cfg = audioConfig();
  const job: Job = { id: ++jobSeq, from, next: from, flushedTo: from, parts: [], bytes: 0, done: false, error: false, cfg, wake: null };
  const urls = q.tracks.map((t) => audioUrl(qari, q.surah, t.n));
  const pending = new Map<number, Promise<ArrayBuffer>>();
  const ensure = (i: number) => {
    if (i < urls.length && !pending.has(i)) pending.set(i, fetchBuffer(urls[i]).catch(() => fetchBuffer(urls[i])));
  };
  void (async () => {
    let items: Array<{ n: number; index: number; mp3: ParsedMp3 }> = [];
    let size = 0;
    const flush = () => {
      if (!items.length) return;
      const r = concatMp3(items, GAP_SECONDS);
      const url = URL.createObjectURL(new Blob(r.parts as BlobPart[], { type: "audio/mpeg" }));
      job.parts.push({ url, bytes: r.bytes, segs: r.segments.map((s, k) => ({ ...s, index: items[k].index })) });
      job.bytes += r.bytes;
      job.flushedTo = items.at(-1)!.index + 1;
      items = [];
      size = 0;
      onPartsChanged(job);
    };
    try {
      await Promise.resolve(); // tunggu sampai job ini terpasang di all.job
      for (let i = from; i < urls.length; i++) {
        // Unduhan bertahap: sebelum memulai bagian baru, tunggu sampai posisi putar mendekat.
        while (!items.length && all.job === job && partsAhead(job) >= cfg.ahead) await new Promise<void>((r) => (job.wake = r));
        if (all.job !== job) return; // dibatalkan
        job.next = i;
        for (let k = i; k < i + 4; k++) ensure(k);
        const buf = await pending.get(i)!;
        pending.delete(i);
        if (all.job !== job) return; // dibatalkan
        const mp3 = parseMp3(buf);
        items.push({ n: q.tracks[i].n, index: i, mp3 });
        size += mp3.data.length;
        if (all.want !== null) set({ preparing: { done: i + 1, total: urls.length } });
        if (size >= (job.parts.length === 0 ? cfg.firstPart : cfg.part)) flush();
      }
      flush();
      job.next = urls.length;
      job.done = true;
    } catch {
      if (all.job !== job) return;
      flush(); // bagian yang sudah lengkap tetap bisa diputar
      job.error = true;
      onPartsChanged(job);
    }
  })();
  return job;
}

function revokeJob(job: Job | null) {
  job?.parts.forEach((p) => p.url && URL.revokeObjectURL(p.url));
  if (job) {
    job.parts.forEach((p) => (p.url = ""));
    job.wake?.();
    job.wake = null;
  }
}

function cancelAll() {
  revokeJob(all.job);
  all.job = null;
  all.want = null;
  all.seek = null;
  all.part = 0;
}

function partOf(job: Job, index: number): number {
  return job.parts.findIndex((p) => p.url && p.segs.some((s) => s.index === index));
}

/** Bagian baru siap (atau galat): mulai bila sedang menunggu. */
function onPartsChanged(job: Job) {
  if (all.job !== job || all.want === null) return;
  const k = partOf(job, all.want);
  if (k >= 0) {
    const seg = job.parts[k].segs.find((s) => s.index === all.want)!;
    startPart(k, seg.start);
  } else if (job.error || job.done) {
    all.want = null;
    set({ status: "error", preparing: null });
  }
}

function startPart(k: number, seekTo = 0) {
  const job = all.job!;
  const part = job.parts[k];
  all.part = k;
  all.want = null;
  all.seek = seekTo > 0.01 ? seekTo : null;
  const idx = part.segs.find((s) => s.start >= seekTo - 0.01)?.index ?? part.segs[0].index;
  set({ index: idx, preparing: null, status: "loading", finished: false });
  setSrc(el(), part.url);
  // Bagian lama tidak disimpan bila hafalannya sangat panjang.
  if (job.bytes > job.cfg.keep) {
    for (let i = 0; i < k; i++) {
      if (job.parts[i].url) URL.revokeObjectURL(job.parts[i].url);
      job.parts[i].url = "";
    }
  }
  wakeJob();
}

/** Mulai/lanjut Putar Semua di ayat ke-index. Dipanggil dari ketukan user. */
function goAll(index: number, opts: { rebuild?: boolean } = {}) {
  const q = state.queue;
  if (!q) return;
  const a = el();
  inGap = false;
  const job = all.job;
  // Bangun ulang dari ayat tujuan bila bagiannya sudah dilepas, berada sebelum awal job,
  // jauh di depan unduhan, atau unduhan sudah berhenti (selesai/galat) tanpa memuatnya.
  const stale =
    !!job &&
    partOf(job, index) < 0 &&
    (index < job.from || index < job.flushedTo || index > job.next + REACH_AHEAD || job.done || job.error);
  if (opts.rebuild || !job || stale) {
    revokeJob(job);
    all.job = buildJob(q, state.qari, index);
  }
  set({ mode: "all", index, finished: false });
  const k = partOf(all.job!, index);
  if (k >= 0) {
    const seg = all.job!.parts[k].segs.find((s) => s.index === index)!;
    if (k === all.part && a.src === all.job!.parts[k].url && a.readyState > 0) {
      a.currentTime = seg.start;
      if (a.paused) start(a);
      return;
    }
    return startPart(k, seg.start);
  }
  // Belum siap: putar hening dulu agar iOS mengizinkan pemutaran setelah unduhan selesai.
  all.want = index;
  wakeJob();
  set({ status: "loading", preparing: { done: 0, total: q.tracks.length } });
  setSrc(a, silenceUrl());
}

function onAllEnded() {
  const job = all.job;
  if (!job || all.want !== null) return; // hening pembuka selesai: tetap menunggu
  const next = all.part + 1;
  if (job.parts[next]?.url) return startPart(next);
  const lastIdx = job.parts[all.part]?.segs.at(-1)?.index ?? 0;
  if (job.error && lastIdx < (state.queue?.tracks.length ?? 0) - 1) {
    // Ada ayat yang gagal diunduh: berhenti di sini, ⏯ mencoba lagi dari ayat berikutnya.
    set({ index: lastIdx + 1, status: "error" });
    return;
  }
  if (!job.done && !job.error) {
    all.want = lastIdx + 1;
    wakeJob();
    set({ status: "loading", preparing: { done: lastIdx + 1, total: state.queue?.tracks.length ?? 0 } });
    return;
  }
  if (state.rep < state.rounds) {
    set({ rep: state.rep + 1 });
    if (job.from === 0 && job.parts[0]?.url && job.done) return startPart(0);
    all.job = null;
    return goAll(0, { rebuild: true });
  }
  set({ finished: true, status: "paused" });
}

/** Sorot ayat sesuai posisi pemutaran file gabungan. */
function syncAllIndex() {
  if (state.mode !== "all" || !audio || all.want !== null || !all.job) return;
  const part = all.job.parts[all.part];
  if (!part || audio.src !== part.url) return;
  const t = audio.currentTime;
  const seg = part.segs.find((s) => t < s.end) ?? part.segs[part.segs.length - 1];
  if (seg && seg.index !== state.index) set({ index: seg.index });
}

/* ───────────────────────── API ───────────────────────── */

function sameQueue(q: Queue) {
  return state.queue?.key === q.key && state.queue.tracks.length === q.tracks.length;
}

export const player = {
  getState: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },

  /** Putar satu ayat sebanyak ulangan ayat itu, lalu berhenti. */
  playAyat(q: Queue, n: number) {
    const i = q.tracks.findIndex((t) => t.n === n);
    if (i < 0) return;
    if (!sameQueue(q)) cancelAll();
    state = { ...state, queue: sameQueue(q) ? state.queue : q };
    loadSingle(i);
  },

  /** Putar Semua: seluruh rentang sebagai satu audio, diulang sebanyak putaran. */
  playAll(q: Queue) {
    if (!sameQueue(q)) cancelAll();
    state = { ...state, queue: sameQueue(q) ? state.queue : q };
    set({ rep: 1 });
    goAll(0);
  },

  toggle() {
    if (!state.queue) return;
    const a = el();
    if (state.mode === "all") {
      if (state.status === "error") return goAll(state.index, { rebuild: true });
      if (state.finished) {
        set({ rep: 1 });
        return goAll(0);
      }
      if (all.want !== null) return; // sedang menyiapkan
    } else {
      if (state.status === "error") return loadSingle(state.index);
      if (state.finished) return loadSingle(state.index);
    }
    if (a.paused) {
      set({ status: "loading" });
      start(a);
    } else a.pause();
  },

  pause() {
    audio?.pause();
  },

  next() {
    const q = state.queue;
    if (!q || state.index >= q.tracks.length - 1) return;
    if (state.mode === "all") goAll(state.index + 1);
    else loadSingle(state.index + 1);
  },

  prev() {
    if (!state.queue) return;
    const i = Math.max(0, state.index - 1);
    if (state.mode === "all") goAll(i);
    else loadSingle(i);
  },

  stop() {
    switching = false;
    inGap = false;
    cancelAll();
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    set({ queue: null, index: 0, rep: 1, status: "idle", finished: false, preparing: null });
  },

  /** Jumlah putaran Putar Semua. */
  setRounds(r: Repeat) {
    writePref(ROUNDS_KEY, String(r));
    set({ rounds: r, rep: state.mode === "all" ? Math.min(state.rep, r) : state.rep });
  },

  /** Jumlah ulangan satu ayat (putar per ayat). */
  setAyatRepeat(surah: number, n: number, r: Repeat) {
    const map = { ...state.ayatRepeat };
    if (r === 1) delete map[`${surah}:${n}`];
    else map[`${surah}:${n}`] = r;
    writePref(AYAT_REPEAT_KEY, map);
    const current = state.mode === "single" && state.queue?.surah === surah && currentAyat(state) === n;
    set({ ayatRepeat: map, rep: current ? Math.min(state.rep, r) : state.rep });
  },

  /** Ganti qari; bila sedang memutar, dilanjutkan di ayat yang sama dengan qari baru. */
  setQari(q: QariId) {
    if (q === state.qari) return;
    writePref(QARI_KEY, q);
    const active = state.queue && !state.finished && (state.status === "playing" || state.status === "loading");
    set({ qari: q });
    if (state.mode === "all") {
      revokeJob(all.job);
      all.job = null;
      if (active) goAll(state.index);
    } else if (active) loadSingle(state.index);
  },

  /** Posisi pemutaran ayat saat ini (0..1). */
  progress() {
    if (!audio || inGap || all.want !== null) return 0;
    if (state.mode === "all" && all.job) {
      const seg = all.job.parts[all.part]?.segs.find((s) => s.index === state.index);
      if (!seg) return 0;
      return Math.min(1, Math.max(0, (audio.currentTime - seg.start) / Math.max(0.01, seg.end - GAP_SECONDS - seg.start)));
    }
    return audio.duration > 0 ? audio.currentTime / audio.duration : 0;
  },
};

export function usePlayer(): PlayerState {
  return useSyncExternalStore(player.subscribe, player.getState, player.getState);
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
  const r = activeRepeat(state);
  const title = `${state.queue.surahName} · Ayat ${n}${r > 1 ? ` (${state.rep}/${r})` : ""}`;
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
