import { createClient, isAuthRetryableFetchError, type Session, type SupabaseClient, type User } from "@supabase/supabase-js";
import type { AvailabilityRequest, Backend, SyncResult } from "@/lib/backend";
import { SUPABASE_ANON_KEY, SUPABASE_URL, publicSettings } from "@/lib/backend";
import { validateProfileInput } from "@/lib/profile";
import { addDays } from "@/lib/time";
import { imageExtension, imageMime } from "@/lib/image";
import { normalizePhone, slugify, uid } from "@/lib/utils";
import { emitChange, onLocalChange } from "./events";
import type {
  Account,
  AccountInput,
  AdminData,
  AdminRole,
  AdminSession,
  AdminSettings,
  AdminSnapshot,
  BankAccount,
  Booking,
  BookingBriefing,
  BookingRequest,
  BookingWithPayments,
  ClosedPeriod,
  CompleteBookingInput,
  CreateBookingInput,
  CreateBookingResult,
  DayAvailability,
  Expense,
  ExpenseInput,
  GalleryCategory,
  GalleryCategoryInput,
  GalleryItem,
  GalleryItemInput,
  GoogleBusyEvent,
  Journal,
  JournalLine,
  ManualBookingInput,
  ManualJournalInput,
  Payment,
  PaymentKind,
  PaymentMethod,
  PublicData,
  RecordPaymentInput,
  Review,
  ReviewInput,
  Service,
  ServiceInput,
  SiteSettings,
  SubmitReviewInput,
  TimeBlock,
  UpdateBookingInput,
  Voucher,
  VoucherInput,
  WeeklyHour,
} from "@/lib/types";

const GALLERY_BUCKET = "gallery";
const PROOF_BUCKET = "proofs";
const SIGNED_URL_TTL = 3600;
const REFRESH_TOKEN_TIMEOUT_MS = 5000;

export function createAuthFetch(timeoutMs = REFRESH_TOKEN_TIMEOUT_MS): typeof fetch {
  return async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (!url.includes("/auth/v1/token") || !url.includes("grant_type=refresh_token")) {
      return fetch(input, init);
    }
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    // 5xx keeps auth-js retrying and preserves the stored session during transient network failures.
    const timeout = new Promise<Response>((resolve) => {
      timer = setTimeout(() => {
        resolve(
          new Response(JSON.stringify({ error_code: "refresh_timeout", message: "Session refresh timed out" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          }),
        );
        controller.abort();
      }, timeoutMs);
    });
    const signal = init?.signal;
    const onAbort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    else signal?.addEventListener("abort", onAbort, { once: true });
    try {
      return await Promise.race([fetch(input, { ...init, signal: controller.signal }), timeout]);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
    }
  };
}

let cached: SupabaseClient | null = null;
function db(): SupabaseClient {
  if (!cached) {
    cached = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true },
      global: { fetch: createAuthFetch() },
    });
  }
  return cached;
}

type Row = Record<string, unknown>;

const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown, fallback = 0): number => (typeof v === "number" ? v : Number(v ?? fallback) || fallback);
const bool = (v: unknown): boolean => v === true;
const strArray = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

function sessionFromUser(user: User | null | undefined, role: AdminRole = "owner"): AdminSession | null {
  if (!user) return null;
  const meta = user.user_metadata ?? {};
  const name = str(meta.full_name) || str(meta.name) || undefined;
  const avatarUrl = str(meta.avatar_url) || null;
  return { email: user.email ?? "", isDemo: false, name, avatarUrl, role };
}

function isMissingSchema(error: { code?: string; message?: string } | null | undefined, names: string[]): boolean {
  if (!error) return false;
  const code = error.code ?? "";
  const message = error.message ?? "";
  return (
    code === "42P01" ||
    code === "42703" ||
    code === "PGRST202" ||
    code === "PGRST204" ||
    code === "PGRST205" ||
    names.some((name) => message.includes(name))
  );
}

async function currentAdminRole(): Promise<AdminRole> {
  try {
    const role = await rpc<unknown>("admin_role");
    return role === "staff" ? "staff" : "owner";
  } catch (error) {
    const e = error as { code?: string; message?: string };
    // shortcut: sebelum migrasi 0008, fungsi admin_role belum ada; anggap owner sampai migrasi diterapkan.
    if (isMissingSchema({ code: e.code, message: e.message }, ["admin_role"])) return "owner";
    return "owner";
  }
}

function authStorageKey(): string {
  if (!SUPABASE_URL) return "";
  try {
    return `sb-${new URL(SUPABASE_URL).hostname.split(".")[0]}-auth-token`;
  } catch {
    return "";
  }
}

function isTransientAuthError(error: unknown): boolean {
  if (!error) return false;
  if (isAuthRetryableFetchError(error)) return true;
  const e = error as { name?: string; code?: string; message?: string };
  const message = e.message ?? "";
  return (
    e.name === "AuthRetryableFetchError" ||
    e.code === "refresh_timeout" ||
    /refresh_timeout|timeout|timed out|network|failed to fetch|fetch failed|service unavailable|bad gateway|gateway time|50[234]/i.test(
      message,
    )
  );
}

function readStoredSession(): Session | null {
  if (typeof window === "undefined") return null;
  const key = authStorageKey();
  if (!key) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Session> | null;
    if (!parsed || typeof parsed !== "object" || !parsed.user || typeof parsed.access_token !== "string") return null;
    return parsed as Session;
  } catch {
    return null;
  }
}

async function currentAuthSession(): Promise<{ session: Session | null; transient: boolean }> {
  try {
    const { data, error } = await db().auth.getSession();
    if (data.session) return { session: data.session, transient: false };
    if (isTransientAuthError(error)) {
      return { session: readStoredSession(), transient: true };
    }
    return { session: null, transient: false };
  } catch (error) {
    if (isTransientAuthError(error)) {
      return { session: readStoredSession(), transient: true };
    }
    return { session: null, transient: false };
  }
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }, fallbackMessage = "Permintaan ke server gagal."): T {
  if (result.error) throw new Error(result.error.message || fallbackMessage);
  return result.data as T;
}

