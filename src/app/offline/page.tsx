import Link from "next/link";
import { CloudOff, RefreshCw } from "lucide-react";

export const metadata = { title: "Sedang offline" };

export default function OfflinePage() {
  return (
    <main className="grid min-h-screen place-items-center bg-paper px-5 py-12">
      <div className="w-full max-w-md rounded-2xl border border-line bg-white shadow-card p-7 text-center sm:p-9">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-lg bg-brand-soft text-brand-deep">
          <CloudOff className="h-5 w-5" />
        </span>
        <h1 className="mt-5 font-display text-2xl text-ink">Kamu sedang offline</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Halaman yang kamu buka belum tersimpan di perangkat ini. Sambungkan internet lagi, lalu muat ulang untuk
          melanjutkan.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center justify-center gap-2 rounded-md bg-ink px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-ink-2"
        >
          <RefreshCw className="h-4 w-4" />
          Coba muat ulang
        </Link>
        <p className="mt-4 text-xs text-muted">
          Halaman beranda, layanan, dan galeri yang pernah dibuka tetap bisa diakses offline.
        </p>
      </div>
    </main>
  );
}
