"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { INVOICE_ORIGINS, parseInvoiceOrigin } from "@/components/admin/nav";
import { InvoiceDocument } from "@/components/InvoiceDocument";
import { Button, EmptyState, LoadingBlock, PageHeader } from "@/components/ui";

export default function AdminInvoicePage() {
  return (
    <Suspense fallback={<LoadingBlock label="Memuat invoice…" />}>
      <AdminInvoiceView />
    </Suspense>
  );
}

function AdminInvoiceView() {
  const searchParams = useSearchParams();
  const key = (searchParams.get("booking") ?? "").trim();
  const origin = parseInvoiceOrigin(searchParams.get("from"));
  const { snapshot } = useAdmin();

  if (!snapshot) return <LoadingBlock label="Memuat data admin…" />;

  const booking =
    snapshot.bookings.find(
      (b) => b.id === key || b.code.toLowerCase() === key.toLowerCase(),
    ) ?? null;
  const payments = booking
    ? snapshot.payments.filter((payment) => payment.bookingId === booking.id)
    : [];
  const backHref = origin
    ? INVOICE_ORIGINS[origin].href
    : booking
      ? `/admin/booking?q=${encodeURIComponent(booking.code)}`
      : "/admin/booking";

  return (
    <div className="space-y-4 print:space-y-0">
      <div className="print:hidden">
        <PageHeader
          title="Invoice booking"
          description="Pratinjau invoice atau kwitansi siap cetak. Gunakan tombol cetak untuk menyimpan PDF."
          actions={
            <>
              <Link href={backHref}>
                <Button size="sm" variant="outline">
                  <ArrowLeft className="h-4 w-4" />
                  Kembali
                </Button>
              </Link>
              {booking ? (
                <Button size="sm" variant="primary" onClick={() => window.print()}>
                  <Printer className="h-4 w-4" />
                  Cetak invoice
                </Button>
              ) : null}
            </>
          }
        />
      </div>

      {!booking ? (
        <EmptyState
          title="Invoice tidak ditemukan"
          description="Pilih booking dari halaman Booking lalu buka tombol Invoice."
          action={
            <Link href="/admin/booking">
              <Button size="sm" variant="primary">
                Buka halaman booking
              </Button>
            </Link>
          }
        />
      ) : (
        <InvoiceDocument booking={booking} payments={payments} settings={snapshot.settings} />
      )}
    </div>
  );
}
