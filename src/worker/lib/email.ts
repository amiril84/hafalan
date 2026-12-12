import { devOutboxEnabled, pushOutbox } from "./dev-outbox";

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Parse "Nama <alamat@domain>" → { name, email }. */
export function parseFrom(from: string): { name: string; email: string } | string {
  const m = /^\s*(.+?)\s*<([^>]+)>\s*$/.exec(from);
  return m ? { name: m[1]!, email: m[2]! } : from.trim();
}

/**
 * Pengirim email. Dibungkus objek agar tes dapat mengganti/mengamati pengiriman
 * (vi.spyOn(mailer, "send")) tanpa memanggil Email Service sungguhan.
 */
export const mailer = {
  async send(env: Cloudflare.Env, msg: OutgoingEmail): Promise<void> {
    if (devOutboxEnabled(env)) {
      pushOutbox(msg);
      return;
    }
    await env.EMAIL.send({
      from: parseFrom(env.EMAIL_FROM),
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    });
  },
};

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Kerangka HTML sederhana bermerek Tema A (§8). `body` sudah berupa HTML aman. */
export function layout(title: string, body: string): string {
  return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#F6F1E4;font-family:'Plus Jakarta Sans',Segoe UI,Helvetica,Arial,sans-serif;color:#1F2A24">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F6F1E4;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFDF7;border:1px solid #E7DEC7;border-radius:16px;overflow:hidden">
<tr><td style="background:#0F3D2E;padding:20px 24px;color:#F7F3E8;font-size:20px;font-weight:800"><span style="color:#C9A227">&#10022;</span>&nbsp; Hafalan Ku</td></tr>
<tr><td style="padding:24px;font-size:15px;line-height:1.6">${body}</td></tr>
<tr><td style="padding:16px 24px;border-top:1px solid #E7DEC7;font-size:12px;color:#56625B">Email ini dikirim otomatis oleh Hafalan Ku. Mohon tidak membalas email ini.</td></tr>
</table></td></tr></table></body></html>`;
}

export function button(href: string, label: string): string {
  return `<p style="margin:24px 0"><a href="${esc(href)}" style="display:inline-block;background:#0F3D2E;color:#F7F3E8;text-decoration:none;font-weight:700;padding:12px 20px;border-radius:999px">${esc(label)}</a></p>`;
}

/** Email OTP (§8): kode di subjek agar terlihat di notifikasi iPhone. */
export function otpEmail(to: string, code: string, purpose: "login" | "register"): OutgoingEmail {
  const intro = purpose === "register" ? "Gunakan kode berikut untuk menyelesaikan pendaftaran Anda di Hafalan Ku." : "Gunakan kode berikut untuk masuk ke Hafalan Ku.";
  const html = layout(
    "Kode masuk Hafalan Ku",
    `<p style="margin:0 0 16px">Assalamu'alaikum,</p>
<p style="margin:0 0 16px">${esc(intro)}</p>
<p style="margin:0 0 16px;font-size:34px;font-weight:800;letter-spacing:8px;color:#0F3D2E;font-family:Menlo,Consolas,monospace">${esc(code)}</p>
<p style="margin:0 0 8px">Kode berlaku selama <strong>10 menit</strong> dan hanya bisa dipakai sekali.</p>
<p style="margin:0;color:#56625B">Abaikan email ini jika Anda tidak meminta kode ini.</p>`,
  );
  const text = `Assalamu'alaikum,\n\n${intro}\n\nKode: ${code}\n\nKode berlaku selama 10 menit dan hanya bisa dipakai sekali.\nAbaikan email ini jika Anda tidak meminta kode ini.\n\n— Hafalan Ku`;
  return { to, subject: `Kode masuk Hafalan Ku: ${code}`, html, text };
}

export { esc as escapeHtml };
