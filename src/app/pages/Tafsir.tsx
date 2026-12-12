import { ArrowLeft, BookOpen, ChevronLeft, ChevronRight, Copy, CopyCheck, Info, ScrollText } from "lucide-react";
import { Fragment, useCallback, useMemo, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { formatHafalan, parseRangeSlug, rangeSlug, type AyatRange } from "../../shared/hafalan";
import { getSurah } from "../../shared/surahs";
import { TAFSIR_SOURCE_IDS, TAFSIR_SOURCES, tafsirPart, type TafsirPart, type TafsirResponse, type TafsirSource } from "../../shared/tafsir";
import type { Ayat, HafalanDetailResponse, HafalanItem, SurahText } from "../../shared/types";
import { NotInList, PlayWithRepeat, Toggle } from "../components/AyatParts";
import { hafalanPath, hafalanQueue } from "../components/Hafalan";
import { useToast } from "../components/Toast";
import { Alert, Button, cx, Spinner } from "../components/ui";
import { copyText } from "../lib/clipboard";
import { ayatRepeatOf, currentAyat, player, usePlayer } from "../lib/player";
import { ARABIC_PX, useTafsirSource, useViewPrefs } from "../lib/prefs";
import { useApi } from "../lib/useApi";

/** /hafalan/:surah/:range/tafsir/:ayat — Halaman Tafsir (§4.7). */
export function TafsirPage() {
  const params = useParams();
  const parsed = parseRangeSlug(params.range ?? "");
  const surahNo = Number(params.surah);
  const range: AyatRange | null = parsed && getSurah(surahNo) ? { surah: surahNo, ...parsed } : null;
  const key = range ? `${range.surah}/${rangeSlug(range)}` : null;
  const n = Number(params.ayat);

  // Detail hafalan dipakai untuk memastikan hafalan ini ada di daftar user.
  const detail = useApi<HafalanDetailResponse>(key ? `/hafalan/${key}` : null);

  if (!range || !Number.isInteger(n)) return <NotInList message="Alamat tafsir tidak valid." />;
  if (detail.error && !detail.data) return <NotInList message={detail.error} />;
  const d = detail.data;
  const item = d && d.item.surah === range.surah && d.item.ayatStart === range.ayatStart && d.item.ayatEnd === range.ayatEnd ? d.item : null;
  if (!item) return <Spinner label="Memuat tafsir…" />;
  if (n < item.ayatStart || n > item.ayatEnd) return <NotInList message={`Ayat ${n} tidak termasuk hafalan ${formatHafalan(item)}.`} />;
  return <TafsirView key={key} item={item} n={n} />;
}

function TafsirView({ item, n }: { item: HafalanItem; n: number }) {
  const surah = getSurah(item.surah)!;
  const path = hafalanPath(item);
  const [source, setSource] = useTafsirSource();
  const [prefs] = useViewPrefs();
  const [onlyTafsir, setOnlyTafsir] = useState(false);
  // Pembahasan lengkap kelompok ditampilkan untuk "sumber/ayat" ini saja.
  const [fullFor, setFullFor] = useState<string | null>(null);
  const toast = useToast();
  const meta = TAFSIR_SOURCES[source];

  const text = useApi<SurahText>(`/quran/surah/${item.surah}?from=${n}&to=${n}`);
  const tafsir = useApi<TafsirResponse>(`/quran/tafsir/${source}/${item.surah}/${n}`);
  // Saat pindah ayat/sumber, data lama masih ada sampai yang baru datang: jangan dipakai.
  const ayat: Ayat | null = text.data?.surah === item.surah && text.data.ayat[0]?.n === n ? text.data.ayat[0] : null;
  const t = tafsir.data && tafsir.data.source === source && tafsir.data.surah === item.surah && tafsir.data.ayat === n ? tafsir.data : null;

  // Audio ayat ini, dalam antrian hafalan yang sama dengan Detail (§6).
  const queue = useMemo(() => hafalanQueue(item), [item]);
  const ps = usePlayer();
  const onThis = ps.queue?.key === queue.key;
  const isCurrent = onThis && currentAyat(ps) === n;
  const isPlaying = isCurrent && !ps.finished && (ps.status === "playing" || ps.status === "loading");
  const play = useCallback(() => {
    if (isCurrent && !ps.finished && ps.status !== "error" && (ps.mode === "single" || isPlaying)) player.toggle();
    else player.playAyat(queue, n);
  }, [isCurrent, isPlaying, ps.finished, ps.status, ps.mode, queue, n]);

  const ref = `QS. ${surah.name} [${surah.number}]: ${n}`;
  // As-Sa'di sering membahas beberapa ayat sekaligus: tampilkan bagian ayat ini saja (§4.7).
  const part: TafsirPart | null = useMemo(() => (t ? tafsirPart(t.text, t.from, t.to, n) : null), [t, n]);
  const full = fullFor === `${source}/${n}`;
  const shown: TafsirPart | null = part && t ? (part.partial && !full ? part : { text: t.text, from: t.from, to: t.to, partial: false }) : null;
  const groupNote = shown && shown.to > shown.from ? `ayat ${shown.from}–${shown.to}` : null;
  const copy = async (what: "tafsir" | "all") => {
    if (!t?.text || !shown) return;
    const head = `Tafsir (${meta.title}${groupNote ? `, ${groupNote}` : ""}):`;
    const body =
      what === "tafsir"
        ? [`${meta.title} — ${ref}${groupNote ? ` (${groupNote})` : ""}`, "", shown.text, "", `Sumber: ${meta.title}, ${meta.author}. Data: ${meta.data}.`]
        : [ref, "", ayat?.arab ?? "", "", `"${ayat?.id ?? ""}"`, "", head, shown.text];
    const ok = await copyText([...body, "", "— Disalin dari Hafalan Ku"].join("\n"));
    toast(ok ? "Tersalin" : "Gagal menyalin. Coba lagi.", ok ? undefined : "error");
  };

  const prevN = n > item.ayatStart ? n - 1 : null;
  const nextN = n < item.ayatEnd ? n + 1 : null;

  return (
    <div className="pb-16">
      <section className="bg-primary text-primary-ink">
        <div className="mx-auto max-w-4xl px-5 pb-5 pt-1 sm:px-6">
          <nav aria-label="Breadcrumb" className="mb-2 hidden text-sm text-header-muted sm:block">
            <ol className="flex items-center gap-1.5">
              <li>
                <Link to="/beranda" className="hover:text-primary-ink hover:underline">
                  Beranda
                </Link>
              </li>
              <li aria-hidden="true">›</li>
              <li>
                <Link to={path} className="hover:text-primary-ink hover:underline">
                  {formatHafalan(item)}
                </Link>
              </li>
              <li aria-hidden="true">›</li>
              <li aria-current="page" className="text-primary-ink">
                Tafsir ayat {n}
              </li>
            </ol>
          </nav>
          <Link
            to={`${path}#ayat-${n}`}
            className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-header-muted hover:text-primary-ink sm:hidden"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            {formatHafalan(item)}
          </Link>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-[28px]">
            Tafsir QS. {surah.name} [{surah.number}]: {n}
          </h1>
          <p className="mt-0.5 text-sm text-header-muted">
            {surah.meaning} · {surah.place} · ayat {n} dari hafalan {formatHafalan(item)}
          </p>
        </div>
      </section>

      <div className="sticky top-16 z-20 border-b border-border bg-bg/95 backdrop-blur supports-[backdrop-filter]:bg-bg/80">
        <div className="mx-auto flex max-w-4xl items-center gap-2 px-4 py-2.5 sm:px-6">
          <SourcePicker value={source} onChange={setSource} />
          <Toggle
            on={onlyTafsir}
            onClick={() => setOnlyTafsir(!onlyTafsir)}
            className="max-sm:px-3"
            title="Tafsir saja"
            icon={<ScrollText size={16} aria-hidden="true" />}
          >
            <span className="max-sm:sr-only">Tafsir saja</span>
          </Toggle>
        </div>
      </div>

      <main className="mx-auto max-w-4xl px-4 sm:px-6">
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <PlayWithRepeat
            n={n}
            current={isCurrent}
            playing={isPlaying}
            repeat={ayatRepeatOf(ps, item.surah, n)}
            onPlay={play}
            onRepeat={(r) => player.setAyatRepeat(item.surah, n, r)}
            className=""
          />
          <div className="ml-auto flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<Copy size={15} aria-hidden="true" />} disabled={!t?.text} onClick={() => copy("tafsir")}>
              Salin Tafsir
            </Button>
            <Button size="sm" variant="secondary" icon={<CopyCheck size={15} aria-hidden="true" />} disabled={!t?.text || !ayat} onClick={() => copy("all")}>
              Salin Semua
            </Button>
          </div>
        </div>

        {!onlyTafsir && (
          <section aria-label="Ayat dan terjemahan" className="mt-5 flex flex-col gap-3" data-testid="tafsir-ayat">
            {ayat ? (
              <>
                <p lang="ar" dir="rtl" className="arabic" style={{ fontSize: ARABIC_PX[prefs.arabicSize] }}>
                  {ayat.arab}
                </p>
                <p className="text-[15px] leading-relaxed" data-testid="terjemahan">
                  <span className="font-semibold text-muted">{n}. </span>
                  {ayat.id}
                </p>
              </>
            ) : text.error ? (
              <RetryAlert message={text.error} onRetry={text.reload} />
            ) : (
              <Spinner label="Memuat ayat…" />
            )}
          </section>
        )}

        <article className="mt-6 rounded-3xl border border-border bg-surface p-5 sm:p-6" aria-labelledby="tafsir-title" data-testid="tafsir">
          <h2 id="tafsir-title" className="flex items-center gap-2 text-lg font-extrabold">
            <BookOpen size={19} className="text-primary dark:text-accent" aria-hidden="true" />
            {meta.title}
          </h2>
          {t ? (
            <>
              {t.text && part && shown && (
                <GroupNote
                  label={meta.label}
                  n={n}
                  group={{ from: t.from, to: t.to }}
                  part={part}
                  full={full}
                  onToggle={() => setFullFor(full ? null : `${source}/${n}`)}
                />
              )}
              {t.text && shown ? (
                <TafsirText text={shown.text} />
              ) : (
                <p className="mt-3 text-muted" data-testid="tafsir-empty">
                  {meta.title} tidak memuat penjelasan untuk ayat ini. Coba sumber tafsir lain.
                </p>
              )}
            </>
          ) : tafsir.error ? (
            <div className="mt-3">
              <RetryAlert message={tafsir.error} onRetry={tafsir.reload} />
            </div>
          ) : (
            <Spinner label="Memuat tafsir…" />
          )}
          <SourceNote meta={meta} />
        </article>

        <nav aria-label="Ayat lain" className="mt-8 grid grid-cols-2 gap-3">
          <AyatNav to={prevN ? `${path}/tafsir/${prevN}` : null} label="Ayat sebelumnya" n={prevN} dir="prev" />
          <AyatNav to={nextN ? `${path}/tafsir/${nextN}` : null} label="Ayat berikutnya" n={nextN} dir="next" />
        </nav>
        <div className="mt-4 flex justify-center">
          <Link
            to={`${path}#ayat-${n}`}
            className="inline-flex items-center gap-1.5 font-bold text-primary underline-offset-4 hover:underline dark:text-accent"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            Kembali ke daftar ayat
          </Link>
        </div>
      </main>
    </div>
  );
}

function SourcePicker({ value, onChange }: { value: TafsirSource["id"]; onChange: (s: TafsirSource["id"]) => void }) {
  return (
    <div role="radiogroup" aria-label="Sumber tafsir" className="inline-flex h-10 items-center gap-0.5 rounded-full border border-border bg-surface p-1">
      {TAFSIR_SOURCE_IDS.map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={value === id}
          onClick={() => onChange(id)}
          className={cx(
            "h-8 rounded-full px-3 text-sm font-bold whitespace-nowrap transition max-sm:px-2.5 max-sm:text-[13px] max-[360px]:px-2",
            value === id ? "bg-primary text-primary-ink dark:bg-accent dark:text-[#0F3D2E]" : "text-muted hover:text-ink",
          )}
        >
          {TAFSIR_SOURCES[id].label}
        </button>
      ))}
    </div>
  );
}

