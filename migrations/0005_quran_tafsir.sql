-- Salinan permanen tafsir (Al-Mukhtashar, As-Sa'di, Kemenag), satu baris per kelompok ayat yang
-- dibahas sekaligus (ayat_from–ayat_to; sama bila hanya satu ayat). Diisi otomatis saat tafsir
-- pertama kali dibuka, agar app tidak bergantung pada sumber hulu setelah pengambilan pertama.
-- Kemenag disimpan per surat sekaligus (hanya bila lengkap); dua sumber lain per kelompok.
CREATE TABLE quran_tafsir (
  source      TEXT NOT NULL CHECK (source IN ('mukhtashar', 'saadi', 'kemenag')),
  surah       INTEGER NOT NULL CHECK (surah BETWEEN 1 AND 114),
  ayat_from   INTEGER NOT NULL,
  ayat_to     INTEGER NOT NULL,
  text        TEXT NOT NULL,
  fetched_at  INTEGER NOT NULL,
  PRIMARY KEY (source, surah, ayat_from),
  CHECK (ayat_to >= ayat_from)
);
