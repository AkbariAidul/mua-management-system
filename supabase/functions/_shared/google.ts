// Google Calendar integration via service account (one-way write + free/busy read).
// Secrets required: GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY (optional fallback: GOOGLE_CALENDAR_ID).

import type { SupabaseClient } from "npm:@supabase/supabase-js@2";
import { HttpError } from "./http.ts";

const SCOPE = "https://www.googleapis.com/auth/calendar";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const CALENDAR_API = "https://www.googleapis.com/calendar/v3";
const TZ = "Asia/Makassar";

export interface GoogleConfig {
  calendarId: string;
  serviceEmail: string;
  privateKeyPem: string;
}

export interface GoogleBusy {
  startAt: string;
  endAt: string;
  title: string;
}

export interface CalendarEventInput {
  summary: string;
  description: string;
  location: string;
  startAt: string;
  endAt: string;
  reminderMinutes: number[];
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function textToBase64Url(text: string): string {
  return bytesToBase64Url(new TextEncoder().encode(text));
}

function pemToPkcs8(pem: string): Uint8Array {
  const body = pem
    .replace(/\\n/g, "\n")
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s+/g, "");
  const binary = atob(body);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function googleErrorMessage(text: string, status: number): string {
  try {
    const body = JSON.parse(text) as {
      error?: string | { message?: string; status?: string };
      error_description?: string;
    };
    if (typeof body.error === "string") return body.error_description || body.error;
    if (body.error?.message) return body.error.message;
  } catch {
    // non-JSON body
  }
  return `HTTP ${status}`;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

async function getAccessToken(cfg: GoogleConfig): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAt - 60 > now) return cachedToken.token;

  let key: CryptoKey;
  try {
    key = await crypto.subtle.importKey(
      "pkcs8",
      pemToPkcs8(cfg.privateKeyPem),
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["sign"],
    );
  } catch {
    throw new Error("GOOGLE_PRIVATE_KEY tidak valid. Tempel private key service account format PEM utuh.");
  }

  const header = textToBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = textToBase64Url(
    JSON.stringify({ iss: cfg.serviceEmail, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }),
  );
  const unsigned = `${header}.${claims}`;
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned));
  const assertion = `${unsigned}.${bytesToBase64Url(new Uint8Array(signature))}`;

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Autentikasi service account Google gagal: ${googleErrorMessage(text, res.status)}`);
  }
  const data = JSON.parse(text) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("Google tidak mengembalikan access token.");
  cachedToken = { token: data.access_token, expiresAt: now + (data.expires_in ?? 3600) };
  return data.access_token;
}

export async function loadGoogleConfig(sb: SupabaseClient): Promise<GoogleConfig> {
  const serviceEmail = (Deno.env.get("GOOGLE_SERVICE_ACCOUNT_EMAIL") ?? "").trim();
  const privateKeyPem = (Deno.env.get("GOOGLE_PRIVATE_KEY") ?? "").trim();
  if (!serviceEmail || !privateKeyPem) {
    throw new HttpError(
      400,
      "Google Calendar belum dikonfigurasi. Isi secret GOOGLE_SERVICE_ACCOUNT_EMAIL dan GOOGLE_PRIVATE_KEY pada Edge Function (lihat docs/SETUP.md).",
    );
  }
  const { data, error } = await sb.from("settings").select("google_calendar_id").eq("id", 1).maybeSingle();
  if (error) throw error;
  const calendarId =
    ((data?.google_calendar_id as string | undefined) ?? "").trim() || (Deno.env.get("GOOGLE_CALENDAR_ID") ?? "").trim();
  if (!calendarId) {
    throw new HttpError(400, "ID Google Calendar belum diisi. Buka Pengaturan > Google Calendar, isi calendar ID, lalu simpan.");
  }
  return { calendarId, serviceEmail, privateKeyPem };
}

export async function googleFreeBusy(cfg: GoogleConfig, timeMinIso: string, timeMaxIso: string): Promise<GoogleBusy[]> {
  const token = await getAccessToken(cfg);
  const res = await fetch(`${CALENDAR_API}/freeBusy`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      timeMin: timeMinIso,
      timeMax: timeMaxIso,
      timeZone: TZ,
      items: [{ id: cfg.calendarId }],
    }),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Google Calendar freeBusy gagal: ${googleErrorMessage(text, res.status)}`);
  }
  const data = JSON.parse(text) as {
    calendars?: Record<
      string,
      { busy?: Array<{ start?: string; end?: string }>; errors?: Array<{ reason?: string; domain?: string }> }
    >;
  };
  const calendars = data.calendars ?? {};
  const cal = calendars[cfg.calendarId] ?? Object.values(calendars)[0];
  if (cal?.errors?.length) {
    throw new Error(
      `Google Calendar menolak akses (${cal.errors[0]?.reason ?? "akses ditolak"}). Pastikan kalender dibagikan ke ${cfg.serviceEmail} dengan izin "Membuat perubahan pada acara".`,
    );
  }
  return (cal?.busy ?? [])
    .filter((b) => typeof b.start === "string" && typeof b.end === "string")
    .map((b) => ({
      startAt: new Date(b.start as string).toISOString(),
      endAt: new Date(b.end as string).toISOString(),
      title: "Sibuk (Google Calendar)",
    }));
}

function eventBody(ev: CalendarEventInput) {
  return {
    summary: ev.summary,
    description: ev.description,
    location: ev.location,
    start: { dateTime: ev.startAt, timeZone: TZ },
    end: { dateTime: ev.endAt, timeZone: TZ },
    reminders: {
      useDefault: false,
      overrides: ev.reminderMinutes.map((minutes) => ({ method: "popup", minutes })),
    },
  };
}

export async function googleInsertEvent(cfg: GoogleConfig, ev: CalendarEventInput): Promise<string> {
  const token = await getAccessToken(cfg);
  const res = await fetch(`${CALENDAR_API}/calendars/${encodeURIComponent(cfg.calendarId)}/events`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(eventBody(ev)),
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Google Calendar menolak membuat acara: ${googleErrorMessage(text, res.status)}`);
  }
  const data = JSON.parse(text) as { id?: string };
  if (!data.id) throw new Error("Google Calendar tidak mengembalikan ID acara.");
  return data.id;
}

/** Returns "missing" when the event was deleted in Google Calendar so the caller can create a new one. */
export async function googleUpdateEvent(
  cfg: GoogleConfig,
  eventId: string,
  ev: CalendarEventInput,
): Promise<"ok" | "missing"> {
  const token = await getAccessToken(cfg);
  const res = await fetch(`${CALENDAR_API}/calendars/${encodeURIComponent(cfg.calendarId)}/events/${encodeURIComponent(eventId)}`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(eventBody(ev)),
  });
  const text = await res.text();
  if (res.status === 404 || res.status === 410) return "missing";
  if (!res.ok) {
    throw new Error(`Google Calendar menolak memperbarui acara: ${googleErrorMessage(text, res.status)}`);
  }
  return "ok";
}

/** Returns "missing" when the event was already gone from Google Calendar. */
export async function googleDeleteEvent(
  cfg: GoogleConfig,
  eventId: string,
): Promise<"ok" | "missing"> {
  const token = await getAccessToken(cfg);
  const res = await fetch(`${CALENDAR_API}/calendars/${encodeURIComponent(cfg.calendarId)}/events/${encodeURIComponent(eventId)}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 404 || res.status === 410) return "missing";
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Google Calendar menolak menghapus acara: ${googleErrorMessage(text, res.status)}`);
  }
  return "ok";
}
