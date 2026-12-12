-- Tafsir As-Sa'di tidak dipakai lagi (keputusan K1 diperbarui): hanya Al-Mukhtashar & Kemenag.
-- Tabel dibangun ulang agar CHECK sumber ikut diperketat; baris As-Sa'di yang sudah tersimpan dibuang.
CREATE TABLE quran_tafsir_new (
  source      TEXT NOT NULL CHECK (source IN ('mukhtashar', 'kemenag')),
  surah       INTEGER NOT NULL CHECK (surah BETWEEN 1 AND 114),
  ayat_from   INTEGER NOT NULL,
  ayat_to     INTEGER NOT NULL,
  text        TEXT NOT NULL,
  fetched_at  INTEGER NOT NULL,
  PRIMARY KEY (source, surah, ayat_from),
  CHECK (ayat_to >= ayat_from)
);
INSERT INTO quran_tafsir_new (source, surah, ayat_from, ayat_to, text, fetched_at)
  SELECT source, surah, ayat_from, ayat_to, text, fetched_at FROM quran_tafsir WHERE source IN ('mukhtashar', 'kemenag');
DROP TABLE quran_tafsir;
ALTER TABLE quran_tafsir_new RENAME TO quran_tafsir;
