import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

export const RESET_TABLES = [
  { table: "journal_lines", key: "id" },
  { table: "expenses", key: "id" },
  { table: "journals", key: "id" },
  { table: "payments", key: "id" },
  { table: "bookings", key: "id" },
  { table: "time_blocks", key: "id" },
  { table: "closed_periods", key: "period" },
  { table: "reviews", key: "id" },
  { table: "services", key: "id" },
  { table: "gallery_items", key: "id" },
  { table: "gallery_categories", key: "id" },
  { table: "bank_accounts", key: "id" },
  { table: "accounts", key: "id" },
  { table: "settings", key: "id" },
  { table: "weekly_hours", key: "weekday" },
];

export async function loadSeedState(now = new Date()) {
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
    return createSeedState(now);
  } finally {
    await server.close();
  }
}

export function buildSeedTables(state, now) {
  const s = state.settings;
  return [
    {
      table: "settings",
      columns: [
        "id", "brand_name", "tagline", "whatsapp", "email", "address", "city", "instagram", "tiktok",
        "hero_image", "about_image", "about_text", "qris_image_url", "dp_enabled", "dp_percent",
        "hold_minutes", "reminder_minutes", "google_calendar_id", "updated_at",
      ],
      rows: [[
        1, s.brandName, s.tagline, s.whatsapp, s.email, s.address, s.city,
        s.instagram, s.tiktok, s.heroImage, s.aboutImage, s.aboutText, s.qrisImageUrl,
        s.dpEnabled, Number(s.dpPercent), Number(s.holdMinutes), s.reminderMinutes,
        s.googleCalendarId, now.toISOString(),
      ]],
    },
    {
      table: "accounts",
      columns: ["id", "code", "name", "type", "normal_balance", "is_cash", "system_key", "is_active"],
      rows: state.accounts.map((r) => [
        r.id, r.code, r.name, r.type, r.normalBalance, r.isCash, r.systemKey, r.isActive,
      ]),
    },
    {
      table: "bank_accounts",
      columns: ["id", "bank_name", "account_number", "account_holder", "accounting_account_id", "is_active", "sort_order"],
      rows: s.bankAccounts.map((r) => [
        r.id, r.bankName, r.accountNumber, r.accountHolder, r.accountingAccountId, r.isActive, Number(r.sortOrder),
      ]),
    },
    {
      table: "services",
      columns: [
        "id", "name", "slug", "category", "description", "features", "mode", "price", "min_hours",
        "duration_minutes", "buffer_minutes", "cover_url", "is_public", "quote_token", "is_active", "sort_order",
      ],
      rows: state.services.map((r) => [
        r.id, r.name, r.slug, r.category, r.description, r.features, r.mode, Number(r.price),
        Number(r.minHours), Number(r.durationMinutes), Number(r.bufferMinutes), r.coverUrl,
        r.isPublic, r.quoteToken, r.isActive, Number(r.sortOrder),
      ]),
    },
    {
      table: "gallery_categories",
      columns: ["id", "name", "slug", "description", "sort_order"],
      rows: state.galleryCategories.map((r) => [r.id, r.name, r.slug, r.description, Number(r.sortOrder)]),
    },
    {
      table: "gallery_items",
      columns: ["id", "category_id", "image_url", "thumb_url", "alt_text", "caption", "sort_order", "is_published"],
      rows: state.galleryItems.map((r) => [
        r.id, r.categoryId, r.imageUrl, r.thumbUrl, r.altText, r.caption, Number(r.sortOrder), r.isPublished,
      ]),
    },
    {
      table: "weekly_hours",
      columns: ["weekday", "is_open", "open_time", "close_time"],
      rows: state.weeklyHours.map((r) => [Number(r.weekday), r.isOpen, r.openTime, r.closeTime]),
    },
    {
      table: "time_blocks",
      columns: ["id", "start_at", "end_at", "reason"],
      rows: state.timeBlocks.map((r) => [r.id, r.startAt, r.endAt, r.reason]),
    },
    {
      table: "bookings",
      columns: [
        "id", "code", "lookup_token", "service_id", "service_name", "service_mode", "start_at", "end_at",
        "buffer_minutes", "hours", "total_amount", "payment_option", "dp_percent", "amount_due", "amount_paid",
        "status", "payment_status", "customer_name", "customer_phone", "notes", "hold_expires_at",
        "google_event_id", "calendar_sync_status", "calendar_sync_error", "created_at", "updated_at", "completed_at",
      ],
      rows: state.bookings.map((r) => [
        r.id, r.code, r.lookupToken, r.serviceId, r.serviceName, r.serviceMode, r.startAt, r.endAt,
        Number(r.bufferMinutes), r.hours === null ? null : Number(r.hours), Number(r.totalAmount),
        r.paymentOption, Number(r.dpPercent), Number(r.amountDue), Number(r.amountPaid), r.status,
        r.paymentStatus, r.customerName, r.customerPhone, r.notes, r.holdExpiresAt, r.googleEventId,
        r.calendarSyncStatus, r.calendarSyncError, r.createdAt, r.updatedAt, r.completedAt,
      ]),
    },
    {
      table: "payments",
      columns: [
        "id", "booking_id", "kind", "amount", "method", "accounting_account_id", "proof_path", "proof_note",
        "status", "rejection_reason", "verified_at", "created_at",
      ],
      rows: state.payments.map((r) => [
        r.id, r.bookingId, r.kind, Number(r.amount), r.method, r.accountingAccountId, null, r.proofNote,
        r.status, r.rejectionReason, r.verifiedAt, r.createdAt,
      ]),
    },
    {
      table: "journals",
      columns: ["id", "number", "date", "memo", "source", "source_id", "reversal_of", "created_at", "created_by"],
      rows: state.journals.map((r) => [
        r.id, r.number, r.date, r.memo, r.source, r.sourceId, r.reversalOf, r.createdAt, r.createdBy,
      ]),
    },
    {
      table: "journal_lines",
      columns: ["id", "journal_id", "account_id", "debit", "credit", "memo"],
      rows: state.journalLines.map((r) => [
        r.id, r.journalId, r.accountId, Number(r.debit), Number(r.credit), r.memo,
      ]),
    },
    {
      table: "expenses",
      columns: [
        "id", "date", "description", "amount", "expense_account_id", "payment_account_id", "receipt_path",
        "journal_id", "status", "created_at",
      ],
      rows: state.expenses.map((r) => [
        r.id, r.date, r.description, Number(r.amount), r.expenseAccountId, r.paymentAccountId, null,
        r.journalId, r.status, r.createdAt,
      ]),
    },
    {
      table: "closed_periods",
      columns: ["period", "closed_at", "closed_by"],
      rows: state.closedPeriods.map((r) => [r.period, r.closedAt, r.closedBy]),
    },
    {
      table: "reviews",
      columns: ["id", "name", "rating", "comment", "service_name", "is_published", "created_at", "updated_at"],
      rows: state.reviews.map((r) => [
        r.id, r.name, Number(r.rating), r.comment, r.serviceName, r.isPublished, r.createdAt, r.updatedAt,
      ]),
    },
  ];
}

