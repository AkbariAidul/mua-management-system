import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const db = new PGlite();
const migration = readFileSync(new URL("../migrations/0001_init.sql", import.meta.url), "utf8");
const migration2 = readFileSync(new URL("../migrations/0002_reviews_realtime_brand.sql", import.meta.url), "utf8");
const migration3 = readFileSync(new URL("../migrations/0003_brand_riasflow.sql", import.meta.url), "utf8");
const migration5 = readFileSync(new URL("../migrations/0005_usage_stats.sql", import.meta.url), "utf8");
const migration6 = readFileSync(new URL("../migrations/0006_reviews_auto_publish.sql", import.meta.url), "utf8");
const migration7 = readFileSync(new URL("../migrations/0007_complete_booking_settled.sql", import.meta.url), "utf8");
const migration8 = readFileSync(new URL("../migrations/0008_operations_roles_push.sql", import.meta.url), "utf8");
const migration9 = readFileSync(new URL("../migrations/0009_booking_people_count.sql", import.meta.url), "utf8");
const migration10 = readFileSync(new URL("../migrations/0010_operational_features.sql", import.meta.url), "utf8");

const ID = {
  svcWisuda: "10000000-0000-4000-8000-000000000001",
  svcHourly: "10000000-0000-4000-8000-000000000006",
  svcCustom: "10000000-0000-4000-8000-000000000007",
  svcPesta: "10000000-0000-4000-8000-000000000004",
  svcFoto: "10000000-0000-4000-8000-000000000005",
  cash: "20000000-0000-4000-8000-000000000001",
  bank: "20000000-0000-4000-8000-000000000002",
  qris: "20000000-0000-4000-8000-000000000003",
  ar: "20000000-0000-4000-8000-000000000004",
  deposit: "20000000-0000-4000-8000-000000000008",
  equity: "20000000-0000-4000-8000-000000000010",
  revenue: "20000000-0000-4000-8000-000000000013",
  expSupplies: "20000000-0000-4000-8000-000000000015",
};

const WITA = 8 * 3600 * 1000;
const pad = (n) => String(n).padStart(2, "0");
function witaToday() {
  return new Date(Date.now() + WITA).toISOString().slice(0, 10);
}
function addDaysKey(key, days) {
  const [y, m, d] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}
function witaIso(key, time) {
  const [y, m, d] = key.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - WITA).toISOString();
}
function prevMonth(key) {
  const [y, m] = key.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 2, 1));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}`;
}

async function one(sql, params = []) {
  const res = await db.query(sql, params);
  return res.rows[0];
}
async function all(sql, params = []) {
  const res = await db.query(sql, params);
  return res.rows;
}
// PGlite returns composite values as text; expand them into columns like PostgREST does.
async function callComposite(callSql, params = []) {
  return one(`with r as (select ${callSql} as p) select (p).* from r`, params);
}
async function expectError(fn, pattern, label = "") {
  let raised = null;
  try {
    await fn();
  } catch (e) {
    raised = e;
  }
  assert.ok(raised, `expected error${label ? " (" + label + ")" : ""} but call succeeded`);
  const msg = String(raised.message ?? raised);
  assert.match(msg, pattern, `unexpected error message: ${msg}`);
  return msg;
}

let passed = 0;
function ok(label) {
  passed += 1;
  console.log(`  ok ${passed} - ${label}`);
}

async function setActor(role, email = null) {
  await db.exec("reset role");
  const claims = email ? { email, role } : { role };
  await db.query("select set_config('request.jwt.claims', $1, false)", [JSON.stringify(claims)]);
  if (role !== "postgres") await db.exec(`set role ${role}`);
}

/* ---------------------------- stubs + migration ---------------------------- */
await db.exec(`
create schema if not exists auth;
create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
create schema if not exists storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text, owner uuid, created_at timestamptz default now());
alter table storage.objects enable row level security;
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin; exception when duplicate_object then null; end $$;
`);
await db.exec(migration);
await db.exec(`
grant usage on schema public to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
grant usage, select on all sequences in schema public to anon, authenticated, service_role;
`);
await db.exec(migration2);
await db.exec(migration3);
await db.exec(migration5);
await db.exec(migration6);
await db.exec(migration7);
ok("migrations 0001 + 0002 + 0003 + 0005 + 0006 + 0007 applied on PGlite (Postgres WASM)");

/* --------------------------------- seed ---------------------------------- */
{
  const counts = await one(`select
    (select count(*)::int from settings) as settings,
    (select count(*)::int from weekly_hours) as hours,
    (select count(*)::int from accounts) as accounts,
    (select count(*)::int from bank_accounts) as banks,
    (select count(*)::int from services) as services,
    (select count(*)::int from gallery_categories) as cats,
    (select count(*)::int from gallery_items) as items,
    (select count(*)::int from storage.buckets) as buckets`);
  assert.deepEqual(counts, { settings: 1, hours: 7, accounts: 20, banks: 1, services: 7, cats: 6, items: 24, buckets: 2 });
  const buckets = await all(`select id, public from storage.buckets order by id`);
  assert.deepEqual(buckets, [{ id: "gallery", public: true }, { id: "proofs", public: false }]);
  ok("seed rows and storage buckets");
}

/* --------------------------- RLS as anon --------------------------------- */
const today = witaToday();
await setActor("anon");
{
  assert.equal((await one(`select public.is_admin() as v`)).v, false);
  assert.equal((await one(`select count(*)::int as c from bookings`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from accounts`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from payments`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from journals`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from expenses`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from admin_users`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from settings`)).c, 0);
  const publicSettings = await one(`select * from public.public_settings`);
  assert.ok(publicSettings.brand_name, "public_settings must expose non-sensitive columns");
  assert.equal("google_calendar_id" in publicSettings, false);
  assert.equal((await one(`select count(*)::int as c from public.settings where google_calendar_id is not null`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from weekly_hours`)).c, 7);
  assert.equal((await one(`select count(*)::int as c from services`)).c, 6);
  assert.equal((await one(`select count(*)::int as c from gallery_items where is_published`)).c, 24);
  assert.equal((await one(`select count(*)::int as c from bank_accounts`)).c, 1);
  const quote = await all(`select name, quote_token from public.get_quote_service('demo-custom')`);
  assert.equal(quote.length, 1);
  assert.equal(quote[0].name, "Paket Custom (Contoh Penawaran)");
  assert.equal((await all(`select 1 from public.get_quote_service('salah')`)).length, 0);
  await expectError(
    () => db.query(`insert into public.bookings (code, lookup_token, service_id, service_name, service_mode, start_at, end_at, total_amount, payment_option, amount_due, customer_name, customer_phone) values ('X','y',$1,'s','session', now(), now(), 1,'full',1,'a','b')`, [ID.svcWisuda]),
    /row-level security/,
    "anon insert booking",
  );
  await expectError(
    () => db.query(`select * from public.admin_save_settings('{}'::jsonb, '[]'::jsonb)`),
    /permission denied/,
    "anon execute admin RPC",
  );
  ok("anon RLS: public reads only, quote RPC, no private data leaks");
}

/* --------------------- authenticated non-admin --------------------------- */
await setActor("authenticated", "bukan@admin.local");
{
  assert.equal((await one(`select public.is_admin() as v`)).v, false);
  assert.equal((await one(`select count(*)::int as c from bookings`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from settings`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from public.public_settings`)).c, 1);
  assert.equal((await one(`select count(*)::int as c from time_blocks`)).c, 0);
  await expectError(
    () => db.query(`select public.admin_create_journal(current_date, 'Coba', '[]'::jsonb)`),
    /Akses ditolak/,
    "non-admin journal",
  );
  ok("authenticated non-admin is rejected");
}

/* ------------------------ secure_create_booking -------------------------- */
await setActor("service_role");
const day3 = addDaysKey(today, 3);
const day4 = addDaysKey(today, 4);
const day5 = addDaysKey(today, 5);
const day6 = addDaysKey(today, 6);

const createBooking = async (params) => {
  const row = await one(
    `select public.secure_create_booking(
      p_service_id => $1, p_quote_token => $2, p_start_at => $3::timestamptz, p_hours => $4,
      p_customer_name => $5, p_customer_phone => $6, p_notes => $7, p_payment_option => $8,
      p_external_busy => $9::jsonb) as r`,
    [
      params.serviceId,
      params.quoteToken ?? null,
      params.startAt,
      params.hours ?? null,
      params.name,
      params.phone,
      params.notes ?? "",
      params.option,
      JSON.stringify(params.externalBusy ?? []),
    ],
  );
  return row.r;
};

const bookingA = await createBooking({
  serviceId: ID.svcWisuda,
  startAt: witaIso(day3, "10:00"),
  name: "Siti Aminah",
  phone: "081234567890",
  option: "dp",
});
assert.equal(bookingA.booking.status, "pending_payment");
assert.equal(bookingA.booking.payment_option, "dp");
assert.equal(bookingA.booking.dp_percent, 30);
assert.equal(bookingA.booking.total_amount, 350000);
assert.equal(bookingA.booking.amount_due, 105000);
assert.equal(bookingA.booking.amount_paid, 0);
assert.equal(bookingA.booking.payment_status, "unpaid");
assert.match(bookingA.booking.code, /^ALY-\d{6}-[A-Z0-9]{4}$/);
assert.equal(bookingA.booking.lookup_token.length, 32);
assert.equal(bookingA.payment.kind, "dp");
assert.equal(bookingA.payment.amount, 105000);
assert.equal(bookingA.payment.status, "pending");
assert.equal(bookingA.payment.accounting_account_id, ID.bank);
assert.equal(new Date(bookingA.booking.end_at) - new Date(bookingA.booking.start_at), 120 * 60000);
assert.ok(new Date(bookingA.booking.hold_expires_at).getTime() > Date.now());
const withinHold = (await one(`select (now() + interval '40 minutes') < $1::timestamptz as v`, [bookingA.booking.hold_expires_at])).v;
assert.equal(withinHold, true);
ok("create booking DP: amounts, code, hold, linked pending payment");

