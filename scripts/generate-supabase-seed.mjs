import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const vitestRequire = createRequire(require.resolve("vitest/package.json"));
const { createServer } = await import(pathToFileURL(vitestRequire.resolve("vite")).href);

const server = await createServer({
  root,
  appType: "custom",
  server: { middlewareMode: true },
  resolve: { alias: { "@": path.resolve(root, "src") } },
  logLevel: "silent",
});

try {
  const { createSeedState } = await server.ssrLoadModule("/src/lib/data/seed.ts");
  const now = process.env.SEED_NOW ? new Date(process.env.SEED_NOW) : new Date();
  const state = createSeedState(now);
  const sql = buildSql(state, now);
  const out = path.join(root, "supabase", "seed.sql");
  await writeFile(out, sql, "utf8");
  console.log(`Wrote ${path.relative(root, out)} (${state.bookings.length} bookings, ${state.payments.length} payments, ${state.journals.length} journals)`);
} finally {
  await server.close();
}

function buildSql(state, now) {
  const q = (value) => {
    if (value === null || value === undefined) return "null";
    return `'${String(value).replaceAll("'", "''")}'`;
  };
  const b = (value) => (value ? "true" : "false");
  const textArray = (values) =>
    values.length ? `array[${values.map(q).join(", ")}]` : "'{}'::text[]";
  const intArray = (values) =>
    values.length ? `array[${values.map((v) => Number(v)).join(", ")}]` : "'{}'::int[]";

  const inserts = (table, columns, rows) => {
    if (!rows.length) return "";
    const chunks = [];
    for (let i = 0; i < rows.length; i += 100) {
      const values = rows
        .slice(i, i + 100)
        .map((row) => `  (${row.join(", ")})`)
        .join(",\n");
      chunks.push(`insert into public.${table} (${columns.join(", ")}) values\n${values};`);
    }
    return chunks.join("\n\n");
  };

  const s = state.settings;
  const sections = [
    inserts(
      "settings",
      [
        "id", "brand_name", "tagline", "whatsapp", "email", "address", "city", "instagram", "tiktok",
        "hero_image", "about_image", "about_text", "qris_image_url", "dp_enabled", "dp_percent",
        "hold_minutes", "reminder_minutes", "google_calendar_id", "updated_at",
      ],
      [[
        1, q(s.brandName), q(s.tagline), q(s.whatsapp), q(s.email), q(s.address), q(s.city),
        q(s.instagram), q(s.tiktok), q(s.heroImage), q(s.aboutImage), q(s.aboutText), q(s.qrisImageUrl),
        b(s.dpEnabled), Number(s.dpPercent), Number(s.holdMinutes), intArray(s.reminderMinutes),
        q(s.googleCalendarId), q(now.toISOString()),
      ]],
    ),
    inserts(
      "accounts",
      ["id", "code", "name", "type", "normal_balance", "is_cash", "system_key", "is_active"],
      state.accounts.map((r) => [
        q(r.id), q(r.code), q(r.name), q(r.type), q(r.normalBalance), b(r.isCash), q(r.systemKey), b(r.isActive),
      ]),
    ),
    inserts(
      "bank_accounts",
      ["id", "bank_name", "account_number", "account_holder", "accounting_account_id", "is_active", "sort_order"],
      s.bankAccounts.map((r) => [
        q(r.id), q(r.bankName), q(r.accountNumber), q(r.accountHolder), q(r.accountingAccountId),
        b(r.isActive), Number(r.sortOrder),
      ]),
    ),
    inserts(
      "services",
      [
        "id", "name", "slug", "category", "description", "features", "mode", "price", "min_hours",
        "duration_minutes", "buffer_minutes", "cover_url", "is_public", "quote_token", "is_active", "sort_order",
      ],
      state.services.map((r) => [
        q(r.id), q(r.name), q(r.slug), q(r.category), q(r.description), textArray(r.features), q(r.mode),
        Number(r.price), Number(r.minHours), Number(r.durationMinutes), Number(r.bufferMinutes),
        q(r.coverUrl), b(r.isPublic), q(r.quoteToken), b(r.isActive), Number(r.sortOrder),
      ]),
    ),
    inserts(
      "gallery_categories",
      ["id", "name", "slug", "description", "sort_order"],
      state.galleryCategories.map((r) => [
        q(r.id), q(r.name), q(r.slug), q(r.description), Number(r.sortOrder),
      ]),
    ),
    inserts(
      "gallery_items",
      ["id", "category_id", "image_url", "thumb_url", "alt_text", "caption", "sort_order", "is_published"],
      state.galleryItems.map((r) => [
        q(r.id), q(r.categoryId), q(r.imageUrl), q(r.thumbUrl), q(r.altText), q(r.caption),
        Number(r.sortOrder), b(r.isPublished),
      ]),
    ),
    inserts(
      "weekly_hours",
      ["weekday", "is_open", "open_time", "close_time"],
      state.weeklyHours.map((r) => [
        Number(r.weekday), b(r.isOpen), q(r.openTime), q(r.closeTime),
      ]),
    ),
    inserts(
      "time_blocks",
      ["id", "start_at", "end_at", "reason"],
      state.timeBlocks.map((r) => [q(r.id), q(r.startAt), q(r.endAt), q(r.reason)]),
    ),
    inserts(
      "bookings",
      [
        "id", "code", "lookup_token", "service_id", "service_name", "service_mode", "start_at", "end_at",
        "buffer_minutes", "hours", "total_amount", "payment_option", "dp_percent", "amount_due", "amount_paid",
        "status", "payment_status", "customer_name", "customer_phone", "notes", "hold_expires_at",
        "google_event_id", "calendar_sync_status", "calendar_sync_error", "created_at", "updated_at", "completed_at",
      ],
      state.bookings.map((r) => [
        q(r.id), q(r.code), q(r.lookupToken), q(r.serviceId), q(r.serviceName), q(r.serviceMode),
        q(r.startAt), q(r.endAt), Number(r.bufferMinutes), r.hours === null ? "null" : Number(r.hours),
        Number(r.totalAmount), q(r.paymentOption), Number(r.dpPercent), Number(r.amountDue), Number(r.amountPaid),
        q(r.status), q(r.paymentStatus), q(r.customerName), q(r.customerPhone), q(r.notes),
        q(r.holdExpiresAt), q(r.googleEventId), q(r.calendarSyncStatus), q(r.calendarSyncError),
        q(r.createdAt), q(r.updatedAt), q(r.completedAt),
      ]),
    ),
    inserts(
      "payments",
      [
        "id", "booking_id", "kind", "amount", "method", "accounting_account_id", "proof_path", "proof_note",
        "status", "rejection_reason", "verified_at", "created_at",
      ],
      state.payments.map((r) => [
        q(r.id), q(r.bookingId), q(r.kind), Number(r.amount), q(r.method), q(r.accountingAccountId),
        "null", q(r.proofNote), q(r.status), q(r.rejectionReason), q(r.verifiedAt), q(r.createdAt),
      ]),
    ),
    inserts(
      "journals",
      ["id", "number", "date", "memo", "source", "source_id", "reversal_of", "created_at", "created_by"],
      state.journals.map((r) => [
        q(r.id), q(r.number), q(r.date), q(r.memo), q(r.source), q(r.sourceId), q(r.reversalOf),
        q(r.createdAt), q(r.createdBy),
      ]),
    ),
    inserts(
      "journal_lines",
      ["id", "journal_id", "account_id", "debit", "credit", "memo"],
      state.journalLines.map((r) => [
        q(r.id), q(r.journalId), q(r.accountId), Number(r.debit), Number(r.credit), q(r.memo),
      ]),
    ),
    inserts(
      "expenses",
      [
        "id", "date", "description", "amount", "expense_account_id", "payment_account_id", "receipt_path",
        "journal_id", "status", "created_at",
      ],
      state.expenses.map((r) => [
        q(r.id), q(r.date), q(r.description), Number(r.amount), q(r.expenseAccountId), q(r.paymentAccountId),
        "null", q(r.journalId), q(r.status), q(r.createdAt),
      ]),
    ),
    inserts(
      "closed_periods",
      ["period", "closed_at", "closed_by"],
      state.closedPeriods.map((r) => [q(r.period), q(r.closedAt), q(r.closedBy)]),
    ),
    inserts(
      "reviews",
      ["id", "name", "rating", "comment", "service_name", "is_published", "created_at", "updated_at"],
      state.reviews.map((r) => [
        q(r.id), q(r.name), Number(r.rating), q(r.comment), q(r.serviceName), b(r.isPublished),
        q(r.createdAt), q(r.updatedAt),
      ]),
    ),
  ].filter(Boolean);

  return `-- RiasFlow — seed data demo Supabase
-- Dihasilkan oleh: pnpm seed:sql (${now.toISOString()})
--
-- PERINGATAN: skrip ini mengosongkan data operasional lalu mengisi ulang data demo.
-- Tabel admin_users dan pengguna auth tidak dihapus.
-- Jalankan migrasi 0001 sampai 0004 lebih dulu, lalu tempel file ini di Supabase SQL Editor.

begin;

truncate table
  public.journal_lines,
  public.journals,
  public.expenses,
  public.payments,
  public.bookings,
  public.time_blocks,
  public.closed_periods,
  public.reviews,
  public.services,
  public.gallery_items,
  public.gallery_categories,
  public.bank_accounts,
  public.accounts,
  public.settings,
  public.weekly_hours
restart identity cascade;

${sections.join("\n\n")}

commit;
`;
}
