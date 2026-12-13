import { BookOpenCheck, ChevronRight, Library, ListPlus, Plus, Search, Send, Sparkles, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { formatHafalan, rangeSlug } from "../../shared/hafalan";
import { searchSurahs } from "../../shared/surah-search";
import type { HafalanItem, HafalanListResponse, HafalanStatus, RequestCard } from "../../shared/types";
import { Dialog } from "../components/Dialog";
import { CardSkeleton, HafalanCard, ProgressBar, RequestCardView } from "../components/Hafalan";
import { HeaderOrnament } from "../components/Logo";
import { InstallHint } from "../components/Pwa";
import { useToast } from "../components/Toast";
import { Alert, Button, cx } from "../components/ui";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useApi } from "../lib/useApi";

type Filter = "semua" | HafalanStatus | "menunggu";
const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "semua", label: "Semua" },
  { value: "belum", label: "Belum" },
  { value: "proses", label: "Proses" },
  { value: "hafal", label: "Sudah hafal" },
  { value: "menunggu", label: "Menunggu" },
];

/** /beranda — Sambutan bila daftar kosong (§4.2), selain itu Beranda (§4.3). */
export function Home() {
  const { me, refresh } = useAuth();
  const { data, error, reload, setData } = useApi<HafalanListResponse>("/hafalan");
  const isAdmin = me?.role === "admin";

  if (error && !data)
    return (
      <Page>
        <Alert>{error}</Alert>
        <Button variant="secondary" className="mt-3" onClick={reload}>
          Coba lagi
        </Button>
      </Page>
    );

  const pending = data?.requests.filter((r) => r.status === "pending").length ?? 0;
  if (data && !isAdmin && data.items.length === 0 && pending === 0) {
    return (
      <Welcome
        data={data}
        onFollowed={async () => {
          await Promise.all([reload(), refresh()]);
        }}
      />
    );
  }
  return <Beranda data={data} isAdmin={isAdmin} reload={reload} setData={setData} />;
}

