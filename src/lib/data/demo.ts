import type { AvailabilityRequest, Backend, SyncResult } from "@/lib/backend";
import { assertPeriodOpen, nextJournalNumber, validateJournalLines } from "@/lib/accounting";
import {
  bookingCode,
  calculateDue,
  calculateTotal,
  collectBusyIntervals,
  derivePaymentStatus,
  getRangeAvailability,
  normalizeBookingLocation,
  validateServicePricing,
} from "@/lib/booking";
import { validateProfileInput } from "@/lib/profile";
import { addMinutes, localDateTimeToIso, toDateKey, todayDateKey } from "@/lib/time";
import { normalizePhone, slugify, uid } from "@/lib/utils";
import type {
  Account,
  AccountInput,
  AdminData,
  AdminSession,
  AdminSettings,
  AdminSnapshot,
  Booking,
  BookingWithPayments,
  CompleteBookingInput,
  CreateBookingInput,
  CreateBookingResult,
  CustomerNote,
  DayAvailability,
  Expense,
  ExpenseInput,
  GalleryCategory,
  GalleryCategoryInput,
  GalleryItem,
  GalleryItemInput,
  GoogleBusyEvent,
  Journal,
  JournalSource,
  ManualJournalInput,
  Payment,
  PaymentKind,
  PaymentMethod,
  PublicData,
  PushSubscriptionPayload,
  RecordPaymentInput,
  Review,
  ReviewInput,
  Service,
  ServiceInput,
  SiteSettings,
  SubmitReviewInput,
  TimeBlock,
  WeeklyHour,
} from "@/lib/types";
import { emitChange, onLocalChange } from "./events";
import { DEMO_ACCOUNT_IDS, SEED_SERVICES, createDemoGoogleBusy, createSeedState } from "./seed";

const STATE_KEY = "aliyya.demo.state.v2";
const SESSION_KEY = "aliyya.demo.session.v1";
const GOOGLE_KEY = "aliyya.demo.google.v1";

function hasStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function readGoogleBusy(): GoogleBusyEvent[] {
  if (!hasStorage()) return [];
  const raw = window.localStorage.getItem(GOOGLE_KEY);
  if (raw) {
    try {
      return JSON.parse(raw) as GoogleBusyEvent[];
    } catch {
      // fall through to fresh sample data
    }
  }
  const busy = createDemoGoogleBusy(new Date());
  window.localStorage.setItem(GOOGLE_KEY, JSON.stringify(busy));
  return busy;
}

function loadState(): AdminData {
  if (!hasStorage()) return createSeedState(new Date());
  const raw = window.localStorage.getItem(STATE_KEY);
  if (!raw) {
    const seeded = createSeedState(new Date());
    saveState(seeded);
    return seeded;
  }
  const state = JSON.parse(raw) as AdminData;
  if (!Array.isArray(state.reviews)) state.reviews = [];
  if (!Array.isArray(state.customerNotes)) state.customerNotes = [];
  for (const booking of state.bookings) {
    booking.locationType = booking.locationType === "onsite" ? "onsite" : "studio";
    booking.eventAddress = typeof booking.eventAddress === "string" ? booking.eventAddress : "";
    booking.eventMapsUrl = typeof booking.eventMapsUrl === "string" ? booking.eventMapsUrl : "";
    booking.peopleCount = typeof booking.peopleCount === "number" ? booking.peopleCount : null;
  }
  sweepExpired(state);
  return state;
}

function saveState(state: AdminData) {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    throw new Error(
      "Penyimpanan browser penuh. Hapus beberapa foto galeri atau gambar bukti di mode demo, lalu coba lagi.",
    );
  }
}

function sweepExpired(state: AdminData) {
  const now = new Date();
  let changed = false;
  for (const booking of state.bookings) {
    if (booking.status !== "pending_payment" || !booking.holdExpiresAt) continue;
    if (new Date(booking.holdExpiresAt).getTime() > now.getTime()) continue;
    booking.status = "expired";
    booking.holdExpiresAt = null;
    booking.updatedAt = now.toISOString();
    changed = true;
    for (const payment of state.payments) {
      if (payment.bookingId === booking.id && payment.status === "pending") {
        payment.status = "rejected";
        payment.rejectionReason = "Kedaluwarsa: batas waktu pembayaran habis.";
      }
    }
  }
  if (changed) saveState(state);
}

function getSessionSync(): AdminSession | null {
  if (!hasStorage()) return null;
  const raw = window.localStorage.getItem(SESSION_KEY);
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as AdminSession;
    return { ...session, role: session.role === "staff" ? "staff" : "owner" };
  } catch {
    return null;
  }
}

function requireSession(): AdminSession {
  const session = getSessionSync();
  if (!session) throw new Error("Sesi admin berakhir. Silakan masuk kembali.");
  return session;
}

function requireOwner(): AdminSession {
  const session = requireSession();
  if (session.role !== "owner") throw new Error("Aksi ini hanya untuk owner.");
  return session;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Gagal membaca file."));
    reader.readAsDataURL(blob);
  });
}

function resolveServiceForBooking(state: AdminData, serviceId: string, quoteToken?: string | null): Service | null {
  const service = state.services.find((s) => s.id === serviceId);
  if (!service || !service.isActive) return null;
  if (service.isPublic) return service;
  if (quoteToken && service.quoteToken === quoteToken) return service;
  return null;
}

function defaultCashAccount(state: AdminData): string {
  const bank = state.settings.bankAccounts.find((b) => b.isActive);
  return bank?.accountingAccountId ?? DEMO_ACCOUNT_IDS.bank;
}

function accountIsCash(state: AdminData, accountId: string): Account {
  const account = state.accounts.find((a) => a.id === accountId);
  if (!account) throw new Error("Akun kas/bank tidak ditemukan.");
  if (!account.isCash || !account.isActive) throw new Error("Pilih akun kas/bank yang aktif.");
  return account;
}

