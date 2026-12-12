import { Send } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { formatHafalan, rangeSlug } from "../../shared/hafalan";
import type { RequestStatus, UserRequest } from "../../shared/types";
import { CardSkeleton, rangeLine, SurahBadge } from "../components/Hafalan";
import { useToast } from "../components/Toast";
import { Alert, Button, cx } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { formatDate } from "../lib/format";
import { useApi } from "../lib/useApi";
import { getSurah } from "../../shared/surahs";

export const REQUEST_STATUS: Record<RequestStatus, { label: string; cls: string }> = {
  pending: { label: "Menunggu", cls: "bg-progress-bg text-pending" },
  approved: { label: "Disetujui", cls: "bg-done-bg text-done" },
  rejected: { label: "Ditolak", cls: "bg-rejected-bg text-rejected" },
  cancelled: { label: "Dibatalkan", cls: "bg-todo-bg text-todo" },
};

export function RequestStatusChip({ status }: { status: RequestStatus }) {
  const s = REQUEST_STATUS[status];
  return <span className={cx("inline-flex w-fit flex-none rounded-full px-2.5 py-0.5 text-xs font-semibold", s.cls)}>{s.label}</span>;
}

/** /permintaan — riwayat permintaan milik user (§4.8). */
export function RequestsPage() {
  const { data, error, reload } = useApi<{ requests: UserRequest[] }>("/requests");
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();

  async function cancel(r: UserRequest) {
    setBusy(r.id);
    try {
      await api(`/requests/${r.id}`, { method: "DELETE" });
      toast(`Permintaan ${formatHafalan(r)} dibatalkan.`);
      await reload();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Gagal membatalkan.", "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-5 sm:px-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">Permintaan saya</h1>
          <p className="mt-1 text-[15px] text-muted">Riwayat pengajuan hafalan dan keputusan admin.</p>
        </div>
        <Link
          to="/ajukan"
          className="inline-flex h-11 flex-none items-center gap-2 rounded-full bg-primary px-4 font-bold text-primary-ink dark:bg-accent dark:text-[#0F3D2E]"
        >
          <Send size={16} aria-hidden="true" />
          <span className="max-sm:sr-only">Ajukan hafalan</span>
        </Link>
      </div>
      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}
      <ul className="mt-5 flex flex-col gap-2.5" data-testid="my-requests">
        {!data && !error && Array.from({ length: 3 }, (_, i) => <CardSkeleton key={i} />)}
        {data?.requests.map((r) => (
          <li key={r.id} className="flex items-start gap-3 rounded-2xl border border-border bg-surface p-3.5" data-testid="my-request" data-status={r.status}>
            <SurahBadge surah={r.surah} muted={r.status !== "approved"} />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold">{getSurah(r.surah)?.name}</p>
                <RequestStatusChip status={r.status} />
              </div>
              <p className="text-[13px] text-muted">{rangeLine(r)}</p>
              <p className="text-xs text-muted">
                Diajukan {formatDate(r.createdAt)}
                {r.decidedAt && r.status !== "pending" && ` · ${REQUEST_STATUS[r.status].label.toLowerCase()} ${formatDate(r.decidedAt)}`}
                {r.addedToMaster && " · ditambahkan ke Master"}
              </p>
              {r.reason && <p className="text-sm text-muted">Alasan: {r.reason}</p>}
              <div className="mt-1 flex gap-2">
                {r.status === "approved" && (
                  <Link
                    to={`/hafalan/${r.surah}/${rangeSlug(r)}`}
                    className="text-sm font-bold text-primary underline-offset-4 hover:underline dark:text-accent"
                  >
                    Buka hafalan
                  </Link>
                )}
                {r.status === "pending" && (
                  <Button size="sm" variant="secondary" loading={busy === r.id} onClick={() => cancel(r)}>
                    Batalkan
                  </Button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
      {data && data.requests.length === 0 && (
        <p className="mt-4 rounded-2xl border border-dashed border-pending-border bg-surface p-8 text-center text-muted">Belum ada permintaan.</p>
      )}
    </main>
  );
}
