/**
 * Kelompok ayat yang dibahas sekaligus (teks tafsirnya sama) pada edisi spa5k/tafsir_api v1.2.3.
 * Hanya kelompok berisi lebih dari satu ayat; ayat lain berdiri sendiri.
 *
 * File ini DIHASILKAN oleh scripts/gen-tafsir-groups.mjs — jangan diedit manual.
 */
export const TAFSIR_GROUPS: Record<"mukhtashar", Record<number, Array<[number, number]>>> = {
  mukhtashar: {
    2: [[3, 4]],
    3: [[3, 4]],
    4: [[66, 68], [98, 99]],
    11: [[54, 55]],
    14: [[49, 50]],
    23: [[55, 56]],
    36: [[26, 27]],
    37: [[22, 23], [151, 152], [165, 166], [167, 170], [171, 173]],
    42: [[1, 2], [49, 50]],
    56: [[51, 52], [90, 91]],
    59: [[22, 23]],
    79: [[40, 41]],
    107: [[4, 5]],
  },
};

/** Ayat yang tidak punya teks tafsir di edisi tersebut (empty_ayahs.json pada dataset). */
export const TAFSIR_EMPTY: Record<"mukhtashar", Record<number, number[]>> = {
  mukhtashar: {

  },
};