function sqlLiteral(value) {
  if (value === null || value === undefined) return "null";
  if (Array.isArray(value)) {
    return value.length ? `array[${value.map(sqlLiteral).join(", ")}]` : "'{}'";
  }
  if (typeof value === "boolean") return value ? "true" : "false";
  if (typeof value === "number") return String(value);
  return `'${String(value).replaceAll("'", "''")}'`;
}

function buildSql(tables, now) {
  const inserts = (table, columns, rows) => {
    if (!rows.length) return "";
    const chunks = [];
    for (let i = 0; i < rows.length; i += 100) {
      const values = rows
        .slice(i, i + 100)
        .map((row) => `  (${row.map(sqlLiteral).join(", ")})`)
        .join(",\n");
      chunks.push(`insert into public.${table} (${columns.join(", ")}) values\n${values};`);
    }
    return chunks.join("\n\n");
  };

  const sections = tables
    .map(({ table, columns, rows }) => inserts(table, columns, rows))
    .filter(Boolean);

  return `-- RiasFlow - seed data demo Supabase
-- Dihasilkan oleh: pnpm seed:sql (${now.toISOString()})
--
-- PERINGATAN: skrip ini mengosongkan data operasional lalu mengisi ulang data demo.
-- Tabel admin_users dan pengguna auth tidak dihapus.
-- Jalankan migrasi 0001 sampai 0004 lebih dulu, lalu tempel file ini di Supabase SQL Editor.

begin;

truncate table
${RESET_TABLES.map(({ table }) => `  public.${table}`).join(",\n")}
restart identity cascade;

${sections.join("\n\n")}

commit;
`;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const now = process.env.SEED_NOW ? new Date(process.env.SEED_NOW) : new Date();
  const state = await loadSeedState(now);
  const sql = buildSql(buildSeedTables(state, now), now);
  const out = path.join(root, "supabase", "seed.sql");
  await writeFile(out, sql, "utf8");
  console.log(`Wrote ${path.relative(root, out)} (${state.bookings.length} bookings, ${state.payments.length} payments, ${state.journals.length} journals)`);
}
