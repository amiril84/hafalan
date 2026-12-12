// Menghasilkan src/shared/surahs.ts dari equran.id API v2 `GET /surat`.
// Jalankan: node scripts/gen-surahs.mjs
import { writeFileSync, readFileSync } from "node:fs";

const res = await fetch("https://equran.id/api/v2/surat");
if (!res.ok) throw new Error(`equran.id: HTTP ${res.status}`);
const { data } = await res.json();
if (data.length !== 114) throw new Error(`Jumlah surat tidak 114: ${data.length}`);

const rows = data
  .map((s) =>
    `  [${[
      s.nomor,
      JSON.stringify(s.namaLatin),
      JSON.stringify(s.nama),
      s.jumlahAyat,
      s.tempatTurun === "Mekah" ? '"M"' : '"D"',
      JSON.stringify(s.arti),
    ].join(", ")}],`,
  )
  .join("\n");

const path = new URL("../src/shared/surahs.ts", import.meta.url);
const current = readFileSync(path, "utf8");
const next = current.replace(/const ROWS: Row\[\] = \[\n[\s\S]*?\n\];/, `const ROWS: Row[] = [\n${rows}\n];`);
writeFileSync(path, next);
console.log("src/shared/surahs.ts diperbarui (114 surat).");
