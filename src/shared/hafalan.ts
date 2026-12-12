import { getSurah } from "./surahs";

/** Rentang hafalan: satu surat dengan ayat awal–akhir (inklusif). */
export interface AyatRange {
  surah: number;
  ayatStart: number;
  ayatEnd: number;
}

const EN_DASH = "–";

export function ayatCount(r: Pick<AyatRange, "ayatStart" | "ayatEnd">): number {
  return r.ayatEnd - r.ayatStart + 1;
}

/** true jika rentang mencakup satu surat penuh. */
export function isFullSurah(r: AyatRange): boolean {
  const s = getSurah(r.surah);
  return !!s && r.ayatStart === 1 && r.ayatEnd === s.ayatCount;
}

/** "183-188" atau "255" — dipakai di URL `/hafalan/:surat/:rentang`. */
export function rangeSlug(r: Pick<AyatRange, "ayatStart" | "ayatEnd">): string {
  return r.ayatStart === r.ayatEnd ? String(r.ayatStart) : `${r.ayatStart}-${r.ayatEnd}`;
}

/** Kebalikan dari `rangeSlug`. Mengembalikan null jika format tidak valid. */
export function parseRangeSlug(slug: string): { ayatStart: number; ayatEnd: number } | null {
  const m = /^(\d{1,3})(?:-(\d{1,3}))?$/.exec(slug);
  if (!m) return null;
  const ayatStart = Number(m[1]);
  const ayatEnd = m[2] === undefined ? ayatStart : Number(m[2]);
  if (ayatStart < 1 || ayatEnd < ayatStart) return null;
  return { ayatStart, ayatEnd };
}

/** "183–188" atau "255". */
export function formatAyat(r: Pick<AyatRange, "ayatStart" | "ayatEnd">): string {
  return r.ayatStart === r.ayatEnd ? String(r.ayatStart) : `${r.ayatStart}${EN_DASH}${r.ayatEnd}`;
}

/** "Al-Baqarah 183–188" — judul hafalan untuk dialog, email, breadcrumb. */
export function formatHafalan(r: AyatRange): string {
  const s = getSurah(r.surah);
  return `${s?.name ?? `Surat ${r.surah}`} ${formatAyat(r)}`;
}

/** Label rentang di card: "Ayat 183–188", "Ayat 255", atau "Satu surat · 30 ayat" (§4.3). */
export function formatRangeLabel(r: AyatRange): string {
  if (isFullSurah(r)) return `Satu surat · ${ayatCount(r)} ayat`;
  return `Ayat ${formatAyat(r)}`;
}

/** Validasi rentang terhadap jumlah ayat surat. null = valid, selain itu pesan galat. */
export function validateRange(r: AyatRange): string | null {
  const s = getSurah(r.surah);
  if (!s) return "Nomor surat harus 1–114.";
  if (!Number.isInteger(r.ayatStart) || !Number.isInteger(r.ayatEnd)) return "Nomor ayat harus bilangan bulat.";
  if (r.ayatStart < 1 || r.ayatEnd > s.ayatCount) return `Ayat harus di antara 1 dan ${s.ayatCount} untuk ${s.name}.`;
  if (r.ayatEnd < r.ayatStart) return "Ayat akhir tidak boleh lebih kecil dari ayat awal.";
  return null;
}

export function sameRange(a: AyatRange, b: AyatRange): boolean {
  return a.surah === b.surah && a.ayatStart === b.ayatStart && a.ayatEnd === b.ayatEnd;
}

/** true jika dua rentang di surat yang sama saling beririsan (termasuk sama persis). */
export function rangesOverlap(a: AyatRange, b: AyatRange): boolean {
  return a.surah === b.surah && a.ayatStart <= b.ayatEnd && b.ayatStart <= a.ayatEnd;
}

/** Urutan tampil: nomor surat naik, lalu ayat awal naik (lalu ayat akhir). */
export function compareRange(a: AyatRange, b: AyatRange): number {
  return a.surah - b.surah || a.ayatStart - b.ayatStart || a.ayatEnd - b.ayatEnd;
}
