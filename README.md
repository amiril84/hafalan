# Hafalan Ku

Web app untuk **menghafal ayat-ayat pilihan Al-Qur'an**: susun daftar hafalan, dengarkan bacaan qari dengan pengulangan, baca tafsirnya, lalu tandai ayat demi ayat sampai hafal.

**Produksi:** https://hafalanku.masaril.dev

Aplikasi ini bersifat **privat**. Hanya orang yang diundang admin yang bisa mendaftar, dan masuknya memakai kode OTP lewat email, tanpa kata sandi. Tampilannya dirancang untuk iPhone, iPad, dan desktop.

---

## Daftar Isi

- [Fitur](#fitur)
- [Petunjuk Pemakaian](#petunjuk-pemakaian)
  - [Untuk pengguna](#untuk-pengguna)
  - [Untuk admin](#untuk-admin)
- [Tech Stack](#tech-stack)
- [Arsitektur](#arsitektur)
- [Struktur Folder](#struktur-folder)
- [Model Data](#model-data)
- [Ringkasan API](#ringkasan-api)
- [Pengembangan Lokal](#pengembangan-lokal)
- [Tes](#tes)
- [Deploy](#deploy)
- [Keamanan & Privasi](#keamanan--privasi)
- [Dokumentasi Lain](#dokumentasi-lain)
- [Atribusi](#atribusi)

---

## Fitur

### Akun & akses
- **Hanya dengan undangan.** Admin membuat kode undangan `XXXX-XXXX` beserta link-nya, lalu mengirimkannya lewat WhatsApp. Satu kode hanya untuk satu orang dan hanya bisa dipakai sekali.
- **Masuk tanpa kata sandi.** Kode OTP 6 digit dikirim ke email. Di iPhone, kode bisa terisi otomatis dari aplikasi Mail.
- **Sesi 90 hari** yang diperpanjang otomatis selama aplikasi dipakai. Pengguna tidak perlu login ulang setiap hari.

### Daftar hafalan
- **Master Hafalan**: kumpulan ayat pilihan yang disusun admin. Pengguna bisa:
  - **Ikuti semua**: semua item Master masuk ke daftar, termasuk yang ditambahkan admin nanti.
  - **Ambil satuan**: hanya item tertentu.
  - **Sembunyikan** item yang tidak diinginkan, lalu memunculkannya lagi kapan saja.
- **Ajukan hafalan sendiri**: pilih surat, lalu pilih **satu ayat**, **rentang ayat**, atau **satu surat**. Permintaan ditinjau admin. Jika rentang yang diajukan sama persis dengan item Master, item itu langsung masuk tanpa menunggu.
- **Beranda** menampilkan:
  - Progres keseluruhan.
  - Card per hafalan dengan status **Belum / Proses / Sudah hafal**.
  - Filter status.
  - **Pencarian nama surat** dengan ejaan longgar: "baqoroh", "yasin", "al asr", nomor surat, atau nama Arab.

### Detail hafalan
- Teks Arab dengan font mushaf standar Indonesia (**LPMQ Isep Misbah**), transliterasi Latin, dan terjemahan. Masing-masing bisa ditampilkan atau disembunyikan.
- Empat ukuran huruf Arab (S / M / L / XL).
- **Mode Murajaah**: teks Arab diburamkan, lalu ketuk ayat untuk mengecek hafalan.
- **Tandai hafal** per ayat. Progres di halaman dan di Beranda langsung berubah.
- Navigasi **hafalan sebelumnya / berikutnya**.

### Audio
- Dua qari: **Syaikh Abdurrahman as-Sudais** dan **Syaikh Sa'ud asy-Syuraim**.
- **Putar per ayat** dengan pengulangan 1× / 2× / 3×.
- **Putar Semua**: seluruh rentang digabung menjadi satu audio yang mengalir tanpa putus, dengan jeda ±0,3 detik antar-ayat. Bisa diulang 1–3 putaran.
- Hafalan panjang (misalnya satu surat penuh) **diunduh bertahap**, sehingga pemutaran cepat dimulai dan memori tetap hemat.
- Ayat yang sedang dibaca disorot dan layar menggulir otomatis ke ayat itu.
- **Mini-player** menempel di bawah layar dan tetap berjalan saat berpindah halaman.
- Kontrol tampil di **layar kunci / Control Center** iPhone (Media Session).

### Tafsir
- Dua sumber: **Tafsir Al-Mukhtashar** (default) dan **Tafsir Kemenag RI**.
- Bila satu penjelasan membahas beberapa ayat sekaligus, halaman memberi keterangan rentangnya.
- Mode **Tafsir saja**, plus tombol **Salin Tafsir** dan **Salin Semua** (teks Arab, terjemahan, dan tafsir sekaligus).
- Navigasi ayat sebelumnya / berikutnya di dalam rentang hafalan.

### Admin
- **Master Hafalan**: tambah item dan hapus item. Sebelum menghapus, admin melihat berapa pengguna yang terdampak.
- **Permintaan**: **Setujui** (hanya untuk pengguna itu), **Setujui & tambahkan ke Master**, atau **Tolak** dengan alasan.
- **Undangan**: buat undangan dengan label dan masa berlaku; salin pesan WhatsApp, link, atau kode; cabut undangan.
- **Pengguna**: progres tiap pengguna, perangkat dan sesi aktif, **nonaktifkan / aktifkan** akun, serta **keluarkan dari semua perangkat**.

### Aplikasi di layar utama (PWA)
- Bisa dipasang di layar utama iPhone/iPad (Safari → **Bagikan** → **Tambah ke Layar Utama**) maupun Android/desktop (tombol **Pasang aplikasi**). Aplikasi terbuka layar penuh, seperti aplikasi biasa.
- **Tetap bisa dibuka saat sinyal lemah atau offline**: daftar hafalan, teks ayat, terjemahan, dan tafsir yang pernah dibuka tersimpan di perangkat. Audio dan perubahan (misalnya tandai hafal) tetap memerlukan koneksi.
- Data pribadi yang tersimpan untuk offline dihapus saat keluar.

### Lain-lain
- **Notifikasi email**: OTP, permintaan baru (ke admin), serta permintaan disetujui atau ditolak (ke pengguna).
- Tema **Terang / Gelap / Ikuti sistem**.
- Aksesibilitas: lolos audit WCAG 2.1 AA otomatis (axe) di tema terang dan gelap, bisa dioperasikan dengan keyboard, area sentuh minimal 44 px.
- Responsif: 1 kolom di ponsel, 2 di tablet, 3 di desktop, dengan *safe area* iPhone.

---

## Petunjuk Pemakaian

### Untuk pengguna

**1. Mendaftar**
1. Buka link undangan dari admin (`…/undangan/XXXX-XXXX`), atau buka `/daftar` lalu ketik kode undangannya.
2. Isi **Nama** dan **Email**, lalu ketuk **Kirim Kode**.
3. Masukkan kode 6 digit dari email. Akun pun aktif.

**2. Masuk di lain waktu**
1. Buka `/masuk`, isi email, lalu ketuk **Kirim Kode**.
2. Masukkan kode dari email.

**3. Menyusun daftar hafalan**

Saat pertama masuk, ada dua pilihan:
- **Ikuti Master Hafalan**: ketuk **Ikuti semua**, atau **Lihat & pilih sebagian** untuk mengambil item satu per satu.
- **Susun hafalan sendiri**: ketuk **Ajukan hafalan**.

Setelah itu, keduanya tetap tersedia lewat tombol **+ Tambah hafalan** di Beranda.

**4. Mengajukan hafalan baru**
1. Ketuk **+ Tambah hafalan**, lalu **Ajukan hafalan baru**.
2. **Pilih surat**. Ketik namanya di kotak cari, misalnya "baqoroh".
3. Pilih **Satu ayat**, **Rentang**, atau **Satu surat**, lalu atur nomor ayatnya. Pratinjau teks Arab tampil di bawah form.
4. Ketuk **Ajukan**. Card "Menunggu persetujuan admin" muncul di Beranda.
5. Begitu disetujui, card berubah menjadi hafalan biasa dan kamu menerima email. Jika ditolak, alasannya tampil di card; ketuk **Tutup** untuk menyingkirkannya.

Riwayat semua permintaan ada di menu akun → **Permintaan saya**.

**5. Menghafal**
1. Di Beranda, ketuk sebuah card. Gunakan kotak **Cari nama surat** bila daftarnya panjang.
2. Ketuk ▶ di samping ayat untuk mendengarkan. Atur pengulangan (1×/2×/3×) pada tombol di sebelahnya.
3. Ketuk **Putar Semua** untuk mendengarkan seluruh rentang, dan atur jumlah putarannya.
4. Nyalakan **Mode Murajaah** untuk menguji diri. Teks Arab buram; ketuk ayat untuk melihatnya.
5. Setelah hafal, ketuk ✓ **Tandai hafal** pada ayat itu (berubah menjadi **Sudah hafal**). Ketuk lagi untuk membatalkan.
6. Ketuk 📖 untuk membaca **tafsir** ayat.

Qari dipilih di menu akun, atau di panel **Settings** pada ponsel. Pilihan tampilan disimpan di perangkat.

**6. Menghapus hafalan**

Di card, ketuk **⋯** lalu **Hapus dari daftarku**. Progres ayat tetap tersimpan jika suatu saat hafalan itu ditambahkan lagi.

> **Tips iPhone:** buka situs di Safari → **Bagikan** → **Tambah ke Layar Utama** agar terasa seperti aplikasi. Panduan ini juga muncul sekali di Beranda.

### Untuk admin

Admin adalah akun dengan email yang sama dengan secret `ADMIN_EMAIL`. Akunnya dibuat otomatis saat admin login pertama kali di `/masuk`, sehingga admin tidak memerlukan undangan.

- **Beranda admin** = seluruh Master Hafalan, lengkap dengan progres admin sendiri. **+ Tambah hafalan** langsung menambah item ke Master.
- **Mengundang pengguna**
  1. Buka **Admin → Undangan → Buat Undangan**.
  2. Isi label (opsional) dan masa berlaku.
  3. Ketuk **Salin pesan WhatsApp**, lalu kirim. Undangan yang belum terpakai bisa **dicabut**.
- **Meninjau permintaan**: tombol **Admin** di top bar menampilkan badge jumlah permintaan yang menunggu. Admin juga menerima email untuk setiap permintaan baru. Di tab **Permintaan**:
  - **Setujui**: hafalan hanya masuk ke daftar pengguna itu.
  - **Setujui & tambahkan ke Master**: hafalan juga masuk ke Master untuk semua pengikut.
  - **Tolak**: isi alasan (maksimal 300 karakter). Alasan ini dikirim lewat email ke pengguna.
- **Mengelola Master**: tambah lewat **Tambah ke Master**. Untuk menghapus, gunakan menu ⋯ di card. Dialog konfirmasi menyebutkan berapa pengguna yang akan kehilangan item itu.
- **Mengelola pengguna**: tab **Pengguna** → pilih pengguna untuk melihat progres, hafalan, dan perangkat. Dari sana admin bisa **Nonaktifkan** (semua sesinya langsung dicabut) atau **Keluarkan dari semua perangkat**.

---

## Tech Stack

| Lapisan | Teknologi |
|---|---|
| Frontend | React 19, React Router 8, TypeScript, Tailwind CSS v4, lucide-react |
| Build | Vite 8 + `@cloudflare/vite-plugin` |
| Backend | Cloudflare Workers + [Hono](https://hono.dev) |
| Database | Cloudflare D1 (SQLite) |
| Cache | Cache API di edge, ditambah salinan permanen di D1 |
| Email | Cloudflare Email Service (binding `send_email`) |
| Pembatasan laju | Workers Rate Limiting bindings |
| Tugas terjadwal | Cron Trigger harian untuk membersihkan OTP dan sesi kedaluwarsa |
| PWA | Web App Manifest + service worker buatan sendiri (`public/sw.js`), tanpa pustaka |
| Font | Plus Jakarta Sans (UI), LPMQ Isep Misbah (teks Arab), Amiri Quran (cadangan); semuanya di-*host* sendiri |
| Tes | Vitest + `@cloudflare/vitest-pool-workers` (API), Playwright (E2E iPhone & desktop) |
| CI/CD | Workers Builds: deploy otomatis setiap push ke `main` |

---

## Arsitektur

```
Browser (React SPA)
   │  fetch /api/*            ┌──────────── Cloudflare Worker "hafalanku" ─────────────┐
   └────────────────────────► │  Hono API  (/api/*)                                     │
                              │   ├─ auth, sesi, CSRF (cek Origin)                      │
   aset statis (dist/client)  │   ├─ hafalan, master, progres, permintaan, admin        │
   ◄───────────────────────── │   ├─ /api/quran/*  → Cache API → D1 → equran.id / tafsir │
                              │   └─ /api/audio/*  → Cache API → CDN qari               │
                              │  Static Assets (SPA fallback)                           │
                              └───────┬──────────────┬──────────────┬──────────────────┘
                                      │              │              │
                                  D1 hafalanku-db  Email Service  Rate Limiters
```

- **Satu Worker** melayani API sekaligus aset statis. `run_worker_first: ["/api/*"]` membuat hanya rute API yang menjalankan kode Worker; selebihnya dilayani sebagai aset SPA.
- **Data Al-Qur'an** (teks, Latin, terjemahan) diambil dari equran.id. Setelah pengambilan pertama, data disimpan permanen di tabel `quran_surah` dan di-cache 30 hari, sehingga aplikasi tidak lagi bergantung pada sumber hulu.
- **Tafsir** disimpan dengan cara yang sama di `quran_tafsir`:
  - Al-Mukhtashar diambil per ayat dari rilis `spa5k/tafsir_api` yang dikunci versinya.
  - Kemenag diambil per surat dari equran.id.
- **Daftar 114 surat** dibundel statis di `src/shared/surahs.ts`, sehingga pemilih surat dan validasi tidak memanggil API.
- **Audio** diproksikan lewat `/api/audio/:qari/:surah/:ayat`. Proxy ini wajib login, mendukung `Range` untuk Safari, dan di-cache 1 tahun. Proxy diperlukan karena CDN qari tidak mengirim header CORS.
- **Putar Semua** menggabungkan file MP3 per ayat **di browser** (`src/app/lib/mp3.ts`) tanpa encode ulang:
  - Frame MP3 disambung langsung dan disisipi frame hening.
  - Frame awal yang merujuk *bit reservoir* dinetralkan supaya tidak berbunyi "cetek".
  - Rentang panjang dipecah per ±16 MB dan diunduh bertahap.

  Latar belakang lengkapnya ada di [docs/AUDIO-LESSONS.md](docs/AUDIO-LESSONS.md).

---

## Struktur Folder

```
hafalan/
├── src/
│   ├── app/                    # Frontend React (SPA)
│   │   ├── main.tsx            # Titik masuk, tema, router
│   │   ├── router.tsx          # Definisi rute halaman
│   │   ├── styles.css          # Tailwind v4 + token warna tema "Hijau Emas Klasik"
│   │   ├── pages/
│   │   │   ├── Landing.tsx     # /            halaman depan (belum login)
│   │   │   ├── Login.tsx       # /masuk
│   │   │   ├── Register.tsx    # /daftar, /undangan/:code
│   │   │   ├── Home.tsx        # /beranda     sambutan, progres, filter, pencarian, card
│   │   │   ├── Master.tsx      # /master      ikuti / ambil satuan / tampilkan lagi
│   │   │   ├── Ajukan.tsx      # /ajukan      form ajukan (user) / tambah ke Master (admin)
│   │   │   ├── Requests.tsx    # /permintaan  riwayat permintaan saya
│   │   │   ├── Detail.tsx      # /hafalan/:surah/:range
│   │   │   ├── Tafsir.tsx      # /hafalan/:surah/:range/tafsir/:ayat
│   │   │   ├── NotFound.tsx
│   │   │   └── admin/          # /admin/{master,permintaan,undangan,pengguna}
│   │   ├── components/         # TopBar, AppShell, MiniPlayer, AudioControls, Dialog, Toast,
│   │   │                       # OtpForm, AccountMenu, AyatParts, Hafalan, Pwa, ui …
│   │   └── lib/
│   │       ├── api.ts, useApi.ts   # klien fetch + hook data
│   │       ├── auth.tsx            # konteks sesi/pengguna
│   │       ├── player.ts           # mesin pemutar audio + Media Session
│   │       ├── mp3.ts              # parser & penggabung frame MP3
│   │       ├── prefs.ts, theme.ts  # preferensi perangkat & tema
│   │       ├── pwa.ts              # daftar service worker, ajakan pasang, hapus cache saat keluar
│   │       └── clipboard.ts, format.ts
│   │
│   ├── worker/                 # Backend Cloudflare Worker
│   │   ├── index.ts            # export fetch + scheduled (cron)
│   │   ├── app.ts              # aplikasi Hono, pemasangan rute /api/*
│   │   ├── env.ts              # tipe binding & secret
│   │   ├── middleware/auth.ts  # muat sesi, cek Origin (CSRF), requireAuth/requireAdmin
│   │   ├── routes/             # auth, invites, me, hafalan, master, progress,
│   │   │   │                   # quran, audio, requests, health
│   │   │   └── admin/          # invites, master, requests, users
│   │   ├── lib/                # logika domain: otp, session, crypto, email, invites,
│   │   │                       # hafalan, requests, quran, tafsir, users, device, …
│   │   └── db/cleanup.ts       # pembersihan terjadwal OTP & sesi
│   │
│   └── shared/                 # Dipakai frontend & backend
│       ├── surahs.ts           # metadata 114 surat (dibuat oleh scripts/gen-surahs.mjs)
│       ├── surah-search.ts     # pencarian nama surat dengan ejaan longgar
│       ├── hafalan.ts          # rentang, slug URL, status hafalan
│       ├── tafsir.ts, tafsir-groups.ts   # sumber tafsir & pengelompokan ayat
│       ├── qari.ts             # daftar qari & URL audio
│       └── invite.ts, validation.ts, types.ts
│
├── migrations/                 # Skema D1 (0001–0006), termasuk seed Master Hafalan
├── tests/
│   ├── api/                    # Vitest (berjalan di runtime Workers + D1 lokal)
│   ├── e2e/                    # Playwright: setup, iphone, desktop (+ *.last.ts)
│   └── fixtures/audio/         # MP3 uji kecil
├── scripts/
│   ├── gen-surahs.mjs          # buat src/shared/surahs.ts dari equran.id
│   ├── gen-tafsir-groups.mjs   # buat src/shared/tafsir-groups.ts
│   └── audio-check.mts         # verifikasi hasil gabungan MP3 dengan ffmpeg
├── public/                     # _headers, manifest.webmanifest, sw.js, favicon, ikon, font LPMQ
├── docs/                       # Spesifikasi & panduan (lihat di bawah)
├── wrangler.jsonc              # Konfigurasi Worker: D1, Email, rate limit, cron, domain
├── vite.config.ts, vitest.config.ts, playwright.config.ts
├── tsconfig*.json
└── .dev.vars.example           # Contoh variabel lokal
```

---

## Model Data

Tabel D1 utama (skema lengkap di `migrations/` dan [docs/REQUIREMENTS.md §10](docs/REQUIREMENTS.md)):

| Tabel | Isi |
|---|---|
| `users` | Nama, email, peran, status aktif, flag *mengikuti Master* |
| `invites` | Kode undangan, label, masa berlaku, dipakai oleh siapa, status dicabut |
| `otp_codes` | Hash OTP, tujuan (`login`/`register`), jumlah percobaan, masa berlaku |
| `sessions` | Hash token sesi, jenis & label perangkat, waktu terakhir aktif |
| `master_hafalan` | Item Master: surat, ayat awal–akhir |
| `user_master_items` | Relasi pengguna ↔ item Master: `added` (ambil satuan) atau `hidden` |
| `user_hafalan` | Hafalan pribadi hasil permintaan yang disetujui |
| `ayat_progress` | Ayat yang sudah ditandai hafal per pengguna (dipertahankan walau hafalan dihapus) |
| `hafalan_requests` | Permintaan: `pending` / `approved` / `rejected` / `cancelled`, alasan, waktu |
| `quran_surah` | Salinan permanen teks ayat per surat |
| `quran_tafsir` | Salinan permanen tafsir per kelompok ayat dan sumber |

---

## Ringkasan API

Semua di bawah `/api`. Selain `health`, `auth`, dan `invites/:code`, setiap rute wajib login. Rute `/api/admin/*` khusus admin; selain admin mendapat 403.

| Kelompok | Endpoint |
|---|---|
| Kesehatan | `GET /health` |
| Auth | `POST /auth/register/request`, `POST /auth/login/request`, `POST /auth/verify`, `POST /auth/logout` |
| Undangan | `GET /invites/:code` |
| Akun | `GET /me` |
| Hafalan | `GET /hafalan`, `GET /hafalan/:surah/:range`, `DELETE /hafalan/:surah/:range` |
| Master | `GET /master`, `PUT`/`DELETE /master/follow`, `POST /master/:id/add` |
| Progres | `PUT`/`DELETE /progress/:surah/:ayat` |
| Qur'an | `GET /quran/surah/:n?from&to`, `GET /quran/tafsir/:source/:surah/:ayat` |
| Audio | `GET /audio/:qari/:surah/:ayat` |
| Permintaan | `GET /requests`, `POST /requests`, `DELETE /requests/:id`, `POST /requests/:id/dismiss` |
| Admin · Undangan | `GET`/`POST /admin/invites`, `POST /admin/invites/:id/revoke` |
| Admin · Master | `GET`/`POST /admin/master`, `GET /admin/master/:id/impact`, `DELETE /admin/master/:id` |
| Admin · Permintaan | `GET /admin/requests?status=`, `POST /admin/requests/:id/approve`, `POST /admin/requests/:id/reject` |
| Admin · Pengguna | `GET /admin/users`, `GET /admin/users/:id`, `POST /admin/users/:id/status`, `POST /admin/users/:id/revoke-sessions` |

---

## Pengembangan Lokal

Prasyarat: Node.js 22+ dan npm.

```bash
npm install
```

```bash
cp .dev.vars.example .dev.vars
```

Isi `.dev.vars` dengan nilai lokal. Email admin lokal boleh fiktif, karena dengan `DEV_OUTBOX=1` email tidak benar-benar dikirim.

```bash
npm run db:migrate:local
```

```bash
npm run preview
```

Aplikasi berjalan di http://localhost:8787.

**Login lokal:** masuk dengan email yang sama dengan `ADMIN_EMAIL` di `.dev.vars`. Kode OTP bisa dilihat di http://localhost:8787/api/__dev/outbox. Outbox ini hanya aktif bila `DEV_OUTBOX=1` **dan** host-nya `localhost`; jangan pernah set di produksi.

**Mode HMR** (frontend hot reload): jalankan dua terminal.

```bash
npm run dev:api
```

```bash
npm run dev
```

### Skrip npm

| Skrip | Fungsi |
|---|---|
| `dev` | Vite dev server (frontend, HMR) |
| `dev:api` | Worker lokal untuk API saat mode HMR |
| `build` | Build frontend + Worker ke `dist/` |
| `preview` | Build lalu jalankan Worker lengkap secara lokal (`wrangler dev`) |
| `typecheck` | Pemeriksaan tipe TypeScript |
| `db:migrate:local` / `db:migrate:remote` | Terapkan migrasi D1 lokal / produksi |
| `deploy` | Build dan deploy manual (normalnya lewat Workers Builds) |
| `test` / `test:watch` | Tes API (Vitest) |
| `test:e2e` | Tes E2E (Playwright) |
| `audio:check` | Verifikasi penggabungan MP3 dengan ffmpeg |
| `cf-typegen` | Perbarui tipe binding Worker |

---

## Tes

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run test:e2e
```

- **Vitest** (`tests/api`) berjalan di runtime Workers yang sebenarnya dengan D1 lokal. Cakupannya: auth/OTP, undangan, hafalan, Master, progres, permintaan, admin, proxy Qur'an/tafsir/audio, parser MP3, pembersihan terjadwal, dan pencarian surat.
- **Playwright** (`tests/e2e`) menjalankan alur utama di dua viewport, **iPhone** dan **desktop**, terhadap `wrangler dev` di port 8788 dengan state terpisah (`.wrangler/e2e`). File `*.last.ts` mengubah Master, jadi dijalankan paling akhir dan berurutan. Selain alur fitur, ada:
  - `a11y.spec.ts`: audit axe-core (WCAG 2.1 AA) semua halaman di tema terang dan gelap, plus fokus keyboard.
  - `devices.spec.ts`: semua halaman tanpa scroll horizontal di iPhone SE, iPhone Pro Max, iPad (portrait & landscape), dan laptop.
  - `pwa.spec.ts`: manifest & ikon, mode offline lewat service worker, dan panduan pasang di iPhone.

  Service worker diblokir di tes lain agar hasilnya deterministik.

---

## Deploy

Deploy berjalan otomatis lewat **Workers Builds** setiap kali ada push ke `main`. Panduan lengkap, mulai dari membuat D1, mengaktifkan Email Service, custom domain, sampai mengisi secret, ada di **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**.

Konfigurasi produksi:

| Jenis | Nama | Keterangan |
|---|---|---|
| var | `APP_URL` | URL publik aplikasi |
| var | `EMAIL_FROM` | Pengirim email notifikasi |
| secret | `ADMIN_EMAIL` | Email admin. Diisi di dashboard, **tidak pernah ditulis di repo** |
| secret | `OTP_PEPPER` | String acak untuk hash OTP |

Migrasi D1 baru diterapkan dengan `npm run db:migrate:remote` sebelum kode yang membutuhkannya di-push.

---

## Keamanan & Privasi

- OTP dan token sesi **hanya disimpan sebagai hash**. OTP memakai SHA-256 + *pepper* rahasia.
- Cookie sesi `__Host-` dengan atribut `HttpOnly`, `Secure`, dan `SameSite=Lax`.
- Perlindungan CSRF dengan pengecekan header `Origin` pada setiap permintaan yang mengubah data.
- Pembatasan laju untuk OTP, verifikasi, undangan, dan permintaan hafalan. OTP maksimal 5 percobaan, dengan jeda kirim ulang 60 detik.
- Pesan login selalu sama ("Jika email terdaftar, kode telah dikirim"), sehingga email terdaftar tidak bisa ditebak.
- Menonaktifkan pengguna langsung mencabut semua sesinya.
- Header keamanan (CSP dan lainnya) diatur di `public/_headers`.
- Tidak ada pelacak atau analitik pihak ketiga.

---

## Dokumentasi Lain

| Dokumen | Isi |
|---|---|
| [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md) | Spesifikasi lengkap: fitur, aturan, model data, API, tahapan |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Langkah setup Cloudflare dan deploy |
| [docs/AUDIO-LESSONS.md](docs/AUDIO-LESSONS.md) | Pelajaran penggabungan MP3, aturan wajib, dan checklist audio |
| [docs/HANDOFF_PROMPT.md](docs/HANDOFF_PROMPT.md) | Prompt serah terima untuk melanjutkan pengembangan |

---

## Atribusi

- Teks Al-Qur'an, transliterasi, terjemahan, Tafsir Kemenag, dan audio as-Sudais: **[equran.id](https://equran.id)** API v2.
- Audio Syaikh Sa'ud asy-Syuraim: **[everyayah.com](https://everyayah.com)**.
- **Tafsir Al-Mukhtashar** (Markaz Tafsir li ad-Dirasat al-Qur'aniyah) edisi Bahasa Indonesia, bersumber dari [QuranEnc](https://quranenc.com), lewat dataset terbuka [spa5k/tafsir_api](https://github.com/spa5k/tafsir_api).
- Font **LPMQ Isep Misbah**: Lajnah Pentashihan Mushaf Al-Qur'an, Kementerian Agama RI.
- Font **Amiri Quran** dan **Plus Jakarta Sans** (SIL Open Font License), di-*host* sendiri lewat paket Fontsource.
