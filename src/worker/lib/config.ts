const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

/** Ketentuan OTP & sesi (§3.4). */
export const OTP_TTL = 10 * MINUTE;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_RESEND_COOLDOWN = 60_000;
export const OTP_MAX_PER_EMAIL_PER_HOUR = 5;
export const OTP_MAX_PER_IP_PER_HOUR = 20;

export const SESSION_TTL = 90 * DAY;
/** Akses terakhir & perpanjangan sesi ditulis paling sering tiap 5 menit (§5.5). */
export const SESSION_TOUCH_INTERVAL = 5 * MINUTE;
export const SESSION_COOKIE = "__Host-hk_session";

export const HOUR = 60 * MINUTE;
export { DAY, MINUTE };