await expectError(
  () => createBooking({ serviceId: ID.svcWisuda, startAt: witaIso(day3, "10:00"), name: "Budi", phone: "081234567891", option: "full" }),
  /sudah tidak tersedia/,
  "double book",
);
await expectError(
  () => createBooking({ serviceId: ID.svcWisuda, startAt: witaIso(day3, "10:15"), name: "Budi", phone: "081234567891", option: "full" }),
  /sudah tidak tersedia/,
  "off-grid 10:15",
);
await expectError(
  () => createBooking({ serviceId: ID.svcWisuda, startAt: witaIso(day3, "17:00"), name: "Budi", phone: "081234567891", option: "full" }),
  /sudah tidak tersedia/,
  "17:00 + 150min exceeds 18:00",
);
await expectError(
  () => createBooking({ serviceId: ID.svcWisuda, startAt: witaIso(day3, "11:30"), name: "Budi", phone: "081234567891", option: "full", externalBusy: [{ startAt: witaIso(day3, "12:00"), endAt: witaIso(day3, "13:00") }] }),
  /sudah tidak tersedia/,
  "external google busy overlap",
);
await expectError(
  () => createBooking({ serviceId: ID.svcWisuda, startAt: witaIso(day3, "11:30"), name: "B", phone: "081234567891", option: "full" }),
  /Nama minimal 2 karakter/,
);
await expectError(
  () => createBooking({ serviceId: ID.svcWisuda, startAt: witaIso(day3, "11:30"), name: "Budi", phone: "12345", option: "full" }),
  /Nomor WhatsApp tidak valid/,
);
await expectError(
  () => createBooking({ serviceId: ID.svcWisuda, startAt: "2020-01-01T01:00:00.000Z", name: "Budi", phone: "081234567891", option: "full" }),
  /harus di masa depan/,
);
await expectError(
  () => createBooking({ serviceId: ID.svcCustom, quoteToken: "salah", startAt: witaIso(day3, "08:00"), name: "Budi", phone: "081234567891", option: "full" }),
  /Layanan tidak ditemukan atau sudah tidak aktif/,
  "custom service wrong token",
);
await expectError(
  () => createBooking({ serviceId: ID.svcHourly, hours: 9, startAt: witaIso(day4, "08:00"), name: "Budi", phone: "081234567891", option: "full" }),
  /Durasi per jam harus 1 sampai 8 jam/,
);
ok("create booking validations: conflicts, grid, hours, external busy, phone, quote token");

// time block conflict (insert as table owner, then continue as service_role)
await setActor("postgres");
await db.query(`insert into public.time_blocks (start_at, end_at, reason) values ($1, $2, 'Acara keluarga')`, [witaIso(day3, "15:00"), witaIso(day3, "16:00")]);
await setActor("anon");
assert.equal((await one(`select count(*)::int as c from time_blocks`)).c, 0);
await setActor("service_role");
await expectError(
  () => createBooking({ serviceId: ID.svcWisuda, startAt: witaIso(day3, "14:30"), name: "Budi", phone: "081234567891", option: "full" }),
  /sudah tidak tersedia/,
  "time block overlap (14:30-16:30 vs 15:00-16:00)",
);
ok("time block blocks conflicting slot");

// full-payment custom (non-public) booking with valid quote token
const bookingC = await createBooking({
  serviceId: ID.svcCustom,
  quoteToken: "demo-custom",
  startAt: witaIso(day6, "08:00"),
  name: "Rina Custom",
  phone: "+6281234567891",
  option: "full",
});
assert.equal(bookingC.booking.payment_option, "full");
assert.equal(bookingC.booking.dp_percent, 0);
assert.equal(bookingC.booking.amount_due, 500000);
assert.equal(bookingC.payment.kind, "full");
ok("custom service booking via quote token (full payment)");

// hourly booking: 2 hours x 150000, DP 30% = 90000
const bookingB = await createBooking({
  serviceId: ID.svcHourly,
  hours: 2,
  startAt: witaIso(day4, "10:00"),
  name: "Dewi Lestari",
  phone: "081298765432",
  option: "dp",
});
assert.equal(bookingB.booking.hours, 2);
assert.equal(bookingB.booking.total_amount, 300000);
assert.equal(bookingB.booking.amount_due, 60000 * 1.5);
assert.equal(new Date(bookingB.booking.end_at) - new Date(bookingB.booking.start_at), 120 * 60000);
assert.equal(bookingB.booking.buffer_minutes, 30);
ok("hourly booking: total, DP rounding, end time");

// remaining bookings for other scenarios
const bookingD = await createBooking({ serviceId: ID.svcPesta, startAt: witaIso(day4, "14:00"), name: "Tari CancelRefund", phone: "081200000001", option: "dp" });
const bookingE = await createBooking({ serviceId: ID.svcFoto, startAt: witaIso(day5, "10:00"), name: "Eka CancelNoRefund", phone: "081200000002", option: "dp" });
const bookingF = await createBooking({ serviceId: ID.svcPesta, startAt: witaIso(day5, "14:00"), name: "Fajar PendingCancel", phone: "081200000003", option: "full" });
const bookingSettle = await createBooking({ serviceId: ID.svcPesta, startAt: witaIso(day6, "14:00"), name: "Gita Lunas Langsung", phone: "081200000005", option: "dp" });

/* ----------------------------- admin actor ------------------------------- */
await setActor("postgres");
await db.query(`insert into public.admin_users (email) values ('owner@aliyya.local')`);
await setActor("authenticated", "Owner@Aliyya.local");
{
  assert.equal((await one(`select public.is_admin() as v`)).v, true);
  assert.equal((await one(`select count(*)::int as c from bookings`)).c, 7);
  assert.equal((await one(`select count(*)::int as c from payments`)).c, 7);
  assert.equal((await one(`select count(*)::int as c from settings`)).c, 1);
  assert.equal((await one(`select count(*)::int as c from time_blocks`)).c, 1);
  ok("admin allowlist works (case-insensitive email) and admin sees all rows via RLS");
}

/* ----------------------------- usage stats ------------------------------- */
{
  await setActor("authenticated", "Owner@Aliyya.local");
  const size = (await one(`select public.admin_database_size() as bytes`)).bytes;
  assert.ok(Number(size) > 0, "database size must be positive");
  await setActor("authenticated", "bukan@admin.local");
  await expectError(() => db.query(`select public.admin_database_size()`), /Akses ditolak/);
  await setActor("anon");
  await expectError(() => db.query(`select public.admin_database_size()`), /permission denied/);
  await setActor("authenticated", "Owner@Aliyya.local");
  ok("usage stats: admin can read database size, non-admin and anon blocked");
}

/* ------------------------ verify / reject payment ------------------------- */
// Booking C: reject proof, ensure hold extended + booking back to pending
await db.query(`select public.admin_reject_payment(p_payment_id => $1, p_reason => 'Bukti buram, mohon unggah ulang')`, [bookingC.payment.id]);
{
  const pay = await one(`select status, rejection_reason, verified_at from payments where id = $1`, [bookingC.payment.id]);
  assert.equal(pay.status, "rejected");
  assert.match(pay.rejection_reason, /Bukti buram/);
  const bk = await one(`select status, payment_status, hold_expires_at from bookings where id = $1`, [bookingC.booking.id]);
  assert.equal(bk.status, "pending_payment");
  assert.equal(bk.payment_status, "unpaid");
  assert.ok(new Date(bk.hold_expires_at).getTime() > Date.now());
  await expectError(
    () => db.query(`select public.admin_verify_payment(p_payment_id => $1, p_accounting_account_id => $2, p_method => 'transfer')`, [bookingC.payment.id, ID.bank]),
    /sudah diproses/,
  );
  await expectError(
    () => db.query(`select public.admin_reject_payment(p_payment_id => $1, p_reason => 'x')`, [bookingC.payment.id]),
    /minimal 3 karakter/,
  );
  ok("reject payment: status, reason, reverted booking, hold extended, double-process blocked");
}

// Booking A: verify DP (30% = 105000) into bank
await db.query(`select public.admin_verify_payment(p_payment_id => $1, p_accounting_account_id => $2, p_method => 'transfer')`, [bookingA.payment.id, ID.bank]);
{
  const bk = await one(`select status, amount_paid, payment_status, hold_expires_at from bookings where id = $1`, [bookingA.booking.id]);
  assert.deepEqual(bk, { status: "confirmed", amount_paid: 105000, payment_status: "dp_paid", hold_expires_at: null });
  const pay = await one(`select status, method, verified_at, rejection_reason from payments where id = $1`, [bookingA.payment.id]);
  assert.equal(pay.status, "verified");
  assert.equal(pay.method, "transfer");
  assert.ok(pay.verified_at);
  const lines = await all(
    `select jl.account_id, jl.debit::int, jl.credit::int, j.number, j.source, j.source_id, j.date::text, j.created_by
       from journals j join journal_lines jl on jl.journal_id = j.id where j.source_id = $1 order by jl.debit desc`,
    [bookingA.payment.id],
  );
  assert.equal(lines.length, 2);
  assert.equal(lines[0].number, lines[1].number);
  assert.equal(lines[0].account_id, ID.bank);
  assert.equal(lines[0].debit, 105000);
  assert.equal(lines[0].credit, 0);
  assert.equal(lines[1].account_id, ID.deposit);
  assert.equal(lines[1].credit, 105000);
  assert.equal(lines[0].date, today);
  assert.equal(lines[0].created_by, "Owner@Aliyya.local");
  await expectError(
    () => db.query(`select public.admin_verify_payment(p_payment_id => $1, p_accounting_account_id => $2, p_method => 'transfer')`, [bookingA.payment.id, ID.bank]),
    /sudah diproses/,
    "verify twice",
  );
  await expectError(
    () => db.query(`select public.admin_verify_payment(p_payment_id => $1, p_accounting_account_id => $2, p_method => 'transfer')`, [bookingC.payment.id, ID.bank]),
    /sudah diproses/,
    "verify rejected payment",
  );
  ok("verify DP: cash Dr / customer_deposit Cr, booking confirmed, hold cleared");
}