// Huruf Arab (termasuk bentuk presentasi) agar kutipan Arab di dalam tafsir memakai font mushaf.
const AR = "\\u0600-\\u06FF\\u0750-\\u077F\\u08A0-\\u08FF\\uFB50-\\uFDFF\\uFE70-\\uFEFF";
const ARABIC_RUN = new RegExp(`[${AR}]+(?:[\\s\\u060C\\u061B.,:;!?()«»"'\\-]*[${AR}]+)*`, "g");

function withArabic(line: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of line.matchAll(ARABIC_RUN)) {
    if (m.index > last) out.push(line.slice(last, m.index));
    out.push(
      <span key={m.index} lang="ar" dir="rtl" className="arabic-inline">
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < line.length) out.push(line.slice(last));
  return out;
}

/** Teks tafsir dengan paragraf terjaga: baris kosong = paragraf baru, baris tunggal = pindah baris. */
function TafsirText({ text }: { text: string }) {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <div className="tafsir-text mt-3 flex flex-col gap-3 text-[16px] leading-[1.8] text-ink" data-testid="tafsir-text">
      {paragraphs.map((p, i) => (
        <p key={i}>
          {p.split("\n").map((line, j) => (
            <Fragment key={j}>
              {j > 0 && <br />}
              {withArabic(line)}
            </Fragment>
          ))}
        </p>
      ))}
    </div>
  );
}

