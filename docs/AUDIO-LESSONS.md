# Pelajaran dari Pemutar Audio — Putar Semua

Dokumen ini merangkum masalah yang muncul saat membangun **Putar Semua** (Tahap 5) dan cara menghindarinya. Baca sebelum mengubah pemutar audio, menambah qari, atau mengerjakan fitur yang membuat rentang hafalan baru, terutama **Tambah Hafalan** (§4.6, Tahap 7) dengan mode **Satu surat**.

Ringkasnya: Putar Semua menggabungkan file MP3 per ayat menjadi **satu file MP3** di browser. File per ayat dari CDN **bukan rekaman mandiri**, melainkan potongan dari rekaman satu surat. Karena itu frame-nya harus diperbaiki sebelum disambung, kalau tidak akan muncul bunyi "cetek" keras di setiap pergantian ayat.

---

## 1. Kronologi singkat

| Putaran | Pendekatan | Hasil di iPhone |
|---|---|---|
| 1 | File per ayat diputar bergantian di satu elemen `<audio>` | Ada jeda terasa, karena tiap ayat baru mulai diunduh saat ayat sebelumnya selesai |
| 2 | Ayat berikutnya diunduh lebih dulu (Blob), jeda diputar sebagai file WAV hening | Lebih cepat, tapi masih terasa berpindah-pindah file |
| 3 | Semua ayat digabung menjadi satu MP3: frame disambung tanpa encode ulang (setara `ffmpeg -f concat -c copy`) dan disisipi frame hening 0,3 detik | Mengalir, tetapi ada **bunyi "cetek" keras dan terasa tersendat** di setiap pergantian ayat |
| 4 | Frame yang tidak bisa didekode dinetralkan, dan awal/akhir tiap ayat diberi *fade* lewat `global_gain` | **Mulus.** Dikonfirmasi pengguna di iPhone |

---

## 2. Akar masalah

### 2.1 Bunyi "cetek": *bit reservoir* yang terpotong

MP3 Layer III boleh menyimpan sebagian data suara satu frame di **frame-frame sebelumnya**. Ini disebut *bit reservoir*, dan posisinya ditunjuk oleh field `main_data_begin` di side-info frame.

File per ayat di kedua sumber dipotong langsung dari rekaman satu surat tanpa encode ulang. Akibatnya, frame pertama setiap file masih menunjuk ke data milik ayat sebelumnya di rekaman asli, padahal data itu tidak ikut terunduh:

