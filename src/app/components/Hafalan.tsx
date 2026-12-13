import { Clock, EllipsisVertical, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { formatHafalan, formatRangeLabel, isFullSurah, rangeSlug, type AyatRange } from "../../shared/hafalan";
import { getSurah } from "../../shared/surahs";
import type { HafalanItem, HafalanStatus, RequestCard } from "../../shared/types";
import { formatDate } from "../lib/format";
import type { Queue } from "../lib/player";
import { cx } from "./ui";

export const STATUS_LABEL: Record<HafalanStatus, string> = { belum: "Belum", proses: "Proses", hafal: "Sudah hafal" };

const STATUS_STYLE: Record<HafalanStatus, { chip: string; bar: string }> = {
  belum: { chip: "bg-todo-bg text-todo", bar: "bg-track" },
  proses: { chip: "bg-progress-bg text-progress", bar: "bg-progress" },
  hafal: { chip: "bg-done-bg text-done", bar: "bg-done" },
};

export function StatusIcon({ status, size = 14 }: { status: HafalanStatus; size?: number }) {
  if (status === "hafal")
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 12l5 5L20 7" />
      </svg>
    );
  if (status === "proses")
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
      </svg>
    );
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="3 3" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
}

export function StatusChip({ status }: { status: HafalanStatus }) {
  return (
    <span className={cx("inline-flex flex-none items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold", STATUS_STYLE[status].chip)}>
      <StatusIcon status={status} />
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Bar progres. Tanpa `label` → dekoratif (angkanya sudah tertulis di dekatnya), disembunyikan dari pembaca layar. */
export function ProgressBar({
  value,
  total,
  className,
  barClass = "bg-primary dark:bg-accent",
  label,
}: {
  value: number;
  total: number;
  className?: string;
  barClass?: string;
  label?: string;
}) {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0;
  const a11y = label
    ? ({ role: "progressbar", "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": value, "aria-label": label } as const)
    : ({ "aria-hidden": true } as const);
  return (
    <div {...a11y} className={cx("overflow-hidden rounded-full bg-track", className ?? "h-2")}>
      <div className={cx("h-full rounded-full transition-[width] duration-500", barClass)} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function SurahBadge({ surah, muted }: { surah: number; muted?: boolean }) {
  return (
    <div
      className={cx(
        "flex size-[46px] flex-none items-center justify-center rounded-[14px] text-base font-bold",
        muted ? "border border-dashed border-pending-border text-pending" : "bg-primary text-accent-soft dark:bg-accent/15 dark:text-accent-soft",
      )}
      aria-hidden="true"
    >
      {surah}
    </div>
  );
}

function SurahTitle({ surah }: { surah: number }) {
  const s = getSurah(surah);
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="truncate text-base font-bold">{s?.name ?? `Surat ${surah}`}</span>
      <span lang="ar" dir="rtl" aria-hidden="true" className="arabic flex-none text-xl leading-none">
        {s?.arabic}
      </span>
    </div>
  );
}

export const hafalanPath = (r: AyatRange) => `/hafalan/${r.surah}/${rangeSlug(r)}`;

/** Antrian audio satu hafalan (§6); key yang sama dipakai Detail dan Tafsir agar mini-player menyatu. */
export function hafalanQueue(r: AyatRange): Queue {
  return {
    key: `${r.surah}/${rangeSlug(r)}`,
    surah: r.surah,
    surahName: getSurah(r.surah)?.name ?? `Surat ${r.surah}`,
    path: hafalanPath(r),
    tracks: Array.from({ length: r.ayatEnd - r.ayatStart + 1 }, (_, i) => ({ n: r.ayatStart + i })),
  };
}

/** "Ayat 183–188 · 6 ayat" atau "Satu surat · 30 ayat". */
export function rangeLine(r: AyatRange & { ayatCount: number }) {
  return isFullSurah(r) ? formatRangeLabel(r) : `${formatRangeLabel(r)} · ${r.ayatCount} ayat`;
}

/** Menu "⋯" kecil berisi satu atau beberapa aksi. */
export function CardMenu({ label, children }: { label: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={ref} className="relative flex-none self-start">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="-mr-2 -mt-1 flex size-11 items-center justify-center rounded-full text-muted hover:bg-ink/5"
      >
        <EllipsisVertical size={18} aria-hidden="true" />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-30 min-w-56 overflow-hidden rounded-xl border border-border bg-surface py-1 shadow-lg">
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function MenuItem({ onClick, children, danger }: { onClick: () => void; children: ReactNode; danger?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx("flex min-h-11 w-full items-center gap-2.5 px-4 text-left text-[15px] font-semibold hover:bg-bg", danger ? "text-rejected" : "text-ink")}
    >
      {children}
    </button>
  );
}

/** Card hafalan di Beranda (§4.3). */
export function HafalanCard({ item, onDelete, deleteLabel }: { item: HafalanItem; onDelete?: () => void; deleteLabel: string }) {
  return (
    <li
      className="flex items-center gap-2 rounded-[18px] border border-border bg-surface py-3.5 pl-4 pr-3 transition hover:border-primary/30 dark:hover:border-accent/40"
      data-testid="hafalan-card"
      data-status={item.status}
    >
      <Link to={hafalanPath(item)} className="flex min-w-0 flex-1 items-center gap-3.5 rounded-xl">
        <SurahBadge surah={item.surah} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          {/* Nama aksesibel: "Al-Baqarah 183–188, Master, Proses, 2 dari 6 ayat hafal". */}
          <span className="sr-only">{formatHafalan(item)},</span>
          <div aria-hidden="true">
            <SurahTitle surah={item.surah} />
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-muted">
            <span aria-hidden="true">{rangeLine(item)}</span>
            <span
              className={cx(
                "rounded-md px-1.5 py-px text-[11px] font-bold uppercase tracking-wide",
                item.source === "pribadi" ? "bg-accent-soft/50 text-progress" : "bg-primary/8 text-primary dark:bg-accent/15 dark:text-accent",
              )}
            >
              {item.source === "pribadi" ? "Pribadi" : "Master"}
              <span className="sr-only">,</span>
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <StatusChip status={item.status} />
            <ProgressBar value={item.memorized} total={item.ayatCount} className="h-[5px] flex-1" barClass={STATUS_STYLE[item.status].bar} />
            <span className="text-xs font-semibold text-muted">
              <span aria-hidden="true">
                {item.memorized}/{item.ayatCount}
              </span>
              <span className="sr-only">
                , {item.memorized} dari {item.ayatCount} ayat hafal
              </span>
            </span>
          </div>
        </div>
      </Link>
      {onDelete && (
        <CardMenu label={`Menu ${formatHafalan(item)}`}>
          {(close) => (
            <MenuItem
              danger
              onClick={() => {
                close();
                onDelete();
              }}
            >
              <Trash2 size={17} aria-hidden="true" />
              {deleteLabel}
            </MenuItem>
          )}
        </CardMenu>
      )}
    </li>
  );
}

/** Card permintaan menunggu / ditolak (§4.3). Aksi batal/tutup ditambahkan di Tahap 7. */
export function RequestCardView({ req, action }: { req: RequestCard; action?: ReactNode }) {
  const pending = req.status === "pending";
  return (
    <li
      className={cx(
        "flex items-start gap-3.5 rounded-[18px] border py-3.5 pl-4 pr-3",
        pending ? "border-dashed border-pending-border bg-surface/60 text-ink" : "border-rejected/30 bg-surface",
      )}
      data-testid="request-card"
      data-status={req.status}
    >
      <SurahBadge surah={req.surah} muted />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <SurahTitle surah={req.surah} />
        <div className="text-[13px] text-muted">{rangeLine(req)}</div>
        {pending ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-pending">
            <Clock size={14} aria-hidden="true" />
            Menunggu persetujuan admin · {formatDate(req.createdAt)}
          </span>
        ) : (
          <div className="flex flex-col gap-1">
            <span className="w-fit rounded-full bg-rejected-bg px-2.5 py-0.5 text-xs font-semibold text-rejected">Ditolak</span>
            {req.reason && <p className="text-sm text-muted">Alasan: {req.reason}</p>}
          </div>
        )}
        {action}
      </div>
    </li>
  );
}

export function CardSkeleton() {
  return (
    <li className="flex animate-pulse items-center gap-3.5 rounded-[18px] border border-border bg-surface px-4 py-3.5" aria-hidden="true">
      <div className="size-[46px] rounded-[14px] bg-track" />
      <div className="flex flex-1 flex-col gap-2">
        <div className="h-4 w-1/2 rounded bg-track" />
        <div className="h-3 w-1/3 rounded bg-track" />
        <div className="h-3 w-full rounded bg-track" />
      </div>
    </li>
  );
}