async function invokeError(error: unknown): Promise<string> {
  const e = error as { message?: string; context?: Response };
  const ctx = e?.context;
  if (ctx && typeof ctx.json === "function") {
    try {
      const body = (await ctx.clone().json()) as { error?: string };
      if (body?.error) return body.error;
    } catch {
      // ignore non-JSON error bodies
    }
  }
  if (e?.message?.includes("Failed to send a request")) {
    return "Tidak dapat menghubungi server. Periksa koneksi internet dan konfigurasi Supabase.";
  }
  return e?.message || "Permintaan ke server gagal.";
}

async function invokeFn<T>(name: string, body: unknown): Promise<T> {
  const { data, error } = await db().functions.invoke(name, { body: body as never });
  if (error) throw new Error(await invokeError(error));
  return data as T;
}

async function rpc<T>(name: string, params?: Record<string, unknown>): Promise<T> {
  const result = await db().rpc(name, params);
  if (result.error) throw new Error(result.error.message || "Operasi gagal.");
  return result.data as T;
}

/** RPC untuk fitur baru; beri pesan jelas bila migrasi database belum diterapkan. */
async function rpcNewFeature<T>(name: string, params: Record<string, unknown>, label: string): Promise<T> {
  const result = await db().rpc(name, params);
  if (result.error) {
    const message = result.error.message || "";
    if (
      result.error.code === "PGRST202" ||
      result.error.code === "42883" ||
      /could not find the function|schema cache|does not exist/i.test(message)
    ) {
      throw new Error(`${label} memerlukan migrasi database 0010.`);
    }
    throw new Error(message || "Operasi gagal.");
  }
  return result.data as T;
}

/* -------------------------------- Row mappers ------------------------------- */

function mapBankAccount(row: Row): BankAccount {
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

function mapSettings(row: Row, banks: BankAccount[]): AdminSettings {
  return {
    brandName: str(row.brand_name),
    tagline: str(row.tagline),
    whatsapp: str(row.whatsapp),
    email: str(row.email),
    address: str(row.address),
    mapsUrl: str(row.maps_url),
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
    reminderMinutes: Array.isArray(row.reminder_minutes) ? (row.reminder_minutes as number[]) : [1440, 120],
    googleCalendarId: str(row.google_calendar_id),
  };
}

function mapService(row: Row): Service {
  return {
    id: str(row.id),
    name: str(row.name),
    slug: str(row.slug),
    category: str(row.category),
    description: str(row.description),
    features: strArray(row.features),
    mode: row.mode === "hourly" ? "hourly" : "session",
    price: num(row.price),
    minHours: num(row.min_hours, 1),
    durationMinutes: num(row.duration_minutes, 60),
    bufferMinutes: num(row.buffer_minutes, 0),
    coverUrl: str(row.cover_url),
    isPublic: bool(row.is_public),
    quoteToken: (row.quote_token as string | null) ?? null,
    isActive: bool(row.is_active),
    sortOrder: num(row.sort_order),
  };
}

function mapCategory(row: Row): GalleryCategory {
  return {
    id: str(row.id),
    name: str(row.name),
    slug: str(row.slug),
    description: str(row.description),
    sortOrder: num(row.sort_order),
  };
}

function mapItem(row: Row): GalleryItem {
  return {
    id: str(row.id),
    categoryId: str(row.category_id),
    imageUrl: str(row.image_url),
    thumbUrl: str(row.thumb_url) || str(row.image_url),
    altText: str(row.alt_text),
    caption: str(row.caption),
    sortOrder: num(row.sort_order),
    isPublished: bool(row.is_published),
  };
}

function mapWeeklyHour(row: Row): WeeklyHour {
  return {
    weekday: num(row.weekday),
    isOpen: bool(row.is_open),
    openTime: str(row.open_time).slice(0, 5),
    closeTime: str(row.close_time).slice(0, 5),
  };
}

function mapTimeBlock(row: Row): TimeBlock {
  return { id: str(row.id), startAt: str(row.start_at), endAt: str(row.end_at), reason: str(row.reason) };
}

function mapBooking(row: Row): Booking {
  return {
    id: str(row.id),
    code: str(row.code),
    lookupToken: str(row.lookup_token),
    serviceId: str(row.service_id),
    serviceName: str(row.service_name),
    serviceMode: row.service_mode === "hourly" ? "hourly" : "session",
    startAt: str(row.start_at),
    endAt: str(row.end_at),
    bufferMinutes: num(row.buffer_minutes),
    hours: row.hours === null || row.hours === undefined ? null : num(row.hours),
    totalAmount: num(row.total_amount),
    paymentOption: row.payment_option === "dp" ? "dp" : "full",
    dpPercent: num(row.dp_percent),
    amountDue: num(row.amount_due),
    amountPaid: num(row.amount_paid),
    status: str(row.status, "pending_payment") as Booking["status"],
    paymentStatus: str(row.payment_status, "unpaid") as Booking["paymentStatus"],
    customerName: str(row.customer_name),
    customerPhone: str(row.customer_phone),
    notes: str(row.notes),
    locationType: row.location_type === "onsite" ? "onsite" : "studio",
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
    holdExpiresAt: (row.hold_expires_at as string | null) ?? null,
    googleEventId: (row.google_event_id as string | null) ?? null,
    calendarSyncStatus: str(row.calendar_sync_status, "not_synced") as Booking["calendarSyncStatus"],
    calendarSyncError: (row.calendar_sync_error as string | null) ?? null,
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at),
    completedAt: (row.completed_at as string | null) ?? null,
  };
}

function mapPayment(row: Row, proofUrl?: string | null): Payment {
  return {
    id: str(row.id),
    bookingId: str(row.booking_id),
    kind: str(row.kind, "full") as Payment["kind"],
    amount: num(row.amount),
    method: str(row.method, "transfer") as Payment["method"],
    accountingAccountId: str(row.accounting_account_id),
    proofUrl: proofUrl ?? (row.proof_url as string | null) ?? null,
    proofPath: (row.proof_path as string | null) ?? null,
    proofNote: str(row.proof_note),
    status: str(row.status, "pending") as Payment["status"],
    rejectionReason: (row.rejection_reason as string | null) ?? null,
    verifiedAt: (row.verified_at as string | null) ?? null,
    createdAt: str(row.created_at),
  };
}