| Sumber | Contoh `main_data_begin` frame pertama (Ali 'Imran 130–136) | Seharusnya |
|---|---|---|
| as-Sudais (`cdn.equran.id/audio-partial`) | 255–306 byte | 0 |
| asy-Syuraim (`everyayah.com`, 128 kbps) | 356–437 byte | 0 |

Kalau file diputar sendiri-sendiri, decoder membuang frame itu dan hasilnya aman. Kalau file **disambung**, decoder menganggap byte sebelumnya (frame hening, atau akhir ayat sebelumnya) sebagai data reservoir, lalu mendekode sampah. Hasilnya lonjakan sinyal sampai **clipping penuh (1,0)** sekitar 24 ms setelah awal tiap ayat.

### 2.2 Terasa tersendat: ujung ayat terpotong di tengah gema

Rekaman Masjidil Haram punya gema dan suasana sekitar −30 dB yang terus terdengar. Potongan per ayat berhenti mendadak di level itu, lalu langsung hening total (frame nol). Perubahan mendadak dari gema ke sunyi terdengar seperti tersendat atau putus.

### 2.3 Mengapa lolos dari pemeriksaan awal

- **ffmpeg tidak melaporkan galat apa pun** saat mendekode gabungan yang rusak. Bagi decoder reservoir-nya tampak "tersedia" (byte sampah), jadi `ffmpeg -v error -f null -` bersih. Dekode tanpa galat **bukan** bukti bebas klik.
- **Uji dengan nada sinus sintetis tidak memunculkan klik keras.** Fixture uji dibuat utuh oleh encoder, dan noise reservoir pada nada murni kecil. Masalahnya baru terlihat pada audio asli.
- `ffprobe` melaporkan "hening di akhir file = 0". Itu benar, tapi justru artinya file berhenti tepat di tengah suara/gema, bukan berarti sambungannya aman.

---

## 3. Solusi yang dipakai

Di `src/app/lib/mp3.ts`, fungsi `parseMp3()` memanggil `repairFrames()` secara default:

1. **Netralkan frame tanpa reservoir.** Ukuran data reservoir yang benar-benar ada di file itu dihitung frame demi frame. Frame yang `main_data_begin`-nya menunjuk lebih jauh dari itu side-info-nya dinolkan, sehingga didekode sebagai hening. Byte data frame itu tetap dipertahankan, karena frame berikutnya mungkin membutuhkannya sebagai reservoir.
2. **Fade di ujung tiap ayat.** `global_gain` per granule (576 sampel, ±13 ms) diturunkan: fade-in ±30 ms (`FADE_IN`) dan fade-out ±120 ms (`FADE_OUT`), sampai −60 dB di ujung paling luar. Perubahan gain per granule otomatis dihaluskan oleh *overlap* MDCT, jadi tidak menimbulkan klik baru. Teknik ini sama dengan yang dipakai mp3gain.
3. **CRC dihitung ulang** untuk frame berproteksi yang diubah. Sumber saat ini tidak memakai CRC, tetapi kodenya siap.
4. Semua tetap **tanpa encode ulang**, sehingga kualitas suara sama dengan file aslinya dan prosesnya ringan di iPhone.

Hasil ukur (`npm run audio:check`, lonjakan terbesar di ±60 ms sekitar sambungan; pembandingnya lonjakan normal di tengah bacaan, persentil 99,99):

| Rentang | Tanpa perbaikan | Dengan perbaikan | Normal bacaan |
|---|---|---|---|
| as-Sudais 3:130–136 | 0,746 (puncak 1,000) | 0,018 | 0,166 |
| asy-Syuraim 3:130–136 | 0,745 (puncak 1,000) | 0,024 | 0,242 |
| as-Sudais 1:1–7 | 0,393 (puncak 1,000) | 0,034 | 0,108 |
| asy-Syuraim 1:1–7 | 0,564 (puncak 1,000) | 0,020 | 0,221 |
| as-Sudais 114:1–6 | 0,169 | 0,024 | 0,059 |
| asy-Syuraim 2:255–257 | 0,124 | 0,005 | 0,153 |
| as-Sudais 67:1–10 | 0,023 | 0,005 | 0,126 |

Tidak semua sambungan menghasilkan klik keras: Al-Mulk 1–10 nyaris bersih tanpa perbaikan. Jadi **uji beberapa rentang**, jangan hanya satu.

---

## 4. Aturan wajib

1. **Selalu gabungkan lewat `parseMp3()` + `concatMp3()`** dengan opsi default. Jangan menyambung byte MP3 mentah. `parseMp3(buf, { repair: false })` hanya untuk tes dan pembanding.
2. **Anggap setiap file per ayat sebagai potongan rekaman**, termasuk dari sumber atau qari baru, meskipun belum terbukti.
3. **Satu gabungan = satu format**: versi MPEG, sample rate, dan mono/stereo harus sama. Jangan mencampur qari dalam satu file. Ganti qari berarti membangun ulang gabungan (`player.setQari` sudah begitu). Format campur membuat decoder Safari/Chrome rusak di tengah file. `concatMp3` belum menolak format campur, jadi periksa dengan `npm run audio:check` setiap kali menambah sumber.
4. **Pertahankan satu elemen `<audio>` dan satu Blob per bagian** untuk Putar Semua. Jangan pindah ke Web Audio API atau beberapa elemen: iOS menghentikan Web Audio saat layar terkunci, dan Media Session (kontrol di layar kunci) butuh elemen `<audio>`.
5. **Jangan encode ulang.** Workers tidak bisa menjalankan ffmpeg, dan ffmpeg.wasm terlalu berat untuk iPhone. ffmpeg dipakai di mesin pengembang untuk membuat fixture dan memverifikasi.
6. **Jeda dan fade diatur di satu tempat**: `GAP_SECONDS`, `FADE_IN`, `FADE_OUT` di `src/app/lib/mp3.ts`. Setelah mengubahnya, jalankan `npm run audio:check` untuk kedua qari.
7. **Jangan andalkan "ffmpeg tidak error" atau tes nada sintetis.** Ukur sambungan pada PCM hasil dekode audio asli (lihat §6), lalu minta pengguna mendengarkan di iPhone.
8. **CSP**: Blob gabungan butuh `media-src 'self' blob:` di `public/_headers`. `connect-src 'self'` memblokir `fetch(blob:)`, jadi tes E2E tidak bisa membaca isi Blob; hitung `src` yang berbeda saja.

---

## 5. Checklist untuk fitur Tambah Hafalan (Tahap 7) dan qari baru

**Yang sudah otomatis:** rentang apa pun di satu surat langsung bisa memakai Putar Semua dan pengulangan putaran. Form Tambah Hafalan tidak perlu kode audio baru.

**Yang WAJIB dikerjakan sebelum mode "Satu surat" atau rentang panjang dirilis:**

- [ ] **Ukuran rentang panjang.** Total audio satu surat bisa besar:

  | Surat | as-Sudais (192 kbps) | asy-Syuraim (128 kbps) |
  |---|---|---|
  | Al-Baqarah (286 ayat) | ±137 MB | ±80 MB |
  | Rentang 7 ayat (contoh Ali 'Imran 130–136) | ±2 MB | ±1,1 MB |

  Perilaku saat ini (`buildJob` di `src/app/lib/player.ts`): seluruh rentang diunduh sekaligus (4 paralel) dan dipecah per bagian (4 MB pertama, lalu 16 MB). Bagian lama baru dilepas ketika pindah bagian dan total sudah > 64 MB. Untuk satu surat panjang, ini berarti unduhan ratusan MB lewat data seluler dan risiko memori habis di iPhone. Sebelum rilis:
  - Unduh **bertahap**: hanya sampai ±2 bagian di depan posisi putar, dan lanjutkan saat posisi mendekat.
  - Lepas (`URL.revokeObjectURL`) bagian yang sudah lewat. Saat putaran ke-2 dimulai, bangun ulang dari awal.
  - Pertimbangkan menampilkan perkiraan ukuran unduhan untuk rentang besar.
- [ ] **Tes E2E multi-bagian.** Saat ini belum ada tes E2E yang memutar lebih dari satu bagian, karena fixture nada terlalu kecil untuk mencapai 4 MB. Jadikan ukuran bagian bisa diatur untuk tes, lalu uji: perpindahan bagian tanpa jeda, sorotan ayat, ⏮/⏭ lintas bagian, putaran ke-2, dan galat unduh di tengah.
- [ ] **Uji di iPhone** untuk satu surat panjang: layar terkunci 30+ menit, kontrol di layar kunci, dan pemakaian memori.
- [ ] Rentang tetap **dalam satu surat**. Gabungan dan tabel waktu per ayat dibuat per surat.

**Sebelum menambah qari baru:**

- [ ] Sumber menyediakan file per ayat dengan pola URL tetap. Tambahkan ke `src/shared/qari.ts`.
- [ ] Host sumber dapat dijangkau dari Worker. Untuk pengujian di sandbox cloud, tambahkan host itu ke daftar host yang diizinkan di environment. Audio selalu lewat proxy `/api/audio/...`, jadi CORS sumber tidak penting.
- [ ] Jalankan `npm run audio:check` untuk minimal tiga rentang: Al-Fatihah, satu rentang dengan ayat pendek (mis. 114:1–6), dan satu rentang dengan ayat panjang (mis. 2:255–257). Semua harus **LULUS**, dan format semua ayat harus seragam.
- [ ] Minta pengguna mendengarkan di iPhone.

---

## 6. Cara verifikasi

```bash
npm run audio:check -- sudais 3 130-136
npm run audio:check -- shuraim 1 1-7 --out /tmp/gabungan.mp3
```

Skrip `scripts/audio-check.mts` mengunduh audio **asli** dari sumber qari, lalu:

- Menampilkan format dan `main_data_begin` frame pertama tiap ayat.
- Menggabungkan dengan dan tanpa perbaikan.
- Mendekode dengan ffmpeg dan mengukur lonjakan sampel di sekitar setiap sambungan.
- Hasil **GAGAL** bila format campur, ffmpeg galat, terjadi clipping, atau lonjakan di sambungan melebihi lonjakan normal bacaan.

Opsi `--out` menyimpan hasil gabungan untuk didengarkan. Skrip butuh ffmpeg di PATH. Di sandbox cloud yang memakai proxy, tambahkan `NODE_USE_ENV_PROXY=1`.

Tes otomatis terkait:

- `tests/api/mp3.test.ts`: parsing frame, frame hening, tabel waktu gabungan, penetralan frame tanpa reservoir (file nada yang dipotong di tengah), dan fade `global_gain`.
- `tests/e2e/audio.spec.ts`: Putar Semua + putaran, pengulangan per ayat, pilihan qari, galat, dan navigasi. Audio di-stub dengan nada dari `tests/fixtures/audio/`.

---

## 7. Lokasi kode

| File | Isi |
|---|---|
| `src/app/lib/mp3.ts` | Parser frame, `repairFrames` (penetralan + fade), frame hening, `concatMp3`, konstanta `GAP_SECONDS`/`FADE_IN`/`FADE_OUT` |
| `src/app/lib/player.ts` | Status pemutar, `buildJob` (unduh → parse → gabung per bagian), Putar Semua, pengulangan, Media Session |
| `src/worker/routes/audio.ts` | Proxy `/api/audio/:qari/:surah/:ayat` dengan cache edge dan Range |
| `src/shared/qari.ts` | Daftar qari dan pola URL sumbernya |
| `scripts/audio-check.mts` | Verifikasi gabungan dengan audio asli |
