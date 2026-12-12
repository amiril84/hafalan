// Menghasilkan src/shared/tafsir-groups.ts: kelompok ayat yang dibahas sekaligus pada edisi tafsir
// spa5k/tafsir_api (Al-Mukhtashar & As-Sa'di), dari rilis yang dikunci di TAFSIR_API_VERSION.
// Dalam dataset, ayat yang dibahas bersama berisi teks yang persis sama; Worker mengambil tafsir per
// ayat (file kecil), jadi kelompoknya dihitung di sini sekali saja.
// Jalankan: node scripts/gen-tafsir-groups.mjs   (butuh akses ke raw.githubusercontent.com)
import { readFileSync, writeFileSync } from "node:fs";

const shared = readFileSync(new URL("../src/shared/tafsir.ts", import.meta.url), "utf8");
const version = /TAFSIR_API_VERSION = "([^"]+)"/.exec(shared)?.[1];
if (!version) throw new Error("TAFSIR_API_VERSION tidak ditemukan di src/shared/tafsir.ts");
const editions = { mukhtashar: "indonesian-mokhtasar", saadi: "id-tafsir-as-saadi" };
const surahsSrc = readFileSync(new URL("../src/shared/surahs.ts", import.meta.url), "utf8");
const counts = [...surahsSrc.matchAll(/^\s*\[(\d+), "[^"]*", "[^"]*", (\d+),/gm)].map((m) => Number(m[2]));
if (counts.length !== 114) throw new Error("Daftar surat tidak lengkap");

async function get(url) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(url);
    if (res.ok) return res.json();
    if (attempt >= 3) throw new Error(`${url}: HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
  }
}

const out = {};
const empty = {};
for (const [source, edition] of Object.entries(editions)) {
  out[source] = {};
  empty[source] = {};
  let groupsTotal = 0;
  for (let s = 1; s <= 114; s++) {
    const rows = await get(`https://raw.githubusercontent.com/spa5k/tafsir_api/${version}/tafsir/${edition}/${s}.json`);
    const byAyat = new Map(rows.map((r) => [r.ayah, r.text ?? ""]));
    const groups = [];
    let prev = null;
    for (let a = 1; a <= counts[s - 1]; a++) {
      const text = byAyat.get(a) ?? "";
      if (!text.trim()) {
        // Ayat tanpa tafsir di sumber (dicatat dataset di empty_ayahs.json).
        (empty[source][s] ??= []).push(a);
        prev = null;
        continue;
      }
      if (text === prev) groups[groups.length - 1][1] = a;
      else groups.push([a, a]);
      prev = text;
    }
    const multi = groups.filter(([f, t]) => t > f);
    if (multi.length) out[source][s] = multi;
    groupsTotal += multi.length;
    process.stdout.write(`\r${source} surat ${s}/114`);
  }
  const emptyTotal = Object.values(empty[source]).reduce((n, a) => n + a.length, 0);
  console.log(`\n${source}: ${groupsTotal} kelompok multi-ayat, ${emptyTotal} ayat tanpa tafsir`);
}

const fmt = (m) =>
  Object.entries(m)
    .map(([s, g]) => `    ${s}: [${g.map(([f, t]) => `[${f}, ${t}]`).join(", ")}],`)
    .join("\n");
const fmtList = (m) =>
  Object.entries(m)
    .map(([s, a]) => `    ${s}: [${a.join(", ")}],`)
    .join("\n");
const file = `/**
 * Kelompok ayat yang dibahas sekaligus (teks tafsirnya sama) pada edisi spa5k/tafsir_api ${version}.
 * Hanya kelompok berisi lebih dari satu ayat; ayat lain berdiri sendiri.
 *
 * File ini DIHASILKAN oleh scripts/gen-tafsir-groups.mjs — jangan diedit manual.
 */
export const TAFSIR_GROUPS: Record<"mukhtashar" | "saadi", Record<number, Array<[number, number]>>> = {
  mukhtashar: {
${fmt(out.mukhtashar)}
  },
  saadi: {
${fmt(out.saadi)}
  },
};

/** Ayat yang tidak punya teks tafsir di edisi tersebut (empty_ayahs.json pada dataset). */
export const TAFSIR_EMPTY: Record<"mukhtashar" | "saadi", Record<number, number[]>> = {
  mukhtashar: {
${fmtList(empty.mukhtashar)}
  },
  saadi: {
${fmtList(empty.saadi)}
  },
};
`;
writeFileSync(new URL("../src/shared/tafsir-groups.ts", import.meta.url), file);
console.log("src/shared/tafsir-groups.ts diperbarui.");