function pushJournal(
  state: AdminData,
  input: {
    date: string;
    memo: string;
    source: JournalSource;
    sourceId?: string | null;
    reversalOf?: string | null;
    lines: Array<{ accountId: string; debit: number; credit: number; memo?: string }>;
    createdBy: string;
    createdAt?: string;
  },
): Journal {
  assertPeriodOpen(input.date, state.closedPeriods);
  const lines = validateJournalLines(input.lines);
  for (const line of lines) {
    if (!state.accounts.some((a) => a.id === line.accountId)) {
      throw new Error("Akun jurnal tidak ditemukan.");
    }
  }
  const journal: Journal = {
    id: uid(),
    number: nextJournalNumber(input.date, state.journals),
    date: input.date,
    memo: input.memo.trim(),
    source: input.source,
    sourceId: input.sourceId ?? null,
    reversalOf: input.reversalOf ?? null,
    createdAt: input.createdAt ?? new Date().toISOString(),
    createdBy: input.createdBy,
  };
  state.journals.push(journal);
  for (const line of lines) {
    state.journalLines.push({
      id: uid(),
      journalId: journal.id,
      accountId: line.accountId,
      debit: line.debit,
      credit: line.credit,
      memo: line.memo || journal.memo,
    });
  }
  return journal;
}

function requireAccountKey(state: AdminData, key: string): Account {
  const account = state.accounts.find((a) => a.systemKey === key);
  if (!account) throw new Error(`Akun sistem '${key}' belum tersedia.`);
  return account;
}

function todayKeyNow(): string {
  return todayDateKey(new Date());
}

/* ---------------------------- Public read helpers --------------------------- */

function buildPublicData(state: AdminData): PublicData {
  const settings: SiteSettings = { ...state.settings };
  return {
    settings: clone(settings),
    services: clone(
      state.services.filter((s) => s.isActive && s.isPublic).sort((a, b) => a.sortOrder - b.sortOrder),
    ),
    galleryCategories: clone([...state.galleryCategories].sort((a, b) => a.sortOrder - b.sortOrder)),
    galleryItems: clone(
      state.galleryItems.filter((i) => i.isPublished).sort((a, b) => a.sortOrder - b.sortOrder),
    ),
    weeklyHours: clone(state.weeklyHours),
    reviews: clone(
      state.reviews
        .filter((r) => r.isPublished)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    ),
  };
}

function cleanReview(input: { name: string; rating: number; comment: string; serviceName?: string }) {
  const name = input.name.trim();
  const comment = input.comment.trim();
  const serviceName = (input.serviceName ?? "").trim();
  const rating = Number(input.rating);
  if (name.length < 2 || name.length > 80) throw new Error("Nama minimal 2 karakter dan maksimal 80 karakter.");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new Error("Rating harus 1 sampai 5.");
  if (comment.length < 5 || comment.length > 1000) throw new Error("Ulasan minimal 5 karakter dan maksimal 1000 karakter.");
  if (serviceName.length > 80) throw new Error("Nama layanan maksimal 80 karakter.");
  return { name, comment, serviceName, rating };
}

function buildAvailability(state: AdminData, input: AvailabilityRequest, now = new Date()): DayAvailability[] {
  const service = resolveServiceForBooking(state, input.serviceId, input.quoteToken);
  if (!service) throw new Error("Layanan tidak ditemukan atau sudah tidak aktif.");
  const nowIso = now.toISOString();
  const days = Math.min(31, Math.max(1, Math.round(input.days)));
  const busy = collectBusyIntervals({
    bookings: state.bookings,
    timeBlocks: state.timeBlocks,
    googleBusy: readGoogleBusy(),
    nowIso,
  });
  return getRangeAvailability({
    fromDate: input.fromDate,
    days,
    service,
    hours: input.hours,
    weeklyHours: state.weeklyHours,
    busy,
    now,
  });
}

/* --------------------------------- Backend --------------------------------- */

