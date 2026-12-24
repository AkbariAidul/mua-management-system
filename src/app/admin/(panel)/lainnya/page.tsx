"use client";

import Link from "next/link";
import {
  ArrowUpRight,
  BookOpenText,
  ChevronRight,
  ExternalLink,
  Images,
  Landmark,
  LogOut,
  ReceiptText,
  Settings,
  Sparkles,
  WalletCards,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { Card, PageHeader } from "@/components/ui";
import { backend } from "@/lib/data";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";

export default function AdminMorePage() {
  const { snapshot } = useAdmin();
  const router = useRouter();

  if (!snapshot) return null;

  const logout = async () => {
    await backend.logout();
    router.replace("/admin/login");
  };

  const pending = snapshot.payments.filter((p) => p.status === "pending").length;

  return (
    <div className="space-y-5 pb-4">
      <PageHeader
        title="Lainnya"
        description="Semua menu admin dalam satu tempat."
      />

      <Card className="flex items-center gap-3.5 bg-ink p-4 text-white sm:p-5">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-white/10 font-display text-lg font-semibold text-sky">
          {(snapshot.settings.brandName || "A").slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold">{snapshot.settings.brandName || "Aliyya MakeUp"}</p>
          <p className="truncate text-xs text-sky-100/80">Panel admin · mode {backend.isDemo ? "demo lokal" : "Supabase cloud"}</p>
        </div>
        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-white/20"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          Lihat situs
        </Link>
      </Card>

      <Section title="Operasional">
        <Row href="/admin/booking" icon={BookOpenText} label="Booking" hint={`${snapshot.bookings.length} total`} />
        <Row
          href="/admin/pembayaran"
          icon={WalletCards}
          label="Pembayaran"
          hint={pending > 0 ? `${pending} menunggu verifikasi` : "Tidak ada antrean"}
          badge={pending > 0 ? pending : undefined}
        />
        <Row href="/admin/kalender" icon={Sparkles} label="Kalender" hint="Jadwal dan blokir waktu" />
      </Section>

      <Section title="Konten">
        <Row href="/admin/layanan" icon={Sparkles} label="Layanan" hint={`${snapshot.services.length} layanan`} />
        <Row href="/admin/galeri" icon={Images} label="Galeri" hint={`${snapshot.galleryItems.length} foto`} />
      </Section>

      <Section title="Keuangan">
        <Row href="/admin/beban" icon={ReceiptText} label="Beban Operasional" hint={`${snapshot.expenses.length} catatan`} />
        <Row href="/admin/akuntansi" icon={Landmark} label="Akuntansi" hint="Bagan akun, jurnal, dan laporan" />
      </Section>

      <Section title="Sistem">
        <Row href="/admin/pengaturan" icon={Settings} label="Pengaturan" hint="Profil, jam buka, pembayaran, Google Calendar" />
      </Section>

      <Card className="overflow-hidden">
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-rose-50"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose-50 text-rose-600">
            <LogOut className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1 text-sm font-bold text-rose-600">Keluar</span>
          <ArrowUpRight className="h-4 w-4 text-rose-400" />
        </button>
      </Card>

      <p className="px-1 text-center text-[0.7rem] leading-relaxed text-muted">
        Zona waktu semua jadwal dan laporan mengikuti WITA (Asia/Makassar, UTC+8).
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 px-1 text-[0.68rem] font-bold tracking-wider text-muted uppercase">{title}</p>
      <Card className="overflow-hidden">
        <div className="divide-y divide-line/60">{children}</div>
      </Card>
    </div>
  );
}

function Row({
  href,
  icon: Icon,
  label,
  hint,
  badge,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  hint?: string;
  badge?: number;
}) {
  return (
    <Link href={href} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-ice">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-sky-soft text-sky-deep">
        <Icon className="h-4.5 w-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-ink">{label}</span>
        {hint ? <span className="mt-0.5 block truncate text-xs text-muted">{hint}</span> : null}
      </span>
      {badge ? (
        <span className="rounded-full bg-sun px-2 py-0.5 text-[0.68rem] font-bold text-ink">{badge}</span>
      ) : null}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
    </Link>
  );
}
