# Panduan Setup Cloudflare & Deploy — Hafalan Ku

Semua resource berada di akun Cloudflare pemilik domain `masaril.dev`.

| Resource | Nama | Dibuat oleh |
|---|---|---|
| Database D1 | `hafalanku-db` (region APAC, id `72724992-fcf3-4150-9928-e1f2e59bea8c`) | Claude (lewat API, sudah dibuat) |
| Worker | `hafalanku` | Otomatis pada deploy pertama Workers Builds |
| Custom domain | `hafalanku.masaril.dev` | Otomatis pada deploy (dideklarasikan di `wrangler.jsonc` → `routes[].custom_domain`) |
| Cron Trigger | `17 19 * * *` (02:17 WIB) | Otomatis pada deploy |
| Email Sending | domain `hafalanku.masaril.dev` | **Anda** (dashboard), langkah 3 |
| Secret `ADMIN_EMAIL`, `OTP_PEPPER` | — | **Anda** (dashboard), langkah 4 |
| Rate Limiting | binding di `wrangler.jsonc` | Otomatis pada deploy (mulai Tahap 2) |

---

## Langkah 1 — Hubungkan repo ke Workers Builds

1. Buka **dash.cloudflare.com** → pilih akun → **Compute (Workers & Pages)** → **Workers & Pages**.
2. Klik **Create application** → **Import a repository** (atau *Continue with GitHub*).
3. Jika diminta, otorisasi aplikasi **Cloudflare Workers and Pages** di GitHub untuk repo `amiril84/hafalan`.
4. Pilih repo **amiril84/hafalan**, lalu isi:

   | Kolom | Nilai |
   |---|---|
   | Project name | `hafalanku` (harus sama dengan `name` di `wrangler.jsonc`) |
   | Production branch | `main` |
   | Build command | `npm run build` |
   | Deploy command | `npx wrangler d1 migrations apply DB --remote && npx wrangler deploy` |
   | Non-production branch deploy command | `npx wrangler versions upload` |
   | Root directory | `/` (kosongkan / default) |

   Di **Advanced settings → Build variables**, tambahkan `NODE_VERSION` = `22` dan `WRANGLER_SEND_METRICS` = `false`.

5. Klik **Deploy**. Build pertama akan: `npm ci` → `vite build` → menerapkan migrasi D1 ke `hafalanku-db`
   → `wrangler deploy` (membuat Worker, custom domain, dan cron).

> **Jika langkah migrasi gagal dengan galat otorisasi**: token API yang dibuat Workers Builds perlu izin
> **D1: Edit**. Buka **Workers & Pages → hafalanku → Settings → Build → API token**, edit token tersebut di
> **My Profile → API Tokens**, tambahkan izin *Account → D1 → Edit*, lalu jalankan ulang build.

Setiap push ke `main` akan otomatis build + migrasi + deploy. Push ke branch lain hanya membuat
*preview version* (tanpa menyentuh database produksi).

## Langkah 2 — Cek URL produksi

Setelah build hijau, buka `https://hafalanku.masaril.dev` dan `https://hafalanku.masaril.dev/api/health`.
Health-check harus mengembalikan `"master":{"items":25,"ayat":128}`. Sertifikat custom domain bisa butuh
beberapa menit saat pertama kali.

## Langkah 3 — Aktifkan Email Sending untuk `hafalanku.masaril.dev` (diperlukan mulai Tahap 2)

Email dikirim dari `noreply@hafalanku.masaril.dev`. Email Sending memperlakukan subdomain sebagai domain
pengirim tersendiri, jadi yang di-*onboard* adalah **subdomain** `hafalanku.masaril.dev`.

1. Dashboard → **Compute** → **Email Service** → **Email Sending**.
2. Klik **Onboard Domain** → pilih/isi **`hafalanku.masaril.dev`**.
3. Tinjau record DNS yang akan ditambahkan otomatis (MX + SPF + DKIM di `cf-bounce.hafalanku.masaril.dev`,
   DMARC di `_dmarc.hafalanku.masaril.dev`) → **Done**.
4. Tunggu status **Verified** (biasanya 5–15 menit).

Catatan:
- Sebelum domain terverifikasi, email hanya bisa dikirim ke *verified destination address* di akun.
- Akun baru mendapat kuota harian kecil yang naik otomatis; untuk OTP dan notifikasi aplikasi ini cukup.
- Jika dashboard meminta upgrade paket untuk Email Sending, beri tahu Claude sebelum melanjutkan.

## Langkah 4 — Isi secret Worker