export const demoBackend: Backend = {
  mode: "demo",
  isDemo: true,

  async getPublicData() {
    return buildPublicData(loadState());
  },

  async getQuoteService(quoteToken) {
    const state = loadState();
    const service = state.services.find(
      (s) => s.isActive && !s.isPublic && s.quoteToken === quoteToken,
    );
    return service ? clone(service) : null;
  },

  async getAvailability(input) {
    return buildAvailability(loadState(), input).map((day) => ({
      ...day,
      slots: day.slots.map((s) => ({ ...s })),
    }));
  },

  async createBooking(input: CreateBookingInput): Promise<CreateBookingResult> {
    const state = loadState();
    const service = resolveServiceForBooking(state, input.serviceId, input.quoteToken);
    if (!service) throw new Error("Layanan tidak ditemukan atau sudah tidak aktif.");
    const name = input.customerName.trim();
    const phone = input.customerPhone.trim();
    if (name.length < 2) throw new Error("Nama minimal 2 karakter.");
    if (!/^(\+?62|0)8[1-9][0-9]{6,11}$/.test(phone.replace(/[\s-]/g, ""))) {
      throw new Error("Nomor WhatsApp tidak valid. Contoh: 081234567890.");
    }
    const notes = (input.notes ?? "").trim().slice(0, 500);
    const location = normalizeBookingLocation(input);
    const now = new Date();
    const startMs = new Date(input.startAt).getTime();
    if (!Number.isFinite(startMs)) throw new Error("Jadwal tidak valid.");
    if (startMs <= now.getTime()) throw new Error("Jadwal harus di masa depan.");

    const dateKey = toDateKey(input.startAt);
    const days = buildAvailability(
      state,
      { serviceId: service.id, quoteToken: input.quoteToken, fromDate: dateKey, days: 1, hours: input.hours },
      now,
    );
    if (!days[0].isOpen) throw new Error("Tanggal tersebut tutup.");
    const slot = days[0].slots.find((s) => new Date(s.startAt).getTime() === startMs);
    if (!slot) throw new Error("Jadwal yang dipilih sudah tidak tersedia. Silakan pilih jam lain.");

    const hours = service.mode === "hourly" ? (input.hours ?? service.minHours) : null;
    const total = calculateTotal(service, hours, location.peopleCount);
    const useDp = service ? state.settings.dpEnabled && input.paymentOption === "dp" : false;
    const option = useDp ? "dp" : "full";
    const dueInfo = calculateDue(total, option, state.settings.dpEnabled, state.settings.dpPercent);
    const nowIso = now.toISOString();

    const booking: Booking = {
      id: uid(),
      code: bookingCode(now),
      lookupToken: uid().replace(/-/g, ""),
      serviceId: service.id,
      serviceName: service.name,
      serviceMode: service.mode,
      startAt: localDateTimeToIso(dateKey, slot.label),
      endAt: slot.endAt,
      bufferMinutes: service.bufferMinutes,
      hours,
      totalAmount: total,
      paymentOption: option,
      dpPercent: dueInfo.appliedDpPercent,
      amountDue: dueInfo.due,
      amountPaid: 0,
      status: "pending_payment",
      paymentStatus: "unpaid",
      customerName: name,
      customerPhone: phone,
      notes,
      locationType: location.locationType,
      eventAddress: location.eventAddress,
      eventMapsUrl: location.eventMapsUrl,
      peopleCount: location.peopleCount,
      holdExpiresAt: addMinutes(nowIso, state.settings.holdMinutes),
      googleEventId: null,
      calendarSyncStatus: "not_synced",
      calendarSyncError: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      completedAt: null,
    };
    const payment: Payment = {
      id: uid(),
      bookingId: booking.id,
      kind: option === "dp" ? "dp" : "full",
      amount: dueInfo.due,
      method: "transfer",
      accountingAccountId: defaultCashAccount(state),
      proofUrl: null,
      proofPath: null,
      proofNote: "",
      status: "pending",
      rejectionReason: null,
      verifiedAt: null,
      createdAt: nowIso,
    };
    state.bookings.push(booking);
    state.payments.push(payment);
    saveState(state);
    return clone({ booking, payment });
  },

  async getBookingByToken(token): Promise<BookingWithPayments | null> {
    if (!token) return null;
    const state = loadState();
    const booking = state.bookings.find((b) => b.lookupToken === token);
    if (!booking) return null;
    return clone({
      booking,
      payments: state.payments.filter((p) => p.bookingId === booking.id),
      service: state.services.find((s) => s.id === booking.serviceId) ?? null,
      settings: { ...state.settings },
    });
  },

  async submitProof(token, paymentId, input) {
    const state = loadState();
    const booking = state.bookings.find((b) => b.lookupToken === token);
    if (!booking) throw new Error("Link status booking tidak ditemukan.");
    const now = new Date();
    if (booking.status === "expired" || (booking.status === "pending_payment" && booking.holdExpiresAt && new Date(booking.holdExpiresAt).getTime() <= now.getTime())) {
      throw new Error("Waktu penahanan slot sudah habis. Silakan buat booking baru.");
    }
    if (booking.status !== "pending_payment" && booking.status !== "awaiting_verification") {
      throw new Error("Booking ini tidak sedang menunggu pembayaran.");
    }
    if (!input.proofFile && !(input.proofNote ?? "").trim()) {
      throw new Error("Unggah foto bukti bayar atau tulis keterangan pembayaran.");
    }
    let payment = paymentId
      ? state.payments.find((p) => p.id === paymentId && p.bookingId === booking.id && p.status === "pending")
      : state.payments.find((p) => p.bookingId === booking.id && p.status === "pending");
    if (!payment) {
      payment = {
        id: uid(),
        bookingId: booking.id,
        kind: booking.paymentOption === "dp" ? "dp" : "full",
        amount: booking.amountDue,
        method: input.method,
        accountingAccountId: defaultCashAccount(state),
        proofUrl: null,
        proofPath: null,
        proofNote: "",
        status: "pending",
        rejectionReason: null,
        verifiedAt: null,
        createdAt: now.toISOString(),
      };
      state.payments.push(payment);
    }
    payment.method = input.method;
    payment.amount = booking.amountDue;
    payment.proofNote = (input.proofNote ?? "").trim().slice(0, 400);
    payment.rejectionReason = null;
    if (input.proofFile) payment.proofUrl = await blobToDataUrl(input.proofFile);
    booking.status = "awaiting_verification";
    booking.paymentStatus = "awaiting_verification";
    booking.updatedAt = now.toISOString();
    saveState(state);
  },

  async submitReview(input: SubmitReviewInput) {
    const state = loadState();
    const clean = cleanReview(input);
    const now = new Date().toISOString();
    const review: Review = {
      id: uid(),
      ...clean,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    };
    state.reviews.push(review);
    saveState(state);
  },

  subscribe(listener) {
    const offLocal = onLocalChange(listener);
    if (!hasStorage()) return offLocal;
    const onStorage = (event: StorageEvent) => {
      if (event.key === STATE_KEY || event.key === GOOGLE_KEY) emitChange();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      offLocal();
      window.removeEventListener("storage", onStorage);
    };
  },

  async getSession() {
    return getSessionSync();
  },

  async login(email, password) {
    const cleanEmail = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) throw new Error("Format email tidak valid.");
    if (password.length < 6) throw new Error("Password minimal 6 karakter.");
    const session: AdminSession = { email: cleanEmail, isDemo: true, name: cleanEmail.split("@")[0], role: "owner" };
    if (hasStorage()) window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    return session;
  },

  async logout() {
    if (hasStorage()) window.localStorage.removeItem(SESSION_KEY);
  },

  async updateProfile(input): Promise<AdminSession> {
    const session = requireSession();
    const valid = validateProfileInput(input);
    const next: AdminSession = {
      ...session,
      role: session.role ?? "owner",
      email: valid.email,
      name: valid.name,
      avatarUrl: input.avatarUrl ?? null,
    };
    if (hasStorage()) window.localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    return next;
  },

  async adminSnapshot(): Promise<AdminSnapshot> {
    requireSession();
    const state = loadState();
    return clone({ ...state, googleBusy: readGoogleBusy() });
  },

  async getDataUsage() {
    requireSession();
    return { databaseBytes: 0 };
  },

  async saveCustomerNote(input): Promise<CustomerNote> {
    requireSession();
    const state = loadState();
    const phone = normalizePhone(input.phone);
    const notes = input.notes.trim().slice(0, 1000);
    if (phone.length < 8) throw new Error("Nomor WhatsApp pelanggan tidak valid.");
    const now = new Date().toISOString();
    if (!notes) {
      state.customerNotes = state.customerNotes.filter((note) => normalizePhone(note.phone) !== phone);
      saveState(state);
      return { id: "", phone, notes: "", updatedAt: now };
    }
    const existing = state.customerNotes.find((note) => normalizePhone(note.phone) === phone);
    if (existing) {
      existing.phone = phone;
      existing.notes = notes;
      existing.updatedAt = now;
      saveState(state);
      return clone(existing);
    }
    const note: CustomerNote = { id: uid(), phone, notes, updatedAt: now };
    state.customerNotes.push(note);
    saveState(state);
    return clone(note);
  },

  async savePushSubscription(input: PushSubscriptionPayload) {
    requireOwner();
    if (!/^https?:\/\//.test(input.endpoint)) throw new Error("Endpoint langganan notifikasi tidak valid.");
    if (!input.keys.p256dh || !input.keys.auth) throw new Error("Kunci langganan notifikasi tidak lengkap.");
  },

  async removePushSubscription(endpoint) {
    requireOwner();
    if (!endpoint) throw new Error("Endpoint langganan notifikasi tidak valid.");
  },

  async saveService(input: ServiceInput): Promise<Service> {
    requireSession();
    const state = loadState();
    const name = input.name.trim();
    const slug = slugify(input.slug || name);
    if (!name) throw new Error("Nama layanan wajib diisi.");
    if (!slug) throw new Error("Slug layanan wajib diisi.");
    if (state.services.some((s) => s.slug === slug && s.id !== input.id)) throw new Error("Slug sudah dipakai layanan lain.");
    const validationError = validateServicePricing(input);
    if (validationError) throw new Error(validationError);
    if (input.mode === "hourly" && !Number.isInteger(input.price)) throw new Error("Harga per jam harus bilangan bulat.");
    if (!input.category.trim()) throw new Error("Kategori wajib diisi.");
    if (!input.coverUrl.trim()) throw new Error("Foto sampul wajib diisi.");

    const quoteToken = input.isPublic ? null : input.quoteToken?.trim() || `q-${uid().slice(0, 8)}`;
    if (quoteToken && state.services.some((s) => s.quoteToken === quoteToken && s.id !== input.id)) {
      throw new Error("Token penawaran sudah dipakai. Buat token baru.");
    }

    if (input.id) {
      const existing = state.services.find((s) => s.id === input.id);
      if (!existing) throw new Error("Layanan tidak ditemukan.");
      Object.assign(existing, {
        name,
        slug,
        category: input.category.trim(),
        description: input.description.trim(),
        features: input.features.map((f) => f.trim()).filter(Boolean),
        mode: input.mode,
        price: Math.round(input.price),
        minHours: input.minHours,
        durationMinutes: input.durationMinutes,
        bufferMinutes: input.bufferMinutes,
        coverUrl: input.coverUrl.trim(),
        isPublic: input.isPublic,
        quoteToken,
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      });
      saveState(state);
      return clone(existing);
    }
    const service: Service = {
      id: uid(),
      name,
      slug,
      category: input.category.trim(),
      description: input.description.trim(),
      features: input.features.map((f) => f.trim()).filter(Boolean),
      mode: input.mode,
      price: Math.round(input.price),
      minHours: input.minHours,
      durationMinutes: input.durationMinutes,
      bufferMinutes: input.bufferMinutes,
      coverUrl: input.coverUrl.trim(),
      isPublic: input.isPublic,
      quoteToken,
      isActive: input.isActive,
      sortOrder: input.sortOrder || state.services.length + 1,
    };
    state.services.push(service);
    saveState(state);
    return clone(service);
  },

  async deleteService(id) {
    requireSession();
    const state = loadState();
    if (state.bookings.some((b) => b.serviceId === id)) {
      throw new Error("Layanan sudah punya riwayat booking. Nonaktifkan saja agar riwayat tetap aman.");
    }
    state.services = state.services.filter((s) => s.id !== id);
    saveState(state);
  },

  async saveGalleryCategory(input: GalleryCategoryInput): Promise<GalleryCategory> {
    requireSession();
    const state = loadState();
    const name = input.name.trim();
    const slug = slugify(input.slug || name);
    if (!name || !slug) throw new Error("Nama dan slug kategori wajib diisi.");
    if (state.galleryCategories.some((c) => c.slug === slug && c.id !== input.id)) throw new Error("Slug kategori sudah dipakai.");
    if (input.id) {
      const existing = state.galleryCategories.find((c) => c.id === input.id);
      if (!existing) throw new Error("Kategori tidak ditemukan.");
      Object.assign(existing, { name, slug, description: input.description.trim(), sortOrder: input.sortOrder });
      saveState(state);
      return clone(existing);
    }
    const category: GalleryCategory = {
      id: uid(),
      name,
      slug,
      description: input.description.trim(),
      sortOrder: input.sortOrder || state.galleryCategories.length + 1,
    };
    state.galleryCategories.push(category);
    saveState(state);
    return clone(category);
  },

  async deleteGalleryCategory(id) {
    requireSession();
    const state = loadState();
    if (state.galleryItems.some((i) => i.categoryId === id)) {
      throw new Error("Kategori masih berisi foto. Pindahkan atau hapus fotonya dulu.");
    }
    state.galleryCategories = state.galleryCategories.filter((c) => c.id !== id);
    saveState(state);
  },

  async saveGalleryItem(input: GalleryItemInput): Promise<GalleryItem> {
    requireSession();
    const state = loadState();
    if (!state.galleryCategories.some((c) => c.id === input.categoryId)) throw new Error("Kategori galeri tidak ditemukan.");
    if (!input.imageUrl.trim()) throw new Error("Foto galeri wajib diisi.");
    if (!input.altText.trim()) throw new Error("Teks alternatif wajib diisi untuk aksesibilitas.");
    const data = {
      categoryId: input.categoryId,
      imageUrl: input.imageUrl.trim(),
      thumbUrl: input.thumbUrl.trim() || input.imageUrl.trim(),
      altText: input.altText.trim(),
      caption: input.caption.trim(),
      sortOrder: input.sortOrder,
      isPublished: input.isPublished,
    };
    if (input.id) {
      const existing = state.galleryItems.find((i) => i.id === input.id);
      if (!existing) throw new Error("Foto galeri tidak ditemukan.");
      Object.assign(existing, data);
      saveState(state);
      return clone(existing);
    }
    const item: GalleryItem = { id: uid(), ...data };
    state.galleryItems.push(item);
    saveState(state);
    return clone(item);
  },

  async deleteGalleryItem(id) {
    requireSession();
    const state = loadState();
    state.galleryItems = state.galleryItems.filter((i) => i.id !== id);
    saveState(state);
  },

  async saveReview(input: ReviewInput): Promise<Review> {
    requireSession();
    const state = loadState();
    const clean = cleanReview(input);
    const now = new Date().toISOString();
    if (input.id) {
      const existing = state.reviews.find((r) => r.id === input.id);
      if (!existing) throw new Error("Ulasan tidak ditemukan.");
      Object.assign(existing, clean, { isPublished: input.isPublished, updatedAt: now });
      saveState(state);
      return clone(existing);
    }
    const review: Review = {
      id: uid(),
      ...clean,
      isPublished: input.isPublished,
      createdAt: now,
      updatedAt: now,
    };
    state.reviews.push(review);
    saveState(state);
    return clone(review);
  },

  async deleteReview(id) {
    requireSession();
    const state = loadState();
    if (!state.reviews.some((r) => r.id === id)) throw new Error("Ulasan tidak ditemukan.");
    state.reviews = state.reviews.filter((r) => r.id !== id);
    saveState(state);
  },

  async saveSettings(settings: AdminSettings): Promise<AdminSettings> {
    requireOwner();
    const state = loadState();
    if (!settings.brandName.trim()) throw new Error("Nama brand wajib diisi.");
    if (!/^\d{1,3}$/.test(String(settings.dpPercent)) || settings.dpPercent < 1 || settings.dpPercent > 99) {
      throw new Error("Persentase DP harus 1 sampai 99.");
    }
    if (!Number.isInteger(settings.holdMinutes) || settings.holdMinutes < 5 || settings.holdMinutes > 1440) {
      throw new Error("Batas waktu pembayaran harus 5 sampai 1440 menit.");
    }
    for (const bank of settings.bankAccounts) {
      if (!bank.bankName.trim() || !bank.accountNumber.trim() || !bank.accountHolder.trim()) {
        throw new Error("Lengkapi nama bank, nomor rekening, dan nama pemilik rekening.");
      }
      accountIsCash(state, bank.accountingAccountId);
    }
    const next: AdminSettings = {
      ...settings,
      brandName: settings.brandName.trim(),
      whatsapp: settings.whatsapp.trim(),
      dpPercent: Math.round(settings.dpPercent),
      holdMinutes: Math.round(settings.holdMinutes),
      bankAccounts: settings.bankAccounts.map((b) => ({ ...b, id: b.id || uid() })),
    };
    state.settings = next;
    saveState(state);
    return clone(next);
  },

  async saveWeeklyHours(hours: WeeklyHour[]) {
    requireOwner();
    const state = loadState();
    if (hours.length !== 7) throw new Error("Jadwal mingguan harus berisi 7 hari.");
    for (const day of hours) {
      if (!/^\d{2}:\d{2}$/.test(day.openTime) || !/^\d{2}:\d{2}$/.test(day.closeTime)) {
        throw new Error("Format jam harus HH:MM.");
      }
      if (day.isOpen && day.openTime >= day.closeTime) throw new Error("Jam buka harus lebih awal dari jam tutup.");
    }
    state.weeklyHours = hours
      .map((h) => ({ ...h }))
      .sort((a, b) => a.weekday - b.weekday);
    saveState(state);
  },

  async saveTimeBlock(input): Promise<TimeBlock> {
    requireSession();
    const state = loadState();
    if (!input.reason.trim()) throw new Error("Alasan blok waktu wajib diisi.");
    if (new Date(input.endAt).getTime() <= new Date(input.startAt).getTime()) {
      throw new Error("Waktu selesai harus setelah waktu mulai.");
    }
    if (input.id) {
      const existing = state.timeBlocks.find((b) => b.id === input.id);
      if (!existing) throw new Error("Blok waktu tidak ditemukan.");
      Object.assign(existing, { startAt: input.startAt, endAt: input.endAt, reason: input.reason.trim() });
      saveState(state);
      return clone(existing);
    }
    const block: TimeBlock = { id: uid(), startAt: input.startAt, endAt: input.endAt, reason: input.reason.trim() };
    state.timeBlocks.push(block);
    saveState(state);
    return clone(block);
  },

  async deleteTimeBlock(id) {
    requireSession();
    const state = loadState();
    state.timeBlocks = state.timeBlocks.filter((b) => b.id !== id);
    saveState(state);
  },

  async verifyPayment(paymentId, input) {
    const session = requireSession();
    const state = loadState();
    const payment = state.payments.find((p) => p.id === paymentId);
    if (!payment) throw new Error("Pembayaran tidak ditemukan.");
    if (payment.status !== "pending") throw new Error("Pembayaran ini sudah diproses.");
    const booking = state.bookings.find((b) => b.id === payment.bookingId);
    if (!booking) throw new Error("Booking tidak ditemukan.");
    if (["cancelled", "expired", "rejected"].includes(booking.status)) {
      throw new Error("Booking sudah tidak aktif. Pembayaran tidak bisa diverifikasi.");
    }
    if (!(input.method in { transfer: 1, qris: 1, cash: 1 })) throw new Error("Metode pembayaran tidak valid.");
    const account = accountIsCash(state, input.accountingAccountId);
    const now = new Date();
    const date = toDateKey(now);
    const deposit = requireAccountKey(state, "customer_deposit");
    const receivable = requireAccountKey(state, "accounts_receivable");
    const isSettlement = payment.kind === "settlement" || booking.status === "completed";
    const amount = payment.amount;
    if (isSettlement) {
      const outstanding = booking.totalAmount - booking.amountPaid;
      if (amount > outstanding) throw new Error("Nominal pembayaran melebihi sisa tagihan.");
    } else if (booking.amountPaid + amount > booking.totalAmount) {
      throw new Error("Nominal pembayaran melebihi total tagihan.");
    }

    const label = isSettlement ? "Pelunasan" : payment.kind === "dp" ? "DP" : "Pembayaran";
    pushJournal(state, {
      date,
      memo: `${label} ${booking.serviceName} · ${booking.customerName} (${booking.code})`,
      source: "payment",
      sourceId: payment.id,
      createdBy: session.email,
      lines: [
        { accountId: account.id, debit: amount, credit: 0, memo: `Kas masuk via ${account.name}` },
        {
          accountId: isSettlement ? receivable.id : deposit.id,
          debit: 0,
          credit: amount,
          memo: isSettlement ? "Pelunasan piutang usaha" : "Uang muka pelanggan",
        },
      ],
    });

    payment.status = "verified";
    payment.method = input.method;
    payment.accountingAccountId = account.id;
    payment.verifiedAt = now.toISOString();
    payment.rejectionReason = null;
    booking.amountPaid += amount;
    booking.updatedAt = now.toISOString();
    if (isSettlement) {
      booking.paymentStatus = booking.amountPaid >= booking.totalAmount ? "paid" : "dp_paid";
    } else {
      booking.status = "confirmed";
      booking.holdExpiresAt = null;
      booking.paymentStatus = derivePaymentStatus(booking, booking.amountPaid, false);
    }
    saveState(state);
  },

  async rejectPayment(paymentId, reason) {
    requireSession();
    const state = loadState();
    const cleanReason = reason.trim();
    if (cleanReason.length < 3) throw new Error("Tulis alasan penolakan minimal 3 karakter.");
    const payment = state.payments.find((p) => p.id === paymentId);
    if (!payment) throw new Error("Pembayaran tidak ditemukan.");
    if (payment.status !== "pending") throw new Error("Pembayaran ini sudah diproses.");
    const booking = state.bookings.find((b) => b.id === payment.bookingId);
    payment.status = "rejected";
    payment.rejectionReason = cleanReason;
    payment.verifiedAt = null;
    if (booking) {
      const now = new Date();
      if (booking.status !== "completed") {
        if (booking.amountPaid === 0) {
          booking.status = "pending_payment";
          booking.paymentStatus = "unpaid";
          booking.holdExpiresAt = addMinutes(now.toISOString(), state.settings.holdMinutes);
        } else {
          booking.paymentStatus = booking.amountPaid >= booking.totalAmount ? "paid" : "dp_paid";
        }
        booking.updatedAt = now.toISOString();
      }
    }
    saveState(state);
  },

  async recordPayment(bookingId, input: RecordPaymentInput & { kind?: PaymentKind }): Promise<Payment> {
    const session = requireSession();
    const state = loadState();
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error("Booking tidak ditemukan.");
    if (["cancelled", "expired", "rejected"].includes(booking.status)) {
      throw new Error("Booking sudah tidak aktif.");
    }
    const amount = Math.round(input.amount);
    if (!Number.isInteger(amount) || amount <= 0) throw new Error("Nominal pembayaran harus lebih dari 0.");
    const account = accountIsCash(state, input.accountingAccountId);
    const now = new Date();
    const nowIso = now.toISOString();
    const date = toDateKey(now);
    const deposit = requireAccountKey(state, "customer_deposit");
    const receivable = requireAccountKey(state, "accounts_receivable");

    const completed = booking.status === "completed";
    const outstanding = booking.totalAmount - booking.amountPaid;
    if (amount > outstanding) {
      throw new Error(`Nominal melebihi sisa tagihan (${outstanding.toLocaleString("id-ID")} rupiah).`);
    }
    const kind: PaymentKind = completed ? "settlement" : booking.amountPaid + amount >= booking.totalAmount ? "full" : "dp";

    let proofUrl: string | null = null;
    if (input.proofFile) proofUrl = await blobToDataUrl(input.proofFile);
    const payment: Payment = {
      id: uid(),
      bookingId: booking.id,
      kind,
      amount,
      method: input.method,
      accountingAccountId: account.id,
      proofUrl,
      proofPath: null,
      proofNote: (input.proofNote ?? "").trim().slice(0, 400),
      status: "verified",
      rejectionReason: null,
      verifiedAt: nowIso,
      createdAt: nowIso,
    };
    state.payments.push(payment);

    pushJournal(state, {
      date,
      memo: `${completed ? "Pelunasan" : kind === "full" ? "Pembayaran lunas" : "Pembayaran"} ${booking.serviceName} · ${booking.customerName} (${booking.code})`,
      source: "payment",
      sourceId: payment.id,
      createdBy: session.email,
      lines: [
        { accountId: account.id, debit: amount, credit: 0, memo: `Kas masuk via ${account.name}` },
        {
          accountId: completed ? receivable.id : deposit.id,
          debit: 0,
          credit: amount,
          memo: completed ? "Pelunasan piutang usaha" : "Uang muka pelanggan",
        },
      ],
    });

    if (!completed) {
      // Supersede any unverified client proof so it does not linger in the verification queue.
      for (const p of state.payments) {
        if (p.bookingId === booking.id && p.id !== payment.id && p.status === "pending") {
          p.status = "rejected";
          p.rejectionReason = "Digantikan oleh pembayaran yang dicatat langsung oleh owner.";
        }
      }
      booking.status = "confirmed";
      booking.holdExpiresAt = null;
    }
    booking.amountPaid += amount;
    booking.paymentStatus = booking.amountPaid >= booking.totalAmount ? "paid" : "dp_paid";
    booking.updatedAt = nowIso;
    saveState(state);
    return clone(payment);
  },

  async completeBooking(bookingId, input?: CompleteBookingInput) {
    const session = requireSession();
    const state = loadState();
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error("Booking tidak ditemukan.");
    if (booking.status !== "confirmed") {
      throw new Error("Hanya booking terkonfirmasi yang bisa diselesaikan.");
    }
    if (booking.amountPaid > booking.totalAmount) throw new Error("Pembayaran melebihi total tagihan. Periksa kembali.");
    const now = new Date();
    const nowIso = now.toISOString();
    const date = toDateKey(now);
    const deposit = requireAccountKey(state, "customer_deposit");
    const revenue = requireAccountKey(state, "service_revenue");
    const paidPart = Math.min(booking.amountPaid, booking.totalAmount);
    const unpaidPart = booking.totalAmount - paidPart;
    const settlement = input?.settlement;
    const lines: Array<{ accountId: string; debit: number; credit: number; memo?: string }> = [];

    if (settlement) {
      if (unpaidPart <= 0) throw new Error("Booking ini sudah lunas. Selesaikan tanpa pelunasan.");
      const amount = Math.round(settlement.amount);
      if (amount !== unpaidPart) {
        throw new Error(`Pelunasan harus sebesar sisa tagihan (${unpaidPart.toLocaleString("id-ID")} rupiah).`);
      }
      if (!(settlement.method in { transfer: 1, qris: 1, cash: 1 })) throw new Error("Metode pembayaran tidak valid.");
      const cash = accountIsCash(state, settlement.accountingAccountId);
      for (const p of state.payments) {
        if (p.bookingId === booking.id && p.status === "pending") {
          p.status = "rejected";
          p.rejectionReason = "Digantikan oleh pelunasan langsung oleh owner.";
        }
      }
      const payment: Payment = {
        id: uid(),
        bookingId: booking.id,
        kind: "settlement",
        amount,
        method: settlement.method,
        accountingAccountId: cash.id,
        proofUrl: null,
        proofPath: null,
        proofNote: "Pelunasan saat jasa selesai",
        status: "verified",
        rejectionReason: null,
        verifiedAt: nowIso,
        createdAt: nowIso,
      };
      state.payments.push(payment);
      lines.push({ accountId: cash.id, debit: amount, credit: 0, memo: `Kas masuk via ${cash.name}` });
      if (paidPart > 0) lines.push({ accountId: deposit.id, debit: paidPart, credit: 0, memo: "Uang muka diakui sebagai pendapatan" });
      booking.amountPaid = booking.totalAmount;
      booking.paymentStatus = "paid";
    } else {
      const receivable = requireAccountKey(state, "accounts_receivable");
      if (paidPart > 0) lines.push({ accountId: deposit.id, debit: paidPart, credit: 0, memo: "Uang muka diakui sebagai pendapatan" });
      if (unpaidPart > 0) lines.push({ accountId: receivable.id, debit: unpaidPart, credit: 0, memo: "Piutang usaha atas sisa pembayaran" });
      booking.paymentStatus = booking.amountPaid >= booking.totalAmount ? "paid" : booking.amountPaid > 0 ? "dp_paid" : "unpaid";
    }
    lines.push({ accountId: revenue.id, debit: 0, credit: booking.totalAmount, memo: "Pengakuan pendapatan jasa" });

    pushJournal(state, {
      date,
      memo: `Pengakuan pendapatan ${booking.serviceName} · ${booking.customerName} (${booking.code})`,
      source: "revenue",
      sourceId: booking.id,
      createdBy: session.email,
      lines,
    });
    booking.status = "completed";
    booking.completedAt = nowIso;
    booking.updatedAt = nowIso;
    booking.holdExpiresAt = null;
    saveState(state);
  },

  async cancelBooking(bookingId, opts) {
    const session = requireSession();
    const state = loadState();
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error("Booking tidak ditemukan.");
    if (booking.status === "completed") {
      throw new Error("Booking selesai tidak bisa dibatalkan. Gunakan jurnal balik untuk koreksi pendapatan.");
    }
    if (booking.status === "cancelled" || booking.status === "expired") throw new Error("Booking sudah tidak aktif.");
    const now = new Date();
    const nowIso = now.toISOString();
    if (booking.amountPaid > 0 && opts.refundAccountId) {
      const cash = accountIsCash(state, opts.refundAccountId);
      const deposit = requireAccountKey(state, "customer_deposit");
      pushJournal(state, {
        date: toDateKey(now),
        memo: `Refund pembatalan ${booking.serviceName} · ${booking.customerName} (${booking.code})`,
        source: "reversal",
        sourceId: booking.id,
        createdBy: session.email,
        lines: [
          { accountId: deposit.id, debit: booking.amountPaid, credit: 0, memo: "Pengembalian uang muka pelanggan" },
          { accountId: cash.id, debit: 0, credit: booking.amountPaid, memo: `Refund via ${cash.name}` },
        ],
      });
    }
    for (const p of state.payments) {
      if (p.bookingId === booking.id && p.status === "pending") {
        p.status = "rejected";
        p.rejectionReason = "Booking dibatalkan oleh owner.";
      }
    }
    booking.status = "cancelled";
    booking.holdExpiresAt = null;
    booking.updatedAt = nowIso;
    saveState(state);
  },

  async syncBookingCalendar(bookingId): Promise<SyncResult> {
    requireSession();
    const state = loadState();
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) throw new Error("Booking tidak ditemukan.");
    if (booking.status !== "confirmed" && booking.status !== "completed") {
      throw new Error("Hanya booking terkonfirmasi yang disinkronkan ke Google Calendar.");
    }
    booking.googleEventId = `demo-gcal-${booking.id.slice(0, 8)}`;
    booking.calendarSyncStatus = "synced";
    booking.calendarSyncError = null;
    booking.updatedAt = new Date().toISOString();
    saveState(state);
    return { googleEventId: booking.googleEventId, status: "synced" };
  },

  async getGoogleBusy(fromDate, toDate) {
    return readGoogleBusy().filter((event) => {
      const key = toDateKey(event.startAt);
      return key >= fromDate && key <= toDate;
    });
  },

  async createExpense(input: ExpenseInput): Promise<Expense> {
    const session = requireOwner();
    const state = loadState();
    const description = input.description.trim();
    const amount = Math.round(input.amount);
    if (!description) throw new Error("Deskripsi beban wajib diisi.");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error("Tanggal beban tidak valid.");
    if (!Number.isInteger(amount) || amount <= 0) throw new Error("Nominal beban harus lebih dari 0.");
    const expenseAccount = state.accounts.find((a) => a.id === input.expenseAccountId);
    if (!expenseAccount || expenseAccount.type !== "expense" || !expenseAccount.isActive) {
      throw new Error("Pilih akun beban yang aktif.");
    }
    const cash = accountIsCash(state, input.paymentAccountId);
    const now = new Date();
    let receiptUrl: string | null = null;
    if (input.receiptFile) receiptUrl = await blobToDataUrl(input.receiptFile);
    const expenseId = uid();
    const journal = pushJournal(state, {
      date: input.date,
      memo: `Beban: ${description}`,
      source: "expense",
      sourceId: expenseId,
      createdBy: session.email,
      lines: [
        { accountId: expenseAccount.id, debit: amount, credit: 0, memo: description },
        { accountId: cash.id, debit: 0, credit: amount, memo: `Dibayar via ${cash.name}` },
      ],
    });
    const expense: Expense = {
      id: expenseId,
      date: input.date,
      description,
      amount,
      expenseAccountId: expenseAccount.id,
      paymentAccountId: cash.id,
      receiptUrl,
      journalId: journal.id,
      status: "posted",
      createdAt: now.toISOString(),
    };
    state.expenses.push(expense);
    saveState(state);
    return clone(expense);
  },

  async voidExpense(id) {
    const session = requireOwner();
    const state = loadState();
    const expense = state.expenses.find((e) => e.id === id);
    if (!expense) throw new Error("Beban tidak ditemukan.");
    if (expense.status === "void") throw new Error("Beban ini sudah dibatalkan.");
    const journal = state.journals.find((j) => j.id === expense.journalId);
    if (!journal) throw new Error("Jurnal beban tidak ditemukan.");
    if (state.journals.some((j) => j.reversalOf === journal.id)) throw new Error("Jurnal beban ini sudah pernah dibalik.");
    const originalLines = state.journalLines.filter((l) => l.journalId === journal.id);
    pushJournal(state, {
      date: todayKeyNow(),
      memo: `Pembatalan beban: ${expense.description}`,
      source: "reversal",
      sourceId: expense.id,
      reversalOf: journal.id,
      createdBy: session.email,
      lines: originalLines.map((l) => ({ accountId: l.accountId, debit: l.credit, credit: l.debit, memo: l.memo })),
    });
    expense.status = "void";
    saveState(state);
  },

  async saveAccount(input: AccountInput): Promise<Account> {
    requireOwner();
    const state = loadState();
    const code = input.code.trim();
    const name = input.name.trim();
    if (!/^[0-9]{3,6}$/.test(code)) throw new Error("Kode akun harus 3 sampai 6 digit angka.");
    if (!name) throw new Error("Nama akun wajib diisi.");
    if (state.accounts.some((a) => a.code === code && a.id !== input.id)) throw new Error("Kode akun sudah dipakai.");
    if (input.isCash && input.type !== "asset") throw new Error("Hanya akun aset yang bisa ditandai sebagai kas/bank.");
    if (input.id) {
      const existing = state.accounts.find((a) => a.id === input.id);
      if (!existing) throw new Error("Akun tidak ditemukan.");
      if (existing.systemKey && (existing.type !== input.type || existing.normalBalance !== input.normalBalance)) {
        throw new Error("Tipe dan saldo normal akun sistem tidak bisa diubah.");
      }
      if (existing.isCash && (!input.isCash || !input.isActive)) {
        throw new Error("Akun kas/bank sistem tidak bisa dinonaktifkan atau dilepas dari kas.");
      }
      Object.assign(existing, {
        code,
        name,
        type: input.type,
        normalBalance: input.normalBalance,
        isCash: input.isCash,
        isActive: input.isActive ?? existing.isActive,
      });
      saveState(state);
      return clone(existing);
    }
    const account: Account = {
      id: uid(),
      code,
      name,
      type: input.type,
      normalBalance: input.normalBalance,
      isCash: input.isCash,
      systemKey: null,
      isActive: input.isActive ?? true,
    };
    state.accounts.push(account);
    saveState(state);
    return clone(account);
  },

  async toggleAccount(id, isActive) {
    requireOwner();
    const state = loadState();
    const account = state.accounts.find((a) => a.id === id);
    if (!account) throw new Error("Akun tidak ditemukan.");
    if (account.systemKey && !isActive) throw new Error("Akun sistem tidak bisa dinonaktifkan.");
    if (account.isCash && !isActive) throw new Error("Akun kas/bank tidak bisa dinonaktifkan.");
    account.isActive = isActive;
    saveState(state);
  },

  async createManualJournal(input: ManualJournalInput): Promise<Journal> {
    const session = requireOwner();
    const state = loadState();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) throw new Error("Tanggal jurnal tidak valid.");
    if (input.memo.trim().length < 3) throw new Error("Memo jurnal minimal 3 karakter.");
    const journal = pushJournal(state, {
      date: input.date,
      memo: input.memo,
      source: "manual",
      createdBy: session.email,
      lines: input.lines,
    });
    saveState(state);
    return clone(journal);
  },

  async reverseJournal(journalId): Promise<Journal> {
    const session = requireOwner();
    const state = loadState();
    const original = state.journals.find((j) => j.id === journalId);
    if (!original) throw new Error("Jurnal tidak ditemukan.");
    if (original.source === "reversal") throw new Error("Jurnal balik tidak bisa dibalik lagi.");
    if (state.journals.some((j) => j.reversalOf === original.id)) throw new Error("Jurnal ini sudah memiliki jurnal balik.");
    const originalLines = state.journalLines.filter((l) => l.journalId === original.id);
    if (originalLines.length === 0) throw new Error("Jurnal asli tidak memiliki baris.");
    const reversal = pushJournal(state, {
      date: todayKeyNow(),
      memo: `Pembalikan ${original.number}: ${original.memo}`,
      source: "reversal",
      reversalOf: original.id,
      createdBy: session.email,
      lines: originalLines.map((l) => ({ accountId: l.accountId, debit: l.credit, credit: l.debit, memo: l.memo })),
    });
    saveState(state);
    return clone(reversal);
  },

  async closePeriod(period) {
    const session = requireOwner();
    const state = loadState();
    if (!/^\d{4}-\d{2}$/.test(period)) throw new Error("Format periode harus YYYY-MM.");
    if (state.closedPeriods.some((p) => p.period === period)) throw new Error("Periode ini sudah ditutup.");
    const current = todayKeyNow().slice(0, 7);
    if (period >= current) throw new Error("Hanya bulan yang sudah lewat yang bisa ditutup.");
    state.closedPeriods.push({ period, closedAt: new Date().toISOString(), closedBy: session.email });
    state.closedPeriods.sort((a, b) => a.period.localeCompare(b.period));
    saveState(state);
  },

  async uploadAsset(_kind, blob) {
    return blobToDataUrl(blob);
  },
};

/** Clears demo data (used by settings page reset action). */
export function resetDemoData() {
  if (!hasStorage()) return;
  window.localStorage.removeItem(STATE_KEY);
  window.localStorage.removeItem(GOOGLE_KEY);
  emitChange();
}

export function demoDataSummary() {
  if (!hasStorage()) return { bookings: 0, journals: 0 };
  const state = loadState();
  return { bookings: state.bookings.length, journals: state.journals.length };
}

// Re-exported for tests that want a deterministic seed without localStorage.
export const DEMO_SEED_SERVICES = SEED_SERVICES;
export type { DayAvailability, PaymentMethod };
