import { ChevronRight, LogOut, Monitor, Smartphone, Tablet, UserCheck, UserX } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { formatHafalan } from "../../../shared/hafalan";
import { getSurah } from "../../../shared/surahs";
import type { AdminUserDetail, AdminUserSummary } from "../../../shared/types";
import { Dialog } from "../../components/Dialog";
import { CardSkeleton, rangeLine, StatusChip } from "../../components/Hafalan";
import { useToast } from "../../components/Toast";
import { Alert, Button, cx, Spinner } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { formatDate, formatDateTime, formatRelative } from "../../lib/format";
import { useApi } from "../../lib/useApi";
import { RequestStatusChip } from "../Requests";

function LastSeen({ at }: { at: number | null }) {
  if (!at) return <span className="text-muted">—</span>;
  return (
    <time dateTime={new Date(at).toISOString()} title={formatDateTime(at)}>
      {formatRelative(at)}
    </time>
  );
}

function Badge({ children, tone }: { children: React.ReactNode; tone: "ok" | "off" | "admin" | "muted" }) {
  return (
    <span
      className={cx(
        "inline-flex w-fit rounded-full px-2 py-0.5 text-xs font-semibold",
        tone === "ok" && "bg-done-bg text-done",
        tone === "off" && "bg-rejected-bg text-rejected",
        tone === "admin" && "bg-accent-soft text-[#0F3D2E]",
        tone === "muted" && "bg-todo-bg text-todo",
      )}
    >
      {children}
    </span>
  );
}

const progressText = (u: AdminUserSummary) => `${u.progress.memorized}/${u.progress.ayat} ayat · hafalan selesai ${u.progress.hafal}/${u.progress.items}`;

