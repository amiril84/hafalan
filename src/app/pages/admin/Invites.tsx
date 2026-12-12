import { Ban, Copy, Link2, MessageCircle, Plus, Ticket } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { DEFAULT_INVITE_DAYS, INVITE_DAYS, type InviteStatus } from "../../../shared/invite";
import { Dialog } from "../../components/Dialog";
import { useToast } from "../../components/Toast";
import { Alert, Button, cx, Field, Spinner } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { copyText } from "../../lib/clipboard";
import { formatDate, formatDateTime } from "../../lib/format";

export interface Invite {
  id: string;
  code: string;
  label: string | null;
  status: InviteStatus;
  createdAt: number;
  expiresAt: number;
  usedAt: number | null;
  usedBy: { id: string; name: string | null; email: string | null } | null;
  revokedAt: number | null;
  link: string;
  whatsappText: string;
}

const STATUS: Record<InviteStatus, { label: string; className: string }> = {
  active: { label: "Aktif", className: "bg-done-bg text-done" },
  used: { label: "Terpakai", className: "bg-todo-bg text-todo" },
  expired: { label: "Kedaluwarsa", className: "bg-progress-bg text-progress" },
  revoked: { label: "Dicabut", className: "bg-rejected-bg text-rejected" },
};

function StatusBadge({ status }: { status: InviteStatus }) {
  const s = STATUS[status];
  return <span className={cx("inline-flex h-6 items-center rounded-full px-2.5 text-xs font-bold", s.className)}>{s.label}</span>;
}

function useCopy() {
  const toast = useToast();
  return async (text: string, what: string) => {
    if (await copyText(text)) toast(`${what} disalin.`);
    else toast("Gagal menyalin. Salin manual, ya.", "error");
  };
}

function CopyButtons({ invite, compact }: { invite: Invite; compact?: boolean }) {
  const copy = useCopy();
  const size = compact ? "sm" : "md";
  return (
    <div className={cx("flex flex-wrap gap-2", !compact && "flex-col sm:flex-row")}>
      <Button size={size} variant="gold" icon={<MessageCircle size={16} aria-hidden="true" />} onClick={() => copy(invite.whatsappText, "Pesan WhatsApp")}>
        Salin pesan WhatsApp
      </Button>
      <Button size={size} variant="secondary" icon={<Link2 size={16} aria-hidden="true" />} onClick={() => copy(invite.link, "Link")}>
        Salin link
      </Button>
      <Button size={size} variant="secondary" icon={<Copy size={16} aria-hidden="true" />} onClick={() => copy(invite.code, "Kode")}>
        Salin kode
      </Button>
    </div>
  );
}

