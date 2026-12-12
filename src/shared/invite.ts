/**
 * Kode undangan 8 karakter, format tampilan `XXXX-XXXX` (§3.1).
 * Alfabet Crockford Base32 tanpa karakter yang mudah tertukar (0/O, 1/I/L, U):
 * hanya 2–9 dan huruf A–Z selain I, L, O, U.
 */
export const INVITE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTVWXYZ";
export const INVITE_CODE_LENGTH = 8;

/** Normalisasi input pengguna: huruf besar, buang spasi/tanda hubung. */
export function normalizeInviteCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, "");
}

export function isValidInviteCode(code: string): boolean {
  if (code.length !== INVITE_CODE_LENGTH) return false;
  for (const ch of code) if (!INVITE_ALPHABET.includes(ch)) return false;
  return true;
}

/** "AB7K92QX" → "AB7K-92QX" */
export function formatInviteCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** Pilihan masa berlaku undangan (hari), default 7 (§3.1). */
export const INVITE_DAYS = [1, 3, 7, 14, 30] as const;
export type InviteDays = (typeof INVITE_DAYS)[number];
export const DEFAULT_INVITE_DAYS: InviteDays = 7;

export type InviteStatus = "active" | "used" | "expired" | "revoked";

export function inviteStatus(
  inv: { used_at: number | null; revoked_at: number | null; expires_at: number },
  now = Date.now(),
): InviteStatus {
  if (inv.used_at) return "used";
  if (inv.revoked_at) return "revoked";
  if (inv.expires_at <= now) return "expired";
  return "active";
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** "19 Des 2026" dalam zona waktu WIB (Asia/Jakarta, UTC+7). */
export function formatDateShortId(epochMs: number): string {
  const d = new Date(epochMs + 7 * 60 * 60 * 1000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** Teks siap kirim WhatsApp (§3.1 langkah 4). */
export function inviteWhatsappText(appUrl: string, code: string, expiresAt: number): string {
  const c = formatInviteCode(code);
  return [
    "Assalamu'alaikum. Anda diundang bergabung di *Hafalan Ku*.",
    `Buka link berikut: ${inviteLink(appUrl, code)}`,
    `Kode undangan: *${c}* (berlaku sampai ${formatDateShortId(expiresAt)})`,
  ].join("\n");
}

export function inviteLink(appUrl: string, code: string): string {
  return `${appUrl.replace(/\/$/, "")}/undangan/${formatInviteCode(code)}`;
}
