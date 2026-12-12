import { BookOpen, Check, ChevronLeft, ChevronRight, Eye, EyeOff, Languages, Pause, Play, Repeat as Repeat2, SlidersHorizontal, Type } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router";
import { formatHafalan, formatRangeLabel, parseRangeSlug, rangeSlug, type AyatRange } from "../../shared/hafalan";
import { getSurah } from "../../shared/surahs";
import { hafalanStatus, type Ayat, type HafalanDetailResponse, type SurahText } from "../../shared/types";
import { QariPicker, RoundsControl } from "../components/AudioControls";
import { Dialog } from "../components/Dialog";
import { hafalanPath, ProgressBar, StatusChip } from "../components/Hafalan";
import { useToast } from "../components/Toast";
import { Alert, Button, cx, Spinner } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { ayatRepeatOf, currentAyat, player, REPEATS, usePlayer, type Queue, type Repeat } from "../lib/player";
import { ARABIC_PX, ARABIC_SIZES, useViewPrefs, type ViewPrefs } from "../lib/prefs";
import { useApi } from "../lib/useApi";

const CHUNK = 30;

/** /hafalan/:surah/:range — Detail Hafalan (§4.4). */
export function DetailPage() {
  const params = useParams();
  const parsed = parseRangeSlug(params.range ?? "");
  const surahNo = Number(params.surah);
  const range: AyatRange | null = parsed && getSurah(surahNo) ? { surah: surahNo, ...parsed } : null;
  const key = range ? `${range.surah}/${rangeSlug(range)}` : null;

  const detail = useApi<HafalanDetailResponse>(key ? `/hafalan/${key}` : null);
  const text = useApi<SurahText>(range ? `/quran/surah/${range.surah}?from=${range.ayatStart}&to=${range.ayatEnd}` : null);

  if (!range) return <NotInList message="Alamat hafalan tidak valid." />;
  if (detail.error && !detail.data) {
    return <NotInList message={detail.error} />;
  }
  // Saat pindah hafalan, data lama masih tersimpan sampai yang baru datang: jangan dipakai.
  const d = detail.data;
  const fresh = d && d.item.surah === range.surah && d.item.ayatStart === range.ayatStart && d.item.ayatEnd === range.ayatEnd ? d : null;
  const t = text.data;
  const freshText = t && t.surah === range.surah && t.ayat[0]?.n === range.ayatStart && t.ayat.at(-1)?.n === range.ayatEnd ? t : null;
  if (!fresh) return <Spinner label="Memuat hafalan…" />;
  return <DetailView key={key} detail={fresh} text={freshText} textError={text.error} reloadText={text.reload} />;
}

