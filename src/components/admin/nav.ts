import {
  BookOpenText,
  CalendarDays,
  ClipboardList,
  FileBarChart2,
  Images,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  ListTree,
  Lock,
  NotebookTabs,
  PieChart,
  ReceiptText,
  Scale,
  Settings,
  Sparkles,
  TrendingUp,
  WalletCards,
  Waves,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const PRIMARY_NAV: NavItem[] = [
  { href: "/admin", label: "Dasbor", icon: LayoutDashboard },
  { href: "/admin/booking", label: "Booking", icon: ClipboardList },
  { href: "/admin/kalender", label: "Kalender", icon: CalendarDays },
  { href: "/admin/pembayaran", label: "Pembayaran", icon: WalletCards },
];

export const CONTENT_NAV: NavItem[] = [
  { href: "/admin/layanan", label: "Layanan", icon: Sparkles },
  { href: "/admin/galeri", label: "Galeri", icon: Images },
];

export const ACCOUNTING_NAV: NavItem[] = [
  { href: "/admin/akuntansi", label: "Ringkasan", icon: LayoutGrid },
  { href: "/admin/akuntansi/bagan-akun", label: "Bagan Akun", icon: ListTree },
  { href: "/admin/akuntansi/jurnal", label: "Jurnal Umum", icon: BookOpenText },
  { href: "/admin/akuntansi/buku-besar", label: "Buku Besar", icon: NotebookTabs },
  { href: "/admin/akuntansi/neraca-saldo", label: "Neraca Saldo", icon: Scale },
  { href: "/admin/akuntansi/laba-rugi", label: "Laba Rugi", icon: TrendingUp },
  { href: "/admin/akuntansi/perubahan-modal", label: "Perubahan Modal", icon: PieChart },
  { href: "/admin/akuntansi/neraca", label: "Neraca", icon: FileBarChart2 },
  { href: "/admin/akuntansi/arus-kas", label: "Arus Kas", icon: Waves },
  { href: "/admin/akuntansi/tutup-buku", label: "Tutup Buku", icon: Lock },
];

export const FINANCE_EXTRA_NAV: NavItem[] = [
  { href: "/admin/beban", label: "Beban Operasional", icon: ReceiptText },
];

export const SETTINGS_NAV: NavItem = { href: "/admin/pengaturan", label: "Pengaturan", icon: Settings };

export const MOBILE_TABS: NavItem[] = [
  { href: "/admin", label: "Beranda", icon: LayoutDashboard },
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