function mapAccount(row: Row): Account {
  return {
    id: str(row.id),
    code: str(row.code),
    name: str(row.name),
    type: str(row.type, "asset") as Account["type"],
    normalBalance: row.normal_balance === "debit" ? "debit" : "credit",
    isCash: bool(row.is_cash),
    systemKey: (row.system_key as string | null) ?? null,
    isActive: bool(row.is_active),
  };
}

function mapJournal(row: Row): Journal {
  return {
    id: str(row.id),
    number: str(row.number),
    date: str(row.date).slice(0, 10),
    memo: str(row.memo),
    source: str(row.source, "manual") as Journal["source"],
    sourceId: (row.source_id as string | null) ?? null,
    reversalOf: (row.reversal_of as string | null) ?? null,
    createdAt: str(row.created_at),
    createdBy: str(row.created_by),
  };
}

function mapLine(row: Row): JournalLine {
  return {
    id: str(row.id),
    journalId: str(row.journal_id),
    accountId: str(row.account_id),
    debit: num(row.debit),
    credit: num(row.credit),
    memo: str(row.memo),
  };
}

function mapClosedPeriod(row: Row): ClosedPeriod {
  return { period: str(row.period), closedAt: str(row.closed_at), closedBy: str(row.closed_by) };
}

function mapExpense(row: Row, receiptUrl?: string | null): Expense {
  return {
    id: str(row.id),
    date: str(row.date).slice(0, 10),
    description: str(row.description),
    amount: num(row.amount),
    expenseAccountId: str(row.expense_account_id),
    paymentAccountId: str(row.payment_account_id),
    receiptUrl: receiptUrl ?? (row.receipt_url as string | null) ?? null,
    journalId: str(row.journal_id),
    status: row.status === "void" ? "void" : "posted",
    createdAt: str(row.created_at),
  };
}

function mapReview(row: Row): Review {
  return {
    id: str(row.id),
    name: str(row.name),
    rating: num(row.rating, 5),
    comment: str(row.comment),
    serviceName: str(row.service_name),
    isPublished: bool(row.is_published),
    createdAt: str(row.created_at),
    updatedAt: str(row.updated_at) || str(row.created_at),
  };
}

function mapCustomerNote(row: Row) {
  return {
    id: str(row.id),
    phone: str(row.phone),
    notes: str(row.notes),
    updatedAt: str(row.updated_at) || str(row.created_at),
  };
}

function mapBookingRequest(row: Row): BookingRequest {
  return {
    id: str(row.id),
    bookingId: str(row.booking_id),
    type: row.type === "cancel" ? "cancel" : "reschedule",
    status: row.status === "approved" ? "approved" : row.status === "rejected" ? "rejected" : "pending",
    requestedStartAt: (row.requested_start_at as string | null) ?? null,
    reason: str(row.reason),
    adminNote: str(row.admin_note),
    createdAt: str(row.created_at),
    resolvedAt: (row.resolved_at as string | null) ?? null,
  };
}

function mapBookingBriefing(row: Row, referenceUrls: string[]): BookingBriefing {
  return {
    bookingId: str(row.booking_id),
    theme: str(row.theme),
    skinCondition: str(row.skin_condition),
    allergies: str(row.allergies),
    outfit: str(row.outfit),
    preferredLook: str(row.preferred_look),
    notes: str(row.notes),
    referenceUrls,
    updatedAt: str(row.updated_at),
  };
}

function mapVoucher(row: Row): Voucher {
  return {
    id: str(row.id),
    code: str(row.code),
    discountType: row.discount_type === "fixed" ? "fixed" : "percent",
    value: num(row.value),
    minAmount: num(row.min_amount),
    isActive: bool(row.is_active),
    createdAt: str(row.created_at),
  };
}

async function signedUrlMap(paths: Array<string | null | undefined>): Promise<Map<string, string>> {
  const unique = Array.from(new Set(paths.filter((p): p is string => !!p)));
  const map = new Map<string, string>();
  if (unique.length === 0) return map;
  const { data } = await db().storage.from(PROOF_BUCKET).createSignedUrls(unique, SIGNED_URL_TTL);
  for (const entry of data ?? []) {
    if (entry.path && entry.signedUrl) map.set(entry.path, entry.signedUrl);
  }
  return map;
}

async function uploadToBucket(bucket: string, path: string, blob: Blob): Promise<void> {
  const { error } = await db().storage.from(bucket).upload(path, blob, { contentType: imageMime(blob), upsert: false });
  if (error) throw new Error(error.message || "Gagal mengunggah gambar.");
}

async function requireAdmin(): Promise<void> {
  const { session, transient } = await currentAuthSession();
  if (!session) {
    if (transient) throw new Error("Koneksi ke server belum stabil. Data admin belum dapat dimuat, coba lagi.");
    throw new Error("Sesi admin berakhir. Silakan masuk kembali.");
  }
  let allowed: boolean;
  try {
    allowed = await rpc<boolean>("is_admin");
  } catch (error) {
    if (transient || isTransientAuthError(error)) {
      throw new Error("Koneksi ke server belum stabil. Data admin belum dapat dimuat, coba lagi.");
    }
    throw error;
  }
  if (!allowed) throw new Error("Akun ini bukan admin. Tambahkan email Anda ke tabel admin_users.");
}

async function requireOwner(): Promise<void> {
  await requireAdmin();
  const role = await currentAdminRole();
  if (role !== "owner") throw new Error("Aksi ini hanya untuk owner.");
}

/* --------------------------------- Adapter --------------------------------- */

