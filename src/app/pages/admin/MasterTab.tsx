import { Plus, Trash2, Users } from "lucide-react";
import { Link } from "react-router";
import { useState } from "react";
import { getSurah } from "../../../shared/surahs";
import type { AdminMasterItem } from "../../../shared/types";
import { CardSkeleton, rangeLine, SurahBadge } from "../../components/Hafalan";
import { Alert, Button } from "../../components/ui";
import { useApi } from "../../lib/useApi";
import { AdminDeleteDialog } from "../Home";

/** Tab Master Hafalan (§5.2). */
export function AdminMasterTab() {
  const { data, error, reload } = useApi<{ items: AdminMasterItem[] }>("/admin/master");
  const [deleting, setDeleting] = useState<AdminMasterItem | null>(null);
  const total = data?.items.reduce((n, x) => n + x.ayatCount, 0) ?? 0;
  return (
    <section aria-labelledby="master-title" className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="master-title" className="text-lg font-extrabold">
            Master Hafalan
          </h2>
          <p className="text-sm text-muted">{data ? `${data.items.length} hafalan · ${total} ayat` : "Memuat…"}</p>
        </div>
        <Link
          to="/ajukan?dari=admin"
          className="inline-flex h-11 flex-none items-center gap-2 rounded-full bg-primary px-4 text-[15px] font-bold text-primary-ink hover:brightness-110 dark:bg-accent dark:text-[#0F3D2E]"
        >
          <Plus size={18} aria-hidden="true" />
          Tambah ke Master
        </Link>
      </div>
      {error && <Alert>{error}</Alert>}
      <ul className="grid grid-cols-1 gap-2.5 lg:grid-cols-2" data-testid="admin-master-list">
        {!data && !error && Array.from({ length: 6 }, (_, i) => <CardSkeleton key={i} />)}
        {data?.items.map((it) => (
          <li key={it.id} className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3" data-testid="admin-master-item">
            <SurahBadge surah={it.surah} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{getSurah(it.surah)?.name}</p>
              <p className="text-[13px] text-muted">{rangeLine(it)}</p>
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-muted" data-testid="user-count">
                <Users size={13} aria-hidden="true" />
                {it.users} pengguna
              </p>
            </div>
            <Button size="sm" variant="ghost" className="text-rejected" icon={<Trash2 size={16} aria-hidden="true" />} onClick={() => setDeleting(it)} aria-label={`Hapus ${getSurah(it.surah)?.name} ${it.ayatStart}–${it.ayatEnd} dari Master`}>
              Hapus
            </Button>
          </li>
        ))}
      </ul>
      <AdminDeleteDialog item={deleting && { ...deleting, masterId: deleting.id }} onClose={() => setDeleting(null)} onDeleted={reload} />
    </section>
  );
}