/* --------------------- complete + settlement (A) ------------------------- */
{
  // Recording payment on non-cash/expense account must fail.
  await expectError(
    () => db.query(`select public.admin_record_payment(p_booking_id => $1, p_amount => 1000, p_method => 'cash', p_accounting_account_id => $2, p_proof_path => null, p_proof_note => '')`, [bookingA.booking.id, ID.ar]),
    /Pilih akun kas\/bank yang aktif/,
  );
  await expectError(
    () => db.query(`select public.admin_record_payment(p_booking_id => $1, p_amount => 350000, p_method => 'cash', p_accounting_account_id => $2, p_proof_path => null, p_proof_note => '')`, [bookingA.booking.id, ID.bank]),
    /melebihi sisa tagihan/,
  );

  await db.query(`select public.admin_complete_booking(p_booking_id => $1)`, [bookingA.booking.id]);
  const bk = await one(`select status, payment_status, amount_paid, completed_at from bookings where id = $1`, [bookingA.booking.id]);
  assert.equal(bk.status, "completed");
  assert.equal(bk.payment_status, "dp_paid");
  assert.ok(bk.completed_at);
  const rows = await all(
    `select jl.account_id, jl.debit::int, jl.credit::int from journals j join journal_lines jl on jl.journal_id = j.id
      where j.source = 'revenue' and j.source_id = $1 order by jl.debit desc`,
    [bookingA.booking.id],
  );
  assert.deepEqual(rows, [
    { account_id: ID.ar, debit: 245000, credit: 0 },
    { account_id: ID.deposit, debit: 105000, credit: 0 },
    { account_id: ID.revenue, debit: 0, credit: 350000 },
  ]);
  await expectError(
    () => db.query(`select public.admin_complete_booking(p_booking_id => $1)`, [bookingA.booking.id]),
    /Hanya booking terkonfirmasi/,
  );

  // Settlement after completion: Dr bank / Cr AR
  const settlement = await callComposite(
    `public.admin_record_payment(p_booking_id => $1, p_amount => 245000, p_method => 'transfer', p_accounting_account_id => $2, p_proof_path => 'manual/x.webp', p_proof_note => 'Pelunasan transfer')`,
    [bookingA.booking.id, ID.bank],
  );
  assert.equal(settlement.kind, "settlement");
  assert.equal(settlement.status, "verified");
  assert.equal(settlement.amount, 245000);
  assert.equal(settlement.proof_path, "manual/x.webp");
  const lines = await all(
    `select jl.account_id, jl.debit::int, jl.credit::int from journals j join journal_lines jl on jl.journal_id = j.id where j.source_id = $1`,
    [settlement.id],
  );
  assert.deepEqual(lines.sort((a, b) => b.debit - a.debit), [
    { account_id: ID.bank, debit: 245000, credit: 0 },
    { account_id: ID.ar, debit: 0, credit: 245000 },
  ]);
  const bk2 = await one(`select payment_status, amount_paid, status from bookings where id = $1`, [bookingA.booking.id]);
  assert.deepEqual(bk2, { payment_status: "paid", amount_paid: 350000, status: "completed" });
  await expectError(
    () => db.query(`select public.admin_record_payment(p_booking_id => $1, p_amount => 1000, p_method => 'cash', p_accounting_account_id => $2, p_proof_path => null, p_proof_note => '')`, [bookingA.booking.id, ID.bank]),
    /melebihi sisa tagihan/,
  );
  const arLedger = await one(
    `select coalesce(sum(jl.debit - jl.credit), 0)::int as bal from journal_lines jl
      join journals j on j.id = jl.journal_id join accounts a on a.id = jl.account_id where a.system_key = 'accounts_receivable'`,
  );
  assert.equal(arLedger.bal, 0);
  const depositLedger = await one(
    `select coalesce(sum(jl.credit - jl.debit), 0)::int as bal from journal_lines jl
      join journals j on j.id = jl.journal_id join accounts a on a.id = jl.account_id where a.system_key = 'customer_deposit'`,
  );
  assert.equal(depositLedger.bal, 0);
  ok("complete booking: Dr deposit + Dr AR / Cr revenue; settlement Dr bank / Cr AR; AR & deposit zero");
}

/* --------------------- hourly B: DP cash, full qris, complete ------------ */
{
  await db.query(`select public.admin_verify_payment(p_payment_id => $1, p_accounting_account_id => $2, p_method => 'cash')`, [bookingB.payment.id, ID.cash]);
  let bk = await one(`select amount_paid, payment_status, status from bookings where id = $1`, [bookingB.booking.id]);
  assert.deepEqual(bk, { amount_paid: 90000, payment_status: "dp_paid", status: "confirmed" });
  const rec = await callComposite(
    `public.admin_record_payment(p_booking_id => $1, p_amount => 210000, p_method => 'qris', p_accounting_account_id => $2, p_proof_path => null, p_proof_note => '')`,
    [bookingB.booking.id, ID.qris],
  );
  assert.equal(rec.kind, "full");
  bk = await one(`select amount_paid, payment_status, status from bookings where id = $1`, [bookingB.booking.id]);
  assert.deepEqual(bk, { amount_paid: 300000, payment_status: "paid", status: "confirmed" });
  const qrisCredit = await one(
    `select jl.credit::int as c, a.system_key as k from journals j join journal_lines jl on jl.journal_id = j.id join accounts a on a.id = jl.account_id where j.source_id = $1 and jl.credit > 0`,
    [rec.id],
  );
  assert.deepEqual(qrisCredit, { c: 210000, k: "customer_deposit" });
  await db.query(`select public.admin_complete_booking(p_booking_id => $1)`, [bookingB.booking.id]);
  const revLines = await all(
    `select a.system_key as k, jl.debit::int as d, jl.credit::int as c from journals j join journal_lines jl on jl.journal_id = j.id join accounts a on a.id = jl.account_id where j.source = 'revenue' and j.source_id = $1 order by jl.debit desc`,
    [bookingB.booking.id],
  );
  assert.deepEqual(revLines, [
    { k: "customer_deposit", d: 300000, c: 0 },
    { k: "service_revenue", d: 0, c: 300000 },
  ]);
  ok("hourly booking: DP cash + full QRIS recorded manually, revenue recognised with no receivable");
}

/* --------------------- settle at completion (compound) -------------------- */
{
  await db.query(`select public.admin_verify_payment(p_payment_id => $1, p_accounting_account_id => $2, p_method => 'transfer')`, [bookingSettle.payment.id, ID.bank]);
  await expectError(
    () => db.query(`select public.admin_complete_booking_settled(p_booking_id => $1, p_amount => 1000, p_method => 'cash', p_accounting_account_id => $2)`, [bookingSettle.booking.id, ID.cash]),
    /harus sebesar sisa tagihan/,
  );
  await expectError(
    () => db.query(`select public.admin_complete_booking_settled(p_booking_id => $1, p_amount => 280000, p_method => 'cash', p_accounting_account_id => $2)`, [bookingSettle.booking.id, ID.ar]),
    /Pilih akun kas\/bank yang aktif/,
  );
  const settled = await callComposite(
    `public.admin_complete_booking_settled(p_booking_id => $1, p_amount => 280000, p_method => 'cash', p_accounting_account_id => $2)`,
    [bookingSettle.booking.id, ID.cash],
  );
  assert.equal(settled.kind, "settlement");
  assert.equal(settled.amount, 280000);
  assert.equal(settled.status, "verified");
  assert.equal(settled.proof_note, "Pelunasan saat jasa selesai");
  const bk = await one(`select status, payment_status, amount_paid, hold_expires_at from bookings where id = $1`, [bookingSettle.booking.id]);
  assert.deepEqual(bk, { status: "completed", payment_status: "paid", amount_paid: 400000, hold_expires_at: null });
  const revenueJournals = await one(
    `select count(*)::int as c from journals where source = 'revenue' and source_id = $1`,
    [bookingSettle.booking.id],
  );
  assert.equal(revenueJournals.c, 1);
  const revenueLines = await all(
    `select jl.account_id, jl.debit::int, jl.credit::int from journals j join journal_lines jl on jl.journal_id = j.id
      where j.source = 'revenue' and j.source_id = $1 order by jl.debit desc`,
    [bookingSettle.booking.id],
  );
  assert.deepEqual(revenueLines, [
    { account_id: ID.cash, debit: 280000, credit: 0 },
    { account_id: ID.deposit, debit: 120000, credit: 0 },
    { account_id: ID.revenue, debit: 0, credit: 400000 },
  ]);
  const paymentJournal = await one(`select count(*)::int as c from journals where source = 'payment' and source_id = $1`, [settled.id]);
  assert.equal(paymentJournal.c, 0);
  await expectError(
    () => db.query(`select public.admin_complete_booking_settled(p_booking_id => $1, p_amount => 280000, p_method => 'cash', p_accounting_account_id => $2)`, [bookingSettle.booking.id, ID.cash]),
    /Hanya booking terkonfirmasi/,
  );
  ok("settle at completion: one compound journal Dr cash + Dr deposit / Cr revenue, no receivable");
}

