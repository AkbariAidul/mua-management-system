// Service-role Supabase client and admin guard for Edge Functions.

import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2";
import { HttpError } from "./http.ts";

export function serviceClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL") ?? "";
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!url || !key) {
    throw new HttpError(500, "Konfigurasi Supabase Edge Function belum lengkap (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Verifies the caller's Supabase access token belongs to a row in admin_users. */
export async function requireAdmin(req: Request, sb: SupabaseClient): Promise<string> {
  const header = req.headers.get("Authorization") ?? req.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new HttpError(401, "Sesi admin berakhir. Silakan masuk kembali.");
  const { data, error } = await sb.auth.getUser(token);
  const email = data?.user?.email ?? "";
  if (error || !email) throw new HttpError(401, "Sesi admin berakhir. Silakan masuk kembali.");
  const { data: admin, error: adminError } = await sb
    .from("admin_users")
    .select("email")
    .ilike("email", email)
    .maybeSingle();
  if (adminError) throw adminError;
  if (!admin) throw new HttpError(403, "Akun ini bukan admin. Tambahkan email Anda ke tabel admin_users di Supabase.");
  return email;
}
