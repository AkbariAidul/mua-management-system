import {
  BookOpenText,
  CalendarDays,
  ClipboardList,
  FileBarChart2,
  HandCoins,
  Images,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  ListTree,
  Lock,
  MessageCircle,
  NotebookTabs,
  PieChart,
  ReceiptText,
  Scale,
  Settings,
  Scissors,
  Star,
  TrendingUp,
  UsersRound,
  WalletCards,
  Waves,
  type LucideIcon,
} from "lucide-react";
import { holdsSlot } from "@/lib/booking";
import { buildCustomerSummaries, listReceivables } from "@/lib/operations";
import type { AdminData } from "@/lib/types";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const INVOICE_ORIGINS = {
  "tindak-lanjut": { href: "/admin/tindak-lanjut", label: "Tindak lanjut" },
  piutang: { href: "/admin/piutang", label: "Piutang" },
} as const;

export type InvoiceOrigin = keyof typeof INVOICE_ORIGINS;

export function parseInvoiceOrigin(value: string | null | undefined): InvoiceOrigin | null {
  return value === "tindak-lanjut" || value === "piutang" ? value : null;
}

export const PRIMARY_NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/booking", label: "Booking", icon: ClipboardList },
  { href: "/admin/kalender", label: "Kalender", icon: CalendarDays },
  { href: "/admin/pembayaran", label: "Pembayaran", icon: WalletCards },
];

export const CUSTOMER_NAV: NavItem[] = [
  { href: "/admin/tindak-lanjut", label: "Tindak lanjut", icon: MessageCircle },
  { href: "/admin/piutang", label: "Piutang", icon: HandCoins },
  { href: "/admin/pelanggan", label: "Pelanggan", icon: UsersRound },
];

export const CONTENT_NAV: NavItem[] = [
  { href: "/admin/layanan", label: "Layanan", icon: Scissors },
  { href: "/admin/galeri", label: "Galeri", icon: Images },
  { href: "/admin/ulasan", label: "Ulasan", icon: Star },
];

export const ACCOUNTING_NAV: NavItem[] = [
  { href: "/admin/akuntansi", label: "Ringkasan", icon: LayoutGrid },
  { href: "/admin/akuntansi/bagan-akun", label: "Bagan akun", icon: ListTree },
  { href: "/admin/akuntansi/jurnal", label: "Jurnal umum", icon: BookOpenText },
  { href: "/admin/akuntansi/buku-besar", label: "Buku besar", icon: NotebookTabs },
  { href: "/admin/akuntansi/neraca-saldo", label: "Neraca saldo", icon: Scale },
  { href: "/admin/akuntansi/laba-rugi", label: "Laba rugi", icon: TrendingUp },
  { href: "/admin/akuntansi/perubahan-modal", label: "Perubahan modal", icon: PieChart },
  { href: "/admin/akuntansi/neraca", label: "Neraca", icon: FileBarChart2 },
  { href: "/admin/akuntansi/arus-kas", label: "Arus kas", icon: Waves },
  { href: "/admin/akuntansi/tutup-buku", label: "Tutup buku", icon: Lock },
];

export const FINANCE_EXTRA_NAV: NavItem[] = [
  { href: "/admin/beban", label: "Beban operasional", icon: ReceiptText },
];

export const SETTINGS_NAV: NavItem = { href: "/admin/pengaturan", label: "Pengaturan", icon: Settings };

export const MOBILE_TABS: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/booking", label: "Booking", icon: ClipboardList },
  { href: "/admin/kalender", label: "Kalender", icon: CalendarDays },
  { href: "/admin/akuntansi", label: "Akuntansi", icon: Landmark },
  { href: "/admin/lainnya", label: "Lainnya", icon: LayoutGrid },
];

export function isNavActive(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  if (href === "/admin/akuntansi") return pathname === "/admin/akuntansi";
  return pathname === href || pathname.startsWith(`${href}/`);
}

type SidebarData = Pick<
  AdminData,
  | "bookings"
  | "payments"
  | "timeBlocks"
  | "services"
  | "galleryItems"
  | "reviews"
  | "accounts"
  | "journals"
  | "journalLines"
  | "closedPeriods"
  | "expenses"
> & { customerNotes?: AdminData["customerNotes"] };

/** Total badge per sidebar menu; laporan/ringkasan tidak punya koleksi sendiri. */
export function sidebarCounts(data: SidebarData, nowIso: string = new Date().toISOString()): Record<string, number> {
  const followUpCount = data.bookings.filter(
    (b) => b.status === "pending_payment" || b.status === "awaiting_verification",
  ).length;
  return {
    "/admin/booking": data.bookings.length,
    "/admin/kalender": data.bookings.filter((b) => holdsSlot(b, nowIso)).length + data.timeBlocks.length,
    "/admin/pembayaran": data.payments.length,
    "/admin/tindak-lanjut": followUpCount,
    "/admin/piutang": listReceivables(data.bookings).length,
    "/admin/pelanggan": buildCustomerSummaries(data).length,
    "/admin/layanan": data.services.length,
    "/admin/galeri": data.galleryItems.length,
    "/admin/ulasan": data.reviews.length,
    "/admin/akuntansi/bagan-akun": data.accounts.length,
    "/admin/akuntansi/jurnal": data.journals.length,
    "/admin/akuntansi/buku-besar": data.journalLines.length,
    "/admin/akuntansi/tutup-buku": data.closedPeriods.length,
    "/admin/beban": data.expenses.length,
  };
}