/** Keterangan kelompok ayat: bagian ayat ini saja ⇄ pembahasan lengkap. */
function GroupNote(props: { label: string; n: number; group: { from: number; to: number }; part: TafsirPart; full: boolean; onToggle: () => void }) {
  const { label, n, group, part, full } = props;
  if (group.to <= group.from) return null;
  const range = (a: number, b: number) => (a === b ? `ayat ${a}` : `ayat ${a}–${b}`);
  let note: string;
  if (!part.partial) note = `${label} membahas ${range(group.from, group.to)} sekaligus. Penjelasan di bawah ini berlaku untuk ayat-ayat tersebut.`;
  else if (full) note = `Pembahasan lengkap ${label} untuk ${range(group.from, group.to)}.`;
  else if (part.to > part.from)
    note = `Bagian ini menjelaskan ${range(part.from, part.to)} sekaligus, dari pembahasan ${label} untuk ${range(group.from, group.to)}.`;
  else note = `Bagian ayat ${n} dari pembahasan ${label} untuk ${range(group.from, group.to)}.`;
  return (
    <div className="mt-3 flex items-start gap-2 rounded-2xl bg-progress-bg px-3.5 py-2.5 text-sm text-ink" data-testid="tafsir-group">
      <Info size={16} className="mt-0.5 flex-none text-progress" aria-hidden="true" />
      <div className="flex flex-col items-start gap-1">
        <span>{note}</span>
        {part.partial && (
          <button type="button" onClick={props.onToggle} className="text-left font-bold text-primary underline underline-offset-4 dark:text-accent" aria-expanded={full}>
            {full ? `Tampilkan bagian ${range(part.from, part.to)} saja` : `Tampilkan pembahasan lengkap (${range(group.from, group.to)})`}
          </button>
        )}
      </div>
    </div>
  );
}

