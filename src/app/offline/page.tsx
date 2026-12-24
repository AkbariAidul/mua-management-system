import Link from "next/link";
import { CloudOff, RefreshCw } from "lucide-react";

export const metadata = { title: "Sedang Offline" };

export default function OfflinePage() {
  return (
    <main className="grid min-h-screen place-items-center bg-ice px-5 py-12">
      <div className="w-full max-w-md rounded-[2rem] border border-line/80 bg-white p-7 text-center shadow-[var(--shadow-card)] sm:p-9">
        <span className="mx-auto grid h-16 w-16 place-items-center rounded-3xl bg-sky-soft text-sky-deep">
          <CloudOff className="h-7 w-7" />
        </span>
        <h1 className="mt-5 font-display text-2xl font-semibold text-ink">Kamu sedang offline</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Halaman yang kamu buka belum tersimpan di perangkat ini. Sambungkan internet lagi, lalu muat ulang untuk
          melanjutkan.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-2xl bg-sky px-5 py-3 text-sm font-bold text-ink transition hover:bg-sky-deep hover:text-white"
        >
          <RefreshCw className="h-4 w-4" />
          Coba muat ulang
        </Link>
        <p className="mt-4 text-[0.7rem] text-muted">
          Halaman beranda, layanan, dan galeri yang pernah dibuka tetap bisa diakses offline.
        </p>
      </div>
    </main>
  );
}
