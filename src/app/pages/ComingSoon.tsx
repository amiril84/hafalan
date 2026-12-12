import { BookOpen, CircleCheck, Headphones, LoaderCircle, Repeat, Smartphone, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { HeaderOrnament, LogoMark } from "../components/Logo";

interface Health {
  ok: boolean;
  master?: { items: number; ayat: number };
}

type Status = { state: "loading" } | { state: "ok"; health: Health } | { state: "error" };

const FEATURES = [
  { icon: Headphones, title: "Murattal as-Sudais", text: "Putar per ayat atau semua, dengan pengulangan 1×/2×/3×." },
  { icon: BookOpen, title: "Terjemahan & tafsir", text: "Al-Mukhtashar, As-Sa'di, dan Kemenag per ayat." },
  { icon: Repeat, title: "Catat progres", text: "Tandai ayat yang sudah hafal dan pantau kemajuanmu." },
  { icon: Smartphone, title: "Di layar utama ponsel", text: "Pasang seperti aplikasi di iPhone dan Android." },
];

/** Halaman sementara Tahap 1 (Fondasi): bertema Tema A dan mengecek /api/health. */
export function ComingSoon() {
  const [status, setStatus] = useState<Status>({ state: "loading" });

  useEffect(() => {
    let alive = true;
    api<Health>("/health")
      .then((health) => alive && setStatus(health.ok ? { state: "ok", health } : { state: "error" }))
      .catch(() => alive && setStatus({ state: "error" }));
    return () => {
      alive = false;
    };
  }, []);

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="relative overflow-hidden bg-primary text-primary-ink">
        <HeaderOrnament className="pointer-events-none absolute -right-6 -top-5 size-32 text-accent opacity-25 sm:size-44" />
        <div className="relative mx-auto flex w-full max-w-5xl flex-col gap-8 px-5 pb-10 pt-[max(2.5rem,env(safe-area-inset-top))] sm:px-8 sm:pb-14">
          <div className="flex items-center gap-2.5">
            <LogoMark className="text-accent" />
            <span className="text-xl font-extrabold tracking-tight">Hafalan Ku</span>
          </div>
          <div className="flex max-w-xl flex-col gap-3">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-bold text-[#0F3D2E]">
              Sedang dibangun
            </span>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Menghafal ayat-ayat pilihan <span className="whitespace-nowrap">Al-Qur'an</span></h1>
            <p className="text-base text-header-muted">
              Web app privat untuk menyusun daftar hafalan, mendengarkan murattal, dan membaca terjemahan serta
              tafsir per ayat. Akses khusus undangan.
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-6 sm:px-8 sm:py-10">
        <section aria-labelledby="ayat-motivasi" className="rounded-3xl border border-border bg-surface p-5 sm:p-8">
          <h2 id="ayat-motivasi" className="text-sm font-bold text-muted">
            QS. Al-Qamar [54]: 17
          </h2>
          <p lang="ar" dir="rtl" className="arabic mt-3 text-[28px] sm:text-[34px]">
            وَلَقَدْ يَسَّرْنَا الْقُرْاٰنَ لِلذِّكْرِ فَهَلْ مِنْ مُّدَّكِرٍ
          </p>
          <p className="mt-3 text-[15px] leading-relaxed text-ink">
            “Sungguh, Kami benar-benar telah memudahkan Al-Qur’an sebagai pelajaran. Maka, adakah orang yang mau
            mengambil pelajaran?”
          </p>
        </section>

        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-3 rounded-2xl border border-border bg-surface p-4">
              <span className="flex size-11 flex-none items-center justify-center rounded-xl bg-primary text-accent-soft">
                <Icon size={20} aria-hidden="true" />
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="text-[15px] font-bold">{title}</h3>
                <p className="text-sm text-muted">{text}</p>
              </div>
            </li>
          ))}
        </ul>

        <section
          aria-live="polite"
          data-testid="health"
          data-state={status.state}
          className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-4 text-sm"
        >
          {status.state === "loading" && (
            <>
              <LoaderCircle size={20} className="animate-spin text-muted" aria-hidden="true" />
              <span className="text-muted">Memeriksa server…</span>
            </>
          )}
          {status.state === "ok" && (
            <>
              <CircleCheck size={20} className="text-done" aria-hidden="true" />
              <span>
                Server terhubung · Master Hafalan:{" "}
                <strong>
                  {status.health.master?.items ?? 0} hafalan · {status.health.master?.ayat ?? 0} ayat
                </strong>
              </span>
            </>
          )}
          {status.state === "error" && (
            <>
              <TriangleAlert size={20} className="text-rejected" aria-hidden="true" />
              <span className="text-rejected">Server belum dapat dihubungi.</span>
            </>
          )}
        </section>
      </main>

      <footer className="border-t border-border px-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 text-center text-xs text-muted">
        <p>Akses khusus undangan.</p>
        <p className="mt-1">
          Data Al-Qur'an, terjemahan, dan audio: equran.id · Tafsir Al-Mukhtashar & As-Sa'di: QuranEnc via
          spa5k/tafsir_api
        </p>
      </footer>
    </div>
  );
}