function NotInList({ message }: { message: string }) {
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

function DetailView({
  detail,
  text,
  textError,
  reloadText,
}: {
  detail: HafalanDetailResponse;
  text: SurahText | null;
  textError: string | null;
  reloadText: () => Promise<void>;
}) {
  const { item } = detail;
  const surah = getSurah(item.surah)!;
  const [memorized, setMemorized] = useState(() => new Set(detail.memorizedAyat));
  const [pending, setPending] = useState<Set<number>>(new Set());
  const [popped, setPopped] = useState<number | null>(null);
  const [prefs, setPrefs] = useViewPrefs();
  const [murajaah, setMurajaah] = useState(false);
  const [revealed, setRevealed] = useState<Set<number>>(new Set());
  const [sheet, setSheet] = useState(false);
  const toast = useToast();
  const location = useLocation();

  // Antrian audio = ayat-ayat hafalan ini (§6).
  const queue = useMemo<Queue | null>(
    () =>
      text
        ? {
            key: `${item.surah}/${rangeSlug(item)}`,
            surah: item.surah,
            surahName: surah.name,
            path: hafalanPath(item),
            tracks: text.ayat.map((a) => ({ n: a.n })),
          }
        : null,
    [text, item, surah.name],
  );
  const ps = usePlayer();
  const onThis = !!queue && ps.queue?.key === queue.key;
  const playingN = onThis ? currentAyat(ps) : null;
  const active = onThis && !ps.finished && (ps.status === "playing" || ps.status === "loading");
  const allRunning = onThis && ps.mode === "all" && !ps.finished;
  const hashN = Number(/^#ayat-(\d+)$/.exec(location.hash)?.[1]) || null;

  const playAyat = useCallback(
    (n: number) => {
      if (!queue) return;
      const same = onThis && playingN === n && !ps.finished && ps.status !== "error";
      // Ayat yang sama: jeda/lanjut. Saat Putar Semua sedang berjalan di ayat ini, tombolnya menjeda.
      if (same && (ps.mode === "single" || ps.status === "playing" || ps.status === "loading")) player.toggle();
      else player.playAyat(queue, n);
    },
    [queue, onThis, playingN, ps.finished, ps.status, ps.mode],
  );
  const playAll = useCallback(() => {
    if (!queue) return;
    if (allRunning && ps.status !== "error") player.toggle();
    else player.playAll(queue);
  }, [queue, allRunning, ps.status]);

  const count = memorized.size;
  const status = hafalanStatus(count, item.ayatCount);

  const toggle = useCallback(
    async (n: number) => {
      if (pending.has(n)) return;
      const wasOn = memorized.has(n);
      const apply = (on: boolean) =>
        setMemorized((prev) => {
          const s = new Set(prev);
          if (on) s.add(n);
          else s.delete(n);
          return s;
        });
      apply(!wasOn);
      if (!wasOn) setPopped(n);
      setPending((p) => new Set(p).add(n));
      try {
        await api(`/progress/${item.surah}/${n}`, {
          method: wasOn ? "DELETE" : "PUT",
        });
      } catch (err) {
        apply(wasOn);
        toast(err instanceof ApiError ? err.message : "Gagal menyimpan progres.", "error");
      } finally {
        setPending((p) => {
          const s = new Set(p);
          s.delete(n);
          return s;
        });
      }
    },
    [item.surah, memorized, pending, toast],
  );

  return (
    <div className="pb-16">
      <section className="relative overflow-hidden bg-primary text-primary-ink">
        <div className="relative mx-auto max-w-4xl px-5 pb-6 pt-1 sm:px-6">
          <nav aria-label="Breadcrumb" className="mb-2 hidden text-sm text-header-muted sm:block">
            <ol className="flex items-center gap-1.5">
              <li>
                <Link to="/beranda" className="hover:text-primary-ink hover:underline">
                  Beranda
                </Link>
              </li>
              <li aria-hidden="true">›</li>
              <li aria-current="page" className="text-primary-ink">
                {formatHafalan(item)}
              </li>
            </ol>
          </nav>
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm text-header-muted">
                Surat ke-{surah.number} · {surah.meaning} · {surah.place}
              </p>
              <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight sm:text-[28px]">{surah.name}</h1>
              <p className="mt-0.5 text-[15px] font-semibold text-accent-soft">{formatRangeLabel(item)}</p>
            </div>
            <p lang="ar" dir="rtl" className="arabic flex-none text-[34px] leading-[1.6] sm:text-[40px]">
              {surah.arabic}
            </p>
          </div>
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white/8 px-4 py-3" data-testid="detail-progress">
            <StatusChip status={status} />
            <ProgressBar value={count} total={item.ayatCount} className="h-2 flex-1 bg-white/15" barClass="bg-accent-soft" label="Ayat yang sudah dihafal" />
            <span className="text-sm font-bold" aria-live="polite">
              {count}/{item.ayatCount}
            </span>
          </div>
        </div>
      </section>

      <Toolbar
        prefs={prefs}
        setPrefs={setPrefs}
        murajaah={murajaah}
        setMurajaah={(on) => {
          setMurajaah(on);
          setRevealed(new Set());
        }}
        onRevealAll={() => setRevealed(new Set(Array.from({ length: item.ayatCount }, (_, i) => item.ayatStart + i)))}
        openSheet={() => setSheet(true)}
        playAll={queue ? playAll : null}
        allRunning={allRunning}
        active={active}
      />

      <main className="mx-auto max-w-4xl px-4 sm:px-6">
        {textError && !text && (
          <div className="mt-4 flex flex-col gap-3">
            <Alert>{textError}</Alert>
            <Button variant="secondary" className="w-fit" onClick={reloadText}>
              Coba lagi
            </Button>
          </div>
        )}
        {!text && !textError && <Spinner label="Memuat ayat…" />}
        {text && (
          <AyatList
            ayat={text.ayat}
            path={hafalanPath(item)}
            prefs={prefs}
            memorized={memorized}
            pending={pending}
            popped={popped}
            murajaah={murajaah}
            revealed={revealed}
            onReveal={(n) =>
              setRevealed((r) => {
                const s = new Set(r);
                if (s.has(n)) s.delete(n);
                else s.add(n);
                return s;
              })
            }
            onToggle={toggle}
            playingN={playingN}
            active={active}
            onPlay={playAyat}
            repeatOf={(n) => ayatRepeatOf(ps, item.surah, n)}
            onRepeat={(n, r) => player.setAyatRepeat(item.surah, n, r)}
            focusN={hashN}
          />
        )}

        <nav aria-label="Hafalan lain" className="mt-8 grid grid-cols-2 gap-3">
          {detail.prev ? (
            <Link
              to={hafalanPath(detail.prev)}
              className="flex min-h-16 flex-col justify-center rounded-2xl border border-border bg-surface px-4 py-3 hover:bg-bg"
              rel="prev"
            >
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                <ChevronLeft size={14} aria-hidden="true" />
                Hafalan sebelumnya
              </span>
              <span className="truncate font-bold">{formatHafalan(detail.prev)}</span>
            </Link>
          ) : (
            <span />
          )}
          {detail.next && (
            <Link
              to={hafalanPath(detail.next)}
              className="flex min-h-16 flex-col items-end justify-center rounded-2xl border border-border bg-surface px-4 py-3 text-right hover:bg-bg"
              rel="next"
            >
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted">
                Hafalan berikutnya
                <ChevronRight size={14} aria-hidden="true" />
              </span>
              <span className="max-w-full truncate font-bold">{formatHafalan(detail.next)}</span>
            </Link>
          )}
        </nav>
        <p className="mt-3 text-center text-xs text-muted">
          Hafalan {detail.position} dari {detail.total} di daftarmu
        </p>
      </main>

      <Dialog open={sheet} onClose={() => setSheet(false)} title="Settings">
        <ViewControls
          prefs={prefs}
          setPrefs={setPrefs}
          murajaah={murajaah}
          setMurajaah={(on) => {
            setMurajaah(on);
            setRevealed(new Set());
          }}
          stacked
        />
        <QariPicker className="mt-5" />
      </Dialog>
    </div>
  );
}

/* ───────────────────────── Toolbar (§4.4) ───────────────────────── */

function Toggle({ on, onClick, icon, children }: { on: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition",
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

function SizePicker({ prefs, setPrefs }: { prefs: ViewPrefs; setPrefs: (p: Partial<ViewPrefs>) => void }) {
  return (
    <div role="radiogroup" aria-label="Ukuran huruf Arab" className="inline-flex h-10 items-center gap-0.5 rounded-full border border-border bg-surface p-1">
      <Type size={15} className="mx-1.5 text-muted" aria-hidden="true" />
      {ARABIC_SIZES.map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={prefs.arabicSize === s}
          aria-label={`Ukuran ${s}`}
          onClick={() => setPrefs({ arabicSize: s })}
          className={cx(
            "h-8 min-w-9 rounded-full px-2 text-xs font-bold",
            prefs.arabicSize === s ? "bg-primary text-primary-ink dark:bg-accent dark:text-[#0F3D2E]" : "text-muted hover:text-ink",
          )}
        >
          {s}
        </button>
      ))}
    </div>
  );
}

function ViewControls({
  prefs,
  setPrefs,
  murajaah,
  setMurajaah,
  stacked,
}: {
  prefs: ViewPrefs;
  setPrefs: (p: Partial<ViewPrefs>) => void;
  murajaah: boolean;
  setMurajaah: (on: boolean) => void;
  stacked?: boolean;
}) {
  return (
    <div className={cx("flex flex-wrap items-center gap-2", stacked && "flex-col items-stretch [&>*]:justify-center")}>
      <Toggle on={prefs.translation} onClick={() => setPrefs({ translation: !prefs.translation })} icon={<Languages size={16} aria-hidden="true" />}>
        Terjemahan
      </Toggle>
      <Toggle on={prefs.latin} onClick={() => setPrefs({ latin: !prefs.latin })} icon={<Type size={16} aria-hidden="true" />}>
        Latin
      </Toggle>
      <Toggle
        on={murajaah}
        onClick={() => setMurajaah(!murajaah)}
        icon={murajaah ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
      >
        Mode Murajaah
      </Toggle>
      <SizePicker prefs={prefs} setPrefs={setPrefs} />
    </div>
  );
}

function Toolbar(props: {
  prefs: ViewPrefs;
  setPrefs: (p: Partial<ViewPrefs>) => void;
  murajaah: boolean;
  setMurajaah: (on: boolean) => void;
  onRevealAll: () => void;
  openSheet: () => void;
  playAll: (() => void) | null;
  allRunning: boolean;
  active: boolean;
}) {
  const pauseAll = props.allRunning && props.active;
  return (
    <div className="sticky top-16 z-20 border-b border-border bg-bg/95 backdrop-blur supports-[backdrop-filter]:bg-bg/80">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 px-4 py-2.5 sm:px-6">
        <div className="max-sm:hidden">
          <ViewControls {...props} />
        </div>
        <Button size="sm" variant="secondary" className="sm:hidden" icon={<SlidersHorizontal size={16} aria-hidden="true" />} onClick={props.openSheet}>
          Settings
        </Button>
        {props.murajaah && (
          <Button size="sm" variant="gold" icon={<Eye size={16} aria-hidden="true" />} onClick={props.onRevealAll}>
            Tampilkan semua
          </Button>
        )}
        <div className="ml-auto flex items-center gap-2">
          <RoundsControl />
          <Button
            size="sm"
            className="flex-none"
            disabled={!props.playAll}
            onClick={() => props.playAll?.()}
            aria-label={pauseAll ? "Jeda Putar Semua" : props.allRunning ? "Lanjutkan Putar Semua" : "Putar Semua"}
            icon={pauseAll ? <Pause size={16} fill="currentColor" aria-hidden="true" /> : <Play size={16} fill="currentColor" aria-hidden="true" />}
          >
            {pauseAll ? "Jeda" : props.allRunning ? "Lanjutkan" : "Putar Semua"}
          </Button>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────── Daftar ayat ───────────────────────── */

function Medallion({ n }: { n: number }) {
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

function AyatList(props: {
  ayat: Ayat[];
  path: string;
  prefs: ViewPrefs;
  memorized: Set<number>;
  pending: Set<number>;
  popped: number | null;
  murajaah: boolean;
  revealed: Set<number>;
  onReveal: (n: number) => void;
  onToggle: (n: number) => void;
  playingN: number | null;
  active: boolean;
  onPlay: (n: number) => void;
  repeatOf: (n: number) => Repeat;
  onRepeat: (n: number, r: Repeat) => void;
  focusN: number | null;
}) {
  // Render bertahap untuk hafalan panjang (§4.4 butir 7).
  const [limit, setLimit] = useState(CHUNK);
  // Pastikan ayat yang diputar / dituju (#ayat-N) sudah dirender.
  const want = props.playingN ?? props.focusN;
  const wantIdx = want ? props.ayat.findIndex((a) => a.n === want) : -1;
  if (wantIdx >= limit) setLimit(wantIdx + CHUNK);

  useAutoScroll(props.playingN, wantIdx >= 0 && wantIdx < limit);
  // Sekali saat dibuka dari tautan mini-player (#ayat-N).
  const focused = useRef(false);
  useEffect(() => {
    if (focused.current || !props.focusN || props.playingN) return;
    const el = document.getElementById(`ayat-${props.focusN}`);
    if (el) {
      focused.current = true;
      el.scrollIntoView({ block: "start" });
    }
  }, [props.focusN, props.playingN, limit]);
  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (limit >= props.ayat.length) return;
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setLimit((l) => l + CHUNK), { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [limit, props.ayat.length]);

  const visible = useMemo(() => props.ayat.slice(0, limit), [props.ayat, limit]);
  const px = ARABIC_PX[props.prefs.arabicSize];

  return (
    <>
      <ol className="mt-2 divide-y divide-border" data-testid="ayat-list">
        {visible.map((a) => {
          const done = props.memorized.has(a.n);
          const hidden = props.murajaah && !props.revealed.has(a.n);
          const isCurrent = props.playingN === a.n;
          const isPlaying = isCurrent && props.active;
          return (
            <li
              key={a.n}
              id={`ayat-${a.n}`}
              className="ayat-row -mx-4 flex scroll-mt-36 flex-col gap-3 px-4 py-5 transition-colors sm:-mx-6 sm:px-6"
              data-testid="ayat"
              data-ayat={a.n}
              data-memorized={done}
              data-playing={isCurrent}
              aria-current={isCurrent ? "true" : undefined}
            >
              <div className="flex items-start gap-3">
                <Medallion n={a.n} />
                {props.murajaah ? (
                  <button
                    type="button"
                    onClick={() => props.onReveal(a.n)}
                    aria-pressed={!hidden}
                    aria-label={hidden ? `Tampilkan ayat ${a.n}` : `Sembunyikan ayat ${a.n}`}
                    className="min-w-0 flex-1 cursor-pointer rounded-xl text-right"
                  >
                    <span
                      lang="ar"
                      dir="rtl"
                      className={cx("arabic block transition-[filter] duration-200", hidden && "murajaah-hidden")}
                      style={{ fontSize: px }}
                    >
                      {a.arab}
                    </span>
                  </button>
                ) : (
                  <p lang="ar" dir="rtl" className="arabic min-w-0 flex-1" style={{ fontSize: px }}>
                    {a.arab}
                  </p>
                )}
              </div>
              {props.prefs.latin && <p className="text-[15px] italic leading-relaxed text-progress">{a.latin}</p>}
              {props.prefs.translation && (
                <p className="text-[15px] leading-relaxed text-ink" data-testid="terjemahan">
                  <span className="font-semibold text-muted">{a.n}. </span>
                  {a.id}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-end gap-2">
                <PlayWithRepeat
                  n={a.n}
                  current={isCurrent}
                  playing={isPlaying}
                  repeat={props.repeatOf(a.n)}
                  onPlay={() => props.onPlay(a.n)}
                  onRepeat={(r) => props.onRepeat(a.n, r)}
                />
                <Link
                  to={`${props.path}/tafsir/${a.n}`}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full border border-border bg-surface px-3.5 text-sm font-semibold text-ink hover:bg-bg"
                  aria-label={`Tafsir ayat ${a.n}`}
                >
                  <BookOpen size={16} aria-hidden="true" />
                  Tafsir
                </Link>
                <button
                  type="button"
                  aria-pressed={done}
                  aria-label={done ? `Batalkan tanda hafal ayat ${a.n}` : `Tandai ayat ${a.n} sudah hafal`}
                  onClick={() => props.onToggle(a.n)}
                  disabled={props.pending.has(a.n)}
                  className={cx(
                    "inline-flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold transition disabled:opacity-70",
                    done ? "border-done bg-done-bg text-done" : "border-border bg-surface text-muted hover:text-ink",
                  )}
                >
                  <span
                    className={cx(
                      "flex size-5 items-center justify-center rounded-full border-2",
                      done ? "border-done bg-done text-white dark:text-[#0F261C]" : "border-current",
                      done && props.popped === a.n && "pop",
                    )}
                  >
                    {done && <Check size={12} strokeWidth={3.5} aria-hidden="true" />}
                  </span>
                  {done ? "Sudah hafal" : "Tandai hafal"}
                </button>
              </div>
            </li>
          );
        })}
      </ol>
      {limit < props.ayat.length && (
        <div ref={sentinel} className="py-6">
          <Spinner label="Memuat ayat berikutnya…" />
        </div>
      )}
    </>
  );
}

/* ───────────────────────── Auto-scroll (§6) ───────────────────────── */

const MANUAL_PAUSE_MS = 5000;
let lastManualScroll = 0;
if (typeof window !== "undefined") {
  const mark = () => {
    lastManualScroll = Date.now();
  };
  for (const ev of ["wheel", "touchmove"]) window.addEventListener(ev, mark, { passive: true });
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(e.key)) mark();
  });
}

/** Gulir ke ayat yang sedang diputar, kecuali user baru saja menggulir sendiri. */
function useAutoScroll(n: number | null, rendered: boolean) {
  const last = useRef<number | null>(null);
  useEffect(() => {
    if (n === null) {
      last.current = null;
      return;
    }
    if (!rendered || last.current === n) return;
    last.current = n;
    if (Date.now() - lastManualScroll < MANUAL_PAUSE_MS) return;
    const el = document.getElementById(`ayat-${n}`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const fullyVisible = r.top >= 130 && r.bottom <= window.innerHeight - 100;
    if (fullyVisible) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // "start" (dengan scroll-margin di bawah header & toolbar): awal ayat panjang tetap terlihat.
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [n, rendered]);
}

/** Tombol Putar ayat + jumlah ulangannya (1× → 2× → 3×), menyatu dalam satu pil. */
function PlayWithRepeat(props: { n: number; current: boolean; playing: boolean; repeat: Repeat; onPlay: () => void; onRepeat: (r: Repeat) => void }) {
  const next = REPEATS[(REPEATS.indexOf(props.repeat) + 1) % REPEATS.length];
  return (
    <div
      className={cx(
        "mr-auto inline-flex h-10 items-stretch overflow-hidden rounded-full border text-sm transition",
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
