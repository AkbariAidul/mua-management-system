// Row mappers: Postgres snake_case rows -> camelCase shapes used by the web app.
// Keep in sync with src/lib/data/supabase.ts.

type Row = Record<string, unknown>;

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === "number" ? v : Number(v ?? fallback) || fallback);
const bool = (v: unknown): boolean => v === true;
const strArray = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const nullableStr = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);

export function mapBankRow(row: Row) {
  return {
    id: str(row.id),
    bankName: str(row.bank_name),
    accountNumber: str(row.account_number),
    accountHolder: str(row.account_holder),
    accountingAccountId: str(row.accounting_account_id),
    isActive: bool(row.is_active),
    sortOrder: num(row.sort_order),
  };
}

export function mapSettingsRow(row: Row, banks: ReturnType<typeof mapBankRow>[]) {
  return {
    brandName: str(row.brand_name),
    tagline: str(row.tagline),
    whatsapp: str(row.whatsapp),
    email: str(row.email),
    address: str(row.address),
    city: str(row.city),
    instagram: str(row.instagram),
    tiktok: str(row.tiktok),
    heroImage: str(row.hero_image),
    aboutImage: str(row.about_image),
    aboutText: str(row.about_text),
    qrisImageUrl: str(row.qris_image_url),
    dpEnabled: bool(row.dp_enabled),
    dpPercent: num(row.dp_percent, 30),
    holdMinutes: num(row.hold_minutes, 60),
    bankAccounts: banks,
    reminderMinutes: Array.isArray(row.reminder_minutes) ? (row.reminder_minutes as number[]).map((n) => Number(n)) : [1440, 120],
    googleCalendarId: str(row.google_calendar_id),
  };
}

export function mapServiceRow(row: Row) {
  return {
    id: str(row.id),
    name: str(row.name),
    slug: str(row.slug),
    category: str(row.category),
    description: str(row.description),
    features: strArray(row.features),
    mode: row.mode === "hourly" ? ("hourly" as const) : ("session" as const),
    price: num(row.price),
    minHours: num(row.min_hours, 1),
    durationMinutes: num(row.duration_minutes, 60),
    bufferMinutes: num(row.buffer_minutes, 0),
    coverUrl: str(row.cover_url),
    isPublic: bool(row.is_public),
    quoteToken: nullableStr(row.quote_token),
    isActive: bool(row.is_active),
    sortOrder: num(row.sort_order),
  };
}

export function mapBookingRow(row: Row) {
  return {
    id: str(row.id),
    code: str(row.code),
    lookupToken: str(row.lookup_token),
    serviceId: str(row.service_id),
    serviceName: str(row.service_name),
    serviceMode: row.service_mode === "hourly" ? ("hourly" as const) : ("session" as const),
    startAt: str(row.start_at),
    endAt: str(row.end_at),
    bufferMinutes: num(row.buffer_minutes),
    hours: row.hours === null || row.hours === undefined ? null : num(row.hours),
    totalAmount: num(row.total_amount),
    paymentOption: row.payment_option === "dp" ? ("dp" as const) : ("full" as const),
    dpPercent: num(row.dp_percent),
    amountDue: num(row.amount_due),
    amountPaid: num(row.amount_paid),
    status: str(row.status, "pending_payment"),
    paymentStatus: str(row.payment_status, "unpaid"),
    customerName: str(row.customer_name),
    customerPhone: str(row.customer_phone),
    notes: str(row.notes),
    locationType: row.location_type === "onsite" ? ("onsite" as const) : ("studio" as const),
    eventAddress: str(row.event_address),
    eventMapsUrl: str(row.event_maps_url),
    peopleCount: row.people_count === null || row.people_count === undefined ? null : num(row.people_count) || null,
    transportFee: num(row.transport_fee),
    addonFee: num(row.addon_fee),
    addonNote: str(row.addon_note),
    manualDiscount: num(row.manual_discount),
    discountAmount: num(row.discount_amount),
    voucherCode: str(row.voucher_code),
    isManual: bool(row.is_manual),
    holdExpiresAt: nullableStr(row.hold_expires_at),
    googleEventId: nullableStr(row.google_event_id),
    calendarSyncStatus: str(row.calendar_sync_status, "not_synced"),
    calendarSyncError: nullableStr(row.calendar_sync_error),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
    completedAt: nullableStr(row.completed_at),
  };
}

export function mapPaymentRow(row: Row, proofUrl: string | null) {
  return {
    id: str(row.id),
    bookingId: str(row.booking_id),
    kind: str(row.kind, "full"),
    amount: num(row.amount),
    method: str(row.method, "transfer"),
    accountingAccountId: str(row.accounting_account_id),
    proofUrl: proofUrl ?? nullableStr(row.proof_url),
    proofPath: nullableStr(row.proof_path),
    proofNote: str(row.proof_note),
    status: str(row.status, "pending"),
    rejectionReason: nullableStr(row.rejection_reason),
    verifiedAt: nullableStr(row.verified_at),
    createdAt: str(row.created_at),
  };
}
