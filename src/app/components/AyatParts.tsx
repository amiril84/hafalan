import { BookOpen, Pause, Play, Repeat as Repeat2 } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { REPEATS, type Repeat } from "../lib/player";
import { cx } from "./ui";

/* Potongan UI ayat yang dipakai Detail Hafalan (§4.4) dan Halaman Tafsir (§4.7). */

export function NotInList({ message }: { message: string }) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6">
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-pending-border bg-surface p-8 text-center" role="alert">
        <BookOpen size={30} className="text-muted" aria-hidden="true" />
        <h1 className="text-xl font-extrabold">{message}</h1>
        <p className="text-muted">Tambahkan dulu dari Master Hafalan, atau buka hafalan lain dari Beranda.</p>
        <div className="flex flex-wrap justify-center gap-4">
          <Link to="/beranda" className="font-bold text-primary underline-offset-4 hover:underline dark:text-accent">
            Ke Beranda
          </Link>
          <Link to="/master" className="font-bold text-primary underline-offset-4 hover:underline dark:text-accent">
            Master Hafalan
          </Link>
        </div>
      </div>
    </main>
  );
}

export function Toggle({ on, onClick, icon, children, className, title }: { on: boolean; onClick: () => void; icon: ReactNode; children: ReactNode; className?: string; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      title={title}
      className={cx(
        "inline-flex h-10 flex-none items-center gap-2 rounded-full border px-4 text-sm font-semibold transition",
        className,
        on
          ? "border-primary bg-primary text-primary-ink dark:border-accent dark:bg-accent dark:text-[#0F3D2E]"
          : "border-border bg-surface text-muted hover:text-ink",
      )}
    >
      {icon}
      {children}
    </button>
  );
}

export function Medallion({ n }: { n: number }) {
  return (
    <span className="relative inline-flex size-12 flex-none items-center justify-center text-primary dark:text-accent" aria-hidden="true">
      <svg viewBox="0 0 44 44" className="absolute inset-0 size-full">
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="9" y="9" width="26" height="26" rx="2" />
          <rect x="9" y="9" width="26" height="26" rx="2" transform="rotate(45 22 22)" />
        </g>
      </svg>
      <span className="relative text-[12px] font-bold tabular-nums tracking-tight text-ink">{n}</span>
    </span>
  );
}

/** Tombol Putar ayat + jumlah ulangannya (1× → 2× → 3×), menyatu dalam satu pil. */
export function PlayWithRepeat(props: {
  n: number;
  className?: string;
  current: boolean;
  playing: boolean;
  repeat: Repeat;
  onPlay: () => void;
  onRepeat: (r: Repeat) => void;
}) {
  const next = REPEATS[(REPEATS.indexOf(props.repeat) + 1) % REPEATS.length];
  return (
    <div
      className={cx(
        props.className ?? "mr-auto",
        "inline-flex h-10 items-stretch overflow-hidden rounded-full border text-sm transition",
        props.current ? "border-accent bg-accent/15" : "border-border bg-surface",
      )}
    >
      <button
        type="button"
        onClick={props.onPlay}
        aria-label={props.playing ? `Jeda ayat ${props.n}` : `Putar ayat ${props.n}`}
        className="inline-flex items-center gap-1.5 pl-3.5 pr-3 font-semibold text-ink hover:bg-bg/60"
      >
        {props.playing ? <Pause size={15} fill="currentColor" aria-hidden="true" /> : <Play size={15} fill="currentColor" aria-hidden="true" />}
        {props.playing ? "Jeda" : "Putar"}
      </button>
      <button
        type="button"
        onClick={() => props.onRepeat(next)}
        aria-label={`Pengulangan ayat ${props.n} ${props.repeat}×. Ketuk untuk ${next}×`}
        title="Pengulangan ayat ini"
        data-testid="repeat-ayat"
        className={cx(
          "inline-flex items-center gap-1 border-l pl-2.5 pr-3 font-extrabold tabular-nums",
          props.current ? "border-accent/50" : "border-border",
          props.repeat > 1 ? "bg-accent/15 text-ink" : "text-muted hover:bg-bg/60 hover:text-ink",
        )}
      >
        <Repeat2 size={13} className="max-[380px]:hidden" aria-hidden="true" />
        {props.repeat}×
      </button>
    </div>
  );
}
