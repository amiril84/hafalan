# Hafalan Ku — Dokumen Requirement

| | |
|---|---|
| **Versi** | 1.1 |
| **Tanggal** | 12 Desember 2026 |
| **URL produksi** | `https://hafalanku.masaril.dev` |
| **Repository** | `github.com/amiril84/hafalan` |
| **Status** | Tahap 1–8 selesai — siap dipakai |

### Riwayat perubahan

| Versi | Perubahan |
|---|---|
| 1.0 | Draf awal. Satu daftar hafalan yang sama untuk semua pengguna. |
| 1.1 | Setiap pengguna punya daftar hafalan sendiri; daftar admin menjadi **Master Hafalan** yang bisa diikuti; user bisa mengajukan hafalan baru dengan approval admin; notifikasi email; mode tambah "Satu surat"; Tema A; tiga sumber tafsir. |
| 1.1a | Tafsir As-Sa'di dihapus atas permintaan pengguna; tinggal Al-Mukhtashar (default) dan Kemenag (migrasi 0006). |
| 1.1b | Tahap 7: form Ajukan/Tambah ke Master, tab Permintaan & Pengguna, email notifikasi, audio rentang panjang diunduh bertahap. |
| 1.1c | Tahap 8: PWA (manifest, service worker, offline, panduan pasang), audit aksesibilitas otomatis (axe, terang & gelap), uji lintas perangkat, landing diperbarui (dua qari). |

---

## Daftar Isi

