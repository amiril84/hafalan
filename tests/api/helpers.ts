import { env, exports } from "cloudflare:workers";
import { vi } from "vitest";
import { mailer, type OutgoingEmail } from "../../src/worker/lib/email";

export const BASE = "https://hafalanku.masaril.dev";
export const ADMIN_EMAIL = "admin@example.com";

/** Tangkap email yang dikirim worker (tanpa memanggil Email Service). */
export function captureMail() {
  const sent: OutgoingEmail[] = [];
  const spy = vi.spyOn(mailer, "send").mockImplementation(async (_env, msg) => {
    sent.push(msg);
  });
  return {
    sent,
    spy,
    lastOtp(to: string): string {
      const m = [...sent].reverse().find((x) => x.to === to);
      const code = m && /(\d{6})/.exec(m.subject)?.[1];
      if (!code) throw new Error(`Tidak ada OTP untuk ${to}`);
      return code;
    },
  };
}

let ipCounter = 0;
/** IP unik per "klien" agar batas rate tidak saling memengaruhi antar tes. */
export function newIp(): string {
  ipCounter++;
  return `203.0.${Math.floor(ipCounter / 250) % 250}.${(ipCounter % 250) + 1}`;
}

export interface Client {
  ip: string;
  cookie: string | null;
  call<T = unknown>(method: string, path: string, body?: unknown, extraHeaders?: Record<string, string>): Promise<{ status: number; body: T; res: Response }>;
}

export function client(ip = newIp()): Client {
  const c: Client = {
    ip,
    cookie: null,
    async call<T>(method: string, path: string, body?: unknown, extraHeaders: Record<string, string> = {}) {
      const headers: Record<string, string> = { "cf-connecting-ip": ip, origin: BASE, ...extraHeaders };
      if (body !== undefined) headers["content-type"] = "application/json";
      if (c.cookie) headers.cookie = c.cookie;
      const res = await exports.default.fetch(`${BASE}/api${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookie = res.headers.get("set-cookie");
      if (setCookie) {
        const m = /(__Host-hk_session)=([^;]*)/.exec(setCookie);
        if (m) c.cookie = m[2] ? `${m[1]}=${m[2]}` : null;
        if (/Max-Age=0/i.test(setCookie)) c.cookie = null;
      }
      const text = await res.text();
      return { status: res.status, body: (text ? JSON.parse(text) : undefined) as T, res };
    },
  };
  return c;
}

/** Login penuh (request OTP → verify) dan kembalikan klien bersesi. */
export async function login(email: string, mail: ReturnType<typeof captureMail>, ip?: string): Promise<Client> {
  const cl = client(ip);
  const r = await cl.call("POST", "/auth/login/request", { email });
  if (r.status !== 200) throw new Error(`login/request ${r.status}`);
  const v = await cl.call("POST", "/auth/verify", { email, otp: mail.lastOtp(email) });
  if (v.status !== 200) throw new Error(`verify ${v.status} ${JSON.stringify(v.body)}`);
  return cl;
}

export async function createInvite(admin: Client, body: Record<string, unknown> = {}) {
  const r = await admin.call<{ invite: { id: string; code: string; status: string; link: string; whatsappText: string; expiresAt: number } }>(
    "POST",
    "/admin/invites",
    body,
  );
  if (r.status !== 201) throw new Error(`create invite ${r.status} ${JSON.stringify(r.body)}`);
  return r.body.invite;
}

/** Daftarkan user baru lewat undangan; kembalikan klien bersesi. */
export async function registerUser(admin: Client, mail: ReturnType<typeof captureMail>, email: string, name = "User Uji") {
  const inv = await createInvite(admin);
  const cl = client();
  const r = await cl.call("POST", "/auth/register/request", { code: inv.code, name, email });
  if (r.status !== 200) throw new Error(`register/request ${r.status} ${JSON.stringify(r.body)}`);
  const v = await cl.call("POST", "/auth/verify", { email, otp: mail.lastOtp(email) });
  if (v.status !== 200) throw new Error(`verify ${v.status}`);
  return cl;
}

export { env };
