import type { Role, SessionUser } from "../env";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  status: "active" | "disabled";
  follows_master: number;
  invite_id: string | null;
  created_at: number;
  last_seen_at: number | null;
}

/** Peran admin ditentukan dari secret ADMIN_EMAIL, bukan dari antarmuka (§2.1). */
export function isAdminEmail(env: Cloudflare.Env, email: string): boolean {
  const admin = env.ADMIN_EMAIL?.trim().toLowerCase();
  return !!admin && admin === email.trim().toLowerCase();
}

export function toSessionUser(env: Cloudflare.Env, u: Pick<UserRow, "id" | "email" | "name" | "follows_master">): SessionUser {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: isAdminEmail(env, u.email) ? "admin" : "user",
    followsMaster: u.follows_master === 1,
  };
}

export function findUserByEmail(db: D1Database, email: string): Promise<UserRow | null> {
  return db.prepare("SELECT * FROM users WHERE email = ?").bind(email).first<UserRow>();
}
