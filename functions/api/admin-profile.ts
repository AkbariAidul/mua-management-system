// Admin profile updates (name, email, password, avatar) via Supabase Admin API.
// Email changes apply immediately and stay in admin_users; deployed as Cloudflare Pages Function.

interface Env {
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

interface AuthUser {
  id?: unknown;
  email?: unknown;
  user_metadata?: unknown;
}

type JsonObject = Record<string, unknown>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

const text = (value: unknown): string => (typeof value === "string" ? value : "");

function supabaseError(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const record = payload as JsonObject;
  for (const key of ["msg", "error_description", "message", "error"]) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return "";
}

function validateProfile(body: JsonObject): { name: string; email: string; password?: string; avatarUrl: string | null } | string {
  const name = text(body.name).trim();
  if (!name) return "Nama wajib diisi.";
  if (name.length > 80) return "Nama maksimal 80 karakter.";
  const email = text(body.email).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Format email tidak valid.";
  const rawPassword = text(body.password);
  const password = rawPassword.length > 0 ? rawPassword : undefined;
  if (password !== undefined && password.length < 6) return "Password minimal 6 karakter.";
  return { name, email, password, avatarUrl: text(body.avatarUrl) || null };
}

export async function onRequestPost(context: PagesContext): Promise<Response> {
  const { request, env } = context;
  const supabaseUrl = (env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
  const anonKey = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  const serviceKey = (env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!supabaseUrl || !anonKey || !serviceKey) {
    return json({ error: "Konfigurasi server belum lengkap." }, 500);
  }

  const authHeader = request.headers.get("Authorization") ?? request.headers.get("authorization") ?? "";
  const token = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return json({ error: "Sesi admin berakhir. Silakan masuk kembali." }, 401);

  const body = (await request.json().catch(() => null)) as JsonObject | null;
  if (!body) return json({ error: "Data profil tidak valid." }, 400);
  const valid = validateProfile(body);
  if (typeof valid === "string") return json({ error: valid }, 400);

  const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { apikey: anonKey, Authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) return json({ error: "Sesi admin berakhir. Silakan masuk kembali." }, 401);
  const user = (await userRes.json().catch(() => null)) as AuthUser | null;
  const userId = text(user?.id);
  const oldEmail = text(user?.email).trim().toLowerCase();
  if (!userId || !oldEmail) return json({ error: "Sesi admin berakhir. Silakan masuk kembali." }, 401);

  const adminRes = await fetch(`${supabaseUrl}/rest/v1/rpc/is_admin`, {
    method: "POST",
    headers: { apikey: anonKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: "{}",
  });
  const isAdmin = adminRes.ok ? await adminRes.json().catch(() => false) : false;
  if (isAdmin !== true) {
    return json({ error: "Akun ini bukan admin. Tambahkan email Anda ke tabel admin_users di Supabase." }, 403);
  }

  const existingMeta =
    user?.user_metadata && typeof user.user_metadata === "object" ? (user.user_metadata as JsonObject) : {};
  const emailChanged = valid.email !== oldEmail;
  const serviceHeaders = {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
  const authBody: JsonObject = {
    email: valid.email,
    email_confirm: true,
    user_metadata: { ...existingMeta, full_name: valid.name, avatar_url: valid.avatarUrl },
  };
  if (valid.password) authBody.password = valid.password;

  const updateRes = await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: "PUT",
    headers: serviceHeaders,
    body: JSON.stringify(authBody),
  });
  if (!updateRes.ok) {
    const detail = await updateRes.json().catch(() => null);
    return json({ error: supabaseError(detail) || "Gagal menyimpan profil." }, 400);
  }

  if (emailChanged) {
    const findRes = await fetch(
      `${supabaseUrl}/rest/v1/admin_users?select=email&email=ilike.${encodeURIComponent(valid.email)}`,
      { headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` } },
    );
    const found = findRes.ok ? await findRes.json().catch(() => null) : null;
    if (!Array.isArray(found) || found.length === 0) {
      const patchRes = await fetch(
        `${supabaseUrl}/rest/v1/admin_users?email=ilike.${encodeURIComponent(oldEmail)}`,
        {
          method: "PATCH",
          headers: { ...serviceHeaders, Prefer: "return=representation" },
          body: JSON.stringify({ email: valid.email }),
        },
      );
      const patched = patchRes.ok ? await patchRes.json().catch(() => null) : null;
      if (!patchRes.ok || !Array.isArray(patched) || patched.length === 0) {
        // Roll back the auth email so the existing login keeps admin access.
        await fetch(`${supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
          method: "PUT",
          headers: serviceHeaders,
          body: JSON.stringify({ email: oldEmail, email_confirm: true }),
        }).catch(() => undefined);
        return json({ error: "Email login gagal disinkronkan. Coba lagi." }, 500);
      }
    }
  }

  return json({ data: { email: valid.email, name: valid.name, avatarUrl: valid.avatarUrl } });
}