Setelah Worker `hafalanku` ada (selesai Langkah 1):

1. **Workers & Pages** → **hafalanku** → **Settings** → **Variables and Secrets** → **Add**.
2. Tambahkan dua secret (Type: **Secret**, bukan *Text*):

   | Nama | Nilai |
   |---|---|
   | `ADMIN_EMAIL` | Email admin (juga penerima notifikasi permintaan). |
   | `OTP_PEPPER` | String acak 32 byte. Contoh membuatnya di terminal: `openssl rand -base64 32`, atau generator password (≥ 44 karakter acak). |

3. **Deploy** / simpan. Secret tetap ada pada deploy berikutnya dari Workers Builds.

> Jangan mengganti `OTP_PEPPER` setelah aplikasi dipakai kecuali perlu: OTP yang sedang aktif akan tidak
> valid (pengguna cukup meminta kode baru; sesi login tidak terpengaruh).

`APP_URL` dan `EMAIL_FROM` adalah *vars* biasa yang sudah ada di `wrangler.jsonc` — tidak perlu diisi di
dashboard (nilai dashboard untuk vars akan ditimpa saat deploy).

---

## Pemeriksaan cepat setelah deploy

```bash
curl -s https://hafalanku.masaril.dev/api/health
```

Migrasi D1 (`migrations/000N_*.sql`) diterapkan otomatis oleh perintah deploy Workers Builds
(`wrangler d1 migrations apply DB --remote`) sebelum Worker baru aktif.

Teks ayat: Worker membaca Cache API → tabel D1 `quran_surah` (salinan permanen, migrasi 0004) →
equran.id. Surat yang pernah dibuka tersimpan permanen di D1, jadi tetap tampil walau cache edge
kedaluwarsa atau equran.id sedang tidak bisa diakses. Untuk memperbarui satu surat dari sumber:
`npx wrangler d1 execute hafalanku-db --remote --command "DELETE FROM quran_surah WHERE surah = N"`.

Tafsir: sama, lewat tabel D1 `quran_tafsir` (migrasi 0005; 0006 membuang As-Sa'di), satu baris per kelompok ayat. Al-Mukhtashar
diambil per ayat dari `raw.githubusercontent.com/spa5k/tafsir_api/<versi>` (versi dikunci di
`src/shared/tafsir.ts`), Kemenag per surat dari equran.id. Untuk mengambil ulang tafsir satu surat:
`npx wrangler d1 execute hafalanku-db --remote --command "DELETE FROM quran_tafsir WHERE source = 'mukhtashar' AND surah = N"`
(cache edge 30 hari tetap berlaku sampai kedaluwarsa). Saat menaikkan versi dataset, jalankan
`node scripts/gen-tafsir-groups.mjs` dan hapus baris sumber terkait.

### Uji login pertama (mulai Tahap 2)

1. Pastikan langkah 3 (Email Sending) dan langkah 4 (secret) sudah selesai.
2. Buka `https://hafalanku.masaril.dev/masuk`, masukkan email yang Anda isi di `ADMIN_EMAIL`, tekan **Kirim Kode**.
3. Cek inbox (dan folder spam) untuk email dari `noreply@hafalanku.masaril.dev`, masukkan 6 digit kodenya.
4. Akun admin dibuat otomatis; tombol **Admin** muncul di top bar → **Undangan** → **Buat Undangan**.

Jika kode tidak datang: buka **Observability** dan cari log `OTP email gagal dikirim`. Penyebab umum: subdomain
`hafalanku.masaril.dev` belum selesai diverifikasi di Email Sending. Jika halaman menampilkan
"Terjadi kesalahan pada server", kemungkinan secret `OTP_PEPPER` belum diisi.

### Notifikasi permintaan (mulai Tahap 7)

Email notifikasi memakai Email Sending yang sama dengan OTP, dari alamat `EMAIL_FROM`:
- permintaan baru dikirim ke `ADMIN_EMAIL`;
- keputusan Setujui/Tolak dikirim ke email pengguna.

Email dikirim di latar belakang (`ctx.waitUntil`). Jika gagal, aksi tetap berhasil, dan log mencatat
`Email gagal dikirim` beserta subjeknya. Jika `ADMIN_EMAIL` kosong, log mencatat
`ADMIN_EMAIL belum diisi` dan email ke admin tidak dikirim. Tidak ada secret atau migrasi baru untuk Tahap 7.

Log Worker: **Workers & Pages → hafalanku → Observability** (logs aktif lewat `observability.enabled`).
