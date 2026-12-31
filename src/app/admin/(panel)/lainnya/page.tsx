"use client";

import Link from "next/link";
import {
  BookOpenText,
  CalendarDays,
  ChevronRight,
  ExternalLink,
  HandCoins,
  Images,
  Landmark,
  LogOut,
  MessageCircle,
  ReceiptText,
  Scissors,
  Settings,
  Star,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { Card, PageHeader } from "@/components/ui";
import { backend } from "@/lib/data";
import { useRouter } from "next/navigation";
import type { LucideIcon } from "lucide-react";

export default function AdminMorePage() {
  const { snapshot, session } = useAdmin();
  const router = useRouter();
  const isOwner = session.role !== "staff";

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
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-white/10 font-display text-lg text-white">
          {(snapshot.settings.brandName || "A").slice(0, 1).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{snapshot.settings.brandName || "RiasFlow"}</p>
          <p className="truncate text-xs text-white/65">Panel admin · mode {backend.isDemo ? "demo lokal" : "Supabase cloud"}</p>
        </div>
        <Link
          href="/"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20"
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
        <Row href="/admin/kalender" icon={CalendarDays} label="Kalender" hint="Jadwal dan blokir waktu" />
        <Row
          href="/admin/tindak-lanjut"
          icon={MessageCircle}
          label="Tindak lanjut"
          hint="Template WhatsApp siap kirim"
        />
        <Row href="/admin/piutang" icon={HandCoins} label="Piutang" hint="Sisa tagihan klien" />
        <Row href="/admin/pelanggan" icon={UsersRound} label="Pelanggan" hint="Riwayat dan catatan pelanggan" />
      </Section>

      <Section title="Konten">
        <Row href="/admin/layanan" icon={Scissors} label="Layanan" hint={`${snapshot.services.length} layanan`} />
        <Row href="/admin/galeri" icon={Images} label="Galeri" hint={`${snapshot.galleryItems.length} foto`} />
        <Row
          href="/admin/ulasan"
          icon={Star}
          label="Ulasan"
          hint={
            snapshot.reviews.filter((r) => !r.isPublished).length > 0
              ? `${snapshot.reviews.filter((r) => !r.isPublished).length} disembunyikan`
              : "Kelola ulasan pelanggan"
          }
          badge={snapshot.reviews.filter((r) => !r.isPublished).length || undefined}
        />
      </Section>

      {isOwner ? (
        <>
          <Section title="Keuangan">
            <Row href="/admin/beban" icon={ReceiptText} label="Beban operasional" hint={`${snapshot.expenses.length} catatan`} />
            <Row href="/admin/akuntansi" icon={Landmark} label="Akuntansi" hint="Bagan akun, jurnal, dan laporan" />
          </Section>

          <Section title="Sistem">
            <Row href="/admin/pengaturan" icon={Settings} label="Pengaturan" hint="Profil, jam buka, pembayaran, Google Calendar" />
          </Section>
        </>
      ) : null}

      <Card className="overflow-hidden">
        <button
          type="button"
          onClick={logout}
          className="flex w-full items-center gap-3 px-4 py-4 text-left transition hover:bg-danger-soft"
        >
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-danger-soft text-danger">
            <LogOut className="h-4.5 w-4.5" />
          </span>
          <span className="min-w-0 flex-1 text-sm font-medium text-danger">Keluar</span>
          <ChevronRight className="h-4 w-4 text-danger" />
        </button>
      </Card>

      <p className="px-1 text-center text-xs leading-relaxed text-muted">
        Zona waktu semua jadwal dan laporan mengikuti WITA (Asia/Makassar, UTC+8).
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 px-1 text-xs font-medium text-muted">{title}</p>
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
    <Link href={href} className="flex items-center gap-3 px-4 py-3.5 transition hover:bg-paper">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-paper text-brand">
        <Icon className="h-4.5 w-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-ink">{label}</span>
        {hint ? <span className="mt-0.5 block truncate text-xs text-muted">{hint}</span> : null}
      </span>
      {badge ? (
        <span className="rounded-full bg-ochre-soft px-2 py-0.5 text-xs font-medium text-ink">{badge}</span>
      ) : null}
      <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
    </Link>
  );
}
