# Hafalan Ku

Web app privat untuk menghafal ayat-ayat pilihan Al-Qur'an — `https://hafalanku.masaril.dev`.

- Requirement lengkap (sumber kebenaran): [`docs/REQUIREMENTS.md`](docs/REQUIREMENTS.md)
- Panduan setup Cloudflare & deploy: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)

## Stack

Satu Cloudflare Worker `hafalanku`: Hono API di `/api/*` + static assets React 19 (Vite, TypeScript,
Tailwind CSS v4, React Router). Data di D1 (`hafalanku-db`), email lewat Cloudflare Email Service,
Rate Limiting binding, Cache API, dan Cron Trigger harian.

## Struktur

```
migrations/        Migrasi D1 (0001_init.sql = skema §10, 0002_seed_master.sql = 25 hafalan §12)
src/worker/        Hono API, cron, (nanti: auth, email, proxy Qur'an)
src/shared/        Tipe & data 114 surat, helper rentang ayat (dipakai worker dan app)
src/app/           React SPA
public/            favicon, font LPMQ (woff2), _headers (header keamanan static assets)
scripts/           gen-surahs.mjs (membuat ulang src/shared/surahs.ts dari equran.id)
tests/api/         Vitest di runtime Workers (@cloudflare/vitest-plugin) + D1 lokal
tests/e2e/         Playwright (viewport iPhone & desktop) terhadap `wrangler dev`
```

## Pengembangan lokal

```bash
npm install
cp .dev.vars.example .dev.vars        # isi ADMIN_EMAIL & OTP_PEPPER lokal
npm run db:migrate:local              # terapkan migrasi ke D1 lokal
npm run preview                       # build SPA + wrangler dev di http://localhost:8787
```

Login lokal: buka `/masuk`, masukkan `ADMIN_EMAIL`, lalu ambil kode OTP dari
`http://localhost:8787/api/__dev/outbox` (email tidak benar-benar dikirim saat `DEV_OUTBOX=1`).

Untuk HMR frontend: jalankan `npm run dev:api` (Worker di :8787) dan `npm run dev` (Vite, meneruskan `/api`).

## Tes

```bash
npm test             # Vitest: API, migrasi, helper (runtime Workers + D1 lokal)
npm run test:e2e     # Playwright: build + wrangler dev (D1 terpisah di .wrangler/e2e)
npm run typecheck
```

## Atribusi data

Teks Al-Qur'an, terjemahan, transliterasi, tafsir Kemenag, dan audio murattal: [equran.id](https://equran.id).
Tafsir Al-Mukhtashar & As-Sa'di (Indonesia): QuranEnc melalui dataset `spa5k/tafsir_api`.
Font mushaf: LPMQ Isep Misbah — Lajnah Pentashihan Mushaf Al-Qur'an, Kemenag RI.
