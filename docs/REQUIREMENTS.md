# Hafalan Ku — Dokumen Requirement

| | |
|---|---|
| **Versi** | 1.0 (draf untuk persetujuan) |
| **Tanggal** | 12 Desember 2026 |
| **URL produksi** | `https://hafalanku.masaril.dev` |
| **Repository** | `github.com/amiril84/hafalan` |
| **Status** | Tema & tafsir sudah diputuskan; model hafalan per-user sedang dirancang ulang (lihat §14) |

---

## Daftar Isi

1. [Ringkasan](#1-ringkasan)
2. [Peran Pengguna](#2-peran-pengguna)
3. [Autentikasi & Undangan](#3-autentikasi--undangan)
4. [Halaman & Fitur](#4-halaman--fitur)
5. [Pemutar Audio](#5-pemutar-audio)
6. [Navigasi](#6-navigasi)
7. [Sumber Data Al-Qur'an](#7-sumber-data-al-quran)
8. [Model Data](#8-model-data)
9. [API Internal](#9-api-internal)
10. [Data Awal (Seeding)](#10-data-awal-seeding)
11. [Kebutuhan Non-Fungsional](#11-kebutuhan-non-fungsional)
12. [Arsitektur & Deployment](#12-arsitektur--deployment)
13. [Tahapan Pengerjaan](#13-tahapan-pengerjaan)
14. [Keputusan Terbuka](#14-keputusan-terbuka)
15. [Di Luar Cakupan](#15-di-luar-cakupan)

---

## 1. Ringkasan

**Hafalan Ku** adalah web app privat untuk menghafal ayat-ayat pilihan Al-Qur'an. Akses hanya lewat undangan dari admin. Setiap pengguna mencatat progres hafalannya sendiri per ayat, mendengarkan murattal Syaikh Abdurrahman as-Sudais dengan opsi pengulangan, dan membaca terjemahan serta tafsir per ayat.

Aplikasi dirancang *mobile-first* (iPhone) tetapi tetap nyaman di iPad, laptop, dan PC. Bahasa antarmuka: **Bahasa Indonesia**.

---

## 2. Peran Pengguna

| Peran | Cara mendapat akses | Kemampuan |
|---|---|---|
| **Admin** | Email yang ditetapkan di variabel server `ADMIN_EMAIL`. Nilainya diisi di dashboard Cloudflare dan tidak ditulis di repo. Login dengan email + OTP, tanpa kode undangan. | Semua kemampuan User, ditambah: membuat undangan, menambah dan menghapus hafalan, melihat daftar pengguna beserta aktivitas dan progresnya, menonaktifkan pengguna. |
| **User** | Registrasi sekali dengan kode undangan, lalu login dengan email + OTP. | Melihat daftar hafalan, menandai ayat yang sudah hafal, memutar audio, membaca terjemahan dan tafsir. |

Ketentuan:

- Peran admin ditentukan dari `ADMIN_EMAIL` di server. Peran ini tidak bisa diberikan lewat antarmuka.
- Admin juga punya progres hafalan sendiri, sama seperti user.

---

## 3. Autentikasi & Undangan

### 3.1 Membuat undangan (Admin)

1. Admin membuka **Admin → Undangan → Buat Undangan**.
2. Admin bisa mengisi **label** opsional (misal "Pak Budi") untuk memudahkan pelacakan, dan **masa berlaku** (default 7 hari; pilihan 1, 3, 7, 14, 30 hari).
3. Sistem membuat:
   - **Kode undangan** 8 karakter dalam format `XXXX-XXXX`. Alfabetnya Crockford Base32, tanpa huruf yang mirip seperti O/0 atau I/1.
   - **Link undangan**: `https://hafalanku.masaril.dev/undangan/XXXX-XXXX`.
4. Tombol **"Salin pesan WhatsApp"** menyalin teks siap kirim, contoh:
   > Assalamu'alaikum. Anda diundang bergabung di *Hafalan Ku*.
   > Buka link berikut: https://hafalanku.masaril.dev/undangan/AB7K-92QX
   > Kode undangan: *AB7K-92QX* (berlaku sampai 19 Des 2026)
5. Tersedia juga tombol **Salin link** dan **Salin kode** secara terpisah.
6. Satu kode hanya untuk **satu pengguna** dan hanya bisa dipakai sekali.
7. Daftar undangan menampilkan status: **Aktif**, **Terpakai** (oleh siapa, kapan), **Kedaluwarsa**, atau **Dicabut**. Admin bisa **mencabut** undangan yang masih aktif.

### 3.2 Registrasi (User baru)

1. User membuka link undangan. Halaman registrasi tampil dengan kode sudah terisi; kode juga bisa diketik manual lewat `/daftar`.
2. Sistem memvalidasi kode. Jika tidak valid, kedaluwarsa, atau dicabut, muncul pesan yang jelas dan saran untuk menghubungi admin.
3. User mengisi **Nama** (untuk sapaan dan daftar pengguna di admin) dan **Email**.
4. User menekan **"Kirim Kode"**. OTP 6 digit dikirim ke email tersebut.
5. User memasukkan OTP. Jika benar, akun dibuat, undangan ditandai **Terpakai**, sesi dimulai, dan user diarahkan ke Beranda.
6. Undangan baru dianggap terpakai **setelah OTP berhasil diverifikasi**, bukan saat email dimasukkan.
7. Jika email sudah terdaftar, user diarahkan ke halaman login, dan undangan tetap aktif.

### 3.3 Login (User terdaftar & Admin)

1. Di `/masuk`, user memasukkan email lalu menekan **"Kirim Kode"**.
2. Jika email terdaftar dan aktif, atau sama dengan `ADMIN_EMAIL`, OTP dikirim.
3. Untuk mencegah penebakan email terdaftar, pesan yang tampil selalu sama: *"Jika email terdaftar, kode telah dikirim."*
4. User memasukkan OTP. Jika benar, sesi dimulai.
5. Akun admin dibuat otomatis saat admin login pertama kali.

### 3.4 Ketentuan OTP & Sesi

| Aturan | Nilai |
|---|---|
| Panjang OTP | 6 digit angka |
| Masa berlaku OTP | 10 menit |
| Maksimal percobaan per OTP | 5 kali, setelah itu OTP hangus |
| Jeda kirim ulang | 60 detik |
| Batas permintaan OTP | 5 per jam per email, 20 per jam per IP |
| Penyimpanan OTP | Hanya hash (SHA-256 + *pepper* rahasia), tidak pernah teks asli |
| Masa sesi | **90 hari**, diperpanjang otomatis jika aktif (*sliding*) |
| Cookie sesi | `HttpOnly`, `Secure`, `SameSite=Lax`; token acak 256-bit, yang disimpan di DB hanya hash-nya |
| Logout | Mencabut sesi di perangkat ini |
| Pengguna dinonaktifkan | Semua sesinya langsung dicabut |

Input OTP mendukung `autocomplete="one-time-code"` agar iPhone bisa mengisi kode otomatis dari Mail.

### 3.5 Email OTP

- Dikirim lewat **Cloudflare Email Service** dari alamat `Hafalan Ku <noreply@hafalanku.masaril.dev>`.
- Isi email berupa HTML sederhana bermerek Hafalan Ku, dengan alternatif teks biasa. Memuat kode yang besar dan mudah dibaca, masa berlaku, dan catatan "abaikan jika Anda tidak meminta kode ini".
- Subjek email: `Kode masuk Hafalan Ku: 123456`. Kode ditaruh di subjek supaya terlihat langsung di notifikasi iPhone.

---

## 4. Halaman & Fitur

### 4.1 Landing Page (`/`, belum login)

Halaman publik yang rapi dan cepat. Isinya:

1. **Hero**: logo dan nama "Hafalan Ku", tagline singkat, tombol **Masuk**, dan tautan sekunder "Punya kode undangan? Daftar".
2. **Ayat motivasi**: QS. Al-Qamar [54]: 17 dalam teks Arab beserta terjemahannya.
3. **Fitur singkat**, 3–4 poin dengan ikon: Murattal as-Sudais dengan pengulangan, Terjemahan & tafsir per ayat, Catat progres hafalan, Bisa dipasang di layar utama ponsel.
4. **Footer**: catatan "Akses khusus undangan" dan atribusi sumber data.

Jika user sudah login, `/` langsung diarahkan ke `/beranda`.

### 4.2 Beranda (`/beranda`)

**Header**:
- Sapaan "Assalamu'alaikum, {Nama}".
- Ringkasan progres pribadi: jumlah ayat yang sudah dihafal dari total ayat (misal 14 dari 128) dalam progress bar, ditambah hitungan hafalan *Sudah hafal / Proses / Belum*.

**Filter** (chip yang bisa di-scroll horizontal): Semua · Belum · Proses · Sudah hafal.

**Daftar card hafalan**:
- **Urutan**: nomor surat naik, lalu ayat awal naik.
- **Isi tiap card**:
  - Nomor surat (badge).
  - Nama surat Latin dan Arab.
  - Rentang ayat, misal "Ayat 183–188", atau "Ayat 255" jika satu ayat.
  - Jumlah ayat.
  - Status dan progres, misal "4/6" dengan bar.
- **Aturan status** (per user):

  | Status | Kondisi | Visual |
  |---|---|---|
  | **Belum dihafal** | 0 ayat ditandai | Ikon lingkaran putus-putus, warna netral |
  | **Proses** | 1 sampai (n−1) ayat ditandai | Ikon setengah lingkaran, warna kuning/amber, progres x/n |
  | **Sudah hafal** | Semua ayat ditandai | Ikon centang, warna hijau, card diberi aksen "selesai" |

- Ketuk card untuk membuka **Detail Hafalan**.
- **Khusus admin**: setiap card punya tombol **Hapus** (ikon tempat sampah, di menu "⋯" agar tidak salah ketuk). Lihat §4.6.3.
- **Layout**: 1 kolom di ponsel, 2 kolom di tablet, 3 kolom di desktop.
- Tampilkan *skeleton* saat memuat, dan *empty state* jika belum ada hafalan atau hasil filter kosong.

### 4.3 Detail Hafalan (`/hafalan/:id`)

**Header halaman**:
- Nama surat (Latin dan Arab), arti nama surat, tempat turun (Makkiyah/Madaniyah), rentang ayat, dan progres x/n.

**Toolbar pengaturan tampilan** (pilihan disimpan di perangkat):

| Kontrol | Fungsi | Default |
|---|---|---|
| Terjemahan | Tampilkan/sembunyikan terjemahan semua ayat | Tampil |
| Latin | Tampilkan/sembunyikan transliterasi | Sembunyi |
| Mode Murajaah | Teks Arab diburamkan; ketuk ayat untuk menampilkan atau menyembunyikannya lagi. Ada tombol "Tampilkan semua". | Mati |
| Ukuran huruf Arab | 4 tingkat (S / M / L / XL) | M (L di tablet/desktop) |
| **Putar Semua** | Memutar semua ayat dalam rentang secara berurutan (§5) | — |

Di ponsel, toolbar diringkas: tombol **Putar Semua** tetap terlihat, sedangkan kontrol lain ada di *bottom sheet* "Tampilan".

**Baris ayat** (satu baris per ayat):

1. Nomor ayat dalam medali.
2. **Teks Arab**: rata kanan, `dir="rtl"`, font mushaf (§11.4).
3. **Latin**: opsional.
4. **Terjemahan**: bisa disembunyikan.
5. **Aksi**:
   - ▶ **Putar**: memutar ayat ini dengan jumlah ulang sesuai pengaturan global.
   - 📖 **Tafsir**: membuka Halaman Tafsir ayat ini.
   - ✓ **Tandai hafal**: toggle. Saat ditandai, muncul animasi kecil, progres di header langsung berubah, dan status card di Beranda ikut berubah. Bisa dibatalkan dengan mengetuk lagi.
6. Ayat yang sedang diputar diberi **highlight** dan layar **auto-scroll** ke ayat tersebut.

**Bawah halaman**: tombol **← Hafalan sebelumnya** dan **Hafalan berikutnya →**, mengikuti urutan di Beranda.

### 4.4 Halaman Tafsir (`/hafalan/:id/tafsir/:ayat`)

**Header**: "Tafsir QS. {Surat} [{no}]: {ayat}".

**Konten**:

1. **Teks Arab**
2. **Terjemahan**
3. **Tafsir**: teks lengkap dengan paragraf terjaga.
4. **Sumber**: nama kitab tafsir, penulis atau penyusun, dan penerbit atau sumber datanya.

**Pilihan sumber tafsir**: tab atau segmented control jika lebih dari satu sumber (lihat §7.3 dan §14). Pilihan terakhir diingat.

**Kontrol**:
- Toggle **"Tafsir saja"**: menyembunyikan teks Arab dan terjemahan.
- **Salin Tafsir**: menyalin teks tafsir beserta keterangan sumber.
- **Salin Semua**: menyalin teks Arab, terjemahan, dan tafsir dengan format:
  ```
  QS. Al-Baqarah [2]: 255

  اللّٰهُ لَآ اِلٰهَ اِلَّا هُوَۚ ...

  "Allah, tidak ada tuhan selain Dia ..."

  Tafsir (Tafsir Al-Mukhtashar):
  ...

  — Disalin dari Hafalan Ku
  ```
- Setelah menyalin, muncul *toast* "Tersalin".
- **Putar** audio ayat ini.

**Navigasi**: **← Ayat sebelumnya** / **Ayat berikutnya →**, terbatas di dalam rentang hafalan. Tombol dinonaktifkan di ujung rentang. Ada juga tombol kembali ke Detail Hafalan.

### 4.5 Akun

Menu avatar di pojok kanan atas berisi:
- Nama dan email.
- Tema: Terang / Gelap / Ikuti sistem.
- Keluar.

### 4.6 Admin (`/admin`) — hanya untuk peran Admin

Akses selain admin ke `/admin` dan `/api/admin/*` ditolak dengan **403** dan diarahkan ke Beranda.

Halaman memakai tiga tab: **Hafalan · Undangan · Pengguna**.

#### 4.6.1 Tambah Hafalan

Form dirancang agar tidak penuh di iPhone:

1. **Pilih Surat**: tombol yang membuka *bottom sheet* (ponsel) atau *popover* (desktop) berisi:
   - Kolom pencarian yang menerima nama Latin dengan pencarian longgar ("baqarah", "al baqoroh"), nomor ("2"), atau nama Arab.
   - Daftar 114 surat: nomor, nama Latin, nama Arab, jumlah ayat.
2. **Rentang ayat**, muncul setelah surat dipilih:
   - Segmented control dengan tiga mode: **Satu ayat** | **Rentang** | **Satu surat**.
   - **Satu ayat**: satu input angka **Ayat**.
   - **Rentang**: input angka **Dari** dan **Sampai** dengan tombol − / +, otomatis dibatasi 1…jumlah ayat surat. Nilai *Sampai* tidak boleh lebih kecil dari *Dari*.
   - **Satu surat**: tanpa input; otomatis ayat 1 sampai ayat terakhir surat, misal "Al-Mulk 1–30 · 30 ayat".
   - Pada surat panjang, daftar ayat di Detail Hafalan dirender bertahap (*virtualized*) agar tetap ringan.
   - Di iPhone, input memakai `inputmode="numeric"` agar keyboard angka yang muncul.
3. **Pratinjau**: ringkasan "Al-Baqarah 183–188 · 6 ayat" dan potongan teks Arab ayat pertama.
4. **Validasi**:
   - Rentang yang **sama persis** dengan hafalan yang sudah ada ditolak.
   - Rentang yang **tumpang tindih** memunculkan peringatan, misal "Ayat 185–186 sudah ada di hafalan Al-Baqarah 183–188", dengan pilihan *Tetap tambahkan* atau *Batal*.
5. Tombol **Simpan**. Setelah berhasil, muncul toast dan hafalan langsung tampil di Beranda semua pengguna.

Di tab ini juga ada daftar ringkas semua hafalan (urutan sama dengan Beranda) sebagai referensi, dengan tombol hapus yang memakai alur §4.6.3.

#### 4.6.2 Undangan

- Tombol **Buat Undangan** (§3.1).
- Daftar undangan, terbaru di atas: kode, label, status, dibuat, kedaluwarsa, dipakai oleh. Aksi: salin pesan WA, salin link, cabut.

#### 4.6.3 Hapus Hafalan

- Bisa dilakukan dari card di Beranda (menu "⋯" → Hapus) atau dari daftar di tab Hafalan.
- Muncul **dialog konfirmasi** dengan teks: *"Hapus hafalan Al-Baqarah 183–188? Hafalan ini akan hilang dari Beranda semua pengguna. Tindakan ini tidak bisa dibatalkan."* Tombol: **Batal** (default) dan **Hapus** (merah).
- Catatan progres per ayat **tidak dihapus**, karena tersimpan per ayat (§8). Jika hafalan yang sama ditambahkan lagi, progres lama akan muncul kembali.

#### 4.6.4 Pengguna

Tabel di desktop, daftar card di ponsel:

| Kolom | Keterangan |
|---|---|
| Nama & email | — |
| Peran | Admin / User |
| Status | Aktif / Nonaktif |
| Terdaftar | Tanggal registrasi, dan via undangan apa |
| Akses terakhir | Waktu relatif ("2 jam lalu") dengan tooltip waktu lengkap |
| Perangkat terakhir | Contoh "iPhone · iOS 18 · Safari" atau "Windows · Chrome" |
| Progres | x/128 ayat; hafalan selesai y/25 |

Ketuk satu pengguna untuk membuka detailnya:
- Daftar **sesi/perangkat**: perangkat, browser, negara/kota dari Cloudflare, waktu login, akses terakhir.
- Progres per hafalan.
- Aksi: **Nonaktifkan/Aktifkan** dan **Keluarkan dari semua perangkat**.

Catatan teknis:
- Info perangkat diambil dari User-Agent dan *Client Hints* jika tersedia.
- Safari tidak mengirim model iPhone yang spesifik, jadi yang tampil cukup "iPhone".
- *Akses terakhir* diperbarui paling sering setiap 5 menit per sesi agar penulisan ke DB tetap hemat.

---

## 5. Pemutar Audio

- **Qari**: Syaikh Abdurrahman as-Sudais, kunci audio `"03"` dari API equran.id v2. Qari ini tetap dan tidak bisa diganti.
- **Mini-player menempel** di bagian bawah layar (di atas *safe area* iPhone). Muncul begitu audio diputar. Isinya:
  - Info yang sedang diputar, misal "Al-Baqarah 185 · ulangan 2/3".
  - Tombol ⏮ ayat sebelumnya, ⏯ putar/jeda, ⏭ ayat berikutnya, ⏹ berhenti.
  - **Pengulangan: 1× / 2× / 3×**. Ini pengaturan global yang disimpan di perangkat, default 1×.
- **Putar per ayat**: ayat tersebut diputar sebanyak N kali, lalu berhenti.
- **Putar Semua**: ayat diputar dari awal sampai akhir rentang. **Setiap ayat diulang N kali** sebelum lanjut ke ayat berikutnya, lalu berhenti di akhir rentang.
- **Highlight** ayat yang sedang diputar dan auto-scroll ke ayat tersebut. Auto-scroll berhenti sementara jika user sedang menggulir manual.
- **Media Session API**: judul, qari, dan artwork tampil di lock screen dan Control Center iPhone, lengkap dengan tombol next/prev. Audio tetap berjalan saat layar dikunci.
- **Implementasi**:
  - Satu elemen `<audio>` dipakai ulang, karena iOS mewajibkan pemutaran pertama dipicu oleh interaksi pengguna.
  - Ayat berikutnya di-*preload*.
  - Jika audio gagal dimuat, muncul pesan "Audio gagal dimuat, coba lagi" dan pemutar tidak macet.
- Pindah halaman di dalam aplikasi **tidak menghentikan** audio, karena aplikasinya berupa SPA.

---

## 6. Navigasi

| Halaman | Navigasi |
|---|---|
| Semua halaman (sudah login) | **Top bar** berisi: tombol **Kembali** (kecuali di Beranda), logo "Hafalan Ku" (ke Beranda), tombol **Beranda**, tombol **Admin** (khusus admin), dan menu akun |
| Detail Hafalan | Bawah halaman: **Hafalan sebelumnya / berikutnya** (urutan Beranda) |
| Tafsir | Bawah halaman: **Ayat sebelumnya / berikutnya** (dalam rentang); tombol "Kembali ke daftar ayat" |
| Admin | Tab Hafalan / Undangan / Pengguna; tombol Beranda di top bar |

Ketentuan tambahan:
- Di desktop, ada *breadcrumb* di bawah top bar, misal `Beranda › Al-Baqarah 183–188 › Tafsir ayat 185`.
- Tombol Kembali kembali ke halaman logis sebelumnya. Jika halaman dibuka langsung dari link, tombol ini mengarah ke induknya.
- Semua URL bisa di-*bookmark* dan dibagikan, tetapi tetap mewajibkan login.

---

## 7. Sumber Data Al-Qur'an

### 7.1 equran.id API v2 (`https://equran.id/api/v2`)

| Endpoint | Dipakai untuk |
|---|---|
| `GET /surat` | Daftar 114 surat: nomor, nama, namaLatin, jumlahAyat, tempatTurun, arti |
| `GET /surat/{nomor}` | Ayat per surat: `teksArab`, `teksLatin`, `teksIndonesia`, `audio["03"]` (as-Sudais) |
| `GET /tafsir/{nomor}` | Tafsir Kemenag per ayat |

### 7.2 Caching

- Worker berperan sebagai *proxy* data Qur'an di `/api/quran/*`.
- Respons disimpan dengan **Cache API** (TTL 30 hari) dan header `Cache-Control` untuk browser, karena teks Qur'an tidak berubah.
- Daftar 114 surat (nama dan jumlah ayat) **dibundel statis** di aplikasi. Ini dipakai untuk pemilih surat dan validasi rentang tanpa memanggil API.
- File audio diputar langsung dari CDN equran (URL dari field `audio["03"]`), tanpa *proxy*.

### 7.3 Tafsir — opsi sumber

Hasil penelusuran tafsir berbahasa Indonesia yang datanya terbuka dan bisa diambil per ayat:

| Sumber | Karakter | Akses data |
|---|---|---|
| **Tafsir Kemenag RI** (Tahlili) | Resmi Kementerian Agama; panjang dan detail | equran.id `/tafsir/{nomor}` |
| **Tafsir Al-Mukhtashar** (Markaz Tafsir li ad-Dirasat al-Qur'aniyah, Riyadh) | Ringkas dan padat, sekitar 1 paragraf per ayat; cocok sebagai pendamping hafalan | Dataset terbuka `spa5k/tafsir_api` (edisi `indonesian-mokhtasar`, bersumber dari QuranEnc) |
| **Tafsir As-Sa'di** (*Taisir al-Karim ar-Rahman*, Syaikh Abdurrahman as-Sa'di) | Menengah; bahasanya mudah dan banyak faedah | Dataset terbuka `spa5k/tafsir_api` (edisi `id-tafsir-as-saadi`) |

Yang **tidak** tersedia sebagai data terbuka yang andal:
- **Ibnu Katsir** versi Bahasa Indonesia (hanya ada versi Arab/Inggris).
- **Tafsir Al-Misbah** (Quraish Shihab), karena terikat hak cipta penerbit.

**Keputusan**: ketiga sumber ditampilkan sebagai tab, dengan **Al-Mukhtashar** sebagai default.

Data tafsir dari `spa5k/tafsir_api` diambil per ayat via `raw.githubusercontent.com` atau jsDelivr, lalu di-cache dengan cara yang sama seperti §7.2.

---

## 8. Model Data

Database: **Cloudflare D1** (SQLite). Semua waktu disimpan sebagai epoch milidetik (UTC).

```sql
-- Pengguna
CREATE TABLE users (
  id            TEXT PRIMARY KEY,           -- UUID
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('admin','user')),
  status        TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  invite_id     TEXT REFERENCES invites(id),
  created_at    INTEGER NOT NULL,
  last_seen_at  INTEGER
);

-- Undangan
CREATE TABLE invites (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,       -- 'AB7K92QX' (tanpa tanda hubung)
  label         TEXT,
  created_by    TEXT NOT NULL REFERENCES users(id),
  created_at    INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL,
  used_at       INTEGER,
  used_by       TEXT REFERENCES users(id),
  revoked_at    INTEGER
);

-- Kode OTP (sekali pakai)
CREATE TABLE otp_codes (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL COLLATE NOCASE,
  purpose       TEXT NOT NULL CHECK (purpose IN ('login','register')),
  code_hash     TEXT NOT NULL,
  invite_id     TEXT REFERENCES invites(id),   -- untuk registrasi
  pending_name  TEXT,                          -- untuk registrasi
  attempts      INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL,
  consumed_at   INTEGER
);
CREATE INDEX idx_otp_email ON otp_codes(email, created_at);

-- Sesi login per perangkat
CREATE TABLE sessions (
  id            TEXT PRIMARY KEY,           -- hash SHA-256 dari token cookie
  user_id       TEXT NOT NULL REFERENCES users(id),
  created_at    INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL,
  last_seen_at  INTEGER NOT NULL,
  user_agent    TEXT,
  device_type   TEXT,                       -- mobile / tablet / desktop
  device_label  TEXT,                       -- 'iPhone · iOS 18 · Safari'
  country       TEXT,
  city          TEXT,
  revoked_at    INTEGER
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

-- Hafalan (global untuk semua pengguna)
CREATE TABLE hafalan (
  id            TEXT PRIMARY KEY,
  surah         INTEGER NOT NULL CHECK (surah BETWEEN 1 AND 114),
  ayat_start    INTEGER NOT NULL,
  ayat_end      INTEGER NOT NULL,
  created_by    TEXT REFERENCES users(id),
  created_at    INTEGER NOT NULL,
  CHECK (ayat_end >= ayat_start),
  UNIQUE (surah, ayat_start, ayat_end)
);

-- Progres per ayat per pengguna
CREATE TABLE ayat_progress (
  user_id       TEXT NOT NULL REFERENCES users(id),
  surah         INTEGER NOT NULL,
  ayat          INTEGER NOT NULL,
  memorized_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, surah, ayat)
);
```

Catatan:

- Status card dihitung saat dibaca, yaitu jumlah baris `ayat_progress` milik user yang berada dalam rentang hafalan. Tidak ada kolom status yang disimpan, jadi tidak ada data yang bisa tidak sinkron.
- Preferensi tampilan (terjemahan, latin, ukuran huruf, pengulangan, sumber tafsir, tema) disimpan di `localStorage` per perangkat.
- OTP dan sesi yang kedaluwarsa dibersihkan oleh **Cron Trigger** harian.

---

## 9. API Internal

Semua di bawah `/api`, berformat JSON. Endpoint selain auth mewajibkan sesi. Endpoint `/api/admin/*` mewajibkan peran admin. Endpoint yang mengubah data (POST/DELETE) memeriksa header `Origin` sebagai perlindungan CSRF.

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/invites/:code` | Cek validitas kode undangan (publik, dibatasi frekuensinya) |
| POST | `/api/auth/register/request` | `{code, name, email}` → kirim OTP registrasi |
| POST | `/api/auth/login/request` | `{email}` → kirim OTP login |
| POST | `/api/auth/verify` | `{email, otp}` → buat sesi (set cookie) |
| POST | `/api/auth/logout` | Cabut sesi saat ini |
| GET | `/api/me` | Profil dan peran pengguna |
| GET | `/api/hafalan` | Daftar hafalan, terurut, beserta progres user |
| GET | `/api/hafalan/:id` | Detail hafalan beserta daftar ayat yang sudah ditandai |
| PUT / DELETE | `/api/progress/:surah/:ayat` | Tandai / batalkan tanda hafal |
| GET | `/api/quran/surah/:n` | Proxy + cache equran `/surat/:n` |
| GET | `/api/quran/tafsir/:source/:surah/:ayat` | Tafsir per ayat; `source` ∈ `kemenag`, `mukhtashar`, `saadi` |
| POST | `/api/admin/hafalan` | `{surah, ayatStart, ayatEnd, force?}` → tambah hafalan; tanpa `force` mengembalikan 409 jika rentang tumpang tindih |
| DELETE | `/api/admin/hafalan/:id` | Hapus hafalan |
| GET / POST | `/api/admin/invites` | Daftar / buat undangan |
| POST | `/api/admin/invites/:id/revoke` | Cabut undangan |
| GET | `/api/admin/users` | Daftar pengguna beserta ringkasan |
| GET | `/api/admin/users/:id` | Detail pengguna, sesi, dan progres |
| POST | `/api/admin/users/:id/status` | `{status}` → nonaktifkan/aktifkan |
| POST | `/api/admin/users/:id/revoke-sessions` | Keluarkan dari semua perangkat |

---

## 10. Data Awal (Seeding)

Sebanyak 25 hafalan, total **128 ayat**. Tabel di bawah ditulis sesuai urutan tampil di Beranda:

| # | Surat | No. | Ayat | Jumlah |
|---|---|---|---|---|
| 1 | Al-Baqarah | 2 | 183–188 | 6 |
| 2 | Al-Baqarah | 2 | 200–202 | 3 |
| 3 | Al-Baqarah | 2 | 255 | 1 |
| 4 | Al-Baqarah | 2 | 285–286 | 2 |
| 5 | Ali 'Imran | 3 | 130–136 | 7 |
| 6 | Ali 'Imran | 3 | 190–194 | 5 |
| 7 | Al-An'am | 6 | 160–163 | 4 |
| 8 | Al-Anfal | 8 | 1–4 | 4 |
| 9 | At-Taubah | 9 | 128–129 | 2 |
| 10 | An-Nahl | 16 | 65–74 | 10 |
| 11 | Al-Isra' | 17 | 23–28 | 6 |
| 12 | Al-Isra' | 17 | 78–85 | 8 |
| 13 | Taha | 20 | 124–127 | 4 |
| 14 | Taha | 20 | 132 | 1 |
| 15 | Al-Mu'minun | 23 | 1–11 | 11 |
| 16 | Al-Furqan | 25 | 63–76 | 14 |
| 17 | Luqman | 31 | 12–19 | 8 |
| 18 | Az-Zumar | 39 | 53–54 | 2 |
| 19 | Al-Ahqaf | 46 | 13–15 | 3 |
| 20 | Al-Fath | 48 | 28–29 | 2 |
| 21 | Qaf | 50 | 16–19 | 4 |
| 22 | Al-Hasyr | 59 | 18–24 | 7 |
| 23 | Al-Jumu'ah | 62 | 9–11 | 3 |
| 24 | Al-Munafiqun | 63 | 9–11 | 3 |
| 25 | Nuh | 71 | 5–12 | 8 |

Semua rentang sudah dicek berada dalam jumlah ayat surat masing-masing.

Seeding dijalankan sebagai migrasi D1 (`migrations/0002_seed_hafalan.sql`) yang idempoten (`INSERT OR IGNORE`).

---

## 11. Kebutuhan Non-Fungsional

### 11.1 Responsif & Perangkat

- Breakpoint: ponsel (< 640 px), tablet (640–1024 px), desktop (> 1024 px).
- Diuji di: iPhone (Safari, ukuran 375–430 px), iPad (portrait dan landscape), Chrome/Safari/Edge di laptop dan PC.
- Area sentuh minimal **44 × 44 px**. Memakai `env(safe-area-inset-*)` untuk notch dan *home indicator*.
- Tidak ada zoom otomatis saat input disentuh di iOS (font input ≥ 16 px).

### 11.2 PWA

- Dilengkapi `manifest.webmanifest`, ikon (termasuk `apple-touch-icon`), `theme-color`, dan mode `standalone`, sehingga bisa "Add to Home Screen" di iPhone.
- Service worker meng-cache *app shell* dan data surat yang pernah dibuka, sehingga daftar hafalan dan teks ayat tetap bisa dibuka saat koneksi lemah. Audio memerlukan koneksi.
- Ada panduan singkat pemasangan di iPhone (banner sekali tampil).

### 11.3 UI & Tampilan

- Tampilan *polished*: tipografi rapi, ruang lega, transisi halus (≤ 200 ms), dan menghormati `prefers-reduced-motion`.
- Tema warna: **Tema A — Hijau Emas Klasik**.

  | Token | Terang | Keterangan |
  |---|---|---|
  | `primary` | `#0F3D2E` | Hijau zamrud: header, tombol utama, badge nomor surat |
  | `accent` | `#C9A227` | Emas: logo, ornamen, tombol Admin (`#F2D27A`) |
  | `bg` | `#F6F1E4` | Krem: latar halaman |
  | `surface` | `#FFFDF7` | Card, border `#E7DEC7` |
  | `text` / `muted` | `#1F2A24` / `#56625B` | Teks utama / sekunder |
  | Status *Sudah hafal* | `#1B6B44` di atas `#E1F0E6` | — |
  | Status *Proses* | `#86600A` di atas `#FBEDC4` | — |
  | Status *Belum* | `#5B6470` di atas `#ECEEF0` | — |

- Header memakai ornamen garis bintang segi-8 yang samar, sesuai mockup.
- Mode **Gelap** adalah turunan Tema A: latar hijau sangat gelap, card hijau gelap, dan aksen emas. Mode gelap mengikuti pengaturan sistem, dengan opsi manual.
- Ikon memakai satu set ikon garis yang konsisten, misal Lucide.
- Font Latin: **Plus Jakarta Sans**.

### 11.4 Teks Arab

- Font **LPMQ IsepMisbah** (font mushaf standar Kemenag, cocok dengan teks equran.id), di-*self-host* dalam format woff2. Cadangannya *Amiri Quran*.
- Ukuran dasar 28 px di ponsel, dengan `line-height` sekitar 2.2 agar harakat tidak bertumpuk.
- Atribut `lang="ar"` dan `dir="rtl"` dipasang di setiap blok teks Arab.

### 11.5 Performa

- Beranda: LCP < 2,5 detik di 4G. Bundle JS awal < 200 KB (gzip).
- Data Qur'an di-cache di edge dan browser.

### 11.6 Aksesibilitas

- Kontras warna minimal WCAG AA (4,5:1).
- Semua kontrol bisa dioperasikan dengan keyboard, fokus terlihat, dan ikon diberi `aria-label`.
- Status hafalan dibedakan dengan **ikon dan teks**, bukan hanya warna.

### 11.7 Keamanan & Privasi

- Mengikuti seluruh aturan OTP dan sesi di §3.4.
- Rate limiting memakai **Workers Rate Limiting binding**.
- Header keamanan: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`.
- Tidak ada data pribadi yang dikirim ke pihak ketiga. Email hanya dipakai untuk login.
- Semua rahasia dan email admin disimpan sebagai variabel/secret Worker, tidak di repo.

---

## 12. Arsitektur & Deployment

```
Browser (React SPA + PWA)
        │  HTTPS  hafalanku.masaril.dev
        ▼
Cloudflare Worker "hafalanku"
  ├─ Static Assets  → React build (Vite)
  ├─ Hono API       → /api/*
  ├─ D1             → hafalanku-db
  ├─ Email Service  → kirim OTP
  ├─ Rate Limiting  → OTP & undangan
  ├─ Cache API      → proxy equran.id & tafsir
  └─ Cron Trigger   → bersih-bersih harian
        │
        ├──► equran.id API v2 (teks, terjemahan, tafsir Kemenag)
        ├──► dataset tafsir terbuka (Al-Mukhtashar, As-Sa'di)
        └──  Browser memutar audio langsung dari CDN equran
```

| Komponen | Pilihan |
|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind CSS, React Router |
| Backend | Hono di Cloudflare Workers (TypeScript) |
| Database | Cloudflare D1 + migrasi SQL (`migrations/`) |
| Email | Cloudflare Email Service, domain `masaril.dev` |
| Domain | Workers Custom Domain `hafalanku.masaril.dev` |
| CI/CD | **Workers Builds** yang terhubung ke repo GitHub: setiap push ke `main` → build → `wrangler d1 migrations apply --remote` → deploy |
| Testing | Vitest (unit + `@cloudflare/vitest-pool-workers` untuk API), Playwright (alur utama di viewport iPhone dan desktop) |

**Variabel & rahasia** (diisi di dashboard Cloudflare, tidak di repo):

| Nama | Jenis | Isi |
|---|---|---|
| `ADMIN_EMAIL` | secret | Email admin |
| `APP_URL` | var | `https://hafalanku.masaril.dev` |
| `EMAIL_FROM` | var | `Hafalan Ku <noreply@hafalanku.masaril.dev>` |
| `OTP_PEPPER` | secret | String acak 32 byte |

**Struktur repo (rencana)**:

```
hafalan/
├─ docs/REQUIREMENTS.md
├─ migrations/               # 0001_init.sql, 0002_seed_hafalan.sql
├─ src/
│  ├─ worker/                # Hono API, auth, email, quran proxy
│  └─ app/                   # React SPA (pages, components, audio player)
├─ public/                   # ikon, manifest, font
├─ tests/
├─ wrangler.jsonc
└─ package.json
```

**Langkah setup satu kali** (dibantu saat implementasi):

1. Mengaktifkan Email Service untuk domain `masaril.dev`. Record DNS (SPF/DKIM) ditambahkan otomatis oleh Cloudflare.
2. Membuat database D1 `hafalanku-db`.
3. Menghubungkan repo `amiril84/hafalan` di **Workers & Pages → Workers Builds**.
4. Menambahkan custom domain `hafalanku.masaril.dev` ke Worker.
5. Mengisi secret `ADMIN_EMAIL` dan `OTP_PEPPER`.

---

## 13. Tahapan Pengerjaan

| Tahap | Isi | Hasil yang bisa dicek |
|---|---|---|
| 1. Fondasi | Scaffold proyek, D1 + migrasi + seed, deploy kosong ke `hafalanku.masaril.dev` | URL produksi aktif |
| 2. Auth | Undangan, registrasi, login OTP via email, sesi, admin | Admin bisa login; user baru bisa daftar dengan undangan |
| 3. Inti hafalan | Beranda + card + status, Detail Hafalan, tandai hafal | Alur hafalan berjalan |
| 4. Audio | Mini-player, pengulangan, Putar Semua, Media Session | Bisa diputar di iPhone dengan layar terkunci |
| 5. Tafsir | Halaman tafsir, multi-sumber, salin | — |
| 6. Admin | Tambah/hapus hafalan, daftar pengguna & perangkat | — |
| 7. Poles | Landing page, PWA, dark mode, aksesibilitas, uji lintas perangkat | Siap dipakai |

### Kriteria penerimaan utama

- [ ] Pengguna tanpa undangan tidak bisa membuat akun.
- [ ] Kode undangan yang sudah terpakai, dicabut, atau kedaluwarsa ditolak dengan pesan yang jelas.
- [ ] OTP sampai ke email dalam < 1 menit; OTP salah 5 kali membuat kode hangus.
- [ ] Hanya email `ADMIN_EMAIL` yang melihat menu Admin; akses langsung ke `/admin` oleh user biasa ditolak.
- [ ] Card di Beranda terurut sesuai urutan surat lalu ayat, dan statusnya berubah segera setelah ayat ditandai.
- [ ] Progres user A tidak memengaruhi user B.
- [ ] Putar Semua dengan pengulangan 3× memutar setiap ayat 3 kali secara berurutan dan berhenti di ayat terakhir, termasuk di iPhone saat layar terkunci.
- [ ] Hafalan yang ditambahkan admin langsung muncul di Beranda semua pengguna; hafalan yang dihapus (setelah konfirmasi) hilang dari semua pengguna.
- [ ] Halaman Admin menampilkan setiap pengguna dengan waktu akses terakhir dan perangkatnya.
- [ ] Semua halaman nyaman dipakai di iPhone, iPad, dan desktop, tanpa scroll horizontal.

---

## 14. Keputusan Terbuka

| # | Hal | Opsi | Rekomendasi |
|---|---|---|---|
| K1 | **Sumber tafsir** | ✅ **Diputuskan**: ketiganya (Kemenag, Al-Mukhtashar, As-Sa'di) sebagai tab, default Al-Mukhtashar | — |
| K2 | **Tema warna** | ✅ **Diputuskan**: Tema A — Hijau Emas Klasik (§11.3) | — |
| K3 | **Hafalan per-user, permintaan tambah hafalan dengan approval admin, dan Master Hafalan** | Sedang dirancang ulang | Menunggu jawaban pertanyaan lanjutan |

---

## 15. Di Luar Cakupan

Fitur berikut tidak termasuk versi 1:

- Mengedit rentang hafalan yang sudah ada. Caranya: hapus lalu tambah ulang.
- Memilih qari selain as-Sudais.
- Unduh audio untuk offline.
- Notifikasi pengingat murajaah, statistik streak, dan leaderboard.
- Login dengan Google atau password.
- Multi-admin lewat antarmuka.