function SourceNote({ meta }: { meta: TafsirSource }) {
  return (
    <footer className="mt-5 border-t border-border pt-3 text-sm text-muted" data-testid="tafsir-source">
      <span className="font-semibold text-ink">Sumber:</span> {meta.title} — {meta.author}. Data: {meta.data}.
    </footer>
  );
}

function RetryAlert({ message, onRetry }: { message: string; onRetry: () => Promise<void> }) {
  return (
    <div className="flex flex-col gap-3">
      <Alert>{message}</Alert>
      <Button variant="secondary" size="sm" className="w-fit" onClick={onRetry}>
        Coba lagi
      </Button>
    </div>
  );
}

function AyatNav({ to, label, n, dir }: { to: string | null; label: string; n: number | null; dir: "prev" | "next" }) {
  const inner = (
    <>
      <span className={cx("inline-flex items-center gap-1 text-xs font-semibold text-muted", dir === "next" && "flex-row-reverse")}>
        {dir === "prev" ? <ChevronLeft size={14} aria-hidden="true" /> : <ChevronRight size={14} aria-hidden="true" />}
        {label}
      </span>
      <span className="font-bold">{n ? `Ayat ${n}` : "—"}</span>
    </>
  );
  const cls = cx("flex min-h-16 flex-col justify-center rounded-2xl border border-border bg-surface px-4 py-3", dir === "next" && "items-end text-right");
  if (!to) {
    return (
      <span className={cx(cls, "opacity-50")} aria-disabled="true" role="link" aria-label={`${label} (tidak ada)`}>
        {inner}
      </span>
    );
  }
  return (
    <Link to={to} className={cx(cls, "hover:bg-bg")} rel={dir} aria-label={`${label}: ayat ${n}`}>
      {inner}
    </Link>
  );
}
