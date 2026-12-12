/** Validasi email sederhana & praktis (bukan RFC penuh). */
export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export const NAME_MAX = 60;

/** Rapikan nama: buang spasi berlebih. */
export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export const OTP_LENGTH = 6;
export function isValidOtpFormat(otp: string): boolean {
  return /^\d{6}$/.test(otp);
}