/* --------------------------- cancel bookings ----------------------------- */
{
  await db.query(`select public.admin_verify_payment(p_payment_id => $1, p_accounting_account_id => $2, p_method => 'transfer')`, [bookingD.payment.id, ID.bank]);
  const before = (await one(`select count(*)::int as c from journals`)).c;
  await db.query(`select public.admin_cancel_booking(p_booking_id => $1, p_refund_account_id => $2)`, [bookingD.booking.id, ID.cash]);
  const after = (await one(`select count(*)::int as c from journals`)).c;
  assert.equal(after, before + 1);
  const refund = await all(
    `select a.system_key as k, jl.debit::int as d, jl.credit::int as c, j.source, j.source_id, j.reversal_of from journals j
      join journal_lines jl on jl.journal_id = j.id join accounts a on a.id = jl.account_id where j.source_id = $1 and j.source = 'reversal'`,
    [bookingD.booking.id],
  );
  assert.equal(refund.length, 2);
  assert.equal(refund.find((r) => r.k === "customer_deposit").d, 120000);
  assert.equal(refund.find((r) => r.k === "cash").c, 120000);
  const bkD = await one(`select status, hold_expires_at from bookings where id = $1`, [bookingD.booking.id]);
  assert.equal(bkD.status, "cancelled");
  assert.equal(bkD.hold_expires_at, null);
  await expectError(
    () => db.query(`select public.admin_cancel_booking(p_booking_id => $1, p_refund_account_id => null)`, [bookingD.booking.id]),
    /sudah tidak aktif/,
  );
  await expectError(
    () => db.query(`select public.admin_cancel_booking(p_booking_id => $1, p_refund_account_id => null)`, [bookingA.booking.id]),
    /tidak bisa dibatalkan/,
  );
  await expectError(
    () => db.query(`select public.admin_complete_booking(p_booking_id => $1)`, [bookingD.booking.id]),
    /Hanya booking terkonfirmasi/,
  );

  // E: verified DP, cancel without refund -> deposit remains liability, no new journal
  await db.query(`select public.admin_verify_payment(p_payment_id => $1, p_accounting_account_id => $2, p_method => 'transfer')`, [bookingE.payment.id, ID.bank]);
  const beforeE = (await one(`select count(*)::int as c from journals`)).c;
  await db.query(`select public.admin_cancel_booking(p_booking_id => $1, p_refund_account_id => null)`, [bookingE.booking.id]);
  assert.equal((await one(`select count(*)::int as c from journals`)).c, beforeE);
  assert.equal((await one(`select status from bookings where id = $1`, [bookingE.booking.id])).status, "cancelled");

  // F: pending cancelled -> pending payment rejected, then cannot verify
  await db.query(`select public.admin_cancel_booking(p_booking_id => $1, p_refund_account_id => null)`, [bookingF.booking.id]);
  const payF = await one(`select status, rejection_reason from payments where id = $1`, [bookingF.payment.id]);
  assert.equal(payF.status, "rejected");
  assert.match(payF.rejection_reason, /Booking dibatalkan oleh owner/);
  await expectError(
    () => db.query(`select public.admin_verify_payment(p_payment_id => $1, p_accounting_account_id => $2, p_method => 'transfer')`, [bookingF.payment.id, ID.bank]),
    /sudah diproses/,
  );
  ok("cancel: refund journal (Dr deposit / Cr cash), non-refund keeps deposit, pending proofs rejected");
}

/* ------------------------------- expenses -------------------------------- */
{
  await expectError(
    () => db.query(`select public.admin_create_expense(p_date => $1, p_description => 'Salah akun', p_amount => 1000, p_expense_account_id => $2, p_payment_account_id => $3, p_receipt_path => null)`, [today, ID.deposit, ID.bank]),
    /Pilih akun beban yang aktif/,
  );
  await expectError(
    () => db.query(`select public.admin_create_expense(p_date => $1, p_description => 'Salah kas', p_amount => 1000, p_expense_account_id => $2, p_payment_account_id => $3, p_receipt_path => null)`, [today, ID.expSupplies, ID.ar]),
    /Pilih akun kas\/bank yang aktif/,
  );
  await expectError(
    () => db.query(`select public.admin_create_expense(p_date => $1, p_description => 'Nol', p_amount => 0, p_expense_account_id => $2, p_payment_account_id => $3, p_receipt_path => null)`, [today, ID.expSupplies, ID.bank]),
    /harus lebih dari 0/,
  );
  const exp = await callComposite(
    `public.admin_create_expense(p_date => $1, p_description => 'Beli spons & kapas', p_amount => 50000, p_expense_account_id => $2, p_payment_account_id => $3, p_receipt_path => 'receipts/a.webp')`,
    [today, ID.expSupplies, ID.bank],
  );
  assert.equal(exp.status, "posted");
  assert.equal(exp.amount, 50000);
  assert.equal(exp.receipt_path, "receipts/a.webp");
  const lines = await all(
    `select a.system_key as k, jl.debit::int as d, jl.credit::int as c, j.source, j.source_id from journals j join journal_lines jl on jl.journal_id = j.id join accounts a on a.id = jl.account_id where j.id = $1 order by jl.debit desc`,
    [exp.journal_id],
  );
  assert.deepEqual(lines, [
    { k: null, d: 50000, c: 0, source: "expense", source_id: exp.id },
    { k: "bank", d: 0, c: 50000, source: "expense", source_id: exp.id },
  ]);
  await db.query(`select public.admin_void_expense(p_expense_id => $1)`, [exp.id]);
  assert.equal((await one(`select status from expenses where id = $1`, [exp.id])).status, "void");
  const rev = await all(
    `select a.system_key as k, jl.debit::int as d, jl.credit::int as c, j.source, j.reversal_of, j.date::text as dt from journals j join journal_lines jl on jl.journal_id = j.id join accounts a on a.id = jl.account_id where j.reversal_of = $1`,
    [exp.journal_id],
  );
  assert.equal(rev.length, 2);
  assert.equal(rev.find((r) => r.k === "bank").d, 50000);
  assert.equal(rev[0].dt, today);
  assert.equal(rev[0].source, "reversal");
  await expectError(() => db.query(`select public.admin_void_expense(p_expense_id => $1)`, [exp.id]), /sudah dibatalkan/);
  ok("expense: auto journal Dr expense / Cr cash, void reversal dated today, guards");
}

/* ------------------------------- accounts -------------------------------- */
{
  const acc = await callComposite(
    `public.admin_save_account(p_id => null, p_code => '5999', p_name => 'Beban Lain-lain', p_type => 'expense', p_normal_balance => 'debit', p_is_cash => false, p_is_active => true)`,
  );
  assert.equal(acc.code, "5999");
  assert.equal(acc.system_key, null);
  await expectError(
    () => db.query(`select public.admin_save_account(p_id => null, p_code => '5999', p_name => 'Dobel', p_type => 'expense', p_normal_balance => 'debit', p_is_cash => false, p_is_active => true)`),
    /sudah dipakai/,
  );
  await expectError(
    () => db.query(`select public.admin_save_account(p_id => null, p_code => 'AB99', p_name => 'Huruf', p_type => 'expense', p_normal_balance => 'debit', p_is_cash => false, p_is_active => true)`),
    /3 sampai 6 digit/,
  );
  await expectError(
    () => db.query(`select public.admin_save_account(p_id => null, p_code => '6000', p_name => 'Kas salah', p_type => 'expense', p_normal_balance => 'debit', p_is_cash => true, p_is_active => true)`),
    /Hanya akun aset/,
  );
  await expectError(
    () => db.query(`select public.admin_save_account(p_id => $1, p_code => '2000', p_name => 'Uang Muka Pelanggan', p_type => 'asset', p_normal_balance => 'credit', p_is_cash => false, p_is_active => true)`, [ID.deposit]),
    /akun sistem tidak bisa diubah/,
  );
  await expectError(
    () => db.query(`select public.admin_save_account(p_id => $1, p_code => '1000', p_name => 'Kas', p_type => 'asset', p_normal_balance => 'debit', p_is_cash => false, p_is_active => true)`, [ID.cash]),
    /kas\/bank sistem tidak bisa/,
  );
  const updated = await callComposite(
    `public.admin_save_account(p_id => $1, p_code => '5998', p_name => 'Beban Lain', p_type => 'expense', p_normal_balance => 'debit', p_is_cash => false, p_is_active => true)`,
    [acc.id],
  );
  assert.equal(updated.code, "5998");
  assert.equal(updated.name, "Beban Lain");
  await db.query(`select public.admin_toggle_account(p_id => $1, p_is_active => false)`, [acc.id]);
  assert.equal((await one(`select is_active from accounts where id = $1`, [acc.id])).is_active, false);
  await expectError(
    () => db.query(`select public.admin_toggle_account(p_id => $1, p_is_active => false)`, [ID.cash]),
    /tidak bisa dinonaktifkan/,
  );
  ok("chart of accounts: create/update/toggle, code & system guards");
}

/* --------------------------- manual journals ----------------------------- */
{
  await expectError(
    () => db.query(`select public.admin_create_journal(p_date => $1, p_memo => 'Tidak seimbang', p_lines => $2::jsonb)`, [today, JSON.stringify([{ accountId: ID.bank, debit: 10000, credit: 0 }, { accountId: ID.revenue, debit: 0, credit: 9000 }])]),
    /tidak seimbang/,
  );
  await expectError(
    () => db.query(`select public.admin_create_journal(p_date => $1, p_memo => 'Satu baris', p_lines => $2::jsonb)`, [today, JSON.stringify([{ accountId: ID.bank, debit: 10000, credit: 10000 }])]),
    /hanya boleh berisi debit atau kredit/,
  );
  await expectError(
    () => db.query(`select public.admin_create_journal(p_date => $1, p_memo => 'Minimal', p_lines => $2::jsonb)`, [today, JSON.stringify([{ accountId: ID.bank, debit: 10000, credit: 0 }])]),
    /minimal dua baris/,
  );
  await expectError(
    () => db.query(`select public.admin_create_journal(p_date => $1, p_memo => 'Nol', p_lines => $2::jsonb)`, [today, JSON.stringify([{ accountId: ID.bank, debit: 0, credit: 0 }, { accountId: ID.revenue, debit: 0, credit: 0 }])]),
    /minimal dua baris|Total debit harus lebih dari 0/,
  );
  await expectError(
    () => db.query(`select public.admin_create_journal(p_date => $1, p_memo => 'xx', p_lines => $2::jsonb)`, [today, JSON.stringify([{ accountId: ID.bank, debit: 10000, credit: 0 }, { accountId: ID.revenue, debit: 0, credit: 10000 }])]),
    /Memo jurnal minimal 3 karakter/,
  );
  await expectError(
    () => db.query(`select public.admin_create_journal(p_date => $1, p_memo => 'Akun asing', p_lines => $2::jsonb)`, [today, JSON.stringify([{ accountId: "20000000-0000-4000-8000-000000000099", debit: 10000, credit: 0 }, { accountId: ID.revenue, debit: 0, credit: 10000 }])]),
    /Akun jurnal tidak ditemukan/,
  );
  const journal = await callComposite(
    `public.admin_create_journal(p_date => $1, p_memo => 'Setoran modal pemilik', p_lines => $2::jsonb)`,
    [today, JSON.stringify([{ accountId: ID.bank, debit: 1000000, credit: 0, memo: "Transfer modal" }, { accountId: ID.equity, debit: 0, credit: 1000000, memo: "Modal awal" }])],
  );
  assert.equal(journal.source, "manual");
  assert.equal(journal.reversal_of, null);
  assert.match(journal.number, new RegExp(`^JU-${today.slice(0, 7).replace("-", "")}-\\d{4}$`));
  assert.equal(journal.created_by, "Owner@Aliyya.local");
  const jl = await all(`select account_id, debit::int as d, credit::int as c, memo from journal_lines where journal_id = $1 order by debit desc`, [journal.id]);
  assert.deepEqual(jl.map((l) => [l.account_id, l.d, l.c]), [[ID.bank, 1000000, 0], [ID.equity, 0, 1000000]]);
  assert.equal(jl[0].memo, "Transfer modal");

  const reversal = await callComposite(`public.admin_reverse_journal(p_journal_id => $1)`, [journal.id]);
  assert.equal(reversal.source, "reversal");
  assert.equal(reversal.reversal_of, journal.id);
  assert.equal(reversal.date instanceof Date ? reversal.date.toISOString().slice(0, 10) : reversal.date, today);
  const revLines = await all(`select account_id, debit::int as d, credit::int as c from journal_lines where journal_id = $1 order by debit desc`, [reversal.id]);
  assert.deepEqual(revLines.map((l) => [l.account_id, l.d, l.c]), [[ID.equity, 1000000, 0], [ID.bank, 0, 1000000]]);
  await expectError(() => db.query(`select public.admin_reverse_journal(p_journal_id => $1)`, [journal.id]), /sudah memiliki jurnal balik/);
  await expectError(() => db.query(`select public.admin_reverse_journal(p_journal_id => $1)`, [reversal.id]), /tidak bisa dibalik lagi/);
  ok("manual journal + reversal: validation, numbering, mirrored lines, double-reversal guard");
}

