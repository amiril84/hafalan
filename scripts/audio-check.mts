/**
 * Cek audio gabungan Putar Semua dengan audio ASLI dari sumber qari (lihat docs/AUDIO-LESSONS.md).
 *
 *   NODE_USE_ENV_PROXY=1 node --experimental-strip-types scripts/audio-check.mts <qari> <surah> <dari>-<sampai> [--out file.mp3]
 *   contoh: npm run audio:check -- sudais 3 130-136
 *
 * Yang dicek:
 *  1. Format semua file ayat seragam (versi MPEG, sample rate, mono/stereo). Kalau campur, decoder bisa rusak.
 *  2. Hasil gabungan bisa didekode ffmpeg tanpa galat.
 *  3. Tidak ada klik di sambungan: lonjakan sampel (|selisih|) di ±60 ms sekitar tiap sambungan tidak
 *     boleh melebihi lonjakan normal bacaan (persentil 99,99 seluruh file) dan tidak boleh clipping.
 * Sebagai pembanding juga diukur gabungan TANPA perbaikan (repair: false).
 * Butuh ffmpeg di PATH. Keluar dengan kode 1 bila ada yang gagal.
 */
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { concatMp3, GAP_SECONDS, parseMp3, type ParsedMp3 } from "../src/app/lib/mp3.ts";
import { QARIS, isQariId } from "../src/shared/qari.ts";

const RATE = 44100;
const WINDOW = 0.06;

const args = process.argv.slice(2);
const outAt = args.indexOf("--out");
const out = outAt >= 0 ? args.splice(outAt, 2)[1] : null;
const [qari, surahArg, range] = args;
if (!isQariId(qari) || !surahArg || !range) {
  console.error(`Pakai: audio-check <${Object.keys(QARIS).join("|")}> <surah> <dari>-<sampai> [--out file.mp3]`);
  process.exit(2);
}
const surah = Number(surahArg);
const [from, to = from] = range.split("-").map(Number);

let failed = false;
const fail = (msg: string) => {
  failed = true;
  console.log(`  GAGAL: ${msg}`);
};

console.log(`Qari ${QARIS[qari].short}, surat ${surah} ayat ${from}-${to}`);
const raw: Array<{ n: number; buf: Uint8Array }> = [];
for (let n = from; n <= to; n++) {
  const url = QARIS[qari].source(surah, n);
  const res = await fetch(url);
  if (!res.ok) {
    fail(`unduh ${url} → HTTP ${res.status}`);
    continue;
  }
  raw.push({ n, buf: new Uint8Array(await res.arrayBuffer()) });
}

// 1. Format per ayat
const fmt = (m: ParsedMp3) => `MPEG${m.first.version === 3 ? "1" : m.first.version === 2 ? "2" : "2.5"} ${m.first.sampleRate} Hz ${m.first.channelMode === 3 ? "mono" : "stereo"}`;
const plain = raw.map(({ n, buf }) => ({ n, mp3: parseMp3(buf, { repair: false }) }));
const fixed = raw.map(({ n, buf }) => ({ n, mp3: parseMp3(buf) }));
for (const { n, mp3 } of plain) {
  const d = mp3.data;
  const crc = (d[1] & 1) === 0 ? 2 : 0;
  const mdb = mp3.first.version === 3 ? (d[4 + crc] << 1) | (d[5 + crc] >> 7) : d[4 + crc];
  console.log(`  ayat ${n}: ${fmt(mp3)} ${mp3.first.bitrate / 1000} kbps, ${mp3.frames} frame, ${mp3.duration.toFixed(2)} dtk, main_data_begin frame pertama = ${mdb}${mdb > 0 ? " (potongan rekaman: perlu dinetralkan)" : ""}`);
}
const formats = new Set(plain.map(({ mp3 }) => fmt(mp3)));
if (formats.size > 1) fail(`format campur dalam satu gabungan: ${[...formats].join(" / ")}`);

// 2 & 3. Gabung, dekode, ukur sambungan
function decode(bytes: Uint8Array): { pcm: Float32Array; errors: string } {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", "pipe:0", "-ac", "1", "-ar", String(RATE), "-f", "s16le", "pipe:1"], { input: bytes, maxBuffer: 1 << 30 });
  if (r.error) throw r.error;
  const s16 = new Int16Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 1);
  return { pcm: Float32Array.from(s16, (v) => v / 32768), errors: r.stderr.toString().trim() };
}

function measure(label: string, items: typeof fixed) {
  const r = concatMp3(items, GAP_SECONDS);
  const bytes = new Uint8Array(r.bytes);
  let o = 0;
  for (const p of r.parts) {
    bytes.set(p, o);
    o += p.length;
  }
  const { pcm, errors } = decode(bytes);
  const diff = new Float32Array(Math.max(0, pcm.length - 1));
  for (let i = 1; i < pcm.length; i++) diff[i - 1] = Math.abs(pcm[i] - pcm[i - 1]);
  const sorted = Float32Array.from(diff).sort();
  const normal = sorted[Math.floor(sorted.length * 0.9999)] ?? 0;
  // Sambungan: akhir suara tiap ayat dan awal ayat berikutnya
  const joints: number[] = [];
  r.segments.forEach((s, k) => {
    const audioEnd = s.start + items[k].mp3.duration;
    if (k < r.segments.length - 1) joints.push(audioEnd, s.end);
  });
  let worstDiff = 0;
  let worstPeak = 0;
  for (const t of joints) {
    const a = Math.max(0, Math.floor((t - WINDOW) * RATE));
    const b = Math.min(diff.length, Math.ceil((t + WINDOW) * RATE));
    for (let i = a; i < b; i++) {
      worstDiff = Math.max(worstDiff, diff[i]);
      worstPeak = Math.max(worstPeak, Math.abs(pcm[i]));
    }
  }
  console.log(
    `  ${label}: ${r.duration.toFixed(2)} dtk, ${(r.bytes / 1048576).toFixed(2)} MB, ${joints.length / 2} sambungan; ` +
      `lonjakan terbesar di sambungan ${worstDiff.toFixed(3)} (normal bacaan ${normal.toFixed(3)}), puncak ${worstPeak.toFixed(3)}` +
      (errors ? `; galat ffmpeg: ${errors.split("\n")[0]}` : ""),
  );
  return { bytes, errors, worstDiff, worstPeak, normal };
}

console.log("Hasil gabungan:");
measure("tanpa perbaikan (pembanding)", plain);
const res = measure("dengan perbaikan (yang dipakai aplikasi)", fixed);
if (res.errors) fail("ffmpeg melaporkan galat saat mendekode hasil gabungan");
if (res.worstPeak >= 0.99) fail("clipping di sekitar sambungan");
if (res.worstDiff > res.normal) fail("ada klik di sambungan (lonjakan melebihi lonjakan normal bacaan)");
if (out) {
  writeFileSync(out, res.bytes);
  console.log(`  ditulis ke ${out}`);
}
console.log(failed ? "HASIL: GAGAL" : "HASIL: LULUS");
process.exit(failed ? 1 : 0);
