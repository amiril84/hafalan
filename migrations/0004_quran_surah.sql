-- Salinan permanen teks ayat per surat (Arab, Latin, terjemahan Kemenag, URL audio as-Sudais).
-- Diisi otomatis saat surat pertama kali dibuka, agar app tidak bergantung pada equran.id
-- setelah pengambilan pertama. Isi = JSON SurahText (src/shared/types.ts); ±280 KB untuk Al-Baqarah.
CREATE TABLE quran_surah (
  surah       INTEGER PRIMARY KEY CHECK (surah BETWEEN 1 AND 114),
  data        TEXT NOT NULL,
  ayat_count  INTEGER NOT NULL,
  source      TEXT NOT NULL DEFAULT 'equran.id/api/v2',
  fetched_at  INTEGER NOT NULL
);