export const supabaseBackend: Backend = {
  mode: "supabase",
  isDemo: false,

  async getPublicData(): Promise<PublicData> {
    const [settingsRes, banksRes, servicesRes, catsRes, itemsRes, hoursRes, reviewsRes] = await Promise.all([
      db().from("public_settings").select("*").maybeSingle(),
      db().from("bank_accounts").select("*").eq("is_active", true).order("sort_order"),
      db().from("services").select("*").eq("is_active", true).eq("is_public", true).order("sort_order"),
      db().from("gallery_categories").select("*").order("sort_order"),
      db().from("gallery_items").select("*").eq("is_published", true).order("sort_order"),
      db().from("weekly_hours").select("*").order("weekday"),
      db().from("reviews").select("*").eq("is_published", true).order("created_at", { ascending: false }),
    ]);
    const settingsRow = unwrap(settingsRes, "Pengaturan situs belum tersedia.");
    const banks = (unwrap(banksRes) as Row[]).map(mapBankAccount);
    const settings: AdminSettings = mapSettings(settingsRow as Row, banks);
    const services = (unwrap(servicesRes) as Row[]).map(mapService);
    const galleryCategories = (unwrap(catsRes) as Row[]).map(mapCategory);
    const galleryItems = (unwrap(itemsRes) as Row[]).map(mapItem);
    const weeklyHours = (unwrap(hoursRes) as Row[]).map(mapWeeklyHour);
    const reviews = (unwrap(reviewsRes) as Row[]).map(mapReview);
    return { settings: publicSettings(settings), services, galleryCategories, galleryItems, weeklyHours, reviews };
  },

  async getQuoteService(quoteToken) {
    const { data, error } = await db().rpc("get_quote_service", { p_token: quoteToken });
    if (error) throw new Error(error.message);
    const row = Array.isArray(data) ? data[0] : data;
    return row ? mapService(row as Row) : null;
  },

  async getAvailability(input: AvailabilityRequest): Promise<DayAvailability[]> {
    const result = await invokeFn<{ days: DayAvailability[] }>("availability", input);
    return result.days ?? [];
  },

  async createBooking(input: CreateBookingInput): Promise<CreateBookingResult> {
    return invokeFn<CreateBookingResult>("create-booking", input);
  },

  async getBookingByToken(token): Promise<BookingWithPayments | null> {
    if (!token) return null;
    const result = await invokeFn<{ data: BookingWithPayments | null }>("booking-portal", { action: "status", token });
    return result.data ?? null;
  },

  async submitProof(token, paymentId, input) {
    const form = new FormData();
    form.set("action", "submit-proof");
    form.set("token", token);
    if (paymentId) form.set("paymentId", paymentId);
    form.set("method", input.method);
    form.set("proofNote", input.proofNote ?? "");
    if (input.proofFile) form.set("proof", input.proofFile, `bukti-bayar.${imageExtension(input.proofFile)}`);
    await invokeFn("booking-portal", form);
  },

  async submitBookingRequest(token, input) {
    const result = await invokeFn<{ data: BookingRequest }>("booking-portal", {
      action: "request",
      token,
      type: input.type,
      requestedStartAt: input.requestedStartAt ?? null,
      reason: input.reason,
    });
    return result.data;
  },

  async saveBookingBriefing(token, input) {
    const form = new FormData();
    form.set("action", "briefing");
    form.set("token", token);
    form.set("theme", input.theme);
    form.set("skinCondition", input.skinCondition);
    form.set("allergies", input.allergies);
    form.set("outfit", input.outfit);
    form.set("preferredLook", input.preferredLook);
    form.set("notes", input.notes);
    (input.referenceFiles ?? []).forEach((file, index) => {
      form.append("references", file, `referensi-${index + 1}.${imageExtension(file)}`);
    });
    const result = await invokeFn<{ data: BookingBriefing }>("booking-portal", form);
    return result.data;
  },

  async submitReview(input: SubmitReviewInput) {
    await rpc("submit_review", {
      p_name: input.name,
      p_rating: input.rating,
      p_comment: input.comment,
      p_service_name: input.serviceName ?? "",
    });
  },

  subscribe(listener) {
    const offLocal = onLocalChange(listener);
    const channel = db()
      .channel(`aliyya-sync-${crypto.randomUUID().slice(0, 8)}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "realtime_signals" }, () => emitChange())
      .subscribe();
    // Fallback ringan bila WebSocket realtime terputus: cek nomor versi sinyal saja.
    let closed = false;
    let lastVersion: number | null = null;
    const checkSignal = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      const { data, error } = await db().from("realtime_signals").select("version").eq("id", 1).maybeSingle();
      if (closed || error || !data) return;
      const version = num((data as Row).version);
      if (lastVersion !== null && version !== lastVersion) emitChange();
      lastVersion = version;
    };
    void checkSignal();
    const pollTimer = setInterval(() => void checkSignal(), 20000);
    return () => {
      closed = true;
      clearInterval(pollTimer);
      offLocal();
      void db().removeChannel(channel);
    };
  },

  async getSession(): Promise<AdminSession | null> {
    const { session } = await currentAuthSession();
    if (!session?.user) return null;
    const role = await currentAdminRole();
    return sessionFromUser(session.user, role);
  },

  async login(email, password): Promise<AdminSession> {
    const { data, error } = await db().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      if (error.message.toLowerCase().includes("invalid login")) throw new Error("Email atau password salah.");
      throw new Error(error.message);
    }
    const allowed = await rpc<boolean>("is_admin");
    if (!allowed) {
      await db().auth.signOut();
      throw new Error("Akun ini bukan admin. Tambahkan email Anda ke tabel admin_users di Supabase.");
    }
    const role = await currentAdminRole();
    return sessionFromUser(data.user, role) ?? { email: data.user?.email ?? email, isDemo: false, role };
  },

  async logout() {
    await db().auth.signOut();
  },

  async updateProfile(input): Promise<AdminSession> {
    await requireAdmin();
    const valid = validateProfileInput(input);
    const { session, transient } = await currentAuthSession();
    const token = session?.access_token;
    if (!token) {
      if (transient) throw new Error("Koneksi ke server belum stabil. Profil belum dapat disimpan, coba lagi.");
      throw new Error("Sesi admin berakhir. Silakan masuk kembali.");
    }
    // shortcut: replaced avatar files stay in the gallery bucket; add cleanup when storage grows.
    const res = await fetch("/api/admin-profile", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name: valid.name,
        email: valid.email,
        password: valid.password,
        avatarUrl: input.avatarUrl ?? null,
      }),
    });
    const payload = (await res.json().catch(() => null)) as {
      data?: { email?: string; name?: string; avatarUrl?: string | null };
      error?: string;
    } | null;
    if (!res.ok) throw new Error(payload?.error || "Gagal menyimpan profil.");
    // JWT carries the old email until refreshed; RLS checks it on every admin request.
    const { data: refreshed } = await db().auth.refreshSession();
    let user = refreshed.session?.user ?? null;
    if (!user) {
      // Admin password updates revoke refresh tokens; sign in again with the new password.
      if (valid.password) {
        const { data: relogin } = await db().auth.signInWithPassword({
          email: valid.email,
          password: valid.password,
        });
        user = relogin.session?.user ?? relogin.user ?? null;
      }
      if (!user) throw new Error("Profil tersimpan, tetapi sesi perlu masuk ulang.");
    }
    const role = await currentAdminRole();
    return (
      sessionFromUser(user, role) ?? {
        email: payload?.data?.email ?? valid.email,
        isDemo: false,
        role,
        name: payload?.data?.name ?? valid.name,
        avatarUrl: payload?.data?.avatarUrl ?? input.avatarUrl ?? null,
      }
    );
  },

  async getDataUsage() {
    await requireAdmin();
    const value = await rpc<unknown>("admin_database_size");
    const bytes = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(bytes) || bytes < 0) {
      throw new Error("Ukuran data aplikasi belum tersedia.");
    }
    return { databaseBytes: bytes };
  },

  async adminSnapshot(): Promise<AdminSnapshot> {
    await requireAdmin();
    const today = new Date().toISOString().slice(0, 10);
    const [settingsRes, banksRes, servicesRes, catsRes, itemsRes, bookingsRes, paymentsRes, hoursRes, blocksRes, accountsRes, journalsRes, linesRes, closedRes, expensesRes, reviewsRes, notesRes, requestsRes, briefingsRes, vouchersRes] =
      await Promise.all([
        db().from("settings").select("*").eq("id", 1).single(),
        db().from("bank_accounts").select("*").order("sort_order"),
        db().from("services").select("*").order("sort_order"),
        db().from("gallery_categories").select("*").order("sort_order"),
        db().from("gallery_items").select("*").order("sort_order"),
        db().from("bookings").select("*").order("created_at", { ascending: false }),
        db().from("payments").select("*").order("created_at", { ascending: false }),
        db().from("weekly_hours").select("*").order("weekday"),
        db().from("time_blocks").select("*").order("start_at"),
        db().from("accounts").select("*").order("code"),
        db().from("journals").select("*").order("date", { ascending: false }).order("number", { ascending: false }),
        db().from("journal_lines").select("*"),
        db().from("closed_periods").select("*").order("period"),
        db().from("expenses").select("*").order("date", { ascending: false }),
        db().from("reviews").select("*").order("created_at", { ascending: false }),
        db().from("customer_notes").select("*").order("updated_at", { ascending: false }),
        db().from("booking_requests").select("*").order("created_at", { ascending: false }),
        db().from("booking_briefings").select("*").order("updated_at", { ascending: false }),
        db().from("vouchers").select("*").order("created_at", { ascending: false }),
      ]);

    const settings = mapSettings(unwrap(settingsRes) as Row, (unwrap(banksRes) as Row[]).map(mapBankAccount));
    const services = (unwrap(servicesRes) as Row[]).map(mapService);
    const galleryCategories = (unwrap(catsRes) as Row[]).map(mapCategory);
    const galleryItems = (unwrap(itemsRes) as Row[]).map(mapItem);
    const bookings = (unwrap(bookingsRes) as Row[]).map(mapBooking);
    const paymentRows = unwrap(paymentsRes) as Row[];
    const weeklyHours = (unwrap(hoursRes) as Row[]).map(mapWeeklyHour);
    const timeBlocks = (unwrap(blocksRes) as Row[]).map(mapTimeBlock);
    const accounts = (unwrap(accountsRes) as Row[]).map(mapAccount);
    const journals = (unwrap(journalsRes) as Row[]).map(mapJournal);
    const journalLines = (unwrap(linesRes) as Row[]).map(mapLine);
    const closedPeriods = (unwrap(closedRes) as Row[]).map(mapClosedPeriod);
    const expenseRows = unwrap(expensesRes) as Row[];
    const reviews = (unwrap(reviewsRes) as Row[]).map(mapReview);
    // shortcut: sebelum migrasi 0008 tabel customer_notes belum ada; anggap kosong sampai migrasi diterapkan.
    const customerNotes = isMissingSchema(notesRes.error, ["customer_notes"])
      ? []
      : (unwrap(notesRes) as Row[]).map(mapCustomerNote);
    // shortcut: sebelum migrasi 0010 tabel pengajuan, briefing, dan voucher belum ada; anggap kosong.
    const requestRows = isMissingSchema(requestsRes.error, ["booking_requests"])
      ? []
      : (unwrap(requestsRes) as Row[]);
    const briefingRows = isMissingSchema(briefingsRes.error, ["booking_briefings"])
      ? []
      : (unwrap(briefingsRes) as Row[]);
    const voucherRows = isMissingSchema(vouchersRes.error, ["vouchers"]) ? [] : (unwrap(vouchersRes) as Row[]);
    const bookingRequests = requestRows.map(mapBookingRequest);
    const vouchers = voucherRows.map(mapVoucher);
    const briefingPaths = briefingRows.flatMap((r) => strArray(r.reference_paths));
    const [signed, googleBusy] = await Promise.all([
      signedUrlMap([
        ...paymentRows.map((r) => r.proof_path as string | null),
        ...expenseRows.map((r) => r.receipt_path as string | null),
        ...briefingPaths,
      ]),
      this.getGoogleBusy(addDays(today, -14), addDays(today, 60)).catch((): GoogleBusyEvent[] => []),
    ]);
    const payments = paymentRows.map((r) => mapPayment(r, r.proof_path ? signed.get(str(r.proof_path)) ?? null : null));
    const expenses = expenseRows.map((r) => mapExpense(r, r.receipt_path ? signed.get(str(r.receipt_path)) ?? null : null));
    const briefings = briefingRows.map((r) =>
      mapBookingBriefing(
        r,
        strArray(r.reference_paths).map((path) => signed.get(path)).filter((url): url is string => Boolean(url)),
      ),
    );

    const data: AdminData = {
      settings,
      services,
      galleryCategories,
      galleryItems,
      bookings,
      payments,
      weeklyHours,
      timeBlocks,
      accounts,
      journals,
      journalLines,
      closedPeriods,
      expenses,
      reviews,
      customerNotes,
      bookingRequests,
      briefings,
      vouchers,
    };
    return { ...data, googleBusy };
  },

  async saveCustomerNote(input) {
    await requireAdmin();
    const phone = normalizePhone(input.phone);
    const notes = input.notes.trim().slice(0, 1000);
    if (phone.length < 8) throw new Error("Nomor WhatsApp pelanggan tidak valid.");
    if (!notes) {
      const { error } = await db().from("customer_notes").delete().eq("phone", phone);
      if (error && !isMissingSchema(error, ["customer_notes"])) throw new Error(error.message);
      return { id: "", phone, notes: "", updatedAt: new Date().toISOString() };
    }
    const row = { phone, notes, updated_at: new Date().toISOString() };
    const result = await db().from("customer_notes").upsert(row, { onConflict: "phone" }).select("*").single();
    if (result.error) {
      if (isMissingSchema(result.error, ["customer_notes"])) {
        throw new Error("Fitur catatan pelanggan memerlukan migrasi database 0008.");
      }
      throw new Error(result.error.message || "Gagal menyimpan catatan pelanggan.");
    }
    return mapCustomerNote(unwrap(result) as Row);
  },

  async savePushSubscription(input) {
    await requireOwner();
    const { session } = await currentAuthSession();
    const row = {
      user_email: session?.user?.email ?? "",
      endpoint: input.endpoint,
      p256dh: input.keys.p256dh,
      auth: input.keys.auth,
      updated_at: new Date().toISOString(),
    };
    const { error } = await db().from("push_subscriptions").upsert(row, { onConflict: "endpoint" });
    if (error) {
      if (isMissingSchema(error, ["push_subscriptions"])) {
        throw new Error("Fitur Web Push memerlukan migrasi database 0008.");
      }
      throw new Error(error.message || "Gagal menyimpan langganan notifikasi.");
    }
  },

  async removePushSubscription(endpoint) {
    await requireOwner();
    const { error } = await db().from("push_subscriptions").delete().eq("endpoint", endpoint);
    if (error && !isMissingSchema(error, ["push_subscriptions"])) throw new Error(error.message);
  },

  async saveService(input: ServiceInput): Promise<Service> {
    await requireAdmin();
    const slug = slugify(input.slug || input.name);
    const quoteToken = input.isPublic ? null : input.quoteToken?.trim() || `q-${uid().slice(0, 8)}`;
    const row = {
      name: input.name.trim(),
      slug,
      category: input.category.trim(),
      description: input.description.trim(),
      features: input.features.map((f) => f.trim()).filter(Boolean),
      mode: input.mode,
      price: Math.round(input.price),
      min_hours: input.minHours,
      duration_minutes: input.durationMinutes,
      buffer_minutes: input.bufferMinutes,
      cover_url: input.coverUrl.trim(),
      is_public: input.isPublic,
      quote_token: quoteToken,
      is_active: input.isActive,
      sort_order: input.sortOrder,
      updated_at: new Date().toISOString(),
    };
    if (input.id) {
      const result = await db().from("services").update(row).eq("id", input.id).select("*").single();
      return mapService(unwrap(result) as Row);
    }
    const result = await db().from("services").insert(row).select("*").single();
    return mapService(unwrap(result) as Row);
  },

  async deleteService(id) {
    await requireAdmin();
    const { error } = await db().from("services").delete().eq("id", id);
    if (error) {
      if (error.code === "23503") throw new Error("Layanan sudah punya riwayat booking. Nonaktifkan saja agar riwayat tetap aman.");
      throw new Error(error.message);
    }
  },

  async saveGalleryCategory(input: GalleryCategoryInput): Promise<GalleryCategory> {
    await requireAdmin();
    const row = {
      name: input.name.trim(),
      slug: slugify(input.slug || input.name),
      description: input.description.trim(),
      sort_order: input.sortOrder,
    };
    const result = input.id
      ? await db().from("gallery_categories").update(row).eq("id", input.id).select("*").single()
      : await db().from("gallery_categories").insert(row).select("*").single();
    return mapCategory(unwrap(result) as Row);
  },

  async deleteGalleryCategory(id) {
    await requireAdmin();
    const { error } = await db().from("gallery_categories").delete().eq("id", id);
    if (error) {
      if (error.code === "23503") throw new Error("Kategori masih berisi foto. Pindahkan atau hapus fotonya dulu.");
      throw new Error(error.message);
    }
  },

  async saveGalleryItem(input: GalleryItemInput): Promise<GalleryItem> {
    await requireAdmin();
    if (!input.altText.trim()) throw new Error("Teks alternatif wajib diisi untuk aksesibilitas.");
    const row = {
      category_id: input.categoryId,
      image_url: input.imageUrl.trim(),
      thumb_url: input.thumbUrl.trim() || input.imageUrl.trim(),
      alt_text: input.altText.trim(),
      caption: input.caption.trim(),
      sort_order: input.sortOrder,
      is_published: input.isPublished,
    };
    const result = input.id
      ? await db().from("gallery_items").update(row).eq("id", input.id).select("*").single()
      : await db().from("gallery_items").insert(row).select("*").single();
    return mapItem(unwrap(result) as Row);
  },

  async deleteGalleryItem(id) {
    await requireAdmin();
    const { error } = await db().from("gallery_items").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  async saveReview(input: ReviewInput): Promise<Review> {
    const data = await rpc<Row>("admin_save_review", {
      p_id: input.id ?? null,
      p_name: input.name,
      p_rating: input.rating,
      p_comment: input.comment,
      p_service_name: input.serviceName,
      p_is_published: input.isPublished,
    });
    return mapReview(data);
  },

  async deleteReview(id) {
    await rpc("admin_delete_review", { p_id: id });
  },

  async saveSettings(settings: AdminSettings): Promise<AdminSettings> {
    await requireOwner();
    await rpc("admin_save_settings", {
      p_settings: {
        brandName: settings.brandName,
        tagline: settings.tagline,
        whatsapp: settings.whatsapp,
        email: settings.email,
        address: settings.address,
        mapsUrl: settings.mapsUrl,
        city: settings.city,
        instagram: settings.instagram,
        tiktok: settings.tiktok,
        heroImage: settings.heroImage,
        aboutImage: settings.aboutImage,
        aboutText: settings.aboutText,
        qrisImageUrl: settings.qrisImageUrl,
        dpEnabled: settings.dpEnabled,
        dpPercent: settings.dpPercent,
        holdMinutes: settings.holdMinutes,
        googleCalendarId: settings.googleCalendarId,
        reminderMinutes: settings.reminderMinutes,
      },
      p_banks: settings.bankAccounts,
    });
    return settings;
  },

  async saveWeeklyHours(hours: WeeklyHour[]) {
    await requireOwner();
    const rows = hours.map((h) => ({
      weekday: h.weekday,
      is_open: h.isOpen,
      open_time: h.openTime,
      close_time: h.closeTime,
    }));
    const { error } = await db().from("weekly_hours").upsert(rows, { onConflict: "weekday" });
    if (error) throw new Error(error.message);
  },

  async saveTimeBlock(input): Promise<TimeBlock> {
    await requireAdmin();
    const row = { start_at: input.startAt, end_at: input.endAt, reason: input.reason.trim() };
    const result = input.id
      ? await db().from("time_blocks").update(row).eq("id", input.id).select("*").single()
      : await db().from("time_blocks").insert(row).select("*").single();
    return mapTimeBlock(unwrap(result) as Row);
  },

  async deleteTimeBlock(id) {
    await requireAdmin();
    const { error } = await db().from("time_blocks").delete().eq("id", id);
    if (error) throw new Error(error.message);
  },

  async verifyPayment(paymentId, input) {
    await rpc("admin_verify_payment", {
      p_payment_id: paymentId,
      p_accounting_account_id: input.accountingAccountId,
      p_method: input.method,
    });
  },

  async rejectPayment(paymentId, reason) {
    await rpc("admin_reject_payment", { p_payment_id: paymentId, p_reason: reason });
  },

  async recordPayment(bookingId, input: RecordPaymentInput & { kind?: PaymentKind }): Promise<Payment> {
    let proofPath: string | null = null;
    if (input.proofFile) {
      proofPath = `manual/${bookingId}/${crypto.randomUUID()}.${imageExtension(input.proofFile)}`;
      await uploadToBucket(PROOF_BUCKET, proofPath, input.proofFile);
    }
    const data = await rpc<Row>("admin_record_payment", {
      p_booking_id: bookingId,
      p_amount: Math.round(input.amount),
      p_method: input.method,
      p_accounting_account_id: input.accountingAccountId,
      p_proof_path: proofPath,
      p_proof_note: input.proofNote ?? "",
    });
    const signed = proofPath ? await signedUrlMap([proofPath]) : new Map<string, string>();
    return mapPayment(data, proofPath ? signed.get(proofPath) ?? null : null);
  },

  async completeBooking(bookingId, input?: CompleteBookingInput) {
    if (input?.settlement) {
      const settlement = input.settlement;
      const result = await db().rpc("admin_complete_booking_settled", {
        p_booking_id: bookingId,
        p_amount: Math.round(settlement.amount),
        p_method: settlement.method,
        p_accounting_account_id: settlement.accountingAccountId,
      });
      if (!result.error) return;
      const code = (result.error as { code?: string }).code;
      const message = result.error.message ?? "";
      if (code !== "PGRST202" && !message.includes("admin_complete_booking_settled")) {
        throw new Error(message || "Operasi gagal.");
      }
      // shortcut: fallback while migration 0007 is not applied; remove once live DB has admin_complete_booking_settled.
      await rpc("admin_record_payment", {
        p_booking_id: bookingId,
        p_amount: Math.round(settlement.amount),
        p_method: settlement.method,
        p_accounting_account_id: settlement.accountingAccountId,
        p_proof_path: null,
        p_proof_note: "Pelunasan saat jasa selesai",
      });
      try {
        await rpc("admin_complete_booking", { p_booking_id: bookingId });
      } catch {
        throw new Error("Pelunasan sudah tercatat. Selesaikan booking sekali lagi untuk mengakui pendapatan.");
      }
      return;
    }
    await rpc("admin_complete_booking", { p_booking_id: bookingId });
  },

  async cancelBooking(bookingId, opts) {
    await rpc("admin_cancel_booking", {
      p_booking_id: bookingId,
      p_refund_account_id: opts.refundAccountId ?? null,
    });
    // shortcut: hapus acara Google Calendar bila ada; aman diabaikan bila sync-calendar belum mendukung pembatalan.
    void invokeFn("sync-calendar", { action: "sync", bookingId }).catch(() => undefined);
    // shortcut: push pembatalan opsional; aman diabaikan bila Edge Function send-push belum dideploy.
    void invokeFn("send-push", { action: "booking-cancelled", bookingId }).catch(() => undefined);
  },

  async createManualBooking(input: ManualBookingInput): Promise<Booking> {
    await requireAdmin();
    const data = await rpcNewFeature<Row>(
      "admin_save_booking",
      {
        p_booking_id: null,
        p_service_id: input.serviceId,
        p_start_at: input.startAt,
        p_hours: input.hours ?? null,
        p_customer_name: input.customerName,
        p_customer_phone: input.customerPhone,
        p_notes: input.notes ?? "",
        p_location_type: input.locationType === "onsite" ? "onsite" : "studio",
        p_event_address: input.eventAddress ?? "",
        p_event_maps_url: input.eventMapsUrl ?? "",
        p_people_count: input.peopleCount,
        p_payment_option: input.paymentOption,
        p_transport_fee: Math.round(input.transportFee ?? 0),
        p_addon_fee: Math.round(input.addonFee ?? 0),
        p_addon_note: input.addonNote ?? "",
        p_manual_discount: Math.round(input.manualDiscount ?? 0),
        p_voucher_code: input.voucherCode ?? "",
      },
      "Fitur booking manual",
    );
    const booking = mapBooking(data);
    if (booking.status === "confirmed" || booking.status === "completed") {
      try {
        await invokeFn("sync-calendar", { action: "sync", bookingId: booking.id });
      } catch {
        // Booking manual tetap tersimpan walau sinkron kalender gagal.
      }
    }
    return booking;
  },

  async updateBooking(input: UpdateBookingInput): Promise<Booking> {
    await requireAdmin();
    const data = await rpcNewFeature<Row>(
      "admin_save_booking",
      {
        p_booking_id: input.bookingId,
        p_service_id: input.serviceId,
        p_start_at: input.startAt,
        p_hours: input.hours ?? null,
        p_customer_name: input.customerName,
        p_customer_phone: input.customerPhone,
        p_notes: input.notes ?? "",
        p_location_type: input.locationType === "onsite" ? "onsite" : "studio",
        p_event_address: input.eventAddress ?? "",
        p_event_maps_url: input.eventMapsUrl ?? "",
        p_people_count: input.peopleCount,
        p_payment_option: input.paymentOption,
        p_transport_fee: Math.round(input.transportFee ?? 0),
        p_addon_fee: Math.round(input.addonFee ?? 0),
        p_addon_note: input.addonNote ?? "",
        p_manual_discount: Math.round(input.manualDiscount ?? 0),
        p_voucher_code: input.voucherCode ?? "",
      },
      "Fitur edit booking",
    );
    const booking = mapBooking(data);
    if (booking.googleEventId && (booking.status === "confirmed" || booking.status === "completed")) {
      try {
        await invokeFn("sync-calendar", { action: "sync", bookingId: booking.id });
      } catch {
        // Perubahan booking tetap tersimpan walau sinkron kalender gagal.
      }
    }
    return booking;
  },

  async resolveBookingRequest(id: string, action: "approve" | "reject", note?: string): Promise<BookingRequest> {
    await requireAdmin();
    const data = await rpcNewFeature<Row>(
      "admin_resolve_booking_request",
      {
        p_request_id: id,
        p_action: action,
        p_note: note ?? "",
      },
      "Fitur pengajuan klien",
    );
    const request = mapBookingRequest(data);
    if (action === "approve") {
      try {
        await invokeFn("sync-calendar", { action: "sync", bookingId: request.bookingId });
      } catch {
        // Jadwal dan status booking sudah tersimpan walau sinkron kalender gagal.
      }
    }
    return request;
  },

  async saveVoucher(input: VoucherInput): Promise<Voucher> {
    await requireAdmin();
    const row = {
      code: input.code.trim().toUpperCase(),
      discount_type: input.discountType,
      value: Math.round(input.value),
      min_amount: Math.round(input.minAmount),
      is_active: input.isActive,
    };
    const result = input.id
      ? await db().from("vouchers").update(row).eq("id", input.id).select("*").single()
      : await db().from("vouchers").insert(row).select("*").single();
    if (result.error) {
      if (isMissingSchema(result.error, ["vouchers"])) {
        throw new Error("Fitur voucher memerlukan migrasi database 0010.");
      }
      if (result.error.code === "23505") throw new Error("Kode voucher sudah dipakai.");
      throw new Error(result.error.message || "Gagal menyimpan voucher.");
    }
    return mapVoucher(unwrap(result) as Row);
  },

  async deleteVoucher(id: string): Promise<void> {
    await requireAdmin();
    const { error } = await db().from("vouchers").delete().eq("id", id);
    if (error) {
      if (isMissingSchema(error, ["vouchers"])) {
        throw new Error("Fitur voucher memerlukan migrasi database 0010.");
      }
      throw new Error(error.message || "Gagal menghapus voucher.");
    }
  },

  async syncBookingCalendar(bookingId): Promise<SyncResult> {
    return invokeFn<SyncResult>("sync-calendar", { action: "sync", bookingId });
  },

  async getGoogleBusy(fromDate, toDate): Promise<GoogleBusyEvent[]> {
    const result = await invokeFn<{ events: GoogleBusyEvent[] }>("sync-calendar", { action: "busy", fromDate, toDate });
    return result.events ?? [];
  },

  async createExpense(input: ExpenseInput): Promise<Expense> {
    await requireOwner();
    let receiptPath: string | null = null;
    if (input.receiptFile) {
      receiptPath = `receipts/${crypto.randomUUID()}.${imageExtension(input.receiptFile)}`;
      await uploadToBucket(PROOF_BUCKET, receiptPath, input.receiptFile);
    }
    const data = await rpc<Row>("admin_create_expense", {
      p_date: input.date,
      p_description: input.description,
      p_amount: Math.round(input.amount),
      p_expense_account_id: input.expenseAccountId,
      p_payment_account_id: input.paymentAccountId,
      p_receipt_path: receiptPath,
    });
    return mapExpense(data);
  },

  async voidExpense(id) {
    await requireOwner();
    await rpc("admin_void_expense", { p_expense_id: id });
  },

  async saveAccount(input: AccountInput): Promise<Account> {
    await requireOwner();
    const data = await rpc<Row>("admin_save_account", {
      p_id: input.id ?? null,
      p_code: input.code,
      p_name: input.name,
      p_type: input.type,
      p_normal_balance: input.normalBalance,
      p_is_cash: input.isCash,
      p_is_active: input.isActive ?? true,
    });
    return mapAccount(data);
  },

  async toggleAccount(id, isActive) {
    await requireOwner();
    await rpc("admin_toggle_account", { p_id: id, p_is_active: isActive });
  },

  async createManualJournal(input: ManualJournalInput): Promise<Journal> {
    await requireOwner();
    const data = await rpc<Row>("admin_create_journal", {
      p_date: input.date,
      p_memo: input.memo,
      p_lines: input.lines.map((l) => ({ accountId: l.accountId, debit: l.debit, credit: l.credit, memo: l.memo ?? "" })),
    });
    return mapJournal(data);
  },

  async reverseJournal(journalId): Promise<Journal> {
    await requireOwner();
    const data = await rpc<Row>("admin_reverse_journal", { p_journal_id: journalId });
    return mapJournal(data);
  },

  async closePeriod(period) {
    await requireOwner();
    await rpc("admin_close_period", { p_period: period });
  },

  async uploadAsset(kind, blob) {
    await requireAdmin();
    const path = `${kind}/${crypto.randomUUID()}.${imageExtension(blob)}`;
    await uploadToBucket(GALLERY_BUCKET, path, blob);
    return db().storage.from(GALLERY_BUCKET).getPublicUrl(path).data.publicUrl;
  },
};


