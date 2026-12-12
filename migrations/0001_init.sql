-- Hafalan Ku — skema awal (REQUIREMENTS §10)
-- Semua waktu: epoch milidetik (UTC). Semua id: UUID.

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
