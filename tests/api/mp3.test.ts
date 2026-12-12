import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { concatMp3, parseMp3, readHeader, repairFrames, silenceFrames } from "../../src/app/lib/mp3";

/** File uji dibuat dengan ffmpeg (tests/fixtures/audio/README.md). */
function fixture(name: string): Uint8Array {
  const b64 = env.TEST_AUDIO![name];
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

describe("penggabung MP3 (Putar Semua, §6)", () => {
  it("mengambil frame audio saja: ID3v2/ID3v1 & header Xing dibuang, jumlah frame sama dengan ffprobe", () => {
    const a = parseMp3(fixture("tone-a.mp3"));
    const b = parseMp3(fixture("tone-b.mp3"));
    const c = parseMp3(fixture("tone-c.mp3"));
    expect([a.frames, b.frames, c.frames]).toEqual([17, 21, 13]); // ffprobe -count_frames
    expect(a.first).toMatchObject({ version: 3, sampleRate: 44100, bitrate: 128000, samples: 1152 });
    expect(a.duration).toBeCloseTo((17 * 1152) / 44100, 6);
    // Data dimulai tepat di header frame dan tidak mengandung tag
    for (const m of [a, b, c]) {
      expect(readHeader(m.data, 0)).not.toBeNull();
      const text = new TextDecoder("latin1").decode(m.data);
      expect(text).not.toContain("TAG");
      expect(text).not.toContain("Xing");
      expect(text).not.toContain("Info");
    }
  });

  it("frame hening berformat sama dengan panjang yang tepat", () => {
    const a = parseMp3(fixture("tone-a.mp3"));
    const s = silenceFrames(a.header, 0.3);
    expect(s.frames).toBe(11); // 0.3 dtk / 26,12 ms
    const h = readHeader(s.data, 0)!;
    expect(h).toMatchObject({ sampleRate: 44100, bitrate: 128000, padding: 0 });
    expect(s.data.length).toBe(11 * h.length);
    expect(s.duration).toBeCloseTo((11 * 1152) / 44100, 6);
  });

  it("menggabungkan ayat menjadi satu MP3 dengan jeda pendek dan tabel waktu per ayat", () => {
    const items = [
      { n: 1, mp3: parseMp3(fixture("tone-a.mp3")) },
      { n: 2, mp3: parseMp3(fixture("tone-b.mp3")) },
      { n: 3, mp3: parseMp3(fixture("tone-c.mp3")) },
    ];
    const r = concatMp3(items, 0.3);
    const gap = (11 * 1152) / 44100;
    const dur = (f: number) => (f * 1152) / 44100;
    expect(r.segments.map((s) => s.n)).toEqual([1, 2, 3]);
    expect(r.segments[0].start).toBe(0);
    expect(r.segments[1].start).toBeCloseTo(dur(17) + gap, 6);
    expect(r.segments[2].start).toBeCloseTo(dur(17 + 21) + 2 * gap, 6);
    expect(r.duration).toBeCloseTo(dur(17 + 21 + 13) + 3 * gap, 6);

    // Hasilnya rangkaian frame valid tanpa celah: 51 frame audio + 33 frame hening
    const out = new Uint8Array(r.bytes);
    let o = 0;
    for (const p of r.parts) {
      out.set(p, o);
      o += p.length;
    }
    expect(parseMp3(out).frames).toBe(51 + 33);
  });

  it("frame potongan yang merujuk reservoir sebelum awal file dinetralkan (sumber bunyi cetek)", () => {
    // Tiru file CDN: potong tone-b mulai frame ke-8, yang main_data_begin-nya > 0.
    const raw = parseMp3(fixture("tone-b.mp3"), { repair: false }).data;
    const offsets = frameOffsets(raw);
    expect(mainDataBegin(raw, offsets[8])).toBeGreaterThan(0);
    const cut = raw.slice(offsets[8]);
    const before = frameOffsets(cut).map((o) => mainDataBegin(cut, o));
    const { neutralized } = repairFrames(cut, 0, 0);
    expect(neutralized).toBeGreaterThan(0);
    // Frame yang dinetralkan: side-info nol (decoder mengeluarkan hening, bukan noise)
    const after = frameOffsets(cut);
    expect([...cut.subarray(4, 4 + 17)].every((x) => x === 0)).toBe(true);
    // Setiap frame yang tersisa hanya merujuk data yang ada di file ini
    let reservoir = 0;
    for (const [k, o] of after.entries()) {
      const h = readHeader(cut, o)!;
      const mdb = mainDataBegin(cut, o);
      if (mdb !== 0 || before[k] === 0) expect(mdb).toBeLessThanOrEqual(reservoir);
      reservoir += h.length - 4 - 17;
    }
    // File utuh dari encoder tidak disentuh
    expect(repairFrames(parseMp3(fixture("tone-a.mp3"), { repair: false }).data, 0, 0).neutralized).toBe(0);
  });

  it("awal dan akhir tiap ayat diberi fade lewat global_gain, bagian tengah tidak berubah", () => {
    const raw = parseMp3(fixture("tone-b.mp3"), { repair: false }).data;
    const fixed = parseMp3(fixture("tone-b.mp3")).data;
    const gains = (d: Uint8Array) => frameOffsets(d).flatMap((o) => [gain(d, o, 0), gain(d, o, 1)]);
    const g0 = gains(raw);
    const g1 = gains(fixed);
    expect(g1.length).toBe(g0.length);
    const drop = g0.map((g, k) => g - g1[k]);
    expect(drop[0]).toBe(Math.min(40, g0[0])); // granule pertama hampir senyap
    expect(drop[drop.length - 1]).toBe(Math.min(40, g0[g0.length - 1])); // granule terakhir hampir senyap
    expect(drop[1]).toBeLessThan(drop[0]);
    expect(drop[drop.length - 2]).toBeLessThan(drop[drop.length - 1]);
    expect(drop.slice(6, -12).every((x) => x === 0)).toBe(true);
    expect(drop.every((x) => x >= 0)).toBe(true);
  });

  it("menolak data yang bukan MP3", () => {
    expect(() => parseMp3(new TextEncoder().encode("<html>bukan audio</html>"))).toThrow();
  });
});

/** Posisi awal tiap frame dalam data yang sudah bersih (tanpa tag). */
function frameOffsets(d: Uint8Array): number[] {
  const out: number[] = [];
  for (let at = 0; at + 4 <= d.length; ) {
    const h = readHeader(d, at);
    if (!h) break;
    out.push(at);
    at += h.length;
  }
  return out;
}

/** main_data_begin (9 bit) frame MPEG-1 tanpa CRC. */
function mainDataBegin(d: Uint8Array, at: number): number {
  return (d[at + 4] << 1) | (d[at + 5] >> 7);
}

/** global_gain granule g, frame MPEG-1 mono tanpa CRC: side-info 18 bit awal + 59 bit per granule, offset 21. */
function gain(d: Uint8Array, at: number, g: number): number {
  const pos = (at + 4) * 8 + 18 + g * 59 + 21;
  let v = 0;
  for (let k = 0; k < 8; k++) v = (v << 1) | ((d[(pos + k) >> 3] >> (7 - ((pos + k) & 7))) & 1);
  return v;
}