/* ------------------------------ close period ------------------------------ */
{
  const last = prevMonth(today);
  await expectError(
    () => db.query(`select public.admin_close_period(p_period => $1)`, [today.slice(0, 7)]),
    /Hanya bulan yang sudah lewat/,
  );
  await expectError(() => db.query(`select public.admin_close_period(p_period => '2026/01')`), /Format periode/);
  await db.query(`select public.admin_close_period(p_period => $1)`, [last]);
  const cp = await one(`select period, closed_by from closed_periods where period = $1`, [last]);
  assert.deepEqual(cp, { period: last, closed_by: "Owner@Aliyya.local" });
  await expectError(() => db.query(`select public.admin_close_period(p_period => $1)`, [last]), /sudah ditutup/);
  await expectError(
    () => db.query(`select public.admin_create_expense(p_date => $1, p_description => 'Beban bulan lalu', p_amount => 10000, p_expense_account_id => $2, p_payment_account_id => $3, p_receipt_path => null)`, [`${last}-15`, ID.expSupplies, ID.bank]),
    /sudah ditutup/,
  );
  await expectError(
    () => db.query(`select public.admin_create_journal(p_date => $1, p_memo => 'Jurnal periode tertutup', p_lines => $2::jsonb)`, [`${last}-10`, JSON.stringify([{ accountId: ID.bank, debit: 5000, credit: 0 }, { accountId: ID.revenue, debit: 0, credit: 5000 }])]),
    /sudah ditutup/,
  );
  // reversal of an existing journal dated today still works
  const j = await callComposite(`public.admin_create_journal(p_date => $1, p_memo => 'Koreksi kecil', p_lines => $2::jsonb)`, [today, JSON.stringify([{ accountId: ID.cash, debit: 20000, credit: 0 }, { accountId: ID.revenue, debit: 0, credit: 20000 }])]);
  const rev = await callComposite(`public.admin_reverse_journal(p_journal_id => $1)`, [j.id]);
  assert.equal(rev.date instanceof Date ? rev.date.toISOString().slice(0, 10) : rev.date, today);
  ok("close period: only past months, blocks new postings there, reversal still allowed in open period");
}

/* ------------------------------- settings -------------------------------- */
{
  const settingsPayload = {
    brandName: "Aliyya Beauty Studio",
    tagline: "Riasan cantik",
    whatsapp: "6281111111111",
    email: "halo@aliyya.id",
    address: "Jl. Contoh No. 1",
    city: "Banjarmasin",
    instagram: "aliyya.studio",
    tiktok: "",
    heroImage: "/images/stock/hero-960.webp",
    aboutImage: "/images/stock/about-960.webp",
    aboutText: "Tentang Aliyya",
    qrisImageUrl: "/images/demo/qris-sample.webp",
    dpEnabled: true,
    dpPercent: 40,
    holdMinutes: 90,
    googleCalendarId: "abc123@group.calendar.google.com",
    reminderMinutes: [1440, 120, 30],
  };
  const newBankId = "90000000-0000-4000-8000-000000000202";
  const banks = [
    { id: "90000000-0000-4000-8000-000000000101", bankName: "BCA", accountNumber: "1234567890", accountHolder: "Aliyya Beauty", accountingAccountId: ID.bank, isActive: true, sortOrder: 1 },
    { id: newBankId, bankName: "Mandiri", accountNumber: "9876543210", accountHolder: "Aliyya Beauty", accountingAccountId: ID.cash, isActive: true, sortOrder: 2 },
  ];
  await db.query(`select public.admin_save_settings(p_settings => $1::jsonb, p_banks => $2::jsonb)`, [JSON.stringify(settingsPayload), JSON.stringify(banks)]);
  const s = await one(`select brand_name, dp_percent, hold_minutes, google_calendar_id, reminder_minutes, whatsapp from settings where id = 1`);
  assert.equal(s.brand_name, "Aliyya Beauty Studio");
  assert.equal(s.dp_percent, 40);
  assert.equal(s.hold_minutes, 90);
  assert.equal(s.google_calendar_id, "abc123@group.calendar.google.com");
  assert.deepEqual(s.reminder_minutes, [1440, 120, 30]);
  const bankRows = await all(`select id, bank_name, accounting_account_id, sort_order from bank_accounts order by sort_order`);
  assert.equal(bankRows.length, 2);
  assert.equal(bankRows[1].id, newBankId);
  assert.equal(bankRows[1].accounting_account_id, ID.cash);

  // invalid bank (non-cash account) must not wipe existing rows
  await expectError(
    () => db.query(`select public.admin_save_settings(p_settings => $1::jsonb, p_banks => $2::jsonb)`, [JSON.stringify(settingsPayload), JSON.stringify([{ ...banks[0], accountingAccountId: ID.ar }])]),
    /Pilih akun kas\/bank yang aktif/,
  );
  assert.equal((await one(`select count(*)::int as c from bank_accounts`)).c, 2);
  await expectError(
    () => db.query(`select public.admin_save_settings(p_settings => $1::jsonb, p_banks => $2::jsonb)`, [JSON.stringify({ ...settingsPayload, dpPercent: 0 }), JSON.stringify(banks)]),
    /Persentase DP/,
  );
  await expectError(
    () => db.query(`select public.admin_save_settings(p_settings => $1::jsonb, p_banks => $2::jsonb)`, [JSON.stringify({ ...settingsPayload, holdMinutes: 1 }), JSON.stringify(banks)]),
    /Batas waktu pembayaran/,
  );
  // new bookings now use 40% DP and 90 minute hold
  await setActor("service_role");
  const bookingG = await createBooking({ serviceId: ID.svcWisuda, startAt: witaIso(day3, "12:30"), name: "Gita DP40", phone: "081200000004", option: "dp" });
  assert.equal(bookingG.booking.dp_percent, 40);
  assert.equal(bookingG.booking.amount_due, 140000);
  ok("settings + banks saved atomically; new DP% and hold apply to next booking");
}

