import { ChevronDown, Info, Minus, Plus, Search, Send, TriangleAlert } from "lucide-react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { formatHafalan, rangesOverlap, sameRange, type AyatRange } from "../../shared/hafalan";
import { searchSurahs } from "../../shared/surah-search";
import { getSurah, type Surah } from "../../shared/surahs";
import type { AdminMasterItem, CreateRequestResponse, HafalanListResponse, MasterListResponse, RangeRef, SurahText } from "../../shared/types";
import { Dialog } from "../components/Dialog";
import { useToast } from "../components/Toast";
import { Alert, Button, cx } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApi } from "../lib/useApi";

type Mode = "ayat" | "rentang" | "surat";
const MODES: Array<{ value: Mode; label: string }> = [
  { value: "ayat", label: "Satu ayat" },
  { value: "rentang", label: "Rentang" },
  { value: "surat", label: "Satu surat" },
];

/**
 * /ajukan — form Ajukan hafalan (user, perlu approval) atau Tambah ke Master (admin) (§4.6).
 * `?surah=` opsional untuk memilih surat sejak awal.
 */
export function AjukanPage() {
  const { me, refresh } = useAuth();
  const isAdmin = me?.role === "admin";
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const toast = useToast();

  const [surah, setSurah] = useState<Surah | null>(() => getSurah(Number(params.get("surah"))) ?? null);
  const [mode, setMode] = useState<Mode>("rentang");
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [overlap, setOverlap] = useState<RangeRef[] | null>(null);

  // Data pembanding untuk validasi langsung; server tetap menjadi penentu akhir.
  const mine = useApi<HafalanListResponse>(isAdmin ? null : "/hafalan");
  const master = useApi<MasterListResponse>(isAdmin ? null : "/master");
  const adminMaster = useApi<{ items: AdminMasterItem[] }>(isAdmin ? "/admin/master" : null);

  const range: AyatRange | null = useMemo(() => {
    if (!surah) return null;
    if (mode === "surat") return { surah: surah.number, ayatStart: 1, ayatEnd: surah.ayatCount };
    if (mode === "ayat") return { surah: surah.number, ayatStart: from, ayatEnd: from };
    return { surah: surah.number, ayatStart: from, ayatEnd: Math.max(from, to) };
  }, [surah, mode, from, to]);

  const check = useMemo(() => {
    if (!range) return null;
    if (isAdmin) {
      if (adminMaster.data?.items.some((m) => sameRange(m, range))) return { kind: "blocked" as const, text: "Hafalan ini sudah ada di Master Hafalan." };
      return null;
    }
    if (mine.data?.items.some((x) => sameRange(x, range))) return { kind: "blocked" as const, text: "Sudah ada di daftarmu." };
    if (master.data?.items.some((m) => sameRange(m, range)))
      return { kind: "master" as const, text: "Hafalan ini ada di Master Hafalan dan bisa langsung ditambahkan." };
    if (mine.data?.requests.some((r) => r.status === "pending" && sameRange(r, range)))
      return { kind: "blocked" as const, text: "Permintaan ini sudah diajukan." };
    return null;
  }, [range, isAdmin, adminMaster.data, mine.data, master.data]);

  const overlapsNow = useMemo(() => {
    if (!range) return [];
    const pool: AyatRange[] = isAdmin ? (adminMaster.data?.items ?? []) : (mine.data?.items ?? []);
    return pool.filter((x) => rangesOverlap(x, range) && !sameRange(x, range));
  }, [range, isAdmin, adminMaster.data, mine.data]);

  function pick(s: Surah) {
    setSurah(s);
    setFrom(1);
    setTo(Math.min(s.ayatCount, 1));
    setError(null);
    setPickerOpen(false);
  }

  async function submit(force = false) {
    if (!range) return;
    setBusy(true);
    setError(null);
    try {
      if (isAdmin) {
        await api("/admin/master", { method: "POST", body: JSON.stringify({ ...range, force }) });
        toast(`${formatHafalan(range)} ditambahkan ke Master.`);
        navigate(params.get("dari") === "admin" ? "/admin/master" : "/beranda");
      } else {
        const r = await api<CreateRequestResponse>("/requests", { method: "POST", body: JSON.stringify({ ...range, force }) });
        if (r.result === "added_from_master") {
          toast(`${formatHafalan(range)} ditambahkan ke daftarmu.`);
        } else {
          toast("Permintaan dikirim ke admin");
        }
        void refresh();
        navigate("/beranda");
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === "overlap") {
        setOverlap(((err.data as { overlaps?: RangeRef[] })?.overlaps ?? []) as RangeRef[]);
      } else {
        setError(err instanceof ApiError ? err.message : "Gagal menyimpan. Coba lagi.");
      }
    } finally {
      setBusy(false);
    }
  }

  const title = isAdmin ? "Tambah ke Master" : "Ajukan hafalan";
  return (
    <main className="mx-auto w-full max-w-xl px-4 pb-16 pt-5 sm:px-6">
      <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
      <p className="mt-1 text-[15px] text-muted">
        {isAdmin
          ? "Hafalan langsung tampil di Beranda admin dan semua pengikut Master."
          : "Pilih surat dan ayat. Permintaan akan ditinjau admin terlebih dahulu."}
      </p>

      <form
        className="mt-5 flex flex-col gap-5 rounded-3xl border border-border bg-surface p-4 sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (check?.kind === "master") void submit();
          else if (!check) void submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-bold" id="surah-label">
            Surat
          </span>
          <button
            type="button"
            aria-labelledby="surah-label surah-value"
            onClick={() => setPickerOpen(true)}
            className="flex min-h-12 items-center gap-3 rounded-xl border border-border bg-surface px-4 text-left hover:bg-bg"
            data-testid="pick-surah"
          >
            <span id="surah-value" className="flex-1">
              {surah ? (
                <span className="flex items-baseline gap-2">
                  <span className="font-bold">
                    {surah.number}. {surah.name}
                  </span>
                  <span className="text-sm text-muted">{surah.ayatCount} ayat</span>
                </span>
              ) : (
                <span className="text-muted">Pilih surat</span>
              )}
            </span>
            {surah && (
              <span className="arabic text-xl" lang="ar" dir="rtl" aria-hidden="true">
                {surah.arabic}
              </span>
            )}
            <ChevronDown size={18} className="text-muted" aria-hidden="true" />
          </button>
        </div>

        {surah && (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-sm font-bold">Pilih ayat</span>
              <div role="radiogroup" aria-label="Pilih ayat" className="grid grid-cols-3 gap-1 rounded-full border border-border bg-bg p-1">
                {MODES.map((m) => (
                  <button
                    key={m.value}
                    type="button"
                    role="radio"
                    aria-checked={mode === m.value}
                    onClick={() => setMode(m.value)}
                    className={cx(
                      "h-10 rounded-full text-sm font-bold transition",
                      mode === m.value ? "bg-primary text-primary-ink shadow-sm dark:bg-accent dark:text-[#0F3D2E]" : "text-muted hover:text-ink",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {mode === "ayat" && <Stepper label="Ayat" value={from} min={1} max={surah.ayatCount} onChange={setFrom} />}
            {mode === "rentang" && (
              <div className="grid grid-cols-2 gap-3">
                <Stepper
                  label="Dari"
                  value={from}
                  min={1}
                  max={surah.ayatCount}
                  onChange={(v) => {
                    setFrom(v);
                    if (to < v) setTo(v);
                  }}
                />
                <Stepper label="Sampai" value={Math.max(from, to)} min={from} max={surah.ayatCount} onChange={setTo} />
              </div>
            )}

            {range && <Preview range={range} />}

            {check && (
              <Alert tone={check.kind === "master" ? "info" : "error"}>
                <span data-testid="form-check">{check.text}</span>
              </Alert>
            )}
            {!check && overlapsNow.length > 0 && (
              <p className="flex items-start gap-2 text-sm text-pending" data-testid="overlap-hint">
                <TriangleAlert size={16} className="mt-0.5 flex-none" aria-hidden="true" />
                Tumpang tindih dengan {overlapsNow.map(formatHafalan).join(", ")} {isAdmin ? "di Master" : "di daftarmu"}.
              </p>
            )}
            {error && <Alert>{error}</Alert>}

            {check?.kind === "master" ? (
              <Button type="submit" size="lg" loading={busy} icon={<Plus size={18} aria-hidden="true" />}>
                Tambahkan sekarang
              </Button>
            ) : (
              <Button
                type="submit"
                size="lg"
                loading={busy}
                disabled={check?.kind === "blocked"}
                icon={isAdmin ? <Plus size={18} aria-hidden="true" /> : <Send size={17} aria-hidden="true" />}
              >
                {isAdmin ? "Tambahkan ke Master" : "Ajukan"}
              </Button>
            )}
          </>
        )}
      </form>

      <SurahPicker open={pickerOpen} onClose={() => setPickerOpen(false)} onPick={pick} />

      <Dialog
        open={!!overlap}
        onClose={() => setOverlap(null)}
        title="Rentang ini tumpang tindih"
        footer={
          <>
            <Button variant="secondary" onClick={() => setOverlap(null)}>
              Batal
            </Button>
            <Button
              loading={busy}
              onClick={async () => {
                setOverlap(null);
                await submit(true);
              }}
            >
              {isAdmin ? "Tetap tambahkan" : "Tetap ajukan"}
            </Button>
          </>
        }
      >
        <p className="text-[15px] text-muted">
          {range && <strong className="text-ink">{formatHafalan(range)}</strong>} beririsan dengan {isAdmin ? "item Master" : "hafalan di daftarmu"}:
        </p>
        <ul className="list-disc pl-5 text-[15px]">
          {overlap?.map((o) => (
            <li key={`${o.surah}-${o.ayatStart}-${o.ayatEnd}`}>{formatHafalan(o)}</li>
          ))}
        </ul>
      </Dialog>
    </main>
  );
}

/** Input angka dengan tombol − / +, dibatasi min…max; keyboard angka di iPhone. */
function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const id = useId();
  // Teks yang sedang diketik hanya disimpan selama input fokus; selain itu selalu = value.
  // (Tanpa useEffect penyelaras: perubahan dari stepper lain tidak bisa menimpa ketikan.)
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (v: number) => Math.min(max, Math.max(min, Number.isFinite(v) ? Math.round(v) : min));
  const commit = (raw: string) => {
    setDraft(null);
    const v = clamp(Number(raw));
    if (v !== value) onChange(v);
  };
  const stepBtn = "flex size-11 flex-none items-center justify-center rounded-full border border-border bg-surface hover:bg-bg disabled:opacity-40";
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <div className="flex items-center gap-1.5">
        <button type="button" className={stepBtn} aria-label={`${label} kurangi`} disabled={value <= min} onClick={() => onChange(clamp(value - 1))}>
          <Minus size={16} aria-hidden="true" />
        </button>
        <input
          id={id}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="off"
          value={draft ?? String(value)}
          onFocus={() => setDraft(String(value))}
          onChange={(e) => {
            const raw = e.target.value.replace(/\D/g, "").slice(0, 3);
            setDraft(raw);
            const v = Number(raw);
            if (raw && v >= min && v <= max) onChange(v);
          }}
          onBlur={(e) => commit(e.target.value)}
          className="h-12 w-full min-w-0 rounded-xl border border-border bg-surface px-2 text-center text-lg font-bold text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:border-accent"
          aria-describedby={`${id}-range`}
        />
        <button type="button" className={stepBtn} aria-label={`${label} tambah`} disabled={value >= max} onClick={() => onChange(clamp(value + 1))}>
          <Plus size={16} aria-hidden="true" />
        </button>
      </div>
      <span id={`${id}-range`} className="sr-only">
        {min}–{max}
      </span>
    </div>
  );
}

/** Ringkasan rentang + potongan teks Arab ayat pertama (§4.6 langkah 3). */
function Preview({ range }: { range: AyatRange }) {
  const [arab, setArab] = useState<string | null>(null);
  const count = range.ayatEnd - range.ayatStart + 1;
  useEffect(() => {
    setArab(null);
    let alive = true;
    const t = setTimeout(() => {
      api<SurahText>(`/quran/surah/${range.surah}?from=${range.ayatStart}&to=${range.ayatStart}`)
        .then((d) => alive && setArab(d.ayat[0]?.arab ?? ""))
        .catch(() => alive && setArab(""));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [range.surah, range.ayatStart]);
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-bg p-4" data-testid="preview">
      <p className="font-bold">
        {formatHafalan(range)} <span className="font-normal text-muted">· {count} ayat</span>
      </p>
      <p className="arabic line-clamp-2 min-h-[2.5em] text-right text-2xl leading-[1.9]" lang="ar" dir="rtl">
        {arab === null ? <span className="inline-block h-6 w-2/3 animate-pulse rounded bg-track align-middle" aria-hidden="true" /> : arab}
      </p>
      {count > 50 && (
        <p className="flex items-start gap-2 text-xs text-muted">
          <Info size={14} className="mt-0.5 flex-none" aria-hidden="true" />
          Rentang panjang: audio Putar Semua diunduh bertahap sambil diputar.
        </p>
      )}
    </div>
  );
}

/** Daftar 114 surat dengan pencarian longgar (nama Latin, nomor, nama Arab, arti). */
function SurahPicker({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (s: Surah) => void }) {
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const results = useMemo(() => searchSurahs(q), [q]);
  useEffect(() => {
    if (open) setQ("");
  }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title="Pilih surat" initialFocusRef={inputRef}>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Cari nama, nomor, atau arti surat"
          aria-label="Cari surat"
          className="h-12 w-full rounded-xl border border-border bg-surface pl-11 pr-4 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:border-accent"
        />
      </div>
      <ul className="-mx-2 max-h-[55dvh] overflow-y-auto" aria-label="Daftar surat" data-testid="surah-list">
        {results.map((s) => (
          <li key={s.number}>
            <button type="button" onClick={() => onPick(s)} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-bg">
              <span className="flex size-9 flex-none items-center justify-center rounded-lg bg-bg text-sm font-bold">{s.number}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">{s.name}</span>
                <span className="block truncate text-xs text-muted">
                  {s.meaning} · {s.ayatCount} ayat
                </span>
              </span>
              <span className="arabic text-xl" lang="ar" dir="rtl">
                {s.arabic}
              </span>
            </button>
          </li>
        ))}
        {results.length === 0 && <li className="px-2 py-6 text-center text-sm text-muted">Surat tidak ditemukan.</li>}
      </ul>
    </Dialog>
  );
}
