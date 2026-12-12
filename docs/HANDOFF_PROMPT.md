# Handoff Prompt — Hafalan Ku (mulai implementasi)

Salin seluruh isi blok di bawah ke chat baru.

---

```
Saya ingin melanjutkan proyek web app hafalan Al-Qur'an "Hafalan Ku". Tahap analisis dan requirement sudah selesai di sesi sebelumnya; sekarang kita mulai IMPLEMENTASI. Berkomunikasilah dengan saya dalam Bahasa Indonesia.

## Konteks
- Repo: github.com/amiril84/hafalan
- Dokumen requirement LENGKAP dan SUDAH DISETUJUI ada di branch `claude/laughing-archimedes-rmp3zn`, file `docs/REQUIREMENTS.md` (versi 1.1). Ambil dulu dengan:
    git fetch origin claude/laughing-archimedes-rmp3zn
    git checkout origin/claude/laughing-archimedes-rmp3zn -- docs/
  lalu BACA SELURUH dokumen itu sebelum menulis kode. Dokumen itu adalah sumber kebenaran; semua keputusan sudah final (lihat §16 K1–K13). Jangan menanyakan ulang hal yang sudah diputuskan di sana.
- Mockup tema (Tema A "Hijau Emas Klasik" yang dipilih = artboard pertama): https://claude.ai/artifact/UfgYehoZUvPwXNuZCkYMUy . Token warna Tema A sudah tercantum di §13.3 dokumen.
- URL produksi: https://hafalanku.masaril.dev (domain masaril.dev sudah ada di akun Cloudflare saya).

## Ringkasan produk (detail ada di dokumen)
- Akses khusus undangan: admin membuat link + kode undangan (dikirim manual via WhatsApp); user daftar dengan kode + nama + email, lalu login dengan OTP 6 digit via email. Admin = email di secret `ADMIN_EMAIL` (JANGAN tulis email admin di repo; saya isi sendiri sebagai secret).
- Setiap user punya daftar hafalan sendiri: ikut Master Hafalan (berlangganan, atau ambil satuan) dan/atau ajukan hafalan baru yang perlu approval admin. Beranda admin = Master Hafalan. Notifikasi email untuk permintaan baru/disetujui/ditolak.
- Detail hafalan per ayat (Arab, Latin, terjemahan, tandai hafal), audio as-Sudais (equran.id kunci audio "03") dengan pengulangan 1×/2×/3× dan Putar Semua, halaman tafsir dengan 3 sumber (Al-Mukhtashar default, As-Sa'di, Kemenag) + tombol salin.
- Stack: satu Cloudflare Worker (Hono API + static assets React 19/Vite/TS/Tailwind), D1, Cloudflare Email Service, Rate Limiting binding, Cache API, Cron Trigger. Deploy via Workers Builds dari GitHub.

## Fakta teknis yang sudah diverifikasi
- Data Qur'an: https://equran.id/api/v2 (/surat, /surat/{n}, /tafsir/{n}).
- Tafsir Indonesia tambahan dari dataset spa5k/tafsir_api, path per ayat:
    https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/indonesian-mokhtasar/{surah}/{ayah}.json
    https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/id-tafsir-as-saadi/{surah}/{ayah}.json
  (respons JSON berisi field "text"; sudah dicek untuk 2/255). Edisi Jalalayn Indonesia di dataset itu TIDAK tersedia.
- Di lingkungan sesi sebelumnya, host equran.id DIBLOKIR oleh network policy (raw.githubusercontent.com diizinkan). Jika masih diblokir, ajukan penambahan host equran.id (dan host CDN audio equran bila perlu) ke environment lewat tool environment yang tersedia — saya akan menyetujuinya.
- Ada koneksi MCP Cloudflare ke akun saya (tool cloudflare search/execute/docs) yang bisa dipakai untuk membuat/mengecek resource.

## Yang saya minta sekarang
1. Baca docs/REQUIREMENTS.md sepenuhnya.
2. Kerjakan TAHAP 1 (Fondasi) sesuai §15: scaffold proyek (struktur repo §14), wrangler.jsonc, migrasi D1 `0001_init.sql` (skema §10) dan `0002_seed_master.sql` (25 hafalan §12, idempoten), data statis 114 surat di src/shared, halaman placeholder bertema Tema A, dan health-check API.
3. Sebelum membuat resource apa pun di akun Cloudflare saya (Worker `hafalanku`, D1 `hafalanku-db`, custom domain, Email Service), sebutkan dulu apa yang akan dibuat dan minta konfirmasi saya. Untuk langkah yang harus saya lakukan sendiri di dashboard (menghubungkan repo ke Workers Builds, mengaktifkan Email Service untuk masaril.dev, mengisi secret ADMIN_EMAIL dan OTP_PEPPER), beri panduan langkah demi langkah.
4. Setelah Tahap 1 berjalan dan terverifikasi, lanjutkan ke tahap berikutnya secara berurutan. Di akhir setiap tahap, laporkan singkat apa yang selesai, apa yang sudah diuji, dan apa yang perlu saya lakukan; commit dan push di setiap tahap.
5. Tulis tes (Vitest untuk API dengan pool workers; Playwright untuk alur utama viewport iPhone & desktop) seiring implementasi.
```