/* ------------------------ reviews + realtime + brand ---------------------- */
{
  await setActor("postgres");
  const v0 = (await one(`select version::bigint as v from realtime_signals where id = 1`)).v;
  await setActor("anon");
  assert.equal((await one(`select count(*)::int as c from reviews`)).c, 0);
  assert.equal((await one(`select version::bigint as v from realtime_signals where id = 1`)).v, v0);
  await expectError(
    () => db.query(`insert into realtime_signals (id, version) values (1, 999)`),
    /permission denied|row-level security/,
  );
  await db.query(`select public.submit_review('Rina', 5, 'Hasil riasan rapi dan tahan lama.', 'Makeup Wisuda')`);
  await expectError(
    () => db.query(`select public.submit_review('R', 5, 'Bagus sekali', '')`),
    /Nama minimal 2 karakter/,
  );
  await expectError(
    () => db.query(`select public.submit_review('Rina', 6, 'Bagus sekali', '')`),
    /Rating harus 1 sampai 5/,
  );
  await expectError(
    () => db.query(`select public.submit_review('Rina', 5, 'ok', '')`),
    /Ulasan minimal 5 karakter/,
  );
  await expectError(
    () => db.query(`insert into reviews (name, rating, comment, is_published) values ('Anon', 5, 'Coba langsung', true)`),
    /permission denied|row-level security/,
  );
  assert.equal((await one(`select count(*)::int as c from reviews`)).c, 1, "new review must be visible immediately");
  const publicReview = await one(`select name, rating, comment, service_name from reviews`);
  assert.deepEqual(publicReview, {
    name: "Rina",
    rating: 5,
    comment: "Hasil riasan rapi dan tahan lama.",
    service_name: "Makeup Wisuda",
  });
  const v1 = (await one(`select version::bigint as v from realtime_signals where id = 1`)).v;
  assert.ok(v1 > v0, "review insert must bump realtime signal");

  await setActor("authenticated", "bukan@admin.local");
  assert.equal((await one(`select count(*)::int as c from reviews`)).c, 1);
  await expectError(
    () => db.query(`select public.admin_save_review(null, 'Admin', 5, 'Ulasan admin', '', true)`),
    /Akses ditolak/,
  );
  await expectError(
    () => db.query(`select public.admin_delete_review(gen_random_uuid())`),
    /Akses ditolak/,
  );

  await setActor("authenticated", "Owner@Aliyya.local");
  assert.equal((await one(`select count(*)::int as c from reviews`)).c, 1);
  const saved = await callComposite(
    `public.admin_save_review(p_id => null, p_name => 'Admin', p_rating => 4, p_comment => 'Ulasan dari admin', p_service_name => '', p_is_published => true)`,
  );
  assert.equal(saved.is_published, true);
  await db.query(`select public.admin_save_review(p_id => $1, p_name => 'Admin', p_rating => 5, p_comment => 'Ulasan admin diperbarui', p_service_name => 'Makeup Pesta', p_is_published => true)`, [saved.id]);

  await setActor("anon");
  const published = await one(
    `select name, rating, comment, service_name from reviews where id = $1`,
    [saved.id],
  );
  assert.deepEqual(published, { name: "Admin", rating: 5, comment: "Ulasan admin diperbarui", service_name: "Makeup Pesta" });

  await setActor("authenticated", "Owner@Aliyya.local");
  const v2 = (await one(`select version::bigint as v from realtime_signals where id = 1`)).v;
  await db.query(`select public.admin_delete_review(p_id => $1)`, [saved.id]);
  await expectError(
    () => db.query(`select public.admin_delete_review(p_id => $1)`, [saved.id]),
    /Ulasan tidak ditemukan/,
  );
  const v3 = (await one(`select version::bigint as v from realtime_signals where id = 1`)).v;
  assert.ok(v3 > v2, "review delete must bump realtime signal");
  ok("reviews: public submit appears immediately, admin publish/edit/delete, RLS blocks direct writes");

  await setActor("postgres");
  await db.query(`update settings set brand_name = 'Aliyya MakeUp', email = 'hello@aliyyamakeup.id', instagram = 'aliyyamakeup', about_text = 'Tentang Aliyya MakeUp' where id = 1`);
  await db.query(`update bank_accounts set account_holder = 'Aliyya MakeUp'`);
  await db.exec(migration2);
  const mid = await one(`select brand_name, email, instagram, about_text from settings where id = 1`);
  assert.equal(mid.brand_name, "Aliyya Beauty");
  assert.equal(mid.email, "hello@aliyyabeauty.id");
  assert.equal(mid.instagram, "aliyyabeauty");
  assert.equal(mid.about_text, "Tentang Aliyya Beauty");
  await db.exec(migration3);
  const upgraded = await one(`select brand_name, email, instagram, about_text from settings where id = 1`);
  assert.equal(upgraded.brand_name, "RiasFlow");
  assert.equal(upgraded.email, "hello@aliyyabeauty.id");
  assert.equal(upgraded.instagram, "aliyyabeauty");
  assert.equal(upgraded.about_text, "Tentang RiasFlow");
  assert.equal((await one(`select count(*)::int as c from bank_accounts where account_holder <> 'RiasFlow'`)).c, 0);
  await db.exec(migration2);
  await db.exec(migration3);
  await db.exec(migration6);
  await db.exec(migration7);
  assert.equal((await one(`select brand_name from settings where id = 1`)).brand_name, "RiasFlow");
  assert.equal((await one(`select count(*)::int as c from reviews`)).c, 1, "re-running migration must keep reviews");
  assert.equal((await one(`select count(*)::int as c from pg_proc where proname = 'admin_complete_booking_settled'`)).c, 1);
  ok("migration 0002 + 0003 + 0006 + 0007 are idempotent and upgrade legacy brand rows");
}
{
  await setActor("postgres");
  const totals = await one(`select coalesce(sum(debit), 0)::bigint as d, coalesce(sum(credit), 0)::bigint as c from journal_lines`);
  assert.equal(String(totals.d), String(totals.c), "ledger must stay balanced");
  const perJournal = await all(`select j.id, sum(jl.debit)::bigint as d, sum(jl.credit)::bigint as c from journals j join journal_lines jl on jl.journal_id = j.id group by j.id having sum(jl.debit) <> sum(jl.credit)`);
  assert.equal(perJournal.length, 0);
  const numbers = await all(`select number from journals`);
  assert.equal(new Set(numbers.map((n) => n.number)).size, numbers.length);
  console.log(`  journal entries: ${numbers.length}, total debit = total credit = ${totals.d}`);
  ok("all journal entries balanced and uniquely numbered");
}

/* ------------------- operations, roles, customer notes, push -------------- */
{
  await setActor("postgres");
  assert.equal(
    (await one(`select count(*)::int as c from information_schema.columns where table_schema = 'public' and table_name = 'admin_users' and column_name = 'role'`)).c,
    0,
    "role column must not exist before migration 0008",
  );
  await db.exec(migration8);

  assert.equal((await one(`select role from admin_users where email = 'owner@aliyya.local'`)).role, "owner");
  await db.query(`insert into public.admin_users (email) values ('staff@aliyya.local')`);
  assert.equal((await one(`select role from admin_users where email = 'staff@aliyya.local'`)).role, "staff");
  await expectError(() => db.query(`insert into public.admin_users (email, role) values ('x@aliyya.local', 'superuser')`), /admin_users_role_check|check constraint/);

  const target = await one(`select id from bookings order by created_at limit 1`);
  assert.equal((await one(`select location_type, event_address, event_maps_url, people_count from bookings where id = $1`, [target.id])).location_type, "studio");
  await db.query(
    `update public.bookings set location_type = 'onsite', event_address = 'Jl. Melati No. 5', event_maps_url = 'https://maps.app.goo.gl/abc', people_count = 4 where id = $1`,
    [target.id],
  );
  assert.equal((await one(`select event_address, people_count from bookings where id = $1`, [target.id])).people_count, 4);
  await expectError(
    () => db.query(`update public.bookings set location_type = 'rumah' where id = $1`, [target.id]),
    /bookings_location_type_check|check constraint/,
  );
  await expectError(
    () => db.query(`update public.bookings set people_count = 101 where id = $1`, [target.id]),
    /bookings_people_count_check|check constraint/,
  );

  await setActor("authenticated", "Owner@Aliyya.local");
  assert.equal((await one(`select public.is_owner() as v`)).v, true);
  assert.equal((await one(`select public.admin_role() as v`)).v, "owner");
  await expectError(() => db.query(`select public._require_owner()`), /permission denied/);

  await setActor("authenticated", "Staff@Aliyya.local");
  assert.equal((await one(`select public.is_admin() as v`)).v, true);
  assert.equal((await one(`select public.is_owner() as v`)).v, false);
  assert.equal((await one(`select public.admin_role() as v`)).v, "staff");
  await expectError(
    () => db.query(`select public.admin_save_settings(p_settings => '{"brandName":"RiasFlow"}'::jsonb, p_banks => '[]'::jsonb)`),
    /hanya untuk owner/,
  );
  await expectError(
    () => db.query(`select public.admin_create_expense(current_date, 'Uji staf', 1000, $1, $2, null)`, [ID.expSupplies, ID.cash]),
    /hanya untuk owner/,
  );
  await expectError(
    () => db.query(`select public.admin_save_account(null, '9999', 'Akun staf', 'expense', 'debit', false, true)`),
    /hanya untuk owner/,
  );
  await expectError(
    () => db.query(`select public.admin_create_journal(current_date, 'Uji staf', '[]'::jsonb)`),
    /hanya untuk owner/,
  );
  await expectError(
    () => db.query(`select public.admin_close_period('2020-01')`),
    /hanya untuk owner/,
  );
  const staffUpdated = await one(
    `with u as (update public.weekly_hours set open_time = '10:30' where weekday = 1 returning 1) select count(*)::int as c from u`,
  );
  assert.equal(staffUpdated.c, 0, "staff cannot update weekly_hours");
  await db.query(`insert into public.customer_notes (phone, notes) values ('081200000000', 'Catatan staf')`);
  assert.equal((await one(`select notes from customer_notes where phone = '081200000000'`)).notes, "Catatan staf");
  await db.query(`delete from public.customer_notes where phone = '081200000000'`);
  await expectError(
    () => db.query(`insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/staff', 'k', 'a')`),
    /row-level security|permission denied/,
  );
  assert.equal((await one(`select count(*)::int as c from push_subscriptions`)).c, 0);

  await setActor("authenticated", "bukan@admin.local");
  assert.equal((await one(`select count(*)::int as c from customer_notes`)).c, 0);
  await expectError(
    () => db.query(`insert into public.customer_notes (phone, notes) values ('081200000000', 'ok')`),
    /row-level security|permission denied/,
  );
  assert.equal((await one(`select count(*)::int as c from push_subscriptions`)).c, 0);
  await expectError(
    () => db.query(`insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/nonadmin', 'k', 'a')`),
    /row-level security|permission denied/,
  );

  await setActor("anon");
  await expectError(() => db.query(`select count(*)::int as c from customer_notes`), /permission denied/);
  await expectError(
    () => db.query(`insert into public.customer_notes (phone, notes) values ('081200000000', 'ok')`),
    /permission denied|row-level security/,
  );
  await expectError(() => db.query(`select count(*)::int as c from push_subscriptions`), /permission denied/);
  await expectError(
    () => db.query(`insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/anon', 'k', 'a')`),
    /permission denied|row-level security/,
  );

  await setActor("authenticated", "Owner@Aliyya.local");
  await db.query(`select public.admin_save_settings(p_settings => $1::jsonb, p_banks => $2::jsonb)`, [
    JSON.stringify({ brandName: "RiasFlow", dpPercent: 30, holdMinutes: 60, reminderMinutes: [1440, 120] }),
    JSON.stringify([
      { bankName: "BCA", accountNumber: "1234567890", accountHolder: "RiasFlow", accountingAccountId: ID.bank, isActive: true, sortOrder: 1 },
    ]),
  ]);
  assert.equal((await one(`select brand_name from settings where id = 1`)).brand_name, "RiasFlow");
  const ownerJournal = await callComposite(
    `public.admin_create_journal(p_date => '${today}'::date, p_memo => 'Uji owner 0008', p_lines => $1::jsonb)`,
    [
      JSON.stringify([
        { accountId: ID.cash, debit: 1000, credit: 0, memo: "Uji" },
        { accountId: ID.equity, debit: 0, credit: 1000, memo: "Uji" },
      ]),
    ],
  );
  assert.equal(ownerJournal.memo, "Uji owner 0008");
  const ownerUpdated = await one(
    `with u as (update public.weekly_hours set open_time = '10:30' where weekday = 1 returning 1) select count(*)::int as c from u`,
  );
  assert.equal(ownerUpdated.c, 1, "owner can update weekly_hours");
  await db.query(`update public.weekly_hours set open_time = '08:00' where weekday = 1`);
  await db.query(`insert into public.customer_notes (phone, notes) values ('081234567890', 'Alergi lateks')`);
  await db.query(
    `insert into public.push_subscriptions (endpoint, p256dh, auth) values ('https://push.example/owner', 'k', 'a')`,
  );
  assert.equal((await one(`select notes from customer_notes where phone = '081234567890'`)).notes, "Alergi lateks");
  assert.equal((await one(`select count(*)::int as c from push_subscriptions`)).c, 1);

  await setActor("postgres");
  await db.exec(migration8);
  assert.equal((await one(`select role from admin_users where email = 'owner@aliyya.local'`)).role, "owner");
  assert.equal((await one(`select role from admin_users where email = 'staff@aliyya.local'`)).role, "staff");
  assert.equal((await one(`select event_address from bookings where id = $1`, [target.id])).event_address, "Jl. Melati No. 5");
  assert.equal((await one(`select count(*)::int as c from push_subscriptions`)).c, 1);
  ok("migration 0008: role backfill/default, owner-only RPCs and weekly hours, RLS notes/push, location checks, idempotent");
}

