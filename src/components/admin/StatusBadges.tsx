import { Badge } from "@/components/ui";
import { BOOKING_STATUS_LABEL, PAYMENT_STATUS_LABEL } from "@/lib/booking";
import type { BookingStatus, PaymentRecordStatus, PaymentStatus } from "@/lib/types";

type Tone = "sky" | "sun" | "mint" | "rose" | "ink" | "neutral" | "violet";

const BOOKING_TONE: Record<BookingStatus, Tone> = {
  pending_payment: "sun",
  awaiting_verification: "sky",
  confirmed: "mint",
  completed: "ink",
  cancelled: "neutral",
  expired: "neutral",
  rejected: "rose",
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return <Badge tone={BOOKING_TONE[status]}>{BOOKING_STATUS_LABEL[status]}</Badge>;
}

const PAYMENT_TONE: Record<PaymentStatus, Tone> = {
  unpaid: "neutral",
  awaiting_verification: "sky",
  dp_paid: "sun",
  paid: "mint",
};

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  return <Badge tone={PAYMENT_TONE[status]}>{PAYMENT_STATUS_LABEL[status]}</Badge>;
}

const RECORD_TONE: Record<PaymentRecordStatus, Tone> = {
  pending: "sun",
  verified: "mint",
  rejected: "rose",
};

export function PaymentRecordBadge({ status }: { status: PaymentRecordStatus }) {
  return (
    <Badge tone={RECORD_TONE[status]}>
      {status === "pending" ? "Menunggu verifikasi" : status === "verified" ? "Terverifikasi" : "Ditolak"}
    </Badge>
  );
}

export const BOOKING_STATUS_TONE = BOOKING_TONE;
