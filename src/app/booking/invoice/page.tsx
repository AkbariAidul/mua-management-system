"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import { InvoiceDocument } from "@/components/InvoiceDocument";
import { Button, Card, LoadingBlock } from "@/components/ui";
import { backend } from "@/lib/data";
import type { BookingWithPayments } from "@/lib/types";

export default function BookingInvoicePage() {
  return (
    <Suspense fallback={<LoadingBlock label="Memuat invoice…" />}>
      <BookingInvoiceView />
    </Suspense>
  );
}

function BookingInvoiceView() {
  const searchParams = useSearchParams();
  const token = (searchParams.get("token") ?? "").trim();
  const [payload, setPayload] = useState<BookingWithPayments | null>(null);
  const [loading, setLoading] = useState(Boolean(token));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setPayload(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    backend
      .getBookingByToken(token)
      .then((result) => {
        if (cancelled) return;
        setPayload(result);
        if (!result) setError("Invoice tidak ditemukan.");
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Gagal memuat invoice.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (!token) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <Card className="p-6 text-center sm:p-8">
          <p className="font-display text-xl text-ink">Link invoice belum lengkap</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            Buka invoice dari halaman status booking agar token booking terbawa.
          </p>
          <Link href="/booking/status" className="mt-4 inline-block">
            <Button variant="primary">Buka status booking</Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (loading) return <LoadingBlock label="Memuat invoice…" />;

  if (error || !payload) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 sm:px-6">
        <Card className="p-6 text-center sm:p-8">
          <p className="font-display text-xl text-ink">Invoice tidak ditemukan</p>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {error ?? "Link invoice tidak cocok dengan booking mana pun. Pastikan link yang ditempel lengkap."}
          </p>
          <Link href="/booking/status" className="mt-4 inline-block">
            <Button variant="primary">Cek status booking</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 print:max-w-none print:p-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link href={`/booking/status/?token=${encodeURIComponent(token)}`}>
          <Button size="sm" variant="outline">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke status booking
          </Button>
        </Link>
        <Button size="sm" variant="primary" onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Cetak atau simpan PDF
        </Button>
      </div>
      <InvoiceDocument
        booking={payload.booking}
        payments={payload.payments}
        settings={payload.settings}
      />
      <p className="mt-4 text-center text-xs text-muted print:hidden">
        Simpan halaman ini sebagai PDF atau cetak untuk bukti pembayaran.
      </p>
    </div>
  );
}
