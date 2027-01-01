import type {
  Account,
  AccountInput,
  AdminSession,
  AdminSettings,
  AdminSnapshot,
  Booking,
  BookingBriefing,
  BookingBriefingInput,
  BookingRequest,
  BookingRequestInput,
  BookingWithPayments,
  CalendarSyncStatus,
  CompleteBookingInput,
  CreateBookingInput,
  CreateBookingResult,
  DataUsage,
  DayAvailability,
  Expense,
  ExpenseInput,
  GalleryCategory,
  GalleryCategoryInput,
  GalleryItem,
  GalleryItemInput,
  GoogleBusyEvent,
  Journal,
  CustomerNote,
  ManualBookingInput,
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
  UpdateBookingInput,
  UpdateProfileInput,
  Voucher,
  VoucherInput,
  WeeklyHour,
} from "./types";

export interface AvailabilityRequest {
  serviceId: string;
  quoteToken?: string | null;
  fromDate: string;
  days: number;
  hours?: number | null;
}

export type SyncResult = { googleEventId: string | null; status: CalendarSyncStatus; error?: string };

export interface Backend {
  mode: "demo" | "supabase";
  /** True when NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY are configured. */
  isDemo: boolean;

  // Public
  getPublicData(): Promise<PublicData>;
  getQuoteService(quoteToken: string): Promise<Service | null>;
  getAvailability(input: AvailabilityRequest): Promise<DayAvailability[]>;
  createBooking(input: CreateBookingInput): Promise<CreateBookingResult>;
  getBookingByToken(token: string): Promise<BookingWithPayments | null>;
  submitProof(token: string, paymentId: string | null, input: { method: PaymentMethod; proofFile?: Blob | null; proofNote?: string }): Promise<void>;
  submitReview(input: SubmitReviewInput): Promise<void>;
  submitBookingRequest(token: string, input: BookingRequestInput): Promise<BookingRequest>;
  saveBookingBriefing(token: string, input: BookingBriefingInput): Promise<BookingBriefing>;

  // Realtime invalidation (local actions + Supabase Realtime signal)
  subscribe(listener: () => void): () => void;

  // Auth
  getSession(): Promise<AdminSession | null>;
  login(email: string, password: string): Promise<AdminSession>;
  logout(): Promise<void>;
  updateProfile(input: UpdateProfileInput): Promise<AdminSession>;

  // Admin snapshot and data usage
  adminSnapshot(): Promise<AdminSnapshot>;
  getDataUsage(): Promise<DataUsage>;

  // Customers and notifications
  saveCustomerNote(input: { phone: string; notes: string }): Promise<CustomerNote>;
  savePushSubscription(input: PushSubscriptionPayload): Promise<void>;
  removePushSubscription(endpoint: string): Promise<void>;

  // Services
  saveService(input: ServiceInput): Promise<Service>;
  deleteService(id: string): Promise<void>;

  // Gallery
  saveGalleryCategory(input: GalleryCategoryInput): Promise<GalleryCategory>;
  deleteGalleryCategory(id: string): Promise<void>;
  saveGalleryItem(input: GalleryItemInput): Promise<GalleryItem>;
  deleteGalleryItem(id: string): Promise<void>;

  // Reviews
  saveReview(input: ReviewInput): Promise<Review>;
  deleteReview(id: string): Promise<void>;

  // Settings
  saveSettings(settings: AdminSettings): Promise<AdminSettings>;
  saveWeeklyHours(hours: WeeklyHour[]): Promise<void>;
  saveTimeBlock(input: { id?: string; startAt: string; endAt: string; reason: string }): Promise<TimeBlock>;
  deleteTimeBlock(id: string): Promise<void>;

  // Bookings and payments
  verifyPayment(paymentId: string, input: { accountingAccountId: string; method: PaymentMethod }): Promise<void>;
  rejectPayment(paymentId: string, reason: string): Promise<void>;
  recordPayment(bookingId: string, input: RecordPaymentInput & { kind?: PaymentKind }): Promise<Payment>;
  completeBooking(bookingId: string, input?: CompleteBookingInput): Promise<void>;
  cancelBooking(bookingId: string, opts: { refundAccountId?: string | null }): Promise<void>;
  createManualBooking(input: ManualBookingInput): Promise<Booking>;
  updateBooking(input: UpdateBookingInput): Promise<Booking>;
  resolveBookingRequest(id: string, action: "approve" | "reject", note?: string): Promise<BookingRequest>;
  saveVoucher(input: VoucherInput): Promise<Voucher>;
  deleteVoucher(id: string): Promise<void>;
  syncBookingCalendar(bookingId: string): Promise<SyncResult>;
  getGoogleBusy(fromDate: string, toDate: string): Promise<GoogleBusyEvent[]>;

  // Expenses
  createExpense(input: ExpenseInput): Promise<Expense>;
  voidExpense(id: string): Promise<void>;

  // Accounting
  saveAccount(input: AccountInput): Promise<Account>;
  toggleAccount(id: string, isActive: boolean): Promise<void>;
  createManualJournal(input: ManualJournalInput): Promise<Journal>;
  reverseJournal(journalId: string): Promise<Journal>;
  closePeriod(period: string): Promise<void>;

  // Assets (browser-compressed WebP Blob)
  uploadAsset(kind: "gallery" | "qris" | "hero" | "about" | "avatar", blob: Blob): Promise<string>;
}

export function publicSettings(settings: AdminSettings): SiteSettings {
  const { googleCalendarId: _googleCalendarId, ...rest } = settings;
  void _googleCalendarId;
  return rest;
}

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const HAS_SUPABASE = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
