import { existsSync } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { buildSeedTables, loadSeedState, RESET_TABLES, root } from "./generate-supabase-seed.mjs";

const envFile = path.join(root, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;

if (!url || !key) {
  console.error("Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di .env.local.");
  process.exit(1);
}

if (!isServerKey(key)) {
  console.error("SUPABASE_SERVICE_ROLE_KEY harus service role key atau secret key, bukan anon key.");
  process.exit(1);
}

const confirmed = process.argv.includes("--yes") || process.env.SEED_CONFIRM === "1";
if (!confirmed) {
  console.error("Perintah ini menghapus data operasional lalu mengisi data demo.");
  console.error("Jalankan ulang dengan --yes atau SEED_CONFIRM=1.");
  process.exit(1);
}

function isServerKey(value) {
  if (value.startsWith("sb_secret_")) return true;
  const parts = value.split(".");
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return payload.role === "service_role";
  } catch {
    return false;
  }
}

function fail(action, error) {
  console.error(`Gagal ${action}: ${error.message}`);
  process.exit(1);
}

const now = process.env.SEED_NOW ? new Date(process.env.SEED_NOW) : new Date();
const state = await loadSeedState(now);
const tables = buildSeedTables(state, now);
const supabase = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { error: journalError } = await supabase
  .from("journals")
  .update({ reversal_of: null })
  .not("reversal_of", "is", null);
if (journalError) fail("mengosongkan reversal_of", journalError);

for (const { table, key: column } of RESET_TABLES) {
  const { error } = await supabase.from(table).delete().not(column, "is", null);
  if (error) fail(`mengosongkan ${table}`, error);
}
console.log("Data operasional lama dihapus.");

for (const { table, columns, rows } of tables) {
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100).map((row) =>
      Object.fromEntries(columns.map((column, index) => [column, row[index] ?? null])),
    );
    const { error } = await supabase.from(table).insert(chunk);
    if (error) fail(`mengisi ${table}`, error);
  }
  console.log(`  ${table}: ${rows.length}`);
}

console.log(`Seed selesai: ${state.bookings.length} booking, ${state.payments.length} pembayaran, ${state.journals.length} jurnal.`);
