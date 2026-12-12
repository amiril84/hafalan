import { Mic, Repeat as RepeatIcon } from "lucide-react";
import { QARI_IDS, QARIS } from "../../shared/qari";
import { player, REPEATS, usePlayer } from "../lib/player";
import { cx } from "./ui";

/** Pengulangan tiap ayat: tombol putar-ganti 1× → 2× → 3× (toolbar Detail & mini-player). */
export function RepeatCycle({ tone = "light", className }: { tone?: "light" | "dark"; className?: string }) {
  const { repeat } = usePlayer();
  const next = REPEATS[(REPEATS.indexOf(repeat) + 1) % REPEATS.length];
  return (
    <button
      type="button"
      onClick={() => player.setRepeat(next)}
      aria-label={`Pengulangan tiap ayat ${repeat}×. Ketuk untuk ${next}×`}
      title="Pengulangan tiap ayat"
      data-testid={tone === "dark" ? "repeat" : "repeat-toolbar"}
      className={cx(
        "inline-flex flex-none items-center justify-center gap-1 rounded-full border font-extrabold tabular-nums transition",
        tone === "dark"
          ? cx(
              "h-8 min-w-10 px-2 text-[13px]",
              repeat > 1 ? "border-accent-soft bg-accent-soft/15 text-accent-soft" : "border-white/25 text-primary-ink/85 hover:bg-white/10",
            )
          : cx("h-9 gap-1.5 px-3 text-sm", repeat > 1 ? "border-accent bg-accent/15 text-ink" : "border-border bg-surface text-muted hover:text-ink"),
        className,
      )}
    >
      {tone === "light" && <RepeatIcon size={15} aria-hidden="true" />}
      {repeat}×
    </button>
  );
}

/** Pilihan qari (disimpan di perangkat). */
export function QariPicker({ className }: { className?: string }) {
  const { qari } = usePlayer();
  return (
    <div className={className}>
      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
        <Mic size={13} aria-hidden="true" />
        Qari
      </p>
      <div role="radiogroup" aria-label="Qari" className="grid grid-cols-2 gap-1 rounded-xl bg-bg p-1">
        {QARI_IDS.map((id) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={qari === id}
            onClick={() => player.setQari(id)}
            title={QARIS[id].name}
            className={cx(
              "flex min-h-11 items-center justify-center rounded-lg px-2 text-sm font-semibold",
              qari === id ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {QARIS[id].short}
          </button>
        ))}
      </div>
    </div>
  );
}