function Page({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6">{children}</main>;
}

function Hero({ title, children }: { title: string; children?: React.ReactNode }) {
  const { me } = useAuth();
  return (
    <section className="relative overflow-hidden bg-primary text-primary-ink">
      <HeaderOrnament className="pointer-events-none absolute -right-6 -top-10 size-32 text-accent opacity-20 sm:size-40" />
      <div className="relative mx-auto flex max-w-6xl flex-col gap-1 px-5 pb-6 pt-1 sm:px-6 sm:pb-8">
        <p className="text-sm text-header-muted">
          Assalamu'alaikum,{" "}
          <span data-testid="greeting" className="font-semibold text-primary-ink">
            {me?.name}
          </span>
        </p>
        <h1 className="text-[21px] font-extrabold tracking-tight sm:text-2xl">{title}</h1>
        {children}
      </div>
    </section>
  );
}

/* ───────────────────────── Sambutan (§4.2) ───────────────────────── */

function Welcome({ data, onFollowed }: { data: HafalanListResponse; onFollowed: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function follow() {
    setBusy(true);
    setError(null);
    try {
      await api("/master/follow", { method: "PUT" });
      await onFollowed();
      toast(`${data.master.items} hafalan Master ditambahkan ke daftarmu.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengikuti Master.");
      setBusy(false);
    }
  }

  return (
    <div>
      <Hero title="Mari mulai menyusun hafalanmu." />
      <Page>
        <div className="grid gap-4 md:grid-cols-2" data-testid="welcome">
          <section className="flex flex-col gap-4 rounded-3xl border-2 border-accent bg-surface p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-3">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary text-accent-soft">
                <Library size={22} aria-hidden="true" />
              </span>
              <div>
                <span className="inline-flex rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide text-[#0F3D2E]">
                  Disarankan
                </span>
                <h2 className="mt-1 text-lg font-extrabold">Ikuti Master Hafalan</h2>
              </div>
            </div>
            <p className="text-[15px] text-muted">
              <strong className="text-ink">
                {data.master.items} hafalan · {data.master.ayat} ayat
              </strong>{" "}
              pilihan yang disusun admin. Hafalan baru dari admin akan otomatis muncul.
            </p>
            {error && <Alert>{error}</Alert>}
            <div className="mt-auto flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button size="lg" loading={busy} onClick={follow} icon={<Sparkles size={18} aria-hidden="true" />}>
                Ikuti semua
              </Button>
              <Link to="/master" className="inline-flex min-h-11 items-center justify-center gap-1 px-3 font-bold text-primary dark:text-accent">
                Lihat & pilih sebagian
                <ChevronRight size={18} aria-hidden="true" />
              </Link>
            </div>
          </section>

          <section className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-5 sm:p-6">
            <div className="flex items-center gap-3">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-bg text-primary dark:text-accent">
                <ListPlus size={22} aria-hidden="true" />
              </span>
              <h2 className="text-lg font-extrabold">Susun hafalan sendiri</h2>
            </div>
            <p className="text-[15px] text-muted">Pilih surat dan ayat yang ingin kamu hafal. Permintaan akan ditinjau admin terlebih dahulu.</p>
            <div className="mt-auto">
              <Link
                to="/ajukan"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full border border-border bg-surface px-6 font-bold text-ink hover:bg-bg max-sm:w-full"
              >
                <Send size={17} aria-hidden="true" />
                Ajukan hafalan
              </Link>
            </div>
          </section>
        </div>
      </Page>
    </div>
  );
}

/* ───────────────────────── Beranda (§4.3) ───────────────────────── */

function Beranda({
  data,
  isAdmin,
  reload,
  setData,
}: {
  data: HafalanListResponse | null;
  isAdmin: boolean;
  reload: () => Promise<void>;
  setData: (d: HafalanListResponse) => void;
}) {
  const [params, setParams] = useSearchParams();
  const [addOpen, setAddOpen] = useState(false);
  const [deleting, setDeleting] = useState<HafalanItem | null>(null);
  const [cancelling, setCancelling] = useState<RequestCard | null>(null);
  const navigate = useNavigate();

  const pendingCount = data?.requests.filter((r) => r.status === "pending").length ?? 0;
  const raw = params.get("status") as Filter | null;
  const filter: Filter = raw && FILTERS.some((f) => f.value === raw) && (raw !== "menunggu" || pendingCount > 0) ? raw : "semua";
  // Pencarian nama surat (disimpan di URL agar tetap ada saat kembali dari Detail).
  const query = params.get("q") ?? "";
  const setQuery = (q: string) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p);
        if (q) n.set("q", q);
        else n.delete("q");
        return n;
      },
      { replace: true },
    );
  const matches = useMemo(() => (query.trim() ? new Set(searchSurahs(query).map((x) => x.number)) : null), [query]);

  const cards = useMemo(() => {
    if (!data) return [];
    type Entry = { key: string; surah: number; start: number; end: number; node: "item" | "request"; idx: number };
    const entries: Entry[] = [];
    data.items.forEach((it, idx) => {
      if (matches && !matches.has(it.surah)) return;
      if (filter === "semua" || filter === it.status)
        entries.push({ key: `h-${it.surah}-${it.ayatStart}-${it.ayatEnd}`, surah: it.surah, start: it.ayatStart, end: it.ayatEnd, node: "item", idx });
    });
    data.requests.forEach((r, idx) => {
      if (matches && !matches.has(r.surah)) return;
      if (filter === "semua" || (filter === "menunggu" && r.status === "pending"))
        entries.push({ key: `r-${r.id}`, surah: r.surah, start: r.ayatStart, end: r.ayatEnd, node: "request", idx });
    });
    return entries.sort((a, b) => a.surah - b.surah || a.start - b.start || a.end - b.end);
  }, [data, filter, matches]);

  const s = data?.summary;
  const add = () => (isAdmin ? navigate("/ajukan") : setAddOpen(true));

  return (
    <div className="pb-24 sm:pb-12">
      <Hero title="Lanjutkan hafalanmu hari ini" />
      <Page>
        <section
          className="-mt-1 flex flex-col gap-3 rounded-[20px] border border-border bg-surface px-[18px] py-4"
          aria-label="Progres hafalan"
          data-testid="summary"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-bold">Progres hafalan</h2>
            <span className="text-[13px] text-muted">{s ? `${s.memorized} dari ${s.ayat} ayat` : "…"}</span>
          </div>
          <ProgressBar value={s?.memorized ?? 0} total={s?.ayat ?? 0} label="Ayat yang sudah dihafal" />
          <div className="flex gap-2">
            {(
              [
                ["hafal", "Sudah hafal"],
                ["proses", "Proses"],
                ["belum", "Belum"],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="flex flex-1 flex-col gap-0.5">
                <span className="text-[22px] font-bold leading-tight" data-testid={`count-${k}`}>
                  {s ? s[k] : "–"}
                </span>
                <span className="text-xs text-muted">{label}</span>
              </div>
            ))}
          </div>
        </section>

        <InstallHint />

        <div className="mt-5 flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-bold">
            {isAdmin ? "Master Hafalan" : "Daftar hafalan"} <span className="font-normal text-muted">· {data ? `${data.items.length} hafalan` : "…"}</span>
          </h2>
          <Button className="max-sm:hidden" icon={<Plus size={18} aria-hidden="true" />} onClick={add}>
            Tambah hafalan
          </Button>
        </div>

        <div className="relative mt-3 sm:max-w-sm" role="search">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setQuery("")}
            placeholder="Cari nama surat"
            aria-label="Cari nama surat"
            enterKeyHint="search"
            autoComplete="off"
            className="h-11 w-full rounded-full border border-border bg-surface pl-11 pr-11 text-base text-ink outline-none placeholder:text-muted/80 focus:border-primary focus:ring-2 focus:ring-primary/20 dark:focus:border-accent dark:focus:ring-accent/20 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Hapus pencarian"
              className="absolute right-1 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-muted hover:bg-ink/5 hover:text-ink"
            >
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="-mx-4 mt-3 overflow-x-auto px-4 sm:mx-0 sm:px-0" role="toolbar" aria-label="Filter status">
          <div className="flex w-max gap-2">
            {FILTERS.filter((f) => f.value !== "menunggu" || pendingCount > 0).map((f) => (
              <button
                key={f.value}
                type="button"
                aria-pressed={filter === f.value}
                onClick={() =>
                  setParams(
                    (p) => {
                      const n = new URLSearchParams(p);
                      if (f.value === "semua") n.delete("status");
                      else n.set("status", f.value);
                      return n;
                    },
                    { replace: true },
                  )
                }
                className={cx(
                  "h-9 rounded-full border px-4 text-sm font-semibold transition",
                  filter === f.value
                    ? "border-primary bg-primary text-primary-ink dark:border-accent dark:bg-accent dark:text-[#0F3D2E]"
                    : "border-border bg-surface text-muted hover:text-ink",
                )}
              >
                {f.label}
                {f.value === "menunggu" && ` (${pendingCount})`}
              </button>
            ))}
          </div>
        </div>

        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-busy={!data} data-testid="hafalan-list">
          {!data && Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}
          {data &&
            cards.map((e) =>
              e.node === "item" ? (
                <HafalanCard
                  key={e.key}
                  item={data.items[e.idx]!}
                  deleteLabel={isAdmin ? "Hapus dari Master" : "Hapus dari daftarku"}
                  onDelete={() => setDeleting(data.items[e.idx]!)}
                />
              ) : (
                <RequestCardView
                  key={e.key}
                  req={data.requests[e.idx]!}
                  action={<RequestAction req={data.requests[e.idx]!} onCancel={setCancelling} onDone={reload} />}
                />
              ),
            )}
        </ul>
        {data && cards.length === 0 && (
          <div className="mt-4 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-pending-border bg-surface p-8 text-center text-muted">
            <BookOpenCheck size={28} aria-hidden="true" />
            <p>
              {data.items.length === 0 && data.requests.length === 0
                ? "Belum ada hafalan di daftarmu."
                : matches
                  ? `Tidak ada hafalan untuk "${query.trim()}"${filter === "semua" ? "" : " dengan status ini"}.`
                  : "Tidak ada hafalan dengan status ini."}
            </p>
            {matches && (
              <Button size="sm" variant="secondary" onClick={() => setQuery("")}>
                Hapus pencarian
              </Button>
            )}
          </div>
        )}
      </Page>

      {/* FAB di ponsel */}
      <button
        type="button"
        onClick={add}
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+1.25rem+var(--player-space))] right-5 z-30 flex h-14 items-center gap-2 rounded-full bg-primary pl-5 pr-6 font-bold text-primary-ink shadow-lg shadow-primary/30 sm:hidden dark:bg-accent dark:text-[#0F3D2E]"
      >
        <Plus size={20} aria-hidden="true" />
        Tambah hafalan
      </button>

      <AddSheet open={addOpen} onClose={() => setAddOpen(false)} />
      <CancelRequestDialog req={cancelling} onClose={() => setCancelling(null)} onDone={reload} />
      {isAdmin ? (
        <AdminDeleteDialog item={deleting} onClose={() => setDeleting(null)} onDeleted={reload} />
      ) : (
        <UserDeleteDialog
          item={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={(it) => {
            if (data) setData(removeItem(data, it));
            void reload();
          }}
        />
      )}
    </div>
  );
}

function removeItem(d: HafalanListResponse, it: HafalanItem): HafalanListResponse {
  const items = d.items.filter((x) => x !== it);
  const summary = { ...d.summary, ayat: d.summary.ayat - it.ayatCount, memorized: d.summary.memorized - it.memorized, [it.status]: d.summary[it.status] - 1 };
  return { ...d, items, summary };
}

/** Bottom sheet "+ Tambah hafalan" (§4.3). */
function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const go = (to: string) => {
    onClose();
    navigate(to);
  };
  const Option = ({ to, icon, title, text }: { to: string; icon: React.ReactNode; title: string; text: string }) => (
    <button
      type="button"
      onClick={() => go(to)}
      className="flex w-full items-center gap-3.5 rounded-2xl border border-border bg-surface p-4 text-left hover:bg-bg"
    >
      <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-primary text-accent-soft">{icon}</span>
      <span className="flex-1">
        <span className="block font-bold">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
      <ChevronRight size={18} className="text-muted" aria-hidden="true" />
    </button>
  );
  return (
    <Dialog open={open} onClose={onClose} title="Tambah hafalan">
      <div className="flex flex-col gap-2.5">
        <Option to="/master" icon={<Library size={20} aria-hidden="true" />} title="Dari Master Hafalan" text="Langsung masuk, tanpa persetujuan." />
        <Option to="/ajukan" icon={<Send size={19} aria-hidden="true" />} title="Ajukan hafalan baru" text="Perlu persetujuan admin." />
      </div>
    </Dialog>
  );
}

/** Aksi di card permintaan: Batalkan (menunggu) atau Tutup (ditolak). */
function RequestAction({ req, onCancel, onDone }: { req: RequestCard; onCancel: (r: RequestCard) => void; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  if (req.status === "pending")
    return (
      <button type="button" onClick={() => onCancel(req)} className="w-fit text-sm font-bold text-muted underline-offset-4 hover:text-ink hover:underline">
        Batalkan permintaan
      </button>
    );
  return (
    <Button
      size="sm"
      variant="secondary"
      className="w-fit"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await api(`/requests/${req.id}/dismiss`, { method: "POST" });
          await onDone();
        } catch (err) {
          toast(err instanceof ApiError ? err.message : "Gagal menutup.", "error");
          setBusy(false);
        }
      }}
    >
      Tutup
    </Button>
  );
}

function CancelRequestDialog({ req, onClose, onDone }: { req: RequestCard | null; onClose: () => void; onDone: () => Promise<void> }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <Dialog
      open={!!req}
      onClose={onClose}
      title={req ? `Batalkan permintaan ${formatHafalan(req)}?` : ""}
      initialFocusRef={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} variant="secondary" onClick={onClose}>
            Tidak
          </Button>
          <Button
            variant="danger"
            loading={busy}
            onClick={async () => {
              if (!req) return;
              setBusy(true);
              try {
                await api(`/requests/${req.id}`, { method: "DELETE" });
                toast("Permintaan dibatalkan.");
                await onDone();
              } catch (err) {
                toast(err instanceof ApiError ? err.message : "Gagal membatalkan.", "error");
              } finally {
                setBusy(false);
                onClose();
              }
            }}
          >
            Batalkan permintaan
          </Button>
        </>
      }
    >
      <p className="text-[15px] text-muted">Permintaan akan ditarik dari antrean admin.</p>
    </Dialog>
  );
}

function UserDeleteDialog({ item, onClose, onDeleted }: { item: HafalanItem | null; onClose: () => void; onDeleted: (it: HafalanItem) => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function remove() {
    if (!item) return;
    setBusy(true);
    try {
      await api(`/hafalan/${item.surah}/${rangeSlug(item)}`, { method: "DELETE" });
      onDeleted(item);
      toast(`${formatHafalan(item)} dihapus dari daftarmu.`);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Gagal menghapus.", "error");
    } finally {
      setBusy(false);
      onClose();
    }
  }
  return (
    <Dialog
      open={!!item}
      onClose={onClose}
      title={item ? `Hapus ${formatHafalan(item)} dari daftar hafalanmu?` : ""}
      initialFocusRef={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button variant="danger" loading={busy} onClick={remove}>
            Hapus
          </Button>
        </>
      }
    >
      <p className="text-[15px] text-muted">Progres ayat tetap tersimpan.</p>
    </Dialog>
  );
}

export function AdminDeleteDialog({
  item,
  onClose,
  onDeleted,
}: {
  item: { masterId: string | null; surah: number; ayatStart: number; ayatEnd: number } | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [users, setUsers] = useState<number | null>(null);
  const toast = useToast();
  const id = item?.masterId ?? null;

  useEffect(() => {
    setUsers(null);
    if (!id) return;
    let alive = true;
    api<{ users: number }>(`/admin/master/${id}/impact`)
      .then((r) => alive && setUsers(r.users))
      .catch(() => alive && setUsers(-1));
    return () => {
      alive = false;
    };
  }, [id]);

  async function remove() {
    if (!id || !item) return;
    setBusy(true);
    try {
      await api(`/admin/master/${id}`, { method: "DELETE" });
      toast(`${formatHafalan(item)} dihapus dari Master.`);
      onDeleted();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : "Gagal menghapus.", "error");
    } finally {
      setBusy(false);
      onClose();
    }
  }
  return (
    <Dialog
      open={!!item}
      onClose={onClose}
      title={item ? `Hapus "${formatHafalan(item)}" dari Master Hafalan?` : ""}
      initialFocusRef={cancelRef}
      footer={
        <>
          <Button ref={cancelRef} variant="secondary" onClick={onClose}>
            Batal
          </Button>
          <Button variant="danger" loading={busy} disabled={users === null} onClick={remove}>
            Hapus
          </Button>
        </>
      }
    >
      <p className="text-[15px] text-muted" data-testid="impact">
        {users === null ? (
          "Menghitung pengguna terdampak…"
        ) : (
          <>
            Hafalan ini akan hilang dari <strong className="text-ink">{users < 0 ? "beberapa" : users} pengguna</strong> yang mengikuti Master. Tindakan ini
            tidak bisa dibatalkan.
          </>
        )}
      </p>
    </Dialog>
  );
}
