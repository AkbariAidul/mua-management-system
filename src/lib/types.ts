export type UUID = string;

export type ServiceMode = "hourly" | "session";

export interface Service {
  id: UUID;
  name: string;
  slug: string;
  category: string;
  description: string;
  features: string[];
  mode: ServiceMode;
  /** Fixed price for session, rate per hour for hourly. Integer rupiah. */
  price: number;
  minHours: number;
  /** Service duration for session mode. Hourly mode derives duration from hours. */
  durationMinutes: number;
  bufferMinutes: number;
  coverUrl: string;
  isPublic: boolean;
  quoteToken: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface GalleryCategory {
  id: UUID;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export interface GalleryItem {
  id: UUID;
  categoryId: UUID;
  imageUrl: string;
  thumbUrl: string;
  altText: string;
  caption: string;
  sortOrder: number;
  isPublished: boolean;
}

export interface BankAccount {
  id: UUID;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  accountingAccountId: UUID;
  isActive: boolean;
  sortOrder: number;
}

export interface SiteSettings {
  brandName: string;
  tagline: string;
  whatsapp: string;
  email: string;
  address: string;
  mapsUrl: string;
  city: string;
  instagram: string;
  tiktok: string;
  heroImage: string;
  aboutImage: string;
  aboutText: string;
  qrisImageUrl: string;
  dpEnabled: boolean;
  dpPercent: number;
  holdMinutes: number;
  bankAccounts: BankAccount[];
  reminderMinutes: number[];
}

export interface AdminSettings extends SiteSettings {
  googleCalendarId: string;
}

export interface WeeklyHour {
  weekday: number; // 0 = Sunday ... 6 = Saturday
  isOpen: boolean;
  openTime: string; // HH:mm WITA
  closeTime: string;
}

export interface TimeBlock {
  id: UUID;
  startAt: string;
  endAt: string;
  reason: string;
}

export interface GoogleBusyEvent {
  startAt: string;
  endAt: string;
  title: string;
}

export type BookingStatus =
  | "pending_payment"
  | "awaiting_verification"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "expired"
  | "rejected";

export type PaymentOption = "full" | "dp";
export type PaymentStatus = "unpaid" | "awaiting_verification" | "dp_paid" | "paid";
export type PaymentMethod = "transfer" | "qris" | "cash";
export type PaymentKind = "full" | "dp" | "settlement";
export type PaymentRecordStatus = "pending" | "verified" | "rejected";
export type CalendarSyncStatus = "not_synced" | "synced" | "failed";
export type BookingLocationType = "studio" | "onsite";
export type AdminRole = "owner" | "staff";
export type BookingRequestType = "reschedule" | "cancel";
export type BookingRequestStatus = "pending" | "approved" | "rejected";
export type VoucherDiscountType = "percent" | "fixed";

export interface Booking {
  id: UUID;
  code: string;
  lookupToken: string;
  serviceId: UUID;
  serviceName: string;
  serviceMode: ServiceMode;
  startAt: string;
  endAt: string;
  bufferMinutes: number;
  hours: number | null;
  totalAmount: number;
  paymentOption: PaymentOption;
  dpPercent: number;
  amountDue: number;
  amountPaid: number;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  customerName: string;
  customerPhone: string;
  notes: string;
  locationType: BookingLocationType;
  eventAddress: string;
  eventMapsUrl: string;
  peopleCount: number | null;
  transportFee: number;
  addonFee: number;
  addonNote: string;
  manualDiscount: number;
  discountAmount: number;
  voucherCode: string;
  isManual: boolean;
  holdExpiresAt: string | null;
  googleEventId: string | null;
  calendarSyncStatus: CalendarSyncStatus;
  calendarSyncError: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface Payment {
  id: UUID;
  bookingId: UUID;
  kind: PaymentKind;
  amount: number;
  method: PaymentMethod;
  accountingAccountId: UUID;
  proofUrl: string | null;
  proofPath: string | null;
  proofNote: string;
  status: PaymentRecordStatus;
  rejectionReason: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export type AccountType = "asset" | "liability" | "equity" | "revenue" | "expense";
export type NormalBalance = "debit" | "credit";

export interface Account {
  id: UUID;
  code: string;
  name: string;
  type: AccountType;
  normalBalance: NormalBalance;
  isCash: boolean;
  systemKey: string | null;
  isActive: boolean;
}

export type JournalSource =
  | "payment"
  | "revenue"
  | "expense"
  | "manual"
  | "reversal"
  | "opening";

export interface Journal {
  id: UUID;
  number: string;
  date: string; // YYYY-MM-DD WITA
  memo: string;
  source: JournalSource;
  sourceId: string | null;
  reversalOf: UUID | null;
  createdAt: string;
  createdBy: string;
}

export interface JournalLine {
  id: UUID;
  journalId: UUID;
  accountId: UUID;
  debit: number;
  credit: number;
  memo: string;
}

export interface ClosedPeriod {
  period: string; // YYYY-MM
  closedAt: string;
  closedBy: string;
}

export interface Expense {
  id: UUID;
  date: string;
  description: string;
  amount: number;
  expenseAccountId: UUID;
  paymentAccountId: UUID;
  receiptUrl: string | null;
  journalId: UUID;
  status: "posted" | "void";
  createdAt: string;
}

export interface Review {
  id: UUID;
  name: string;
  rating: number;
  comment: string;
  serviceName: string;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewInput {
  id?: UUID;
  name: string;
  rating: number;
  comment: string;
  serviceName: string;
  isPublished: boolean;
}

export interface SubmitReviewInput {
  name: string;
  rating: number;
  comment: string;
  serviceName?: string;
}

export interface CustomerNote {
  id: UUID;
  phone: string;
  notes: string;
  updatedAt: string;
}

export interface BookingRequest {
  id: UUID;
  bookingId: UUID;
  type: BookingRequestType;
  status: BookingRequestStatus;
  requestedStartAt: string | null;
  reason: string;
  adminNote: string;
  createdAt: string;
  resolvedAt: string | null;
}

export interface BookingBriefing {
  bookingId: UUID;
  theme: string;
  skinCondition: string;
  allergies: string;
  outfit: string;
  preferredLook: string;
  notes: string;
  referenceUrls: string[];
  updatedAt: string;
}

export interface Voucher {
  id: UUID;
  code: string;
  discountType: VoucherDiscountType;
  value: number;
  minAmount: number;
  isActive: boolean;
  createdAt: string;
}

export interface AdminData {
  settings: AdminSettings;
  services: Service[];
  galleryCategories: GalleryCategory[];
  galleryItems: GalleryItem[];
  bookings: Booking[];
  payments: Payment[];
  weeklyHours: WeeklyHour[];
  timeBlocks: TimeBlock[];
  accounts: Account[];
  journals: Journal[];
  journalLines: JournalLine[];
  closedPeriods: ClosedPeriod[];
  expenses: Expense[];
  reviews: Review[];
  customerNotes: CustomerNote[];
  bookingRequests: BookingRequest[];
  briefings: BookingBriefing[];
  vouchers: Voucher[];
}

export interface DaySlot {
  startAt: string; // ISO UTC
  endAt: string;
  label: string; // HH:mm WITA
}

export interface DayAvailability {
  date: string; // YYYY-MM-DD WITA
  isOpen: boolean;
  slots: DaySlot[];
  reason?: string;
}

export interface CreateBookingInput {
  serviceId: UUID;
  quoteToken?: string | null;
  startAt: string;
  hours?: number | null;
  customerName: string;
  customerPhone: string;
  notes?: string;
  locationType?: BookingLocationType;
  eventAddress?: string;
  eventMapsUrl?: string;
  peopleCount: number;
  paymentOption: PaymentOption;
  voucherCode?: string;
  turnstileToken?: string | null;
}

export interface ManualBookingInput {
  serviceId: UUID;
  startAt: string;
  hours?: number | null;
  customerName: string;
  customerPhone: string;
  notes?: string;
  locationType?: BookingLocationType;
  eventAddress?: string;
  eventMapsUrl?: string;
  peopleCount: number;
  paymentOption: PaymentOption;
  transportFee?: number;
  addonFee?: number;
  addonNote?: string;
  manualDiscount?: number;
  voucherCode?: string;
}

export interface UpdateBookingInput extends ManualBookingInput {
  bookingId: UUID;
}

export interface BookingRequestInput {
  type: BookingRequestType;
  requestedStartAt?: string | null;
  reason: string;
}

export interface BookingBriefingInput {
  theme: string;
  skinCondition: string;
  allergies: string;
  outfit: string;
  preferredLook: string;
  notes: string;
  referenceFiles?: Blob[];
}

export interface VoucherInput {
  id?: UUID;
  code: string;
  discountType: VoucherDiscountType;
  value: number;
  minAmount: number;
  isActive: boolean;
}

export interface CreateBookingResult {
  booking: Booking;
  payment: Payment;
}

export interface BookingWithPayments {
  booking: Booking;
  payments: Payment[];
  service: Service | null;
  settings: SiteSettings;
  requests?: BookingRequest[];
  briefing?: BookingBriefing | null;
}

export interface PublicGallery {
  categories: GalleryCategory[];
  items: GalleryItem[];
}

export interface ManualJournalInput {
  date: string;
  memo: string;
  lines: Array<{ accountId: UUID; debit: number; credit: number; memo?: string }>;
}

export interface RecordPaymentInput {
  amount: number;
  method: PaymentMethod;
  accountingAccountId: UUID;
  proofFile?: File | Blob | null;
  proofNote?: string;
}

export interface CompleteBookingInput {
  settlement?: {
    amount: number;
    method: PaymentMethod;
    accountingAccountId: UUID;
  } | null;
}

export interface ExpenseInput {
  date: string;
  description: string;
  amount: number;
  expenseAccountId: UUID;
  paymentAccountId: UUID;
  receiptFile?: File | Blob | null;
}

export interface ServiceInput {
  id?: UUID;
  name: string;
  slug: string;
  category: string;
  description: string;
  features: string[];
  mode: ServiceMode;
  price: number;
  minHours: number;
  durationMinutes: number;
  bufferMinutes: number;
  coverUrl: string;
  isPublic: boolean;
  quoteToken: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface GalleryItemInput {
  id?: UUID;
  categoryId: UUID;
  imageUrl: string;
  thumbUrl: string;
  altText: string;
  caption: string;
  sortOrder: number;
  isPublished: boolean;
}

export interface GalleryCategoryInput {
  id?: UUID;
  name: string;
  slug: string;
  description: string;
  sortOrder: number;
}

export interface AdminSession {
  email: string;
  isDemo: boolean;
  name?: string;
  avatarUrl?: string | null;
  role?: AdminRole;
}

export interface PushSubscriptionPayload {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface UpdateProfileInput {
  name: string;
  email: string;
  password?: string;
  avatarUrl?: string | null;
}

export interface PublicData {
  settings: SiteSettings;
  services: Service[];
  galleryCategories: GalleryCategory[];
  galleryItems: GalleryItem[];
  weeklyHours: WeeklyHour[];
  reviews: Review[];
}

export interface AdminSnapshot extends AdminData {
  googleBusy: GoogleBusyEvent[];
}

export interface DataUsage {
  databaseBytes: number;
}

export interface AccountInput {
  id?: UUID;
  code: string;
  name: string;
  type: AccountType;
  normalBalance: NormalBalance;
  isCash: boolean;
  isActive?: boolean;
}

export interface SubmitProofInput {
  method: PaymentMethod;
  proofFile?: Blob | null;
  proofNote?: string;
}

export interface CreateBookingResultFull {
  booking: Booking;
  payments: Payment[];
}
