import { Check, Info, Library, X } from "lucide-react";
import { useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { formatHafalan } from "../../../shared/hafalan";
import { getSurah } from "../../../shared/surahs";
import type { AdminRequest } from "../../../shared/types";
import { Dialog } from "../../components/Dialog";
import { CardSkeleton, rangeLine, SurahBadge } from "../../components/Hafalan";
import { useToast } from "../../components/Toast";
import { Alert, Button, cx } from "../../components/ui";
import { api, ApiError } from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { formatDate } from "../../lib/format";
import { useApi } from "../../lib/useApi";
import { RequestStatusChip } from "../Requests";

const FILTERS = [
  { value: "pending", label: "Menunggu" },
  { value: "approved", label: "Disetujui" },
  { value: "rejected", label: "Ditolak" },
  { value: "all", label: "Semua" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const REASON_MAX = 300;

/** Tab Permintaan (§5.3): tinjau, setujui (pribadi / ke Master), tolak dengan alasan. */
export function AdminRequestsTab() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("status");
  const filter: Filter = FILTERS.some((f) => f.value === raw) ? (raw as Filter) : "pending";
  const { data, error, reload } = useApi<{ requests: AdminRequest[]; counts: { pending: number; approved: number; rejected: number } }>(
    `/admin/requests?status=${filter}`,
  );
  const { refresh } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<AdminRequest | null>(null);
  const toast = useToast();

  async function approve(r: AdminRequest, addToMaster: boolean) {
    setBusy(`${r.id}:${addToMaster}`);
    try {
      await api(`/admin/requests/${r.id}/approve`, { method: "POST", body: JSON.stringify({ addToMaster }) });
      toast(addToMaster ? `${formatHafalan(r)} disetujui & ditambahkan ke Master.` : `${formatHafalan(r)} disetujui untuk ${r.user.name}.`);
      await Promise.all([reload(), refresh()]);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Gagal menyetujui.", "error");
      await reload();
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-labelledby="req-title" className="flex flex-col gap-4">
      <div>
        <h2 id="req-title" className="text-lg font-extrabold">
          Permintaan hafalan
        </h2>
        <p className="text-sm text-muted">
          {data ? `${data.counts.pending} menunggu · ${data.counts.approved} disetujui · ${data.counts.rejected} ditolak` : "Memuat…"}
        </p>
      </div>
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="toolbar" aria-label="Filter permintaan">
        <div className="flex w-max gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              aria-pressed={filter === f.value}
              onClick={() => setParams(f.value === "pending" ? {} : { status: f.value }, { replace: true })}
              className={cx(
                "h-9 rounded-full border px-4 text-sm font-semibold transition",
                filter === f.value
                  ? "border-primary bg-primary text-primary-ink dark:border-accent dark:bg-accent dark:text-[#0F3D2E]"
                  : "border-border bg-surface text-muted hover:text-ink",
              )}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>
      {error && <Alert>{error}</Alert>}
      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2" data-testid="admin-requests">
        {!data && !error && Array.from({ length: 4 }, (_, i) => <CardSkeleton key={i} />)}
        {data?.requests.map((r) => (
          <li key={r.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4" data-testid="admin-request">
            <div className="flex items-start gap-3">
              <SurahBadge surah={r.surah} muted={r.status === "pending"} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold">{getSurah(r.surah)?.name}</p>
                  {filter === "all" && <RequestStatusChip status={r.status} />}
                </div>
                <p className="text-[13px] text-muted">{rangeLine(r)}</p>
                <p className="mt-1 truncate text-sm">
                  <span className="font-semibold">{r.user.name}</span> <span className="text-muted">· {r.user.email}</span>
                </p>
                <p className="text-xs text-muted">
                  Diajukan {formatDate(r.createdAt)}
                  {r.decidedAt && r.status !== "pending" && ` · diputuskan ${formatDate(r.decidedAt)}`}
                  {r.addedToMaster && " · ditambahkan ke Master"}
                </p>
                {r.reason && <p className="mt-1 text-sm text-muted">Alasan: {r.reason}</p>}
              </div>
            </div>
            {r.status === "pending" && r.overlapsMaster.length > 0 && (
              <p className="flex items-start gap-2 rounded-xl bg-todo-bg px-3 py-2 text-sm text-todo" data-testid="overlap-master">
                <Info size={16} className="mt-0.5 flex-none" aria-hidden="true" />
                {r.inMaster ? "Sama persis dengan item Master." : `Tumpang tindih dengan Master: ${r.overlapsMaster.map(formatHafalan).join(", ")}.`}
              </p>
            )}
            {r.status === "pending" && (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  loading={busy === `${r.id}:false`}
                  disabled={!!busy}
                  icon={<Check size={16} aria-hidden="true" />}
                  onClick={() => approve(r, false)}
                >
                  Setujui
                </Button>
                <Button
                  size="sm"
                  variant="gold"
                  loading={busy === `${r.id}:true`}
                  disabled={!!busy}
                  icon={<Library size={16} aria-hidden="true" />}
                  onClick={() => approve(r, true)}
                >
                  Setujui & tambahkan ke Master
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-rejected"
                  disabled={!!busy}
                  icon={<X size={16} aria-hidden="true" />}
                  onClick={() => setRejecting(r)}
                >
                  Tolak
                </Button>
              </div>
            )}
          </li>
        ))}
      </ul>
      {data && data.requests.length === 0 && (
        <p className="rounded-2xl border border-dashed border-pending-border bg-surface p-8 text-center text-muted">
          {filter === "pending" ? "Tidak ada permintaan yang menunggu." : "Belum ada permintaan."}
        </p>
      )}
      <RejectDialog
        req={rejecting}
        onClose={() => setRejecting(null)}
        onDone={async () => {
          await Promise.all([reload(), refresh()]);
        }}
      />
    </section>
  );
}

function RejectDialog({ req, onClose, onDone }: { req: AdminRequest | null; onClose: () => void; onDone: () => Promise<void> }) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const toast = useToast();
  return (
    <Dialog
      open={!!req}
      onClose={() => {
        setReason("");
        onClose();
      }}
      title={req ? `Tolak ${formatHafalan(req)}?` : ""}
      initialFocusRef={ref}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              if (!req) return;
              setBusy(true);
              try {
                await api(`/admin/requests/${req.id}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
                toast(`Permintaan ${formatHafalan(req)} ditolak.`);
                await onDone();
              } catch (err) {
                toast(err instanceof ApiError ? err.message : "Gagal menolak.", "error");
              } finally {
                setBusy(false);
                setReason("");
                onClose();
              }
            }}
          >
            Tolak
          </Button>
        </>
      }
    >
      {req && (
        <p className="text-[15px] text-muted">
          Permintaan dari <strong className="text-ink">{req.user.name}</strong>. Pengguna akan menerima email beserta alasannya.
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="reject-reason" className="text-sm font-bold">
          Alasan <span className="font-normal text-muted">(opsional)</span>
        </label>
        <textarea
          id="reject-reason"
          ref={ref}
          rows={3}
          maxLength={REASON_MAX}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full rounded-xl border border-border bg-surface px-4 py-3 text-base outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:border-accent"
        />
        <span className="self-end text-xs text-muted">
          {reason.length}/{REASON_MAX}
        </span>
      </div>
    </Dialog>
  );
}