/* -------------------- booking people count (0009) ------------------------ */
{
  await setActor("postgres");
  assert.equal(
    (await one(`select count(*)::int as c from pg_proc where proname = 'secure_create_booking'`)).c,
    1,
    "hanya overload lama sebelum 0009",
  );
  await db.exec(migration9);
  assert.equal((await one(`select count(*)::int as c from pg_proc where proname = 'secure_create_booking'`)).c, 2);

  const createBookingCount = async (params) => {
    const row = await one(
      `select public.secure_create_booking(
        p_service_id => $1, p_quote_token => $2, p_start_at => $3::timestamptz, p_hours => $4,
        p_customer_name => $5, p_customer_phone => $6, p_notes => $7, p_payment_option => $8,
        p_people_count => $9, p_external_busy => $10::jsonb) as r`,
      [
        params.serviceId,
        params.quoteToken ?? null,
        params.startAt,
        params.hours ?? null,
        params.name,
        params.phone,
        params.notes ?? "",
        params.option,
        params.peopleCount,
        JSON.stringify(params.externalBusy ?? []),
      ],
    );
    return row.r;
  };

  await setActor("service_role");
  const day7 = addDaysKey(today, 7);
  const day8 = addDaysKey(today, 8);
  const day9 = addDaysKey(today, 9);
  await expectError(
    () => createBookingCount({ serviceId: ID.svcWisuda, startAt: witaIso(day7, "10:00"), name: "Budi", phone: "081234567891", option: "full", peopleCount: null }),
    /wajib diisi/,
    "count null",
  );
  await expectError(
    () => createBookingCount({ serviceId: ID.svcWisuda, startAt: witaIso(day7, "10:00"), name: "Budi", phone: "081234567891", option: "full", peopleCount: 0 }),
    /1 sampai 100/,
    "count 0",
  );
  await expectError(
    () => createBookingCount({ serviceId: ID.svcWisuda, startAt: witaIso(day7, "10:00"), name: "Budi", phone: "081234567891", option: "full", peopleCount: 101 }),
    /1 sampai 100/,
    "count 101",
  );

  const bookingPeopleSession = await createBookingCount({
    serviceId: ID.svcWisuda,
    startAt: witaIso(day7, "10:00"),
    name: "Siti Tiga Orang",
    phone: "081234567892",
    option: "dp",
    peopleCount: 3,
  });
  assert.equal(bookingPeopleSession.booking.people_count, 3);
  assert.equal(bookingPeopleSession.booking.total_amount, 1050000);
  assert.equal(bookingPeopleSession.booking.amount_due, 315000);
  assert.equal(bookingPeopleSession.payment.amount, 315000);

  const bookingPeopleHourly = await createBookingCount({
    serviceId: ID.svcHourly,
    hours: 2,
    startAt: witaIso(day8, "10:00"),
    name: "Dewi Dua Orang",
    phone: "081298765433",
    option: "full",
    peopleCount: 2,
  });
  assert.equal(bookingPeopleHourly.booking.hours, 2);
  assert.equal(bookingPeopleHourly.booking.people_count, 2);
  assert.equal(bookingPeopleHourly.booking.total_amount, 600000);
  assert.equal(bookingPeopleHourly.booking.amount_due, 600000);
  assert.equal(bookingPeopleHourly.payment.amount, 600000);

  const bookingLegacyNine = await createBooking({
    serviceId: ID.svcWisuda,
    startAt: witaIso(day9, "10:00"),
    name: "Legacy Sembilan",
    phone: "081234567893",
    option: "full",
  });
  assert.equal(bookingLegacyNine.booking.people_count, null);
  assert.equal(bookingLegacyNine.booking.total_amount, 350000);

  await setActor("anon");
  await expectError(
    () =>
      db.query(
        `select public.secure_create_booking($1::uuid, null::text, $2::timestamptz, null::int, 'Anon'::text, '081234567890'::text, ''::text, 'full'::text, 1::int, '[]'::jsonb)`,
        [ID.svcWisuda, witaIso(day7, "14:00")],
      ),
    /permission denied/,
    "anon new overload",
  );

  await setActor("postgres");
  await db.exec(migration9);
  assert.equal((await one(`select count(*)::int as c from pg_proc where proname = 'secure_create_booking'`)).c, 2);
  assert.equal((await one(`select people_count from bookings where id = $1`, [bookingPeopleSession.booking.id])).people_count, 3);
  ok("migration 0009: overload jumlah orang, validasi 1..100, harga sesi & per jam dikali orang, kompatibilitas 9 argumen, idempoten");
}

