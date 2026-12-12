import { inviteStatus, type InviteStatus } from "../../shared/invite";

export interface InviteRow {
  id: string;
  code: string;
  label: string | null;
  created_by: string;
  created_at: number;
  expires_at: number;
  used_at: number | null;
  used_by: string | null;
  revoked_at: number | null;
}

export const INVITE_MESSAGES: Record<Exclude<InviteStatus, "active"> | "not_found", string> = {
  not_found: "Kode undangan tidak ditemukan. Periksa kembali kodenya atau hubungi admin.",
  used: "Kode undangan ini sudah dipakai. Mintalah undangan baru kepada admin.",
  expired: "Kode undangan ini sudah kedaluwarsa. Mintalah undangan baru kepada admin.",
  revoked: "Kode undangan ini sudah dicabut. Silakan hubungi admin.",
};

export type InviteCheck =
  | { ok: true; invite: InviteRow }
  | { ok: false; reason: keyof typeof INVITE_MESSAGES; message: string };

export async function checkInvite(db: D1Database, code: string, now = Date.now()): Promise<InviteCheck> {
  const invite = await db.prepare("SELECT * FROM invites WHERE code = ?").bind(code).first<InviteRow>();
  if (!invite) return { ok: false, reason: "not_found", message: INVITE_MESSAGES.not_found };
  const status = inviteStatus(invite, now);
  if (status !== "active") return { ok: false, reason: status, message: INVITE_MESSAGES[status] };
  return { ok: true, invite };
}
