const DAY = 24 * 60 * 60 * 1000;

/** Masa simpan sesi yang sudah dicabut (agar tetap tampil di riwayat perangkat admin). */
export const REVOKED_SESSION_RETENTION = 30 * DAY;
/**
 * OTP kedaluwarsa disimpan 1 hari lagi sebelum dihapus, karena barisnya dipakai
 * untuk menghitung batas "5 OTP per jam per email" (§3.4).
 */
export const OTP_RETENTION = DAY;

export interface CleanupResult {
  otpDeleted: number;
  sessionsDeleted: number;
}

/** Bersih-bersih harian (Cron Trigger, §10.3): OTP & sesi kedaluwarsa. */
export async function cleanupExpired(db: D1Database, now = Date.now()): Promise<CleanupResult> {
  const [otp, sessions] = await db.batch([
    db.prepare("DELETE FROM otp_codes WHERE expires_at < ?").bind(now - OTP_RETENTION),
    db
      .prepare("DELETE FROM sessions WHERE expires_at < ? OR (revoked_at IS NOT NULL AND revoked_at < ?)")
      .bind(now, now - REVOKED_SESSION_RETENTION),
  ]);
  return {
    otpDeleted: otp?.meta.changes ?? 0,
    sessionsDeleted: sessions?.meta.changes ?? 0,
  };
}