/* -------------------- operational features (0010) ------------------------- */
{
  await setActor("postgres");
  assert.equal(
    (await one(`select count(*)::int as c from information_schema.columns where table_schema = 'public' and table_name = 'bookings' and column_name = 'transport_fee'`)).c,
    0,
    "kolom tambahan belum ada sebelum 0010",
  );
  await db.exec(migration10);

  await setActor("authenticated", "Owner@Aliyya.local");

  // Voucher dikelola admin (authenticated owner/staff).
  await db.query(`insert into public.vouchers (code, discount_type, value, min_amount, is_active) values ('RIAS10', 'percent', 10, 500000, true)`);
  await expectError(
    () => db.query(`insert into public.vouchers (code, discount_type, value) values ('RIAS10', 'percent', 5)`),
    /duplicate key|unique constraint/,
  );
  await expectError(
    () => db.query(`insert into public.vouchers (code, discount_type, value) values ('BAD', 'percent', 120)`),
    /vouchers_value_check|check constraint/,
  );

  const day10 = addDaysKey(today, 10);
  const day11 = addDaysKey(today, 11);
  await setActor("authenticated", "Staff@Aliyya.local");
  const manual = await callComposite(
    `public.admin_save_booking(
      p_booking_id => null, p_service_id => $1, p_start_at => $2::timestamptz, p_hours => null,
      p_customer_name => 'Manual Satu', p_customer_phone => '081234567894', p_notes => 'Datang langsung',
      p_location_type => 'onsite', p_event_address => 'Jl. Melati No. 5', p_event_maps_url => 'https://maps.app.goo.gl/abc',
      p_people_count => 2, p_payment_option => 'dp', p_transport_fee => 50000, p_addon_fee => 25000,
      p_addon_note => 'Hair do', p_manual_discount => 10000, p_voucher_code => 'rias10')`,
    [ID.svcWisuda, witaIso(day10, "10:00")],
  );
  assert.equal(manual.status, "confirmed");
  assert.equal(manual.is_manual, true);
  assert.equal(manual.people_count, 2);
  assert.equal(manual.location_type, "onsite");
  assert.equal(manual.transport_fee, 50000);
  assert.equal(manual.addon_fee, 25000);
  assert.equal(manual.addon_note, "Hair do");
  assert.equal(manual.manual_discount, 10000);
  assert.equal(manual.discount_amount, 70000);
  assert.equal(manual.voucher_code, "RIAS10");
  assert.equal(manual.total_amount, 695000);
  assert.equal(manual.dp_percent, 30);
  assert.equal(manual.amount_due, 208500);
  assert.equal(manual.payment_status, "unpaid");
  assert.equal(manual.hold_expires_at, null);

  await expectError(
    () => db.query(
      `select public.admin_save_booking(null, $1, $2::timestamptz, null, 'Manual Dua', '081234567895', '', 'studio', '', '', 1, 'full', 0, 0, '', 0, 'SALAH')`,
      [ID.svcWisuda, witaIso(day10, "14:00")],
    ),
    /voucher tidak valid/i,
  );
  await expectError(
    () => db.query(
      `select public.admin_save_booking(null, $1, $2::timestamptz, null, 'Manual Tiga', '081234567895', '', 'onsite', '', '', 1, 'full', 0, 0, '', 0, '')`,
      [ID.svcWisuda, witaIso(day10, "14:00")],
    ),
    /Alamat lokasi onsite wajib/,
  );
  await expectError(
    () => db.query(
      `select public.admin_save_booking(null, $1, $2::timestamptz, null, 'Manual Empat', '081234567895', '', 'studio', '', '', 0, 'full', 0, 0, '', 0, '')`,
      [ID.svcWisuda, witaIso(day10, "14:00")],
    ),
    /Jumlah orang/,
  );
  await expectError(
    () => db.query(
      `select public.admin_save_booking(null, $1, $2::timestamptz, null, 'Manual Negatif', '081234567895', '', 'studio', '', '', 1, 'full', -1, 0, '', 0, '')`,
      [ID.svcWisuda, witaIso(day10, "14:00")],
    ),
    /Biaya dan diskon harus/,
  );

  // Ubah booking: jumlah orang 1, tanpa biaya/diskon/voucher -> harga dasar.
  const updated = await callComposite(
    `public.admin_save_booking(
      p_booking_id => $1, p_service_id => $2, p_start_at => $3::timestamptz, p_hours => null,
      p_customer_name => 'Manual Satu Diubah', p_customer_phone => '081234567894', p_notes => '',
      p_location_type => 'studio', p_event_address => '', p_event_maps_url => '',
      p_people_count => 1, p_payment_option => 'full', p_transport_fee => 0, p_addon_fee => 0,
      p_addon_note => '', p_manual_discount => 0, p_voucher_code => '')`,
    [manual.id, ID.svcWisuda, witaIso(day10, "11:00")],
  );
  assert.equal(updated.customer_name, "Manual Satu Diubah");
  assert.equal(updated.people_count, 1);
  assert.equal(updated.total_amount, 350000);
  assert.equal(updated.amount_due, 350000);
  assert.equal(updated.payment_option, "full");
  assert.equal(updated.location_type, "studio");
  assert.equal(updated.discount_amount, 0);
  await expectError(
    () => db.query(`select public.admin_save_booking($1, $2, $3::timestamptz, null, 'Valid Diedit', '081234567895', '', 'studio', '', '', 1, 'full', 0, 0, '', 0, '')`, [bookingA.booking.id, ID.svcWisuda, witaIso(day10, "15:00")]),
    /tidak bisa diubah/,
  );

  // Pengajuan klien: ubah jadwal lalu setujui.
  const reqRe = await one(
    `insert into public.booking_requests (booking_id, type, status, requested_start_at, reason)
     values ($1, 'reschedule', 'pending', $2::timestamptz, 'Bentrok acara') returning *`,
    [manual.id, witaIso(day11, "10:00")],
  );
  const resolvedRe = await callComposite(
    `public.admin_resolve_booking_request(p_request_id => $1, p_action => 'approve', p_note => 'Disetujui')`,
    [reqRe.id],
  );
  assert.equal(resolvedRe.status, "approved");
  assert.equal(resolvedRe.admin_note, "Disetujui");
  assert.ok(resolvedRe.resolved_at);
  const moved = await one(`select start_at, end_at from bookings where id = $1`, [manual.id]);
  assert.equal(new Date(moved.start_at).toISOString(), witaIso(day11, "10:00"));
  assert.equal(new Date(moved.end_at).getTime() - new Date(moved.start_at).getTime(), 120 * 60000);
  await expectError(
    () => db.query(`select public.admin_resolve_booking_request($1, 'reject', '')`, [reqRe.id]),
    /sudah diproses/,
  );

  // Pengajuan batal: setujui -> booking cancelled via admin_cancel_booking.
  const manualCancel = await callComposite(
    `public.admin_save_booking(
      p_booking_id => null, p_service_id => $1, p_start_at => $2::timestamptz, p_hours => null,
      p_customer_name => 'Manual Batal', p_customer_phone => '081234567896', p_notes => '',
      p_location_type => 'studio', p_event_address => '', p_event_maps_url => '',
      p_people_count => 1, p_payment_option => 'full', p_transport_fee => 0, p_addon_fee => 0,
      p_addon_note => '', p_manual_discount => 0, p_voucher_code => '')`,
    [ID.svcWisuda, witaIso(day10, "14:00")],
  );
  const reqCancel = await one(
    `insert into public.booking_requests (booking_id, type, status, reason)
     values ($1, 'cancel', 'pending', 'Sakit') returning *`,
    [manualCancel.id],
  );
  const rejected = await callComposite(
    `public.admin_resolve_booking_request(p_request_id => $1, p_action => 'reject', p_note => 'Bisa dijadwalkan ulang')`,
    [reqCancel.id],
  );
  assert.equal(rejected.status, "rejected");
  assert.equal((await one(`select status from bookings where id = $1`, [manualCancel.id])).status, "confirmed");
  const reqCancel2 = await one(
    `insert into public.booking_requests (booking_id, type, status, reason)
     values ($1, 'cancel', 'pending', 'Sakit lagi') returning *`,
    [manualCancel.id],
  );
  await db.query(`select public.admin_resolve_booking_request($1, 'approve', 'Dibatalkan')`, [reqCancel2.id]);
  assert.equal((await one(`select status from bookings where id = $1`, [manualCancel.id])).status, "cancelled");

  // Briefing + pengajuan: RLS admin boleh, anon ditolak.
  await db.query(
    `insert into public.booking_briefings (booking_id, theme, skin_condition, allergies, outfit, preferred_look, notes, reference_paths)
     values ($1, 'Wisuda', 'Kering', 'Lateks', 'Kebaya', 'Natural', 'Datang pagi', array['briefing/a.webp'])`,
    [manual.id],
  );
  await db.query(
    `insert into public.booking_briefings (booking_id, theme) values ($1, 'Baru')
     on conflict (booking_id) do update set theme = excluded.theme`,
    [manual.id],
  );
  assert.equal((await one(`select theme, reference_paths from booking_briefings where booking_id = $1`, [manual.id])).theme, "Baru");
  assert.equal((await one(`select count(*)::int as c from booking_requests`)).c, 3);

  await setActor("anon");
  await expectError(() => db.query(`select count(*)::int as c from booking_requests`), /permission denied|row-level security/);
  await expectError(() => db.query(`select count(*)::int as c from booking_briefings`), /permission denied|row-level security/);
  await expectError(() => db.query(`select count(*)::int as c from vouchers`), /permission denied|row-level security/);
  await setActor("authenticated", "bukan@admin.local");
  assert.equal((await one(`select count(*)::int as c from booking_requests`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from booking_briefings`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from vouchers`)).c, 0);
  await expectError(
    () => db.query(`select public.admin_save_booking(null, $1, $2::timestamptz, null, 'Nope', '081234567895', '', 'studio', '', '', 1, 'full', 0, 0, '', 0, '')`, [ID.svcWisuda, witaIso(day10, "16:00")]),
    /Akses ditolak/,
  );

  await setActor("postgres");
  await db.exec(migration10);
  assert.equal((await one(`select count(*)::int as c from vouchers where code = 'RIAS10'`)).c, 1);
  assert.equal((await one(`select count(*)::int as c from booking_requests`)).c, 3);
  assert.equal((await one(`select total_amount from bookings where id = $1`, [manual.id])).total_amount, 350000);
  ok("migration 0010: kolom biaya/diskon/voucher, booking manual/ubah, pengajuan klien, briefing, voucher RLS, idempoten");
}

await setActor("postgres");
{
  const migration11 = readFileSync(new URL("../migrations/0011_settings_maps_url.sql", import.meta.url), "utf8");
  await db.exec(migration11);
  await db.exec(migration11);
  assert.equal((await one(`select maps_url from public.public_settings`)).maps_url, "");
  const bankRows = await all(`select id, bank_name, account_number, account_holder, accounting_account_id, is_active, sort_order from bank_accounts`);
  const banks = bankRows.map((b) => ({
    id: b.id,
    bankName: b.bank_name,
    accountNumber: b.account_number,
    accountHolder: b.account_holder,
    accountingAccountId: b.accounting_account_id,
    isActive: b.is_active,
    sortOrder: b.sort_order,
  }));
  const payload = { brandName: "RiasFlow", dpPercent: 30, holdMinutes: 60, reminderMinutes: [1440, 120], mapsUrl: " https://maps.app.goo.gl/abc " };
  await setActor("authenticated", "Owner@Aliyya.local");
  await db.query(`select public.admin_save_settings(p_settings => $1::jsonb, p_banks => $2::jsonb)`, [JSON.stringify(payload), JSON.stringify(banks)]);
  assert.equal((await one(`select maps_url from settings where id = 1`)).maps_url, "https://maps.app.goo.gl/abc");
  await setActor("anon");
  assert.equal((await one(`select maps_url from public.public_settings`)).maps_url, "https://maps.app.goo.gl/abc");
  await setActor("authenticated", "Owner@Aliyya.local");
  await expectError(
    () => db.query(`select public.admin_save_settings(p_settings => $1::jsonb, p_banks => $2::jsonb)`, [JSON.stringify({ ...payload, mapsUrl: "bukan link" }), JSON.stringify(banks)]),
    /Link Google Maps/,
  );
  await setActor("postgres");
  ok("migration 0011: kolom maps_url terpisah, view publik, validasi RPC, idempoten");
}

await setActor("postgres");
{
  const seedSql = readFileSync(new URL("../seed.sql", import.meta.url), "utf8");
  await db.exec(seedSql);
  await db.exec(seedSql);
  const counts = await one(`select
    (select count(*)::int from settings) as settings,
    (select count(*)::int from bank_accounts) as banks,
    (select count(*)::int from accounts) as accounts,
    (select count(*)::int from services) as services,
    (select count(*)::int from gallery_categories) as cats,
    (select count(*)::int from gallery_items) as items,
    (select count(*)::int from weekly_hours) as hours,
    (select count(*)::int from time_blocks) as blocks,
    (select count(*)::int from bookings) as bookings,
    (select count(*)::int from payments) as payments,
    (select count(*)::int from journals) as journals,
    (select count(*)::int from journal_lines) as lines,
    (select count(*)::int from expenses) as expenses,
    (select count(*)::int from closed_periods) as closed,
    (select count(*)::int from reviews) as reviews`);
  assert.deepEqual(counts, {
    settings: 1, banks: 1, accounts: 20, services: 7, cats: 6, items: 24, hours: 7, blocks: 8,
    bookings: 117, payments: 152, journals: 217, lines: 487, expenses: 28, closed: 2, reviews: 4,
  });
  assert.equal((await one(`select brand_name from settings where id = 1`)).brand_name, "RiasFlow");
  assert.equal((await one(`select count(*)::int as c from admin_users where email = 'owner@aliyya.local'`)).c, 1);
  assert.equal((await one(`select role from admin_users where email = 'owner@aliyya.local'`)).role, "owner");
  assert.equal((await one(`select count(*)::int as c from bookings where location_type <> 'studio'`)).c, 0);
  assert.equal((await one(`select count(*)::int as c from reviews where not is_published`)).c, 0);
  const totals = await one(`select coalesce(sum(debit), 0)::bigint as d, coalesce(sum(credit), 0)::bigint as c from journal_lines`);
  assert.equal(String(totals.d), String(totals.c), "seeded ledger must be balanced");
  const perJournal = await all(`select j.id from journals j join journal_lines jl on jl.journal_id = j.id group by j.id having sum(jl.debit) <> sum(jl.credit)`);
  assert.equal(perJournal.length, 0);
  const paymentMismatch = await all(`select b.id from bookings b left join payments p on p.booking_id = b.id group by b.id having b.amount_paid <> coalesce(sum(p.amount) filter (where p.status = 'verified'), 0)`);
  assert.equal(paymentMismatch.length, 0, "seeded bookings must match verified payments");
  ok("seed.sql applies cleanly, is rerunnable, preserves admin_users, and seeds balanced demo data");
}

console.log(`\nALL ${passed} CHECKS PASSED`);
await db.close();
