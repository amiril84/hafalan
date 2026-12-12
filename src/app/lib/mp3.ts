/**
 * Penggabung MP3 tanpa encode ulang (setara `ffmpeg -f concat -c copy`), dipakai Putar Semua (§6):
 * frame audio tiap ayat disambung, tag ID3 dan header Xing/Info/VBRI dibuang, lalu disisipkan
 * frame hening berformat sama sebagai jeda pendek antar-ayat. Hasilnya satu file MP3 utuh
 * sehingga pemutaran mulus dan tetap berjalan saat layar terkunci.
 */

const BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const SAMPLE_RATES: Record<number, number[]> = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

export interface FrameHeader {
  /** 3 = MPEG-1, 2 = MPEG-2, 0 = MPEG-2.5 */
  version: number;
  bitrate: number;
  sampleRate: number;
  padding: number;
  channelMode: number;
  /** Panjang frame dalam byte. */
  length: number;
  samples: number;
}

/** Baca header frame MPEG Layer III di posisi i; null bila bukan header valid. */
export function readHeader(b: Uint8Array, i: number): FrameHeader | null {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const version = (b[i + 1] >> 3) & 3;
  const layer = (b[i + 1] >> 1) & 3;
  const bri = b[i + 2] >> 4;
  const sri = (b[i + 2] >> 2) & 3;
  if (version === 1 || layer !== 1 || bri === 0 || bri === 15 || sri === 3) return null;
  const bitrate = (version === 3 ? BITRATES_V1 : BITRATES_V2)[bri] * 1000;
  const sampleRate = SAMPLE_RATES[version][sri];
  const padding = (b[i + 2] >> 1) & 1;
  const samples = version === 3 ? 1152 : 576;
  const length = Math.floor(((samples / 8) * bitrate) / sampleRate) + padding;
  return { version, bitrate, sampleRate, padding, channelMode: b[i + 3] >> 6, length, samples };
}

/** Offset data side-info → posisi penanda Xing/Info dalam frame pertama. */
function xingOffset(h: FrameHeader): number {
  const mono = h.channelMode === 3;
  if (h.version === 3) return 4 + (mono ? 17 : 32);
  return 4 + (mono ? 9 : 17);
}

function isInfoFrame(b: Uint8Array, i: number, h: FrameHeader): boolean {
  const tag = (o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  const x = i + xingOffset(h);
  if (x + 4 <= b.length && (tag(x) === "Xing" || tag(x) === "Info")) return true;
  return i + 40 <= b.length && tag(i + 36) === "VBRI";
}

export interface ParsedMp3 {
  /** Byte frame audio saja (tanpa ID3 / Xing). */
  data: Uint8Array;
  frames: number;
  /** Durasi dalam detik. */
  duration: number;
  /** Header frame audio pertama (4 byte) sebagai acuan frame hening. */
  header: Uint8Array;
  first: FrameHeader;
}

/** Ambil frame audio dari satu file MP3. Melempar galat bila tidak ada frame valid. */
export function parseMp3(input: ArrayBuffer | Uint8Array): ParsedMp3 {
  const b = input instanceof Uint8Array ? input : new Uint8Array(input);
  let i = 0;
  // ID3v2 (bisa lebih dari satu)
  while (i + 10 <= b.length && b[i] === 0x49 && b[i + 1] === 0x44 && b[i + 2] === 0x33) {
    const size = ((b[i + 6] & 0x7f) << 21) | ((b[i + 7] & 0x7f) << 14) | ((b[i + 8] & 0x7f) << 7) | (b[i + 9] & 0x7f);
    i += 10 + size + (b[i + 5] & 0x10 ? 10 : 0);
  }
  const chunks: Array<[number, number]> = [];
  let frames = 0;
  let seconds = 0;
  let first: FrameHeader | null = null;
  let firstAt = -1;
  while (i < b.length) {
    const h = readHeader(b, i);
    // Sinkron hanya bila frame berikutnya juga valid (atau ini frame terakhir), agar tidak tertipu byte acak.
    if (!h || i + h.length > b.length || (i + h.length < b.length - 4 && !readHeader(b, i + h.length) && !isTagAt(b, i + h.length))) {
      if (isTagAt(b, i)) break;
      i++;
      continue;
    }
    if (!first) {
      if (isInfoFrame(b, i, h)) {
        i += h.length; // header VBR/LAME: bukan audio
        continue;
      }
      first = h;
      firstAt = i;
    }
    const last = chunks[chunks.length - 1];
    if (last && last[1] === i) last[1] = i + h.length;
    else chunks.push([i, i + h.length]);
    frames++;
    seconds += h.samples / h.sampleRate;
    i += h.length;
  }
  if (!first || frames === 0) throw new Error("Bukan file MP3 yang valid");
  const total = chunks.reduce((n, [s, e]) => n + e - s, 0);
  const data = new Uint8Array(total);
  let o = 0;
  for (const [s, e] of chunks) {
    data.set(b.subarray(s, e), o);
    o += e - s;
  }
  return { data, frames, duration: seconds, header: b.slice(firstAt, firstAt + 4), first };
}

function isTagAt(b: Uint8Array, i: number): boolean {
  // ID3v1 "TAG" atau APEv2 "APETAGEX" di akhir file
  return (b[i] === 0x54 && b[i + 1] === 0x41 && b[i + 2] === 0x47) || (b[i] === 0x41 && b[i + 1] === 0x50 && b[i + 2] === 0x45 && b[i + 3] === 0x54);
}

/**
 * Frame hening berformat sama: header acuan (tanpa CRC & padding) + side-info/main-data nol.
 * Decoder menghasilkan sampel nol untuk frame seperti ini.
 */
export function silenceFrames(header: Uint8Array, seconds: number): { data: Uint8Array; duration: number; frames: number } {
  const h0 = new Uint8Array(header);
  h0[1] |= 0x01; // tanpa CRC
  h0[2] &= ~0x02; // tanpa padding
  const h = readHeader(h0, 0);
  if (!h) throw new Error("Header MP3 tidak valid");
  const frames = Math.max(1, Math.round((seconds * h.sampleRate) / h.samples));
  const data = new Uint8Array(frames * h.length);
  for (let f = 0; f < frames; f++) data.set(h0, f * h.length);
  return { data, frames, duration: (frames * h.samples) / h.sampleRate };
}

export interface Segment {
  /** Nomor ayat. */
  n: number;
  /** Detik mulai (dalam file gabungan). */
  start: number;
  /** Detik akhir termasuk jeda heningnya. */
  end: number;
}

/**
 * Gabungkan beberapa ayat menjadi satu MP3; setiap ayat diikuti jeda hening `gap` detik.
 * `offset` = detik awal file ini (bila hasil dipecah menjadi beberapa bagian).
 */
export function concatMp3(items: Array<{ n: number; mp3: ParsedMp3 }>, gap: number): { parts: Uint8Array[]; segments: Segment[]; duration: number; bytes: number } {
  const parts: Uint8Array[] = [];
  const segments: Segment[] = [];
  let t = 0;
  let bytes = 0;
  let silence: ReturnType<typeof silenceFrames> | null = null;
  let silenceKey = "";
  for (const { n, mp3 } of items) {
    const key = Array.from(mp3.header).join(",");
    if (!silence || key !== silenceKey) {
      silence = silenceFrames(mp3.header, gap);
      silenceKey = key;
    }
    parts.push(mp3.data, silence.data);
    bytes += mp3.data.length + silence.data.length;
    const end = t + mp3.duration + silence.duration;
    segments.push({ n, start: t, end });
    t = end;
  }
  return { parts, segments, duration: t, bytes };
}
