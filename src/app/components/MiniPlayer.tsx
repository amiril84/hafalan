import { Loader2, Pause, Play, RotateCcw, SkipBack, SkipForward, Square } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { QARIS } from "../../shared/qari";
import { activeRepeat, currentAyat, player, usePlayer } from "../lib/player";
import { RepeatCycle } from "./AudioControls";
import { cx } from "./ui";

/** Mini-player menempel di bawah (§6). Muncul begitu audio diputar; tetap ada saat pindah halaman. */
export function MiniPlayer() {
  const s = usePlayer();
  const visible = !!s.queue;

  // Beri ruang untuk FAB/toast selama player tampil.
  useEffect(() => {
    document.documentElement.classList.toggle("has-player", visible);
    return () => document.documentElement.classList.remove("has-player");
  }, [visible]);

  if (!s.queue) return null;
  const n = currentAyat(s)!;
  const last = s.queue.tracks.length - 1;
  const busy = s.status === "loading";
  const playing = s.status === "playing" || busy;
  const error = s.status === "error";

  const repeat = activeRepeat(s);
  const surah = s.queue.surah;
  const info = `${s.queue.surahName} ${n}`;
  const parts = s.preparing
    ? [`menyiapkan audio ${s.preparing.done}/${s.preparing.total}…`]
    : [
        repeat > 1 && `${s.mode === "all" ? "putaran" : "ulangan"} ${s.rep}/${repeat}`,
        s.mode === "all" && `ayat ${s.index + 1}/${s.queue.tracks.length}`,
        s.finished && "selesai",
      ].filter(Boolean);
  const sub = error ? "Audio gagal dimuat, coba lagi" : [...parts, QARIS[s.qari].short].join(" · ");

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-2 pb-[calc(env(safe-area-inset-bottom)+0.5rem)] sm:px-4 sm:pb-[calc(env(safe-area-inset-bottom)+1rem)]">
      <section
        aria-label="Pemutar audio"
        data-testid="mini-player"
        data-ayat={n}
        data-rep={s.rep}
        data-status={s.finished ? "finished" : s.status}
        className="pointer-events-auto relative mx-auto max-w-2xl overflow-hidden rounded-2xl bg-primary text-primary-ink shadow-xl shadow-black/25 ring-1 ring-white/10 dark:bg-[#123526]"
      >
        <ProgressLine running={playing && !s.finished} />
        <div className="flex items-center gap-0.5 py-2 pl-3.5 pr-1.5 sm:gap-2 sm:pl-4 sm:pr-2.5">
          <div className="min-w-0 flex-1">
            <Link to={`${s.queue.path}#ayat-${n}`} className="block truncate text-[15px] font-bold leading-tight hover:underline" data-testid="player-info">
              {info}
            </Link>
            <p className={cx("truncate text-xs leading-tight", error ? "font-semibold text-accent-soft" : "text-header-muted")} role={error ? "alert" : undefined}>
              {sub}
            </p>
          </div>
          <RepeatCycle
            tone="dark"
            className="mr-0.5"
            testId="repeat"
            value={repeat}
            label={s.mode === "all" ? "Pengulangan Putar Semua" : `Pengulangan ayat ${n}`}
            onChange={(r) => (s.mode === "all" ? player.setRounds(r) : player.setAyatRepeat(surah, n, r))}
          />
          <IconButton label="Ayat sebelumnya" onClick={player.prev} disabled={s.index === 0} className="max-sm:size-9 max-[359px]:hidden">
            <SkipBack size={18} fill="currentColor" aria-hidden="true" />
          </IconButton>
          <IconButton
            label={error ? "Coba lagi" : playing && !s.finished ? "Jeda" : "Putar"}
            onClick={player.toggle}
            className="size-11 bg-accent-soft text-primary hover:bg-accent-soft hover:brightness-105"
          >
            {error ? (
              <RotateCcw size={20} aria-hidden="true" />
            ) : busy ? (
              <Loader2 size={20} className="animate-spin" aria-hidden="true" />
            ) : playing && !s.finished ? (
              <Pause size={20} fill="currentColor" aria-hidden="true" />
            ) : (
              <Play size={20} fill="currentColor" className="translate-x-px" aria-hidden="true" />
            )}
          </IconButton>
          <IconButton label="Ayat berikutnya" onClick={player.next} disabled={s.index >= last} className="max-sm:size-9">
            <SkipForward size={18} fill="currentColor" aria-hidden="true" />
          </IconButton>
          <IconButton label="Berhenti" onClick={player.stop}>
            <Square size={15} fill="currentColor" aria-hidden="true" />
          </IconButton>
        </div>
      </section>
    </div>
  );
}

function IconButton({ label, onClick, disabled, className, children }: { label: string; onClick: () => void; disabled?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className={cx("inline-flex size-10 flex-none items-center justify-center rounded-full transition hover:bg-white/10 disabled:opacity-35 disabled:hover:bg-transparent", className)}
    >
      {children}
    </button>
  );
}

/** Garis tipis posisi pemutaran ayat saat ini (diperbarui lewat rAF, tanpa render ulang React). */
function ProgressLine({ running }: { running: boolean }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const paint = () => {
      if (bar.current) bar.current.style.transform = `scaleX(${player.progress()})`;
    };
    paint();
    if (!running) return;
    let raf = 0;
    const tick = () => {
      paint();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running]);
  return (
    <div className="absolute inset-x-0 top-0 h-[3px] bg-white/10" aria-hidden="true">
      <div ref={bar} className="h-full origin-left bg-accent-soft" style={{ transform: "scaleX(0)" }} />
    </div>
  );
}
