import { Check, Eye, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { Navigate } from "react-router";
import { formatHafalan } from "../../shared/hafalan";
import { getSurah } from "../../shared/surahs";
import type { MasterListItem, MasterListResponse } from "../../shared/types";
import { Dialog } from "../components/Dialog";
import { CardSkeleton, rangeLine, SurahBadge } from "../components/Hafalan";
import { useToast } from "../components/Toast";
import { Alert, Button, cx } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApi } from "../lib/useApi";

/** /master — Master Hafalan untuk user (§4.5). */
export function MasterPage() {
  const { me, refresh } = useAuth();
  const { data, error, reload } = useApi<MasterListResponse>(me?.role === "admin" ? null : "/master");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const [confirmOff, setConfirmOff] = useState(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const toast = useToast();

  if (me?.role === "admin") return <Navigate to="/beranda" replace />;

  async function setFollow(on: boolean) {
    setToggling(true);
    try {
      const r = await api<{ released?: number }>("/master/follow", { method: on ? "PUT" : "DELETE" });
      await Promise.all([reload(), refresh()]);
      toast(on ? "Kamu kini mengikuti semua Master Hafalan." : `${r.released ?? 0} hafalan Master dilepas dari daftarmu.`);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Gagal mengubah pengaturan.", "error");
    } finally {
      setToggling(false);
      setConfirmOff(false);
    }
  }

  async function add(item: MasterListItem) {
    setBusyId(item.id);
    try {
      await api(`/master/${item.id}/add`, { method: "POST" });
      await reload();
      toast(`${formatHafalan(item)} ${item.state === "hidden" ? "ditampilkan lagi" : "ditambahkan"} di daftarmu.`);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Gagal menambahkan.", "error");
    } finally {
      setBusyId(null);
    }
  }

  const follows = data?.followsMaster ?? me?.followsMaster ?? false;

  return (
    <main className="mx-auto w-full max-w-3xl px-4 pb-16 pt-5 sm:px-6">
      <h1 className="text-2xl font-extrabold tracking-tight">Master Hafalan</h1>
      <p className="mt-1 text-[15px] text-muted">{data ? `${data.totals.items} hafalan · ${data.totals.ayat} ayat pilihan dari admin` : "Memuat…"}</p>

      <section className="mt-4 flex items-start gap-4 rounded-2xl border border-border bg-surface p-4 sm:p-5">
        <div className="flex-1">
          <h2 id="follow-label" className="font-bold">
            Ikuti semua Master
          </h2>
          <p id="follow-desc" className="mt-0.5 text-sm text-muted">
            Semua hafalan Master ada di daftarmu, termasuk yang ditambahkan admin di kemudian hari.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={follows}
          aria-labelledby="follow-label"
          aria-describedby="follow-desc"
          disabled={toggling || !data}
          onClick={() => (follows ? setConfirmOff(true) : setFollow(true))}
          className={cx(
            "relative mt-0.5 h-8 w-14 flex-none rounded-full transition disabled:opacity-60",
            follows ? "bg-primary dark:bg-accent" : "bg-track",
          )}
        >
          <span className={cx("absolute top-1 size-6 rounded-full bg-white shadow transition-[left]", follows ? "left-7" : "left-1")} />
        </button>
      </section>

      {error && (
        <div className="mt-4">
          <Alert>{error}</Alert>
        </div>
      )}

      <ul className="mt-4 flex flex-col gap-2.5" data-testid="master-list">
        {!data && !error && Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}
        {data?.items.map((it) => (
          <li key={it.id} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 pr-3.5" data-testid="master-item" data-state={it.state}>
            <SurahBadge surah={it.surah} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">
                {getSurah(it.surah)?.name}{" "}
                <span lang="ar" dir="rtl" className="arabic font-normal text-muted max-sm:hidden">
                  {getSurah(it.surah)?.arabic}
                </span>
              </p>
              <p className="text-[13px] text-muted">{rangeLine(it)}</p>
            </div>
            {it.state === "in_list" ? (
              <span className="inline-flex h-9 flex-none items-center gap-1.5 rounded-full bg-done-bg px-3 text-sm font-semibold text-done" aria-label={`${formatHafalan(it)} sudah di daftarmu`}>
                <Check size={16} aria-hidden="true" />
                Di daftarmu
              </span>
            ) : (
              <Button
                size="sm"
                variant={it.state === "hidden" ? "secondary" : "primary"}
                loading={busyId === it.id}
                icon={it.state === "hidden" ? <Eye size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                onClick={() => add(it)}
                aria-label={`${it.state === "hidden" ? "Tampilkan lagi" : "Tambah"} ${formatHafalan(it)}`}
              >
                {it.state === "hidden" ? "Tampilkan lagi" : "Tambah"}
              </Button>
            )}
          </li>
        ))}
      </ul>

      <Dialog
        open={confirmOff}
        onClose={() => setConfirmOff(false)}
        title="Berhenti mengikuti Master?"
        initialFocusRef={cancelRef}
        footer={
          <>
            <Button ref={cancelRef} variant="secondary" onClick={() => setConfirmOff(false)}>
              Batal
            </Button>
            <Button variant="danger" loading={toggling} onClick={() => setFollow(false)}>
              Berhenti mengikuti
            </Button>
          </>
        }
      >
        <p className="text-[15px] text-muted">
          <strong className="text-ink">{data?.releaseCount ?? 0} hafalan Master</strong> akan dilepas dari daftarmu. Progres ayat tetap tersimpan.
        </p>
      </Dialog>
    </main>
  );
}