/** Tab Pengguna (§5.5): tabel di desktop, card di ponsel. */
export function AdminUsersTab() {
  const { data, error } = useApi<{ users: AdminUserSummary[] }>("/admin/users");
  return (
    <section aria-labelledby="users-title" className="flex flex-col gap-4">
      <div>
        <h2 id="users-title" className="text-lg font-extrabold">
          Pengguna
        </h2>
        <p className="text-sm text-muted">{data ? `${data.users.length} akun` : "Memuat…"}</p>
      </div>
      {error && <Alert>{error}</Alert>}
      {!data && !error && (
        <ul className="flex flex-col gap-2.5">
          {Array.from({ length: 4 }, (_, i) => (
            <CardSkeleton key={i} />
          ))}
        </ul>
      )}
      {data && (
        <>
          {/* Ponsel & tablet: card */}
          <ul className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:hidden" data-testid="user-cards">
            {data.users.map((u) => (
              <li key={u.id}>
                <Link to={`/admin/pengguna/${u.id}`} className="flex h-full items-center gap-3 rounded-2xl border border-border bg-surface p-3.5 hover:bg-bg">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-bold">{u.name}</p>
                      {u.role === "admin" && <Badge tone="admin">Admin</Badge>}
                      {u.status === "disabled" && <Badge tone="off">Nonaktif</Badge>}
                    </div>
                    <p className="truncate text-sm text-muted">{u.email}</p>
                    <p className="mt-1 text-xs text-muted">
                      <LastSeen at={u.lastSeenAt} />
                      {u.lastDevice && ` · ${u.lastDevice}`}
                    </p>
                    <p className="text-xs text-muted">{progressText(u)}</p>
                  </div>
                  <ChevronRight size={18} className="text-muted" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
          {/* Desktop (≥ 1024 px): tabel */}
          <div className="overflow-x-auto rounded-2xl border border-border bg-surface max-lg:hidden">
            <table className="w-full text-left text-sm" data-testid="user-table">
              <thead className="border-b border-border text-xs uppercase tracking-wide text-muted">
                <tr>
                  {["Nama & email", "Peran", "Status", "Terdaftar", "Akses terakhir", "Perangkat terakhir", "Ikuti Master", "Progres"].map((h) => (
                    <th key={h} scope="col" className="whitespace-nowrap px-3 py-2.5 font-bold">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.users.map((u) => (
                  <tr key={u.id} className="border-b border-border last:border-0 hover:bg-bg">
                    <td className="px-3 py-2.5">
                      <Link to={`/admin/pengguna/${u.id}`} className="font-bold text-primary underline-offset-4 hover:underline dark:text-accent">
                        {u.name}
                      </Link>
                      <div className="text-xs text-muted">{u.email}</div>
                    </td>
                    <td className="px-3 py-2.5">{u.role === "admin" ? <Badge tone="admin">Admin</Badge> : "User"}</td>
                    <td className="px-3 py-2.5">{u.status === "active" ? <Badge tone="ok">Aktif</Badge> : <Badge tone="off">Nonaktif</Badge>}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {formatDate(u.createdAt)}
                      {u.invite && <div className="text-xs text-muted">via {u.invite.label ? `${u.invite.label} (${u.invite.code})` : u.invite.code}</div>}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      <LastSeen at={u.lastSeenAt} />
                    </td>
                    <td className="px-3 py-2.5">{u.lastDevice ?? <span className="text-muted">—</span>}</td>
                    <td className="px-3 py-2.5">{u.role === "admin" ? "—" : u.followsMaster ? "Ya" : "Tidak"}</td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {u.progress.memorized}/{u.progress.ayat} ayat
                      <div className="text-xs text-muted">
                        selesai {u.progress.hafal}/{u.progress.items}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

const DeviceIcon = ({ type }: { type: string | null }) => {
  const Icon = type === "mobile" ? Smartphone : type === "tablet" ? Tablet : Monitor;
  return <Icon size={18} className="flex-none text-muted" aria-hidden="true" />;
};

/** /admin/pengguna/:id — detail pengguna: perangkat, daftar hafalan, permintaan, aksi. */
export function AdminUserDetailPage() {
  const { id } = useParams();
  const { data, error, reload } = useApi<AdminUserDetail>(`/admin/users/${id}`);
  const [confirm, setConfirm] = useState<"status" | "revoke" | null>(null);
  const [busy, setBusy] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const toast = useToast();

  if (error && !data) return <Alert>{error}</Alert>;
  if (!data) return <Spinner />;
  const u = data.user;
  const disabling = u.status === "active";

  async function act() {
    setBusy(true);
    try {
      if (confirm === "status") {
        await api(`/admin/users/${u.id}/status`, { method: "POST", body: JSON.stringify({ status: disabling ? "disabled" : "active" }) });
        toast(disabling ? `${u.name} dinonaktifkan.` : `${u.name} diaktifkan kembali.`);
      } else {
        const r = await api<{ revoked: number }>(`/admin/users/${u.id}/revoke-sessions`, { method: "POST" });
        toast(`${u.name} dikeluarkan dari ${r.revoked} perangkat.`);
      }
      await reload();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Gagal.", "error");
    } finally {
      setBusy(false);
      setConfirm(null);
    }
  }

  const activeSessions = data.sessions.filter((s) => s.active).length;
  return (
    <div className="flex flex-col gap-5" data-testid="user-detail">
      <Link to="/admin/pengguna" className="w-fit text-sm font-bold text-primary underline-offset-4 hover:underline dark:text-accent">
        ← Semua pengguna
      </Link>
      <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-xl font-extrabold">{u.name}</h2>
          {u.role === "admin" && <Badge tone="admin">Admin</Badge>}
          {u.status === "active" ? <Badge tone="ok">Aktif</Badge> : <Badge tone="off">Nonaktif</Badge>}
        </div>
        <p className="text-sm text-muted">{u.email}</p>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          <div>
            <dt className="inline text-muted">Terdaftar: </dt>
            <dd className="inline">
              {formatDate(u.createdAt)}
              {u.invite && ` via ${u.invite.label ? `${u.invite.label} (${u.invite.code})` : u.invite.code}`}
            </dd>
          </div>
          <div>
            <dt className="inline text-muted">Akses terakhir: </dt>
            <dd className="inline">
              <LastSeen at={u.lastSeenAt} />
            </dd>
          </div>
          <div>
            <dt className="inline text-muted">Mengikuti Master: </dt>
            <dd className="inline">{u.role === "admin" ? "—" : u.followsMaster ? "Ya" : "Tidak"}</dd>
          </div>
          <div>
            <dt className="inline text-muted">Progres: </dt>
            <dd className="inline" data-testid="user-progress">
              {progressText(u)}
            </dd>
          </div>
        </dl>
        {u.role !== "admin" && (
          <div className="flex flex-wrap gap-2 pt-1">
            <Button
              size="sm"
              variant={disabling ? "secondary" : "primary"}
              icon={disabling ? <UserX size={16} aria-hidden="true" /> : <UserCheck size={16} aria-hidden="true" />}
              onClick={() => setConfirm("status")}
            >
              {disabling ? "Nonaktifkan" : "Aktifkan"}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              icon={<LogOut size={16} aria-hidden="true" />}
              disabled={activeSessions === 0}
              onClick={() => setConfirm("revoke")}
            >
              Keluarkan dari semua perangkat
            </Button>
          </div>
        )}
      </section>

      <section aria-labelledby="sessions-title" className="flex flex-col gap-2">
        <h3 id="sessions-title" className="font-extrabold">
          Perangkat <span className="font-normal text-muted">· {activeSessions} aktif</span>
        </h3>
        <ul className="flex flex-col gap-2" data-testid="sessions">
          {data.sessions.map((s) => (
            <li
              key={s.key}
              className={cx("flex items-start gap-3 rounded-2xl border border-border bg-surface p-3", !s.active && "opacity-60")}
              data-active={s.active}
            >
              <DeviceIcon type={s.deviceType} />
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-bold">
                  {s.deviceLabel ?? "Perangkat tidak dikenal"} {!s.active && <span className="font-normal text-muted">· tidak aktif</span>}
                </p>
                <p className="text-muted">
                  {[s.city, s.country].filter(Boolean).join(", ") || "Lokasi tidak diketahui"} · login {formatDateTime(s.createdAt)} · akses{" "}
                  <LastSeen at={s.lastSeenAt} />
                </p>
              </div>
            </li>
          ))}
          {data.sessions.length === 0 && <li className="text-sm text-muted">Belum pernah login.</li>}
        </ul>
      </section>

      <section aria-labelledby="items-title" className="flex flex-col gap-2">
        <h3 id="items-title" className="font-extrabold">
          Daftar hafalan <span className="font-normal text-muted">· {data.items.length}</span>
        </h3>
        <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2" data-testid="user-items">
          {data.items.map((it) => (
            <li key={`${it.surah}-${it.ayatStart}-${it.ayatEnd}`} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="font-bold">{getSurah(it.surah)?.name}</p>
                <p className="text-muted">
                  {rangeLine(it)} · {it.memorized}/{it.ayatCount} hafal
                </p>
              </div>
              <span className="text-xs font-semibold text-muted">{it.source === "pribadi" ? "Pribadi" : "Master"}</span>
              <StatusChip status={it.status} />
            </li>
          ))}
          {data.items.length === 0 && <li className="text-sm text-muted">Daftar hafalan masih kosong.</li>}
        </ul>
      </section>

      <section aria-labelledby="ureq-title" className="flex flex-col gap-2">
        <h3 id="ureq-title" className="font-extrabold">
          Riwayat permintaan <span className="font-normal text-muted">· {data.requests.length}</span>
        </h3>
        <ul className="flex flex-col gap-2">
          {data.requests.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-surface p-3 text-sm">
              <span className="font-bold">{formatHafalan(r)}</span>
              <span className="text-muted">· {formatDate(r.createdAt)}</span>
              <RequestStatusChip status={r.status} />
              {r.status === "approved" && <span className="text-xs text-muted">{r.addedToMaster ? "ditambahkan ke Master" : "hafalan pribadi"}</span>}
              {r.reason && <span className="w-full text-muted">Alasan: {r.reason}</span>}
            </li>
          ))}
          {data.requests.length === 0 && <li className="text-sm text-muted">Belum ada permintaan.</li>}
        </ul>
      </section>

      <Dialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        initialFocusRef={cancelRef}
        title={confirm === "status" ? (disabling ? `Nonaktifkan ${u.name}?` : `Aktifkan ${u.name}?`) : `Keluarkan ${u.name} dari semua perangkat?`}
        footer={
          <>
            <Button ref={cancelRef} variant="secondary" onClick={() => setConfirm(null)}>
              Batal
            </Button>
            <Button variant={confirm === "status" && !disabling ? "primary" : "danger"} loading={busy} onClick={act}>
              {confirm === "status" ? (disabling ? "Nonaktifkan" : "Aktifkan") : "Keluarkan"}
            </Button>
          </>
        }
      >
        <p className="text-[15px] text-muted">
          {confirm === "status"
            ? disabling
              ? "Pengguna tidak bisa masuk dan sesinya langsung tidak berlaku. Data hafalan dan progres tetap tersimpan."
              : "Pengguna bisa masuk kembali dengan email + kode OTP."
            : `${activeSessions} sesi aktif akan diakhiri. Pengguna perlu masuk ulang dengan kode OTP.`}
        </p>
      </Dialog>
    </div>
  );
}
