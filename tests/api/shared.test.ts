import { describe, expect, it } from "vitest";
import {
  compareRange, formatHafalan, formatRangeLabel, parseRangeSlug, rangeSlug, rangesOverlap, validateRange,
} from "../../src/shared/hafalan";
import { getSurah, SURAHS } from "../../src/shared/surahs";

describe("data 114 surat", () => {
  it("lengkap, berurutan, dan total 6236 ayat", () => {
    expect(SURAHS).toHaveLength(114);
    SURAHS.forEach((s, i) => expect(s.number).toBe(i + 1));
    expect(SURAHS.reduce((n, s) => n + s.ayatCount, 0)).toBe(6236);
  });
  it("getSurah", () => {
    expect(getSurah(2)).toMatchObject({ name: "Al-Baqarah", ayatCount: 286, place: "Madaniyah" });
    expect(getSurah(67)).toMatchObject({ name: "Al-Mulk", ayatCount: 30, place: "Makkiyah" });
    expect(getSurah(0)).toBeUndefined();
    expect(getSurah(115)).toBeUndefined();
  });
});

describe("helper rentang", () => {
  it("format label card & judul", () => {
    expect(formatRangeLabel({ surah: 2, ayatStart: 183, ayatEnd: 188 })).toBe("Ayat 183–188");
    expect(formatRangeLabel({ surah: 2, ayatStart: 255, ayatEnd: 255 })).toBe("Ayat 255");
    expect(formatRangeLabel({ surah: 67, ayatStart: 1, ayatEnd: 30 })).toBe("Satu surat · 30 ayat");
    expect(formatHafalan({ surah: 67, ayatStart: 1, ayatEnd: 30 })).toBe("Al-Mulk 1–30");
  });
  it("slug URL bolak-balik", () => {
    expect(rangeSlug({ ayatStart: 183, ayatEnd: 188 })).toBe("183-188");
    expect(rangeSlug({ ayatStart: 255, ayatEnd: 255 })).toBe("255");
    expect(parseRangeSlug("183-188")).toEqual({ ayatStart: 183, ayatEnd: 188 });
    expect(parseRangeSlug("255")).toEqual({ ayatStart: 255, ayatEnd: 255 });
    for (const bad of ["", "0", "5-3", "a-b", "1-", "-2", "1--2", "1234"]) expect(parseRangeSlug(bad)).toBeNull();
  });
  it("validasi terhadap jumlah ayat", () => {
    expect(validateRange({ surah: 2, ayatStart: 1, ayatEnd: 286 })).toBeNull();
    expect(validateRange({ surah: 2, ayatStart: 1, ayatEnd: 287 })).toMatch(/1 dan 286/);
    expect(validateRange({ surah: 115, ayatStart: 1, ayatEnd: 1 })).toMatch(/1–114/);
    expect(validateRange({ surah: 2, ayatStart: 10, ayatEnd: 5 })).not.toBeNull();
  });
  it("tumpang tindih & urutan", () => {
    expect(rangesOverlap({ surah: 2, ayatStart: 183, ayatEnd: 188 }, { surah: 2, ayatStart: 188, ayatEnd: 190 })).toBe(true);
    expect(rangesOverlap({ surah: 2, ayatStart: 183, ayatEnd: 188 }, { surah: 2, ayatStart: 189, ayatEnd: 190 })).toBe(false);
    expect(rangesOverlap({ surah: 2, ayatStart: 1, ayatEnd: 5 }, { surah: 3, ayatStart: 1, ayatEnd: 5 })).toBe(false);
    const list = [{ surah: 3, ayatStart: 1, ayatEnd: 2 }, { surah: 2, ayatStart: 255, ayatEnd: 255 }, { surah: 2, ayatStart: 183, ayatEnd: 188 }];
    expect(list.sort(compareRange).map((r) => `${r.surah}:${r.ayatStart}`)).toEqual(["2:183", "2:255", "3:1"]);
  });
});