/** Tab Undangan (§3.1, §5.4). */
export function AdminInvites() {
  const [invites, setInvites] = useState<Invite[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<Invite | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api<{ invites: Invite[] }>("/admin/invites");
      setInvites(res.invites);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memuat undangan.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const upsert = (inv: Invite) =>
    setInvites((xs) => (xs?.some((x) => x.id === inv.id) ? xs.map((x) => (x.id === inv.id ? inv : x)) : [inv, ...(xs ?? [])]));

  return (
    <section aria-labelledby="undangan-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="undangan-title" className="text-lg font-extrabold">
            Undangan
          </h2>
          <p className="text-sm text-muted">Satu kode untuk satu pengguna, sekali pakai.</p>
        </div>
        <Button icon={<Plus size={18} aria-hidden="true" />} onClick={() => setCreating(true)}>
          Buat Undangan
        </Button>
      </div>

      {error && <Alert>{error}</Alert>}
      {!invites && !error && <Spinner />}
      {invites?.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-pending-border bg-surface p-8 text-center text-muted">
          <Ticket size={28} aria-hidden="true" />
          <p>Belum ada undangan. Buat undangan untuk mengajak pengguna baru.</p>
        </div>
      )}
      {invites && invites.length > 0 && (
        <ul className="flex flex-col gap-3" data-testid="invite-list">
          {invites.map((inv) => (
            <li key={inv.id} className="rounded-2xl border border-border bg-surface p-4" data-testid="invite-item" data-code={inv.code}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-mono text-lg font-bold tracking-wider">{inv.code}</span>
                <StatusBadge status={inv.status} />
                {inv.label && <span className="text-sm font-semibold text-muted">· {inv.label}</span>}
              </div>
              <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-sm text-muted sm:grid-cols-3">
                <div className="flex gap-1.5">
                  <dt>Dibuat</dt>
                  <dd className="text-ink">{formatDate(inv.createdAt)}</dd>
                </div>
                {inv.status === "used" && inv.usedBy ? (
                  <div className="flex gap-1.5 sm:col-span-2">
                    <dt>Dipakai oleh</dt>
                    <dd className="text-ink">
                      {inv.usedBy.name ?? inv.usedBy.email} · {inv.usedAt ? formatDateTime(inv.usedAt) : ""}
                    </dd>
                  </div>
                ) : inv.status === "revoked" && inv.revokedAt ? (
                  <div className="flex gap-1.5">
                    <dt>Dicabut</dt>
                    <dd className="text-ink">{formatDate(inv.revokedAt)}</dd>
                  </div>
                ) : (
                  <div className="flex gap-1.5">
                    <dt>{inv.status === "expired" ? "Kedaluwarsa" : "Berlaku sampai"}</dt>
                    <dd className="text-ink">{formatDate(inv.expiresAt)}</dd>
                  </div>
                )}
              </dl>
              {inv.status === "active" && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <CopyButtons invite={inv} compact />
                  <Button size="sm" variant="ghost" className="text-rejected" icon={<Ban size={16} aria-hidden="true" />} onClick={() => setRevoking(inv)}>
                    Cabut
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <CreateInviteDialog open={creating} onClose={() => setCreating(false)} onCreated={upsert} />
      <RevokeDialog invite={revoking} onClose={() => setRevoking(null)} onRevoked={upsert} onStale={load} />
    </section>
  );
}

function CreateInviteDialog({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (i: Invite) => void }) {
  const [label, setLabel] = useState("");
  const [days, setDays] = useState<number>(DEFAULT_INVITE_DAYS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<Invite | null>(null);

  useEffect(() => {
    if (open) {
      setLabel("");
      setDays(DEFAULT_INVITE_DAYS);
      setError(null);
      setCreated(null);
    }
  }, [open]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ invite: Invite }>("/admin/invites", { method: "POST", body: JSON.stringify({ label, days }) });
      setCreated(res.invite);
      onCreated(res.invite);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat undangan.");
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <Dialog open={open} onClose={onClose} title="Undangan siap dibagikan" footer={<Button onClick={onClose}>Selesai</Button>}>
        <div className="rounded-2xl bg-bg p-4 text-center">
          <p className="text-sm text-muted">Kode undangan{created.label ? ` untuk ${created.label}` : ""}</p>
          <p className="mt-1 font-mono text-3xl font-extrabold tracking-[0.15em]" data-testid="created-code">
            {created.code}
          </p>
          <p className="mt-1 text-sm text-muted">Berlaku sampai {formatDate(created.expiresAt)}</p>
        </div>
        <p className="break-all rounded-xl border border-border px-3 py-2 text-sm" data-testid="created-link">
          {created.link}
        </p>
        <CopyButtons invite={created} />
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onClose={onClose} title="Buat Undangan">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field
          label="Label (opsional)"
          placeholder="Misal: Pak Budi"
          value={label}
          maxLength={60}
          onChange={(e) => setLabel(e.target.value)}
          hint="Untuk memudahkan pelacakan. Tidak terlihat oleh penerima."
        />
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-sm font-bold">Masa berlaku</legend>
          <div className="grid grid-cols-5 gap-1 rounded-xl bg-bg p-1">
            {INVITE_DAYS.map((d) => (
              <label
                key={d}
                className={cx(
                  "flex h-11 cursor-pointer items-center justify-center rounded-lg text-sm font-bold has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary",
                  days === d ? "bg-surface text-ink shadow-sm" : "text-muted",
                )}
              >
                <input type="radio" name="days" value={d} checked={days === d} onChange={() => setDays(d)} className="sr-only" />
                {d} hari
              </label>
            ))}
          </div>
        </fieldset>
        {error && <Alert>{error}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" loading={busy}>
            Buat Undangan
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function RevokeDialog({
  invite,
  onClose,
  onRevoked,
  onStale,
}: {
  invite: Invite | null;
  onClose: () => void;
  onRevoked: (i: Invite) => void;
  onStale: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function revoke() {
    if (!invite) return;
    setBusy(true);
    try {
      const res = await api<{ invite: Invite }>(`/admin/invites/${invite.id}/revoke`, { method: "POST" });
      onRevoked(res.invite);
      toast("Undangan dicabut.");
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Gagal mencabut undangan.", "error");
      onStale();
    } finally {
      setBusy(false);
      onClose();
    }
  }

  return (
    <Dialog
      open={!!invite}
      onClose={onClose}
      title={`Cabut undangan ${invite?.code ?? ""}?`}
      initialFocusRef={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button variant="danger" loading={busy} onClick={revoke}>
            Cabut
          </Button>
        </>
      }
    >
      <p className="text-[15px] text-muted">Kode ini tidak bisa dipakai lagi untuk mendaftar. Tindakan ini tidak bisa dibatalkan.</p>
    </Dialog>
  );
}
