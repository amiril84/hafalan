/**
 * Daftar 114 surat Al-Qur'an — dibundel statis (REQUIREMENTS §9.3).
 * Sumber: equran.id API v2 `GET /surat` (nama Latin, nama Arab, jumlah ayat,
 * tempat turun, arti). Dipakai oleh worker (validasi rentang) dan app
 * (pemilih surat, card) tanpa memanggil API.
 *
 * File ini DIHASILKAN oleh scripts/gen-surahs.mjs — jangan diedit manual.
 */

export type TempatTurun = "Makkiyah" | "Madaniyah";

export interface Surah {
  /** Nomor surat 1–114 */
  number: number;
  /** Nama Latin, mis. "Al-Baqarah" */
  name: string;
  /** Nama Arab, mis. "البقرة" */
  arabic: string;
  /** Jumlah ayat */
  ayatCount: number;
  /** Tempat turun */
  place: TempatTurun;
  /** Arti nama surat, mis. "Sapi" */
  meaning: string;
}

type Row = [number, string, string, number, "M" | "D", string];

// prettier-ignore
const ROWS: Row[] = [
  [1, "Al-Fatihah", "الفاتحة", 7, "M", "Pembukaan"],
  [2, "Al-Baqarah", "البقرة", 286, "D", "Sapi"],
  [3, "Ali 'Imran", "اٰل عمران", 200, "D", "Keluarga Imran"],
  [4, "An-Nisa'", "النساۤء", 176, "D", "Wanita"],
  [5, "Al-Ma'idah", "الماۤئدة", 120, "D", "Hidangan"],
  [6, "Al-An'am", "الانعام", 165, "M", "Binatang Ternak"],
  [7, "Al-A'raf", "الاعراف", 206, "M", "Tempat Tertinggi"],
  [8, "Al-Anfal", "الانفال", 75, "D", "Rampasan Perang"],
  [9, "At-Taubah", "التوبة", 129, "D", "Pengampunan"],
  [10, "Yunus", "يونس", 109, "M", "Yunus"],
  [11, "Hud", "هود", 123, "M", "Hud"],
  [12, "Yusuf", "يوسف", 111, "M", "Yusuf"],
  [13, "Ar-Ra'd", "الرّعد", 43, "D", "Guruh"],
  [14, "Ibrahim", "ابرٰهيم", 52, "M", "Ibrahim"],
  [15, "Al-Hijr", "الحجر", 99, "M", "Hijr"],
  [16, "An-Nahl", "النحل", 128, "M", "Lebah"],
  [17, "Al-Isra'", "الاسراۤء", 111, "M", "Memperjalankan Malam Hari"],
  [18, "Al-Kahf", "الكهف", 110, "M", "Goa"],
  [19, "Maryam", "مريم", 98, "M", "Maryam"],
  [20, "Taha", "طٰهٰ", 135, "M", "Taha"],
  [21, "Al-Anbiya'", "الانبياۤء", 112, "M", "Para Nabi"],
  [22, "Al-Hajj", "الحج", 78, "D", "Haji"],
  [23, "Al-Mu'minun", "المؤمنون", 118, "M", "Orang-Orang Mukmin"],
  [24, "An-Nur", "النّور", 64, "D", "Cahaya"],
  [25, "Al-Furqan", "الفرقان", 77, "M", "Pembeda"],
  [26, "Asy-Syu'ara'", "الشعراۤء", 227, "M", "Para Penyair"],
  [27, "An-Naml", "النمل", 93, "M", "Semut-semut"],
  [28, "Al-Qasas", "القصص", 88, "M", "Kisah-Kisah"],
  [29, "Al-'Ankabut", "العنكبوت", 69, "M", "Laba-Laba"],
  [30, "Ar-Rum", "الرّوم", 60, "M", "Romawi"],
  [31, "Luqman", "لقمٰن", 34, "M", "Luqman"],
  [32, "As-Sajdah", "السّجدة", 30, "M", "Sajdah"],
  [33, "Al-Ahzab", "الاحزاب", 73, "D", "Golongan Yang Bersekutu"],
  [34, "Saba'", "سبأ", 54, "M", "Saba'"],
  [35, "Fatir", "فاطر", 45, "M", "Maha Pencipta"],
  [36, "Yasin", "يٰسۤ", 83, "M", "Yasin"],
  [37, "As-Saffat", "الصّٰۤفّٰت", 182, "M", "Barisan-Barisan"],
  [38, "Sad", "ص", 88, "M", "Sad"],
  [39, "Az-Zumar", "الزمر", 75, "M", "Rombongan"],
  [40, "Ghafir", "غافر", 85, "M", "Maha Pengampun"],
  [41, "Fussilat", "فصّلت", 54, "M", "Yang Dijelaskan"],
  [42, "Asy-Syura", "الشورى", 53, "M", "Musyawarah"],
  [43, "Az-Zukhruf", "الزخرف", 89, "M", "Perhiasan"],
  [44, "Ad-Dukhan", "الدخان", 59, "M", "Kabut"],
  [45, "Al-Jasiyah", "الجاثية", 37, "M", "Berlutut"],
  [46, "Al-Ahqaf", "الاحقاف", 35, "M", "Bukit Pasir"],
  [47, "Muhammad", "محمّد", 38, "D", "Muhammad"],
  [48, "Al-Fath", "الفتح", 29, "D", "Kemenangan"],
  [49, "Al-Hujurat", "الحجرٰت", 18, "D", "Kamar-Kamar"],
  [50, "Qaf", "ق", 45, "M", "Qaf"],
  [51, "Az-Zariyat", "الذّٰريٰت", 60, "M", "Angin yang Menerbangkan"],
  [52, "At-Tur", "الطور", 49, "M", "Bukit Tursina"],
  [53, "An-Najm", "النجم", 62, "M", "Bintang"],
  [54, "Al-Qamar", "القمر", 55, "M", "Bulan"],
  [55, "Ar-Rahman", "الرحمن", 78, "D", "Maha Pengasih"],
  [56, "Al-Waqi'ah", "الواقعة", 96, "M", "Hari Kiamat"],
  [57, "Al-Hadid", "الحديد", 29, "D", "Besi"],
  [58, "Al-Mujadilah", "المجادلة", 22, "D", "Gugatan"],
  [59, "Al-Hasyr", "الحشر", 24, "D", "Pengusiran"],
  [60, "Al-Mumtahanah", "الممتحنة", 13, "D", "Wanita Yang Diuji"],
  [61, "As-Saff", "الصّفّ", 14, "D", "Barisan"],
  [62, "Al-Jumu'ah", "الجمعة", 11, "D", "Jumat"],
  [63, "Al-Munafiqun", "المنٰفقون", 11, "D", "Orang-Orang Munafik"],
  [64, "At-Tagabun", "التغابن", 18, "D", "Pengungkapan Kesalahan"],
  [65, "At-Talaq", "الطلاق", 12, "D", "Talak"],
  [66, "At-Tahrim", "التحريم", 12, "D", "Pengharaman"],
  [67, "Al-Mulk", "الملك", 30, "M", "Kerajaan"],
  [68, "Al-Qalam", "القلم", 52, "M", "Pena"],
  [69, "Al-Haqqah", "الحاۤقّة", 52, "M", "Hari Kiamat"],
  [70, "Al-Ma'arij", "المعارج", 44, "M", "Tempat Naik"],
  [71, "Nuh", "نوح", 28, "M", "Nuh"],
  [72, "Al-Jinn", "الجن", 28, "M", "Jin"],
  [73, "Al-Muzzammil", "المزّمّل", 20, "M", "Orang Yang Berselimut"],
  [74, "Al-Muddassir", "المدّثّر", 56, "M", "Orang Yang Berkemul"],
  [75, "Al-Qiyamah", "القيٰمة", 40, "M", "Hari Kiamat"],
  [76, "Al-Insan", "الانسان", 31, "D", "Manusia"],
  [77, "Al-Mursalat", "المرسلٰت", 50, "M", "Malaikat Yang Diutus"],
  [78, "An-Naba'", "النبأ", 40, "M", "Berita Besar"],
  [79, "An-Nazi'at", "النّٰزعٰت", 46, "M", "Malaikat Yang Mencabut"],
  [80, "'Abasa", "عبس", 42, "M", "Bermuka Masam"],
  [81, "At-Takwir", "التكوير", 29, "M", "Penggulungan"],
  [82, "Al-Infitar", "الانفطار", 19, "M", "Terbelah"],
  [83, "Al-Mutaffifin", "المطفّفين", 36, "M", "Orang-Orang Curang"],
  [84, "Al-Insyiqaq", "الانشقاق", 25, "M", "Terbelah"],
  [85, "Al-Buruj", "البروج", 22, "M", "Gugusan Bintang"],
  [86, "At-Tariq", "الطارق", 17, "M", "Yang Datang Di Malam Hari"],
  [87, "Al-A'la", "الاعلى", 19, "M", "Maha Tinggi"],
  [88, "Al-Gasyiyah", "الغاشية", 26, "M", "Hari Kiamat"],
  [89, "Al-Fajr", "الفجر", 30, "M", "Fajar"],
  [90, "Al-Balad", "البلد", 20, "M", "Negeri"],
  [91, "Asy-Syams", "الشمس", 15, "M", "Matahari"],
  [92, "Al-Lail", "الّيل", 21, "M", "Malam"],
  [93, "Ad-Duha", "الضحى", 11, "M", "Duha"],
  [94, "Al-Insyirah", "الشرح", 8, "M", "Lapang"],
  [95, "At-Tin", "التين", 8, "M", "Buah Tin"],
  [96, "Al-'Alaq", "العلق", 19, "M", "Segumpal Darah"],
  [97, "Al-Qadr", "القدر", 5, "M", "Kemuliaan"],
  [98, "Al-Bayyinah", "البيّنة", 8, "D", "Bukti Nyata"],
  [99, "Az-Zalzalah", "الزلزلة", 8, "D", "Guncangan"],
  [100, "Al-'Adiyat", "العٰديٰت", 11, "M", "Kuda Yang Berlari Kencang"],
  [101, "Al-Qari'ah", "القارعة", 11, "M", "Hari Kiamat"],
  [102, "At-Takasur", "التكاثر", 8, "M", "Bermegah-Megahan"],
  [103, "Al-'Asr", "العصر", 3, "M", "Masa"],
  [104, "Al-Humazah", "الهمزة", 9, "M", "Pengumpat"],
  [105, "Al-Fil", "الفيل", 5, "M", "Gajah"],
  [106, "Quraisy", "قريش", 4, "M", "Quraisy"],
  [107, "Al-Ma'un", "الماعون", 7, "M", "Barang Yang Berguna"],
  [108, "Al-Kausar", "الكوثر", 3, "M", "Pemberian Yang Banyak"],
  [109, "Al-Kafirun", "الكٰفرون", 6, "M", "Orang-Orang kafir"],
  [110, "An-Nasr", "النصر", 3, "D", "Pertolongan"],
  [111, "Al-Lahab", "اللهب", 5, "M", "Api Yang Bergejolak"],
  [112, "Al-Ikhlas", "الاخلاص", 4, "M", "Ikhlas"],
  [113, "Al-Falaq", "الفلق", 5, "D", "Subuh"],
  [114, "An-Nas", "الناس", 6, "D", "Manusia"],
];

export const SURAHS: readonly Surah[] = ROWS.map(([number, name, arabic, ayatCount, place, meaning]) => ({
  number,
  name,
  arabic,
  ayatCount,
  place: place === "M" ? "Makkiyah" : "Madaniyah",
  meaning,
}));

export const TOTAL_SURAH = 114;

/** Ambil data surat berdasarkan nomor (1–114); undefined jika di luar rentang. */
export function getSurah(number: number): Surah | undefined {
  if (!Number.isInteger(number) || number < 1 || number > TOTAL_SURAH) return undefined;
  return SURAHS[number - 1];
}