1. [Ringkasan](#1-ringkasan)
2. [Peran & Konsep Utama](#2-peran--konsep-utama)
3. [Autentikasi & Undangan](#3-autentikasi--undangan)
4. [Halaman & Fitur Pengguna](#4-halaman--fitur-pengguna)
5. [Halaman Admin](#5-halaman-admin)
6. [Pemutar Audio](#6-pemutar-audio)
7. [Navigasi](#7-navigasi)
8. [Notifikasi Email](#8-notifikasi-email)
9. [Sumber Data Al-Qur'an](#9-sumber-data-al-quran)
10. [Model Data](#10-model-data)
11. [API Internal](#11-api-internal)
12. [Data Awal (Seeding)](#12-data-awal-seeding)
13. [Kebutuhan Non-Fungsional](#13-kebutuhan-non-fungsional)
14. [Arsitektur & Deployment](#14-arsitektur--deployment)
15. [Tahapan Pengerjaan & Kriteria Penerimaan](#15-tahapan-pengerjaan--kriteria-penerimaan)
16. [Keputusan yang Sudah Diambil](#16-keputusan-yang-sudah-diambil)
17. [Di Luar Cakupan](#17-di-luar-cakupan)

---

## 1. Ringkasan

**Hafalan Ku** adalah web app privat untuk menghafal ayat-ayat pilihan Al-Qur'an. Akses hanya lewat undangan dari admin.

Setiap pengguna menyusun **daftar hafalannya sendiri** dengan dua cara:
- **Mengikuti Master Hafalan** yang disusun admin. Bisa semuanya atau sebagian.
- **Mengajukan hafalan baru**, yang baru masuk ke daftar setelah disetujui admin.

Setiap pengguna mencatat progres hafalan per ayat, mendengarkan murattal Syaikh Abdurrahman as-Sudais dengan opsi pengulangan, serta membaca terjemahan dan tafsir per ayat.

Aplikasi dirancang *mobile-first* (iPhone) tetapi tetap nyaman di iPad, laptop, dan PC. Bahasa antarmuka: **Bahasa Indonesia**.

---

## 2. Peran & Konsep Utama

### 2.1 Peran

| Peran | Cara mendapat akses | Kemampuan |
|---|---|---|
| **Admin** | Email yang ditetapkan di secret server `ADMIN_EMAIL`. Nilainya diisi di dashboard Cloudflare dan tidak ditulis di repo. Login dengan email + OTP, tanpa kode undangan. | Mengelola **Master Hafalan** (tambah dan hapus langsung, tanpa approval), meninjau permintaan hafalan, membuat undangan, melihat dan mengelola pengguna. Admin juga menghafal dan mencatat progres pada Master Hafalan. |
| **User** | Registrasi sekali dengan kode undangan, lalu login dengan email + OTP. | Menyusun daftar hafalan pribadi (dari Master atau lewat permintaan), menghapus hafalan dari daftarnya, menandai ayat yang sudah hafal, memutar audio, membaca terjemahan dan tafsir. |

Peran admin ditentukan dari `ADMIN_EMAIL` dan tidak bisa diberikan lewat antarmuka.

### 2.2 Konsep

| Istilah | Arti |
|---|---|
| **Hafalan** | Satu surat dengan rentang ayat, misal Al-Baqarah 183–188. Bentuknya bisa satu ayat, satu rentang, atau satu surat penuh. |
| **Master Hafalan** | Daftar hafalan yang disusun admin dan menjadi **Beranda admin**. Hasil seeding awal masuk ke sini (25 hafalan, 128 ayat). |
| **Mengikuti Master** | Pengaturan per user, berupa *berlangganan*. Semua item Master, termasuk yang ditambahkan admin di kemudian hari, otomatis muncul di daftar user. Pengecualiannya adalah item yang disembunyikan user. |
| **Item Master satuan** | User yang tidak mengikuti Master tetap bisa mengambil item Master satu per satu, tanpa approval. |
| **Hafalan pribadi** | Hafalan hasil permintaan user yang sudah disetujui admin. Hanya ada di daftar user tersebut. |
| **Permintaan hafalan** | Pengajuan hafalan baru oleh user. Statusnya: *Menunggu*, *Disetujui*, *Ditolak*, atau *Dibatalkan*. |
| **Daftar hafalan user** | Gabungan dari: item Master (jika mengikuti, dikurangi yang disembunyikan), item Master satuan, dan hafalan pribadi. Hafalan dengan surat dan rentang yang sama hanya tampil sekali. |
| **Progres** | Disimpan **per ayat per user**. Karena itu progres tetap konsisten walaupun hafalan dihapus lalu ditambahkan lagi, atau rentangnya tumpang tindih. |

### 2.3 Ringkasan aturan tambah & hapus

| Aksi | User | Admin |
|---|---|---|
| Ikuti semua Master | Langsung | — (Beranda admin = Master) |
| Ambil satu item dari Master | Langsung | — |
| Ajukan hafalan baru | **Perlu approval admin**. Pengecualian: jika sama persis dengan item Master, langsung masuk. | Langsung masuk Master |
| Hapus hafalan | Langsung (dialog konfirmasi singkat), hanya dari daftarnya sendiri | Hapus dari Master, dengan peringatan jumlah pengguna yang terdampak |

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
5. User memasukkan OTP. Jika benar, akun dibuat, undangan ditandai **Terpakai**, sesi dimulai, dan user diarahkan ke **Sambutan** (§4.2).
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

---

## 4. Halaman & Fitur Pengguna

### 4.1 Landing Page (`/`, belum login)

Halaman publik yang rapi dan cepat. Isinya:

1. **Hero**: logo dan nama "Hafalan Ku", tagline singkat, tombol **Masuk**, dan tautan sekunder "Punya kode undangan? Daftar".
2. **Ayat motivasi**: QS. Al-Qamar [54]: 17 dalam teks Arab beserta terjemahannya.
3. **Fitur singkat**, 3–4 poin dengan ikon: Murattal as-Sudais dengan pengulangan, Terjemahan & tafsir per ayat, Catat progres hafalan, Bisa dipasang di layar utama ponsel.
4. **Footer**: catatan "Akses khusus undangan" dan atribusi sumber data.

Jika user sudah login, `/` langsung diarahkan ke `/beranda`.

### 4.2 Sambutan — daftar masih kosong

Tampil di `/beranda` ketika daftar hafalan user kosong dan tidak ada permintaan yang menunggu. Ini berlaku saat login pertama, dan juga jika user menghapus semua hafalannya.

**Isi halaman**:
- Sapaan: "Assalamu'alaikum, {Nama}. Mari mulai menyusun hafalanmu."
- **Dua pilihan besar**, berupa card yang bisa diketuk dan bertumpuk di ponsel:

  1. **Ikuti Master Hafalan** (pilihan utama, ditonjolkan)
     - Keterangan: "{N} hafalan · {M} ayat pilihan yang disusun admin. Hafalan baru dari admin akan otomatis muncul."
     - Tombol **Ikuti semua**: langsung mengaktifkan *Mengikuti Master*, lalu Beranda menampilkan semua card.
     - Tautan **Lihat & pilih sebagian**: membuka halaman Master Hafalan (§4.5).
  2. **Susun hafalan sendiri**
     - Keterangan: "Pilih surat dan ayat yang ingin kamu hafal. Permintaan akan ditinjau admin terlebih dahulu."
     - Tombol **Ajukan hafalan**: membuka form tambah hafalan (§4.6).

Setelah user memilih salah satu, kedua opsi tetap tersedia lewat tombol **"+ Tambah hafalan"** di Beranda.

### 4.3 Beranda (`/beranda`)

**Header**:
- Sapaan "Assalamu'alaikum, {Nama}".
- Ringkasan progres pribadi: jumlah ayat yang sudah dihafal dari total ayat di daftarnya, dalam progress bar.
- Hitungan hafalan *Sudah hafal / Proses / Belum*.

**Tombol "+ Tambah hafalan"**: tombol utama, menjadi tombol melayang (FAB) di ponsel. Ketika diketuk, muncul *bottom sheet* dengan dua pilihan:
- **Dari Master Hafalan**, langsung tanpa approval → halaman Master Hafalan (§4.5).
- **Ajukan hafalan baru**, perlu approval admin → form (§4.6).

Untuk admin, tombol ini langsung membuka form tambah ke Master.

**Cari nama surat**: kotak pencarian di atas filter. Card disaring menurut nama surat, dengan ejaan longgar yang sama seperti form Ajukan (§4.6): "baqoroh", "yasin", nomor surat, atau nama Arab. Pencarian bisa digabung dengan filter status. Kata kunci disimpan di URL (`?q=`), sehingga tetap ada saat kembali dari Detail. Tombol × atau Esc menghapusnya.

**Filter** (chip yang bisa di-scroll horizontal): Semua · Belum · Proses · Sudah hafal. Chip **Menunggu** muncul jika ada permintaan yang belum diputuskan.

**Daftar card**:

- **Urutan**: nomor surat naik, lalu ayat awal naik. Card permintaan (menunggu atau ditolak) ikut diurutkan dengan aturan yang sama.
- **Isi card hafalan**:
  - Nomor surat (badge).
  - Nama surat Latin dan Arab.
  - Rentang ayat: "Ayat 183–188", "Ayat 255", atau "Satu surat · 30 ayat".
  - Jumlah ayat.
  - Status dan progres, misal "4/6" dengan bar.
  - Penanda kecil sumber hafalan: "Master" atau "Pribadi".
- **Aturan status hafalan** (per user):

  | Status | Kondisi | Visual |
  |---|---|---|
  | **Belum dihafal** | 0 ayat ditandai | Ikon lingkaran putus-putus, warna netral |
  | **Proses** | 1 sampai (n−1) ayat ditandai | Ikon setengah lingkaran, warna amber, progres x/n |
  | **Sudah hafal** | Semua ayat ditandai | Ikon centang, warna hijau |

- **Card permintaan**:

  | Status | Tampilan | Aksi |
  |---|---|---|
  | **Menunggu persetujuan** | Card abu-abu, border putus-putus, ikon jam, label "Menunggu persetujuan admin". Tidak bisa dibuka. | **Batalkan permintaan** (dengan konfirmasi) |
  | **Ditolak** | Card dengan label merah lembut "Ditolak", beserta alasan dari admin jika ada | **Tutup** (card hilang dari Beranda) |
  | **Disetujui** | Otomatis menjadi card hafalan biasa. Toast "Permintaan disetujui" tampil sekali pada kunjungan berikutnya. | — |

- **Hapus hafalan**: lewat menu "⋯" di card → **Hapus dari daftarku**.
  - Muncul dialog konfirmasi singkat: *"Hapus {Al-Baqarah 183–188} dari daftar hafalanmu? Progres ayat tetap tersimpan."* Tombol: **Batal** dan **Hapus**.
  - Untuk item Master pada user yang mengikuti Master, item itu **disembunyikan** untuk user tersebut saja, dan bisa dimunculkan lagi dari halaman Master Hafalan.
  - Untuk item Master satuan, item dilepas dari daftar user.
  - Untuk hafalan pribadi, item dihapus.
  - Untuk admin, aturannya berbeda (§5.1).
- Ketuk card hafalan untuk membuka **Detail Hafalan**.
- **Layout**: 1 kolom di ponsel, 2 kolom di tablet, 3 kolom di desktop.
- Tampilkan *skeleton* saat memuat, dan *empty state* jika hasil filter kosong.

### 4.4 Detail Hafalan (`/hafalan/:surat/:rentang`, misal `/hafalan/2/183-188`)

URL memakai surat dan rentang supaya mudah dibaca dan stabil. Hafalan hanya bisa dibuka jika ada di daftar user. Admin bisa membuka item Master.

**Header halaman**:
- Nama surat (Latin dan Arab), arti nama surat, tempat turun (Makkiyah/Madaniyah), rentang ayat, dan progres x/n.

**Toolbar pengaturan tampilan** (pilihan disimpan di perangkat):

| Kontrol | Fungsi | Default |
|---|---|---|
| Terjemahan | Tampilkan/sembunyikan terjemahan semua ayat | Tampil |
| Latin | Tampilkan/sembunyikan transliterasi | Sembunyi |
| Mode Murajaah | Teks Arab diburamkan; ketuk ayat untuk menampilkan atau menyembunyikannya lagi. Ada tombol "Tampilkan semua". | Mati |
| Ukuran huruf Arab | 4 tingkat (S / M / L / XL) | M (L di tablet/desktop) |
| **Pengulangan Putar Semua** | Berapa kali seluruh rentang dibaca ulang: 1× / 2× / 3× (§6) | 1× |
| **Putar Semua** | Memutar semua ayat dalam rentang sebagai satu audio gabungan (§6) | — |

Di ponsel, toolbar diringkas: tombol pengulangan dan **Putar Semua** tetap terlihat, sedangkan kontrol lain (termasuk pilihan qari) ada di *bottom sheet* "Settings".

**Baris ayat** (satu baris per ayat):

1. Nomor ayat dalam medali.
2. **Teks Arab**: rata kanan, `dir="rtl"`, font mushaf (§13.4).
3. **Latin**: opsional.
4. **Terjemahan**: bisa disembunyikan.
5. **Aksi**:
   - ▶ **Putar** dan, menempel di sebelahnya, tombol **pengulangan ayat ini** (1× / 2× / 3×, default 1×). Pengulangan bisa diatur sebelum memutar dan disimpan per ayat di perangkat.
   - 📖 **Tafsir**: membuka Halaman Tafsir ayat ini.
   - ✓ **Tandai hafal**: toggle. Saat ditandai, muncul animasi kecil, progres di header langsung berubah, dan status card di Beranda ikut berubah. Bisa dibatalkan dengan mengetuk lagi.
6. Ayat yang sedang diputar diberi **highlight** dan layar **auto-scroll** ke ayat tersebut.
7. Untuk hafalan panjang (misal satu surat penuh), daftar ayat dirender bertahap (*virtualized*).

**Bawah halaman**: tombol **← Hafalan sebelumnya** dan **Hafalan berikutnya →**, mengikuti urutan daftar user di Beranda.

### 4.5 Master Hafalan (`/master`) — untuk user

**Bagian atas**:
- Judul "Master Hafalan", keterangan "{N} hafalan · {M} ayat pilihan dari admin".
- Toggle utama **Ikuti semua Master**:
  - **Aktif**: semua item Master ada di daftar user, termasuk item yang ditambahkan admin di kemudian hari.
  - **Mematikan**: muncul konfirmasi *"Berhenti mengikuti Master? {K} hafalan Master akan dilepas dari daftarmu. Progres ayat tetap tersimpan."* Item yang sebelumnya diambil satuan tetap ada.

**Daftar item Master** (urutan surat lalu ayat). Setiap baris menampilkan surat, rentang, jumlah ayat, dan satu tombol status:

| Kondisi item | Tombol |
|---|---|
| Sudah ada di daftar user | ✓ **Di daftarmu** (non-aktif) |
| Belum ada di daftar user | **+ Tambah**: langsung masuk, tanpa approval |
| Disembunyikan user (saat mengikuti Master) | **Tampilkan lagi** |

### 4.6 Ajukan / Tambah Hafalan (form)

> Audio: rentang baru otomatis bisa memakai Putar Semua. Mode **Satu surat** menghasilkan audio besar (Al-Baqarah ±137 MB untuk as-Sudais). Kerjakan checklist di [docs/AUDIO-LESSONS.md §5](AUDIO-LESSONS.md#5-checklist-untuk-fitur-tambah-hafalan-tahap-7-dan-qari-baru) sebelum fitur ini dirilis.

Form yang sama dipakai oleh **user** (mengajukan permintaan) dan **admin** (menambah ke Master). Form dirancang agar tidak penuh di iPhone. Di ponsel tampil sebagai halaman penuh atau *bottom sheet* tinggi; di desktop sebagai dialog.

1. **Pilih Surat**: tombol yang membuka daftar 114 surat, berisi:
   - Kolom pencarian yang menerima nama Latin dengan pencarian longgar ("baqarah", "al baqoroh"), nomor ("2"), atau nama Arab.
   - Setiap baris: nomor, nama Latin, nama Arab, jumlah ayat.
2. **Pilih ayat**, muncul setelah surat dipilih. Segmented control dengan tiga mode:

   | Mode | Input | Hasil |
   |---|---|---|
   | **Satu ayat** | Satu input angka **Ayat** | Misal Al-Baqarah 255 |
   | **Rentang** | Input angka **Dari** dan **Sampai** dengan tombol − / +. *Sampai* ≥ *Dari*. | Misal Al-Baqarah 183–188 |
   | **Satu surat** | Tanpa input | Ayat 1 sampai ayat terakhir, misal "Al-Mulk 1–30 · 30 ayat" |

   - Semua input angka otomatis dibatasi 1…jumlah ayat surat.
   - Input memakai `inputmode="numeric"` agar keyboard angka yang muncul di iPhone.
3. **Pratinjau**: ringkasan "Al-Baqarah 183–188 · 6 ayat" dan potongan teks Arab ayat pertama.
4. **Validasi untuk user**:
   - Jika sama persis dengan hafalan yang sudah ada di daftarnya, ditolak dengan pesan "Sudah ada di daftarmu".
   - Jika sama persis dengan **item Master**, muncul info *"Hafalan ini ada di Master Hafalan dan bisa langsung ditambahkan."* dengan tombol **Tambahkan sekarang**. Hafalan langsung masuk tanpa approval.
   - Jika sama persis dengan permintaannya yang masih menunggu, ditolak dengan pesan "Permintaan ini sudah diajukan".
   - Jika tumpang tindih dengan daftarnya, muncul peringatan dengan pilihan *Tetap ajukan* atau *Batal*.
   - Maksimal **10 permintaan menunggu** per user.
5. **Validasi untuk admin**:
   - Jika sama persis dengan item Master, ditolak.
   - Jika tumpang tindih dengan Master, muncul peringatan dengan pilihan *Tetap tambahkan* atau *Batal*.
6. **Tombol simpan**:
   - User: **Ajukan**. Muncul toast "Permintaan dikirim ke admin", dan card *Menunggu persetujuan* tampil di Beranda. Email terkirim ke admin (§8).
   - Admin: **Tambahkan ke Master**. Hafalan langsung tampil di Beranda admin dan semua pengikut Master.

Catatan implementasi (Tahap 7):
- Form berada di `/ajukan`. Parameter `?surah=N` memilih surat sejak awal, dan `?dari=admin` mengembalikan admin ke tab Master setelah menyimpan.
- Pencarian surat: `searchSurahs()` di `src/shared/surah-search.ts`. Artikel "al-/an-/asy-…", tanda baca, huruf ganda, dan variasi ejaan (o/a, q/k, sy/sh, th, dz…) diabaikan, sehingga "al baqoroh", "kahfi", dan "toha" tetap ketemu.
- Validasi langsung di form (sudah di daftar, sama dengan Master, sudah diajukan, tumpang tindih) memakai data `/api/hafalan` dan `/api/master`. Server tetap memeriksa ulang semuanya.
- Riwayat permintaan user ada di `/permintaan` (menu akun → **Permintaan saya**). Permintaan menunggu bisa dibatalkan dari card di Beranda atau dari halaman itu.

### 4.7 Halaman Tafsir (`/hafalan/:surat/:rentang/tafsir/:ayat`)

**Header**: "Tafsir QS. {Surat} [{no}]: {ayat}".

**Konten**:
1. **Teks Arab**
2. **Terjemahan**
3. **Tafsir**: teks lengkap dengan paragraf terjaga.
4. **Sumber**: nama kitab tafsir, penulis atau penyusun, dan sumber datanya.

**Pilihan sumber tafsir**: segmented control **Al-Mukhtashar** (default) · **Kemenag**. Pilihan terakhir diingat di perangkat; pilihan lama yang tidak lagi tersedia (As-Sa'di) kembali ke default.

**Ayat yang dibahas bersama**: sebagian sumber membahas beberapa ayat sekaligus (misal Kemenag Al-Baqarah 127–129, Al-Mukhtashar Al-Baqarah 3–4). Halaman menampilkan pembahasan itu dengan keterangan *"Kemenag membahas ayat 127–129 sekaligus. Penjelasan di bawah ini berlaku untuk ayat-ayat tersebut."* Yang disalin menyertakan rentang ayatnya. Jika sumber tidak memuat tafsir untuk suatu ayat, halaman menampilkan *"… tidak memuat penjelasan untuk ayat ini. Coba sumber tafsir lain."*

Kutipan Arab di dalam teks tafsir memakai font mushaf.

**Kontrol**:
- Toggle **"Tafsir saja"**: menyembunyikan teks Arab dan terjemahan. Di ponsel tampil sebagai tombol ikon agar toolbar muat satu baris.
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

### 4.8 Akun

Menu avatar di pojok kanan atas berisi:
- Nama dan email.
- **Master Hafalan**: tautan ke §4.5.
- **Permintaan saya**: riwayat semua permintaan beserta statusnya.
- Tema: Terang / Gelap / Ikuti sistem.
- Keluar.

---

## 5. Halaman Admin

Halaman `/admin` hanya untuk peran Admin. Akses selain admin ke `/admin` dan `/api/admin/*` ditolak dengan **403** dan diarahkan ke Beranda.

Halaman memakai empat tab:

**Master Hafalan · Permintaan** `(badge jumlah menunggu)` **· Undangan · Pengguna**

Badge jumlah permintaan yang menunggu juga tampil di tombol **Admin** pada top bar.

### 5.1 Beranda admin = Master Hafalan

- Beranda admin menampilkan **semua item Master** sebagai card, lengkap dengan progres hafalan admin sendiri.
- Saat login pertama, admin tidak melihat halaman Sambutan, karena Master sudah berisi data seeding.
- **"+ Tambah hafalan"** membuka form (§4.6) yang langsung menambah ke Master.
- **Hapus** lewat menu "⋯" di card memunculkan dialog konfirmasi:

  > **Hapus "Al-Baqarah 183–188" dari Master Hafalan?**
  > Hafalan ini akan hilang dari **X pengguna** yang mengikuti Master. Tindakan ini tidak bisa dibatalkan.
  >
  > [Batal] [Hapus]

  - **X** = jumlah user yang saat ini memiliki item itu di daftarnya, baik lewat *Mengikuti Master* (dan tidak menyembunyikannya) maupun lewat pengambilan satuan.
  - Tombol **Hapus** berwarna merah; **Batal** menjadi fokus default.
  - Hafalan pribadi user dengan rentang yang sama **tidak** terhapus, dan progres ayat tetap tersimpan.

### 5.2 Tab Master Hafalan

- Daftar ringkas semua item Master, dengan urutan yang sama seperti Beranda.
- Setiap item menampilkan jumlah pengguna yang memilikinya.
- Tombol **Tambah ke Master** (form §4.6) dan **Hapus** (dialog §5.1).

### 5.3 Tab Permintaan

**Filter**: Menunggu (default) · Disetujui · Ditolak · Semua.

**Setiap permintaan** menampilkan:
- Nama dan email user.
- Surat dan rentang, beserta jumlah ayat.
- Tanggal pengajuan.
- Info tambahan jika rentangnya tumpang tindih dengan Master.

**Aksi**:

| Aksi | Efek |
|---|---|
| **Setujui** | Hafalan masuk ke daftar user sebagai **hafalan pribadi**. User mendapat email. |
| **Setujui & tambahkan ke Master** | Hafalan ditambahkan ke **Master** dan juga masuk ke daftar user (sebagai item Master). Semua pengikut Master ikut mendapatkannya. User mendapat email. |
| **Tolak** | Dialog dengan kolom **alasan** (opsional, maks. 300 karakter). User mendapat email beserta alasannya. |

Permintaan yang dibatalkan user hilang dari filter "Menunggu".

### 5.4 Tab Undangan

- Tombol **Buat Undangan** (§3.1).
- Daftar undangan, terbaru di atas: kode, label, status, dibuat, kedaluwarsa, dipakai oleh. Aksi: salin pesan WA, salin link, cabut.

### 5.5 Tab Pengguna

Tabel di desktop, daftar card di ponsel:

| Kolom | Keterangan |
|---|---|
| Nama & email | — |
| Peran | Admin / User |
| Status | Aktif / Nonaktif |
| Terdaftar | Tanggal registrasi, dan via undangan apa |
| Akses terakhir | Waktu relatif ("2 jam lalu") dengan tooltip waktu lengkap |
| Perangkat terakhir | Contoh "iPhone · iOS 18 · Safari" atau "Windows · Chrome" |
| Mengikuti Master | Ya / Tidak |
| Progres | x/y ayat (y = total ayat di daftarnya); hafalan selesai a/b |

Ketuk satu pengguna untuk membuka detailnya:
- Daftar **sesi/perangkat**: perangkat, browser, negara/kota dari Cloudflare, waktu login, akses terakhir.
- Daftar hafalan user beserta progres dan sumbernya (Master atau Pribadi).
- Riwayat permintaan.
- Aksi: **Nonaktifkan/Aktifkan** dan **Keluarkan dari semua perangkat**.

Catatan teknis:
- Info perangkat diambil dari User-Agent dan *Client Hints* jika tersedia.
- Safari tidak mengirim model iPhone yang spesifik, jadi yang tampil cukup "iPhone".
- *Akses terakhir* diperbarui paling sering setiap 5 menit per sesi agar penulisan ke DB tetap hemat.
- Detail pengguna ada di `/admin/pengguna/:id`. Akun admin (sesuai `ADMIN_EMAIL`) tidak bisa dinonaktifkan, dan admin tidak bisa "mengeluarkan" sesinya sendiri dari sini; untuk itu gunakan **Keluar**.
- **Nonaktifkan** langsung menolak semua sesi user, karena status diperiksa di setiap permintaan. Sesi tidak dicabut, sehingga **Aktifkan** memulihkannya. Untuk memaksa login ulang, pakai **Keluarkan dari semua perangkat**.

---

## 6. Pemutar Audio

> Sebelum mengubah pemutar, menambah qari, atau membuat fitur yang menghasilkan rentang baru (Tambah Hafalan §4.6), baca **[docs/AUDIO-LESSONS.md](AUDIO-LESSONS.md)**: pelajaran dari masalah bunyi "cetek" di Putar Semua, aturan wajib, dan checklist rentang panjang.

- **Qari** (K14): dua pilihan, disimpan di perangkat, default as-Sudais. Dipilih di menu akun, atau di panel "Settings" di ponsel.
  - Syaikh Abdurrahman as-Sudais: CDN equran.id, sama dengan field `audio["03"]`.
  - Syaikh Sa'ud asy-Syuraim: everyayah.com, `Saood_ash-Shuraym_128kbps`.
- **Mini-player menempel** di bagian bawah layar (di atas *safe area* iPhone). Muncul begitu audio diputar. Isinya:
  - Info yang sedang diputar, misal "Al-Baqarah 185 · ulangan 2/3" atau "putaran 1/2 · ayat 3/7".
  - Tombol ⏮ ayat sebelumnya, ⏯ putar/jeda, ⏭ ayat berikutnya, ⏹ berhenti.
  - Tombol pengulangan untuk yang sedang diputar (putaran Putar Semua, atau ulangan ayat).
- **Putar per ayat**: ayat diputar sebanyak N kali (N = pengulangan ayat itu, diatur di sebelah tombol Putar), lalu berhenti.
- **Putar Semua**: semua ayat dalam rentang **digabung menjadi satu file audio** dengan jeda hening ±0,3 detik di antara ayat, sehingga bacaan mengalir tanpa putus. **Pengulangan Putar Semua** (tombol di sebelah Putar Semua, default 1×) mengulang **seluruh bacaan** dari ayat pertama sampai terakhir sebanyak N putaran, lalu berhenti. Pengulangan per ayat tidak berlaku di Putar Semua.
- **Highlight** ayat yang sedang diputar dan auto-scroll ke ayat tersebut. Auto-scroll berhenti sementara jika user sedang menggulir manual.
- **Media Session API**: judul, qari, dan artwork tampil di lock screen dan Control Center iPhone, lengkap dengan tombol next/prev. Audio tetap berjalan saat layar dikunci.
- **Implementasi**:
  - Satu elemen `<audio>` dipakai ulang, karena iOS mewajibkan pemutaran pertama dipicu oleh interaksi pengguna.
  - Audio diambil lewat proxy Worker `/api/audio/:qari/:surah/:ayat`. Proxy ini memakai cache edge, mendukung Range untuk Safari, dan wajib login.
  - Penggabungan Putar Semua dilakukan di browser: file MP3 per ayat diunduh lewat proxy, frame MP3-nya disambung langsung tanpa encode ulang (setara `ffmpeg -f concat -c copy`), dan disisipi frame hening. Hasilnya satu Blob `audio/mpeg`.
  - File per ayat di CDN adalah potongan dari rekaman satu surat, sehingga frame pertamanya merujuk *bit reservoir* frame sebelumnya yang tidak ikut terunduh. Bila disambung apa adanya, keluar bunyi "cetek" keras. Frame seperti itu dinetralkan menjadi hening, lalu awal (±30 ms) dan akhir (±120 ms) tiap ayat diberi *fade* lewat `global_gain` agar gema tidak terputus mendadak. Tetap tanpa encode ulang. Hafalan yang sangat panjang dipecah per ±16 MB (bagian pertama ±4 MB agar cepat mulai). Sorotan ayat mengikuti posisi waktu di file gabungan.
  - Mengapa bukan ffmpeg di server: Workers tidak bisa menjalankan ffmpeg dan ffmpeg.wasm terlalu berat untuk iPhone. ffmpeg dipakai untuk memverifikasi hasil gabungan dan membuat file uji.
  - Jika audio gagal dimuat, muncul pesan "Audio gagal dimuat, coba lagi" dan pemutar tidak macet.
- Pindah halaman di dalam aplikasi **tidak menghentikan** audio, karena aplikasinya berupa SPA.

---

## 7. Navigasi

| Halaman | Navigasi |
|---|---|
| Semua halaman (sudah login) | **Top bar** berisi: tombol **Kembali** (kecuali di Beranda), logo "Hafalan Ku" (ke Beranda), tombol **Beranda**, tombol **Admin** dengan badge permintaan (khusus admin), dan menu akun |
| Beranda | Tombol **+ Tambah hafalan** (FAB di ponsel) |
| Detail Hafalan | Bawah halaman: **Hafalan sebelumnya / berikutnya** (urutan daftar user) |
| Tafsir | Bawah halaman: **Ayat sebelumnya / berikutnya** (dalam rentang); tombol "Kembali ke daftar ayat" |
| Master Hafalan, Form tambah | Tombol Kembali ke Beranda |
| Admin | Tab Master Hafalan / Permintaan / Undangan / Pengguna; tombol Beranda di top bar |

Ketentuan tambahan:
- Di desktop, ada *breadcrumb* di bawah top bar, misal `Beranda › Al-Baqarah 183–188 › Tafsir ayat 185`.
- Tombol Kembali kembali ke halaman logis sebelumnya. Jika halaman dibuka langsung dari link, tombol ini mengarah ke induknya.
- Semua URL bisa di-*bookmark*, tetapi tetap mewajibkan login.

---

## 8. Notifikasi Email

Semua email dikirim lewat **Cloudflare Email Service** dari alamat `Hafalan Ku <noreply@hafalanku.masaril.dev>`.

Format email:
- HTML sederhana bermerek Tema A, dengan alternatif teks biasa.
- Berbahasa Indonesia.
- Berisi tombol atau tautan ke halaman terkait.

| Pemicu | Penerima | Subjek | Isi |
|---|---|---|---|
| Permintaan OTP | Pemilik email | `Kode masuk Hafalan Ku: 123456` | Kode besar, masa berlaku 10 menit, catatan "abaikan jika Anda tidak meminta kode ini". Kode ditaruh di subjek supaya terlihat langsung di notifikasi iPhone. |
| User mengajukan permintaan | Admin (`ADMIN_EMAIL`) | `Permintaan hafalan baru: Al-Mulk 1–30 dari {Nama}` | Nama user, surat dan rentang, jumlah ayat, tautan ke **Admin → Permintaan** |
| Permintaan disetujui | User | `Permintaan hafalanmu disetujui: Al-Mulk 1–30` | Tautan langsung ke Detail Hafalan |
| Permintaan ditolak | User | `Permintaan hafalanmu belum disetujui: Al-Mulk 1–30` | Alasan dari admin (jika ada), tautan ke Beranda |

Ketentuan:
- Pengiriman email notifikasi dijalankan di latar belakang (`ctx.waitUntil`), sehingga aksi user atau admin tidak menunggu email terkirim.
- Kegagalan kirim dicatat di log dan tidak menggagalkan aksi.
- Permintaan yang dibatalkan user sebelum diputuskan tidak memicu email tambahan.

---

## 9. Sumber Data Al-Qur'an

### 9.1 equran.id API v2 (`https://equran.id/api/v2`)

| Endpoint | Dipakai untuk |
|---|---|
| `GET /surat` | Daftar 114 surat: nomor, nama, namaLatin, jumlahAyat, tempatTurun, arti |
| `GET /surat/{nomor}` | Ayat per surat: `teksArab`, `teksLatin`, `teksIndonesia`, `audio["03"]` (as-Sudais) |
| `GET /tafsir/{nomor}` | Tafsir Kemenag per ayat |

### 9.2 Tafsir

| Sumber | Karakter | Akses data |
|---|---|---|
| **Tafsir Al-Mukhtashar** (Markaz Tafsir li ad-Dirasat al-Qur'aniyah, Riyadh) — **default** | Ringkas dan padat, sekitar 1 paragraf per ayat | Dataset terbuka `spa5k/tafsir_api`, edisi `indonesian-mokhtasar` (bersumber dari QuranEnc) |
| **Tafsir Kemenag RI** (Tahlili) | Resmi Kementerian Agama; panjang dan detail | equran.id `/tafsir/{nomor}` |

Data tafsir dari `spa5k/tafsir_api` diambil per ayat via `raw.githubusercontent.com`, dari rilis yang **dikunci** (`TAFSIR_API_VERSION` di `src/shared/tafsir.ts`, saat ini `v1.2.3`) agar teks tidak berubah diam-diam. Pengambilan per ayat menjaga beban urai di Worker tetap kecil. Pembagian ayat yang dibahas bersama dan daftar ayat tanpa tafsir dihitung sekali dari rilis tersebut oleh `scripts/gen-tafsir-groups.mjs` menjadi `src/shared/tafsir-groups.ts` (hanya dipakai Worker). Jalankan ulang skrip itu bila versi dinaikkan.

Tafsir Kemenag hanya tersedia per surat di equran.id (`/tafsir/{nomor}`, ±0,67 MB untuk Al-Baqarah), jadi satu surat diambil sekaligus dan pengelompokannya dihitung dari teks yang sama berurutan.

### 9.3 Caching

- Worker berperan sebagai *proxy* data Qur'an dan tafsir di `/api/quran/*`.
- Respons disimpan dengan **Cache API** (TTL 30 hari) dan header `Cache-Control` untuk browser, karena teks Qur'an dan tafsir tidak berubah.
- Di belakang Cache API ada **salinan permanen di D1**: teks ayat di `quran_surah` (per surat) dan tafsir di `quran_tafsir` (per kelompok ayat). Setelah pengambilan pertama, aplikasi tidak bergantung lagi pada sumber hulu. Data hanya disimpan permanen bila lengkap.
- Daftar 114 surat (nama Latin, nama Arab, arti, jumlah ayat, tempat turun) **dibundel statis** di aplikasi. Ini dipakai untuk pemilih surat, validasi rentang, dan tampilan card tanpa memanggil API.
- File audio diproksikan Worker di `/api/audio/*` dan disimpan di Cache API selama 1 tahun, karena file per ayat tidak berubah. Proxy ini diperlukan agar audio bisa diunduh lebih dulu (CDN equran tidak mengirim header CORS) dan agar perpindahan antar-ayat mulus (§6).

---

## 10. Model Data

Database: **Cloudflare D1** (SQLite). Semua waktu disimpan sebagai epoch milidetik (UTC). Semua `id` berupa UUID.

```sql
-- Pengguna
CREATE TABLE users (
  id              TEXT PRIMARY KEY,
  email           TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name            TEXT NOT NULL,
  role            TEXT NOT NULL CHECK (role IN ('admin','user')),
  status          TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  follows_master  INTEGER NOT NULL DEFAULT 0,      -- 1 = Ikuti semua Master
  invite_id       TEXT REFERENCES invites(id),
  created_at      INTEGER NOT NULL,
  last_seen_at    INTEGER
);

-- Undangan
CREATE TABLE invites (
  id            TEXT PRIMARY KEY,
  code          TEXT NOT NULL UNIQUE,              -- 'AB7K92QX' (tanpa tanda hubung)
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
  invite_id     TEXT REFERENCES invites(id),       -- untuk registrasi
  pending_name  TEXT,                              -- untuk registrasi
  attempts      INTEGER NOT NULL DEFAULT 0,
  created_at    INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL,
  consumed_at   INTEGER
);
CREATE INDEX idx_otp_email ON otp_codes(email, created_at);

-- Sesi login per perangkat
CREATE TABLE sessions (
  id            TEXT PRIMARY KEY,                  -- hash SHA-256 dari token cookie
  user_id       TEXT NOT NULL REFERENCES users(id),
  created_at    INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL,
  last_seen_at  INTEGER NOT NULL,
  user_agent    TEXT,
  device_type   TEXT,                              -- mobile / tablet / desktop
  device_label  TEXT,                              -- 'iPhone · iOS 18 · Safari'
  country       TEXT,
  city          TEXT,
  revoked_at    INTEGER
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

-- Master Hafalan (dikelola admin)
CREATE TABLE master_hafalan (
  id            TEXT PRIMARY KEY,
  surah         INTEGER NOT NULL CHECK (surah BETWEEN 1 AND 114),
  ayat_start    INTEGER NOT NULL,
  ayat_end      INTEGER NOT NULL,
  created_by    TEXT REFERENCES users(id),
  created_at    INTEGER NOT NULL,
  CHECK (ayat_end >= ayat_start),
  UNIQUE (surah, ayat_start, ayat_end)
);

-- Hubungan user dengan item Master
--   'added'  = diambil satuan (user tidak harus mengikuti Master)
--   'hidden' = disembunyikan oleh user yang mengikuti Master
CREATE TABLE user_master_items (
  user_id       TEXT NOT NULL REFERENCES users(id),
  master_id     TEXT NOT NULL REFERENCES master_hafalan(id) ON DELETE CASCADE,
  state         TEXT NOT NULL CHECK (state IN ('added','hidden')),
  updated_at    INTEGER NOT NULL,
  PRIMARY KEY (user_id, master_id)
);

-- Hafalan pribadi (hasil permintaan yang disetujui)
CREATE TABLE user_hafalan (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id),
  surah         INTEGER NOT NULL CHECK (surah BETWEEN 1 AND 114),
  ayat_start    INTEGER NOT NULL,
  ayat_end      INTEGER NOT NULL,
  request_id    TEXT REFERENCES hafalan_requests(id),
  created_at    INTEGER NOT NULL,
  CHECK (ayat_end >= ayat_start),
  UNIQUE (user_id, surah, ayat_start, ayat_end)
);

-- Permintaan hafalan dari user
CREATE TABLE hafalan_requests (
  id              TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(id),
  surah           INTEGER NOT NULL CHECK (surah BETWEEN 1 AND 114),
  ayat_start      INTEGER NOT NULL,
  ayat_end        INTEGER NOT NULL,
  status          TEXT NOT NULL DEFAULT 'pending'
                  CHECK (status IN ('pending','approved','rejected','cancelled')),
  reason          TEXT,                            -- alasan penolakan
  added_to_master INTEGER NOT NULL DEFAULT 0,
  created_at      INTEGER NOT NULL,
  decided_at      INTEGER,
  decided_by      TEXT REFERENCES users(id),
  dismissed_at    INTEGER,                         -- card "Ditolak" ditutup user
  CHECK (ayat_end >= ayat_start)
);
CREATE INDEX idx_requests_status ON hafalan_requests(status, created_at);
CREATE INDEX idx_requests_user ON hafalan_requests(user_id, status);

-- Progres per ayat per pengguna
CREATE TABLE ayat_progress (
  user_id       TEXT NOT NULL REFERENCES users(id),
  surah         INTEGER NOT NULL,
  ayat          INTEGER NOT NULL,
  memorized_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, surah, ayat)
);

-- Salinan permanen data Qur'an (§9.3), diisi otomatis saat pertama dibuka
CREATE TABLE quran_surah (                         -- migrasi 0004
  surah       INTEGER PRIMARY KEY CHECK (surah BETWEEN 1 AND 114),
  data        TEXT NOT NULL,                       -- JSON SurahText
  ayat_count  INTEGER NOT NULL,
  source      TEXT NOT NULL DEFAULT 'equran.id/api/v2',
  fetched_at  INTEGER NOT NULL
);
CREATE TABLE quran_tafsir (                        -- migrasi 0005, dibangun ulang di 0006
  source      TEXT NOT NULL CHECK (source IN ('mukhtashar','kemenag')),
  surah       INTEGER NOT NULL CHECK (surah BETWEEN 1 AND 114),
  ayat_from   INTEGER NOT NULL,                    -- kelompok ayat yang dibahas bersama
  ayat_to     INTEGER NOT NULL,
  text        TEXT NOT NULL,
  fetched_at  INTEGER NOT NULL,
  PRIMARY KEY (source, surah, ayat_from),
  CHECK (ayat_to >= ayat_from)
);
```

### 10.1 Aturan "daftar hafalan user"

```
daftar(user) =
    { semua master_hafalan,
      jika user.follows_master = 1,
      dikurangi item dengan state 'hidden' }
  ∪ { master_hafalan dengan state 'added' }
  ∪ { user_hafalan milik user }
  → dedupe berdasarkan (surah, ayat_start, ayat_end);
    jika ada duplikat, label sumber "Pribadi" diutamakan
  → urutkan berdasarkan surah, lalu ayat_start

daftar(admin) = semua master_hafalan
```

### 10.2 Transisi aksi

| Aksi | Perubahan data |
|---|---|
| Ikuti semua | `follows_master = 1`; hapus semua `user_master_items` milik user dengan state `'added'` (sudah tercakup) |
| Berhenti mengikuti | `follows_master = 0`; hapus semua `user_master_items` milik user dengan state `'hidden'` |
| Ambil item Master satuan | Jika mengikuti Master dan item itu `'hidden'`: hapus baris itu. Jika tidak mengikuti: insert `'added'`. |
| User hapus item Master | Jika mengikuti Master: upsert `'hidden'`. Jika tidak: hapus baris `'added'`. |
| User hapus hafalan pribadi | Hapus baris `user_hafalan` |
| User ajukan hafalan = item Master | Diperlakukan sama seperti "Ambil item Master satuan" |
| Admin setujui | Insert `user_hafalan` (dengan `request_id`); `status = 'approved'` |
| Admin setujui & tambahkan ke Master | Insert `master_hafalan` (atau pakai yang sudah ada); jika user tidak mengikuti Master, insert `'added'`; `status = 'approved'`, `added_to_master = 1` |
| Admin tolak | `status = 'rejected'`, isi `reason` |
| Admin hapus item Master | Hapus baris `master_hafalan`; baris `user_master_items` ikut terhapus (*cascade*) |

### 10.3 Catatan

- Status card dihitung saat dibaca, yaitu jumlah baris `ayat_progress` milik user dalam rentang hafalan. Tidak ada kolom status yang disimpan, jadi tidak ada data yang bisa tidak sinkron.
- Progres **tidak pernah dihapus** oleh aksi hapus hafalan.
- Preferensi tampilan (terjemahan, latin, ukuran huruf, pengulangan, sumber tafsir, tema) disimpan di `localStorage` per perangkat.
- OTP dan sesi yang kedaluwarsa dibersihkan oleh **Cron Trigger** harian.
- Semua perubahan yang menyentuh lebih dari satu tabel memakai `db.batch()` agar atomik.

---

## 11. API Internal

Semua di bawah `/api`, berformat JSON. Endpoint selain auth mewajibkan sesi. Endpoint `/api/admin/*` mewajibkan peran admin. Endpoint yang mengubah data memeriksa header `Origin` sebagai perlindungan CSRF.

### 11.1 Auth

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/invites/:code` | Cek validitas kode undangan (publik, dibatasi frekuensinya) |
| POST | `/api/auth/register/request` | `{code, name, email}` → kirim OTP registrasi |
| POST | `/api/auth/login/request` | `{email}` → kirim OTP login |
| POST | `/api/auth/verify` | `{email, otp}` → buat sesi (set cookie) |
| POST | `/api/auth/logout` | Cabut sesi saat ini |
| GET | `/api/me` | Profil, peran, `followsMaster`, dan jumlah permintaan menunggu (admin) |

### 11.2 Pengguna (berlaku juga untuk admin)

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/hafalan` | Daftar hafalan user (§10.1) beserta progres, ditambah card permintaan menunggu/ditolak |
| GET | `/api/hafalan/:surah/:range` | Detail hafalan beserta daftar ayat yang sudah ditandai (403 jika tidak ada di daftar) |
| DELETE | `/api/hafalan/:surah/:range` | Hapus dari daftar user (§10.2) |
| PUT / DELETE | `/api/progress/:surah/:ayat` | Tandai / batalkan tanda hafal |
| GET | `/api/master` | Daftar Master beserta status per item untuk user (di daftar / belum / disembunyikan) |
| PUT / DELETE | `/api/master/follow` | Ikuti / berhenti mengikuti semua Master |
| POST | `/api/master/:id/add` | Ambil item Master satuan, atau tampilkan lagi item yang disembunyikan |
| GET | `/api/requests` | Riwayat permintaan milik user |
| POST | `/api/requests` | `{surah, ayatStart, ayatEnd, force?}` → ajukan permintaan. Mengembalikan `{result: 'pending' \| 'added_from_master'}`; 409 jika duplikat atau tumpang tindih tanpa `force`. |
| DELETE | `/api/requests/:id` | Batalkan permintaan yang masih menunggu |
| POST | `/api/requests/:id/dismiss` | Tutup card "Ditolak" |
| GET | `/api/quran/surah/:n` | Proxy + cache equran `/surat/:n` |
| GET | `/api/quran/tafsir/:source/:surah/:ayat` | Tafsir per ayat; `source` ∈ `mukhtashar`, `kemenag` |

### 11.3 Admin

| Method | Path | Fungsi |
|---|---|---|
| GET | `/api/admin/master` | Daftar Master beserta jumlah pengguna per item |
| POST | `/api/admin/master` | `{surah, ayatStart, ayatEnd, force?}` → tambah ke Master |
| GET | `/api/admin/master/:id/impact` | Jumlah pengguna yang terdampak jika item dihapus |
| DELETE | `/api/admin/master/:id` | Hapus dari Master |
| GET | `/api/admin/requests?status=` | Daftar permintaan (`pending` default, `approved`, `rejected`, `all` tanpa yang dibatalkan) beserta jumlah per status |
| POST | `/api/admin/requests/:id/approve` | `{addToMaster: boolean}` → setujui |
| POST | `/api/admin/requests/:id/reject` | `{reason?}` → tolak |
| GET / POST | `/api/admin/invites` | Daftar / buat undangan |
| POST | `/api/admin/invites/:id/revoke` | Cabut undangan |
| GET | `/api/admin/users` | Daftar pengguna beserta ringkasan |
| GET | `/api/admin/users/:id` | Detail pengguna: sesi, daftar hafalan, progres, permintaan |
| POST | `/api/admin/users/:id/status` | `{status}` → nonaktifkan/aktifkan |
| POST | `/api/admin/users/:id/revoke-sessions` | Keluarkan dari semua perangkat |

---

## 12. Data Awal (Seeding)

Isi awal **Master Hafalan**: 25 hafalan, total **128 ayat**. Tabel ditulis sesuai urutan tampil:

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

Seeding dijalankan sebagai migrasi D1 (`migrations/0002_seed_master.sql`) yang idempoten (`INSERT OR IGNORE`).

---

## 13. Kebutuhan Non-Fungsional

### 13.1 Responsif & Perangkat

- Breakpoint: ponsel (< 640 px), tablet (640–1024 px), desktop (> 1024 px).
- Diuji di: iPhone (Safari, ukuran 375–430 px), iPad (portrait dan landscape), Chrome/Safari/Edge di laptop dan PC.
- Area sentuh minimal **44 × 44 px**. Memakai `env(safe-area-inset-*)` untuk notch dan *home indicator*.
- Tidak ada zoom otomatis saat input disentuh di iOS (font input ≥ 16 px).

### 13.2 PWA

- Dilengkapi `manifest.webmanifest`, ikon (termasuk `apple-touch-icon`), `theme-color`, dan mode `standalone`, sehingga bisa "Add to Home Screen" di iPhone.
- Service worker meng-cache *app shell* dan data surat yang pernah dibuka, sehingga daftar hafalan dan teks ayat tetap bisa dibuka saat koneksi lemah. Audio memerlukan koneksi.
- Ada panduan singkat pemasangan di iPhone (banner sekali tampil).

Catatan implementasi (Tahap 8):
- `public/manifest.webmanifest` (start_url `/beranda`, ikon 192/512 + maskable), `apple-touch-icon` 180 px, status bar `black-translucent`. Top bar dan toolbar menempel memakai `--topbar-h` (= 4rem + `safe-area-inset-top`) agar tidak tertutup status bar saat dibuka dari layar utama.
- `public/sw.js` (tanpa pustaka):
  - Halaman: jaringan dulu (batas 3,5 detik), lalu shell dari cache. Deploy baru langsung terpakai saat online.
  - Aset ber-hash & font: cache dulu.
  - `/api/quran/*`: cache dulu (teks tidak berubah).
  - Data pribadi (`/api/me`, `/api/hafalan`, detail, `/api/master`, `/api/requests`): jaringan dulu (batas 4 detik), lalu cache dengan header `X-HK-Cache: 1`. Aplikasi menampilkan penanda "Sedang offline / Koneksi lambat — menampilkan data yang tersimpan".
  - Cache data pribadi dihapus saat **Keluar** dan saat `/api/me` menjawab 401. Audio, auth, admin, dan semua permintaan non-GET tidak disentuh service worker.
- Panduan pasang tampil di Beranda: iPhone/iPad berisi langkah Bagikan → Tambah ke Layar Utama; Chrome/Edge/Android berisi tombol "Pasang aplikasi" (`beforeinstallprompt`). Setelah ditutup tidak tampil lagi di perangkat itu.

### 13.3 UI & Tampilan — Tema A "Hijau Emas Klasik"

| Token | Terang | Keterangan |
|---|---|---|
| `primary` | `#0F3D2E` | Hijau zamrud: header, tombol utama, badge nomor surat |
| `accent` | `#C9A227` | Emas: logo, ornamen; tombol Admin `#F2D27A` |
| `bg` | `#F6F1E4` | Krem: latar halaman |
| `surface` | `#FFFDF7` | Card, border `#E7DEC7` |
| `text` / `muted` | `#1F2A24` / `#56625B` | Teks utama / sekunder |
| Status *Sudah hafal* | `#1B6B44` di atas `#E1F0E6` | — |
| Status *Proses* | `#86600A` di atas `#FBEDC4` | — |
| Status *Belum* | `#5B6470` di atas `#ECEEF0` | — |
| Status *Menunggu* | `#5B6470`, border putus-putus `#C9C2AE` | — |
| Status *Ditolak* | `#9B2C2C` di atas `#FBE4E4` | — |

- Header memakai ornamen garis bintang segi-8 yang samar, sesuai mockup.
- **Mode gelap** adalah turunan Tema A: latar hijau sangat gelap, card hijau gelap, dan aksen emas. Mode ini mengikuti pengaturan sistem, dengan opsi manual.
- Tampilan *polished*: tipografi rapi, ruang lega, transisi halus (≤ 200 ms), dan menghormati `prefers-reduced-motion`.
- Ikon memakai satu set ikon garis yang konsisten (Lucide).
- Font Latin: **Plus Jakarta Sans**.

### 13.4 Teks Arab

- Font **LPMQ IsepMisbah** (font mushaf standar Kemenag, cocok dengan teks equran.id), di-*self-host* dalam format woff2. Cadangannya *Amiri Quran*.
- Ukuran dasar 28 px di ponsel, dengan `line-height` sekitar 2.2 agar harakat tidak bertumpuk.
- Atribut `lang="ar"` dan `dir="rtl"` dipasang di setiap blok teks Arab.

### 13.5 Performa

- Beranda: LCP < 2,5 detik di 4G. Bundle JS awal < 200 KB (gzip).
- Data Qur'an di-cache di edge dan browser.
- Daftar ayat yang panjang dirender bertahap.

### 13.6 Aksesibilitas

- Kontras warna minimal WCAG AA (4,5:1).
- Semua kontrol bisa dioperasikan dengan keyboard, fokus terlihat, dan ikon diberi `aria-label`.
- Status hafalan dan status permintaan dibedakan dengan **ikon dan teks**, bukan hanya warna.

Catatan implementasi (Tahap 8): `tests/e2e/a11y.spec.ts` menjalankan axe-core (WCAG 2.1 A/AA, termasuk kontras) di semua halaman, dalam tema terang dan gelap, untuk iPhone dan desktop. Nama aksesibel mengikuti teks yang terlihat: card hafalan dibacakan "Al-Baqarah 183–188, Master, Proses, 2 dari 6 ayat hafal", dan tombol tandai hafal bernama "Tandai hafal ayat N" / "Sudah hafal ayat N" dengan `aria-pressed`. `tests/e2e/devices.spec.ts` memeriksa semua halaman tanpa scroll horizontal di iPhone SE, iPhone Pro Max, iPad portrait & landscape, dan laptop 1280 px.

### 13.7 Keamanan & Privasi

- Mengikuti seluruh aturan OTP dan sesi di §3.4.
- Rate limiting memakai **Workers Rate Limiting binding**, untuk OTP, cek undangan, dan pengajuan permintaan.
- Otorisasi di server untuk setiap akses hafalan: user hanya bisa membuka dan mengubah daftarnya sendiri.
- Header keamanan: `Content-Security-Policy`, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`.
- Tidak ada data pribadi yang dikirim ke pihak ketiga. Email hanya dipakai untuk login dan notifikasi.
- Semua rahasia dan email admin disimpan sebagai variabel/secret Worker, tidak di repo.

---

## 14. Arsitektur & Deployment

```
Browser (React SPA + PWA)
        │  HTTPS  hafalanku.masaril.dev
        ▼
Cloudflare Worker "hafalanku"
  ├─ Static Assets  → React build (Vite)
  ├─ Hono API       → /api/*
  ├─ D1             → hafalanku-db
  ├─ Email Service  → OTP & notifikasi permintaan
  ├─ Rate Limiting  → OTP, undangan, permintaan
  ├─ Cache API      → proxy equran.id, tafsir & audio
  └─ Cron Trigger   → bersih-bersih harian
        │
        ├──► equran.id API v2 (teks, terjemahan, tafsir Kemenag)
        ├──► dataset tafsir terbuka (Al-Mukhtashar)
        └──► audio per ayat: CDN equran (as-Sudais) & everyayah.com (asy-Syuraim), lewat /api/audio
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
| `ADMIN_EMAIL` | secret | Email admin; juga menjadi penerima notifikasi permintaan |
| `APP_URL` | var | `https://hafalanku.masaril.dev` |
| `EMAIL_FROM` | var | `Hafalan Ku <noreply@hafalanku.masaril.dev>` |
| `OTP_PEPPER` | secret | String acak 32 byte |

**Struktur repo (rencana)**:

```
hafalan/
├─ docs/REQUIREMENTS.md
├─ migrations/               # 0001_init.sql, 0002_seed_master.sql
├─ src/
│  ├─ worker/                # Hono API, auth, email, quran proxy
│  ├─ shared/                # tipe & data 114 surat (dipakai worker dan app)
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

## 15. Tahapan Pengerjaan & Kriteria Penerimaan

| Tahap | Isi | Hasil yang bisa dicek |
|---|---|---|
| 1. Fondasi | Scaffold proyek, D1 + migrasi + seed Master, deploy awal ke `hafalanku.masaril.dev` | URL produksi aktif |
| 2. Auth | Undangan, registrasi, login OTP via email, sesi, admin | Admin bisa login; user baru bisa daftar dengan undangan |
| 3. Daftar hafalan | Sambutan, Ikuti Master, halaman Master, Beranda + card + status, hapus | User bisa menyusun daftar dari Master |
| 4. Detail & progres | Detail Hafalan, tandai hafal, navigasi antar-hafalan | Alur menghafal berjalan |
| 5. Audio | Mini-player, pengulangan, Putar Semua, Media Session | Bisa diputar di iPhone dengan layar terkunci |
| 6. Tafsir | Halaman tafsir, dua sumber, salin | — |
| 7. Permintaan & Admin | Form ajukan (3 mode), tab Permintaan + approval + email notifikasi, Master CRUD, Pengguna & perangkat | Alur approval berjalan end-to-end; checklist audio rentang panjang di `docs/AUDIO-LESSONS.md` §5 terpenuhi |
| 8. Poles | Landing page, PWA, mode gelap, aksesibilitas, uji lintas perangkat | Siap dipakai |

### Kriteria penerimaan utama

**Akses & akun**
- [ ] Pengguna tanpa undangan tidak bisa membuat akun.
- [ ] Kode undangan yang sudah terpakai, dicabut, atau kedaluwarsa ditolak dengan pesan yang jelas.
- [ ] OTP sampai ke email dalam < 1 menit; OTP salah 5 kali membuat kode hangus.
- [ ] Hanya email `ADMIN_EMAIL` yang melihat menu Admin; akses langsung ke `/admin` oleh user biasa ditolak.

**Daftar hafalan**
- [ ] User baru melihat halaman Sambutan dengan dua pilihan, bukan Beranda kosong.
- [ ] "Ikuti semua" langsung menampilkan semua card Master. Item yang ditambahkan admin kemudian otomatis muncul di user yang mengikuti Master.
- [ ] User bisa mengambil item Master satuan tanpa approval.
- [ ] User yang mengikuti Master lalu menghapus satu card: card itu hilang hanya untuknya, dan bisa dimunculkan lagi dari halaman Master.
- [ ] Card di Beranda terurut sesuai urutan surat lalu ayat, dan statusnya berubah segera setelah ayat ditandai.
- [ ] Progres user A tidak memengaruhi user B; progres tetap ada walaupun hafalan dihapus lalu ditambahkan lagi.

**Permintaan & approval**
- [ ] Permintaan baru tampil sebagai card "Menunggu persetujuan" di user dan di tab Permintaan admin (dengan badge); admin menerima email.
- [ ] Permintaan yang sama persis dengan item Master langsung masuk tanpa approval.
- [ ] Setujui → card menjadi hafalan biasa dan user menerima email. "Setujui & tambahkan ke Master" → hafalan juga muncul di semua pengikut Master.
- [ ] Tolak → user melihat card "Ditolak" beserta alasan dan menerima email.
- [ ] Form tambah mendukung mode Satu ayat, Rentang, dan Satu surat, untuk user dan admin.
- [ ] Admin menghapus item Master → dialog menampilkan jumlah pengguna terdampak yang benar → setelah dihapus, item hilang dari semua pengikut, sedangkan hafalan pribadi dengan rentang yang sama tidak terpengaruh.

**Audio & tampilan**
- [ ] Putar Semua dengan pengulangan 3× membaca seluruh rentang 3 putaran tanpa putus di antara ayat, lalu berhenti, termasuk di iPhone saat layar terkunci.
- [ ] Halaman Admin menampilkan setiap pengguna dengan waktu akses terakhir dan perangkatnya.
- [ ] Semua halaman nyaman dipakai di iPhone, iPad, dan desktop, tanpa scroll horizontal.

---

## 16. Keputusan yang Sudah Diambil

| # | Hal | Keputusan |
|---|---|---|
| K1 | Sumber tafsir | Dua sumber sebagai tab: Al-Mukhtashar (default), Kemenag. As-Sa'di sempat tersedia lalu dihapus atas permintaan pengguna |
| K2 | Tema warna | Tema A — Hijau Emas Klasik (§13.3) |
| K3 | Mengikuti Master | Berlangganan: tambahan admin otomatis muncul di pengikut |
| K4 | User menghapus item Master | Disembunyikan untuk user itu saja; bisa dimunculkan lagi |
| K5 | Ambil sebagian Master | Boleh, item satuan tanpa approval |
| K6 | Permintaan sama dengan item Master | Langsung masuk tanpa approval |
| K7 | Hapus oleh user | Langsung, dengan dialog konfirmasi singkat; progres tetap tersimpan |
| K8 | Beranda admin | Sama dengan Master Hafalan; hapus menampilkan jumlah pengguna terdampak |
| K9 | Tampilan permintaan di user | Card "Menunggu" (bisa dibatalkan) dan "Ditolak" (dengan alasan, bisa ditutup) |
| K10 | Aksi admin atas permintaan | Setujui / Setujui & tambahkan ke Master / Tolak (alasan opsional) |
| K11 | Notifikasi email | Admin: setiap permintaan baru. User: saat disetujui atau ditolak. |
| K12 | Login pertama | Halaman Sambutan: "Ikuti Master Hafalan" atau "Susun hafalan sendiri" |
| K13 | Mode tambah hafalan | Satu ayat / Rentang / Satu surat |
| K14 | Qari | as-Sudais (default) dan asy-Syuraim; dipilih per perangkat |

---

## 17. Di Luar Cakupan

Fitur berikut tidak termasuk versi 1:

- Mengedit rentang hafalan yang sudah ada. Caranya: hapus lalu tambah ulang.
- Admin mengubah rentang permintaan sebelum menyetujuinya.
- Admin memiliki daftar pribadi terpisah dari Master.
- Qari selain as-Sudais dan asy-Syuraim.
- Unduh audio untuk offline.
- Notifikasi pengingat murajaah, statistik streak, dan leaderboard.
- Push notification (selain email).
- Login dengan Google atau password.
- Multi-admin lewat antarmuka.
