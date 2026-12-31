// Standard Web Push (VAPID + aes128gcm) using Web Crypto. Zero external dependencies.
// Required secrets: VAPID_PRIVATE_KEY (base64url raw 32-byte P-256 key or PKCS8 PEM), VAPID_SUBJECT.
// Optional secret: VAPID_PUBLIC_KEY (falls back to deriving the public key from the private key).

import type { SupabaseClient } from "npm:@supabase/supabase-js@2";

export interface PushMessage {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

interface PushSubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

interface VapidConfig {
  privateKey: CryptoKey;
  publicKeyB64: string;
  subject: string;
}

const encoder = new TextEncoder();

const P256_P = 0xffffffff00000001000000000000000000000000ffffffffffffffffffffffffn;
const P256_A = P256_P - 3n;
const P256_GX = 0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n;
const P256_GY = 0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n;

type Point = { x: bigint; y: bigint } | null;

function mod(value: bigint): bigint {
  const result = value % P256_P;
  return result >= 0n ? result : result + P256_P;
}

function modInverse(value: bigint): bigint {
  let t = 0n;
  let newT = 1n;
  let r = P256_P;
  let newR = mod(value);
  while (newR !== 0n) {
    const q = r / newR;
    [t, newT] = [newT, t - q * newT];
    [r, newR] = [newR, r - q * newR];
  }
  if (r !== 1n) throw new Error("Kunci VAPID tidak valid.");
  return mod(t);
}

function pointAdd(a: Point, b: Point): Point {
  if (!a) return b;
  if (!b) return a;
  if (a.x === b.x && mod(a.y + b.y) === 0n) return null;
  let lambda: bigint;
  if (a.x === b.x && a.y === b.y) {
    if (a.y === 0n) return null;
    lambda = mod((3n * a.x * a.x + P256_A) * modInverse(2n * a.y));
  } else {
    lambda = mod((b.y - a.y) * modInverse(b.x - a.x));
  }
  const x = mod(lambda * lambda - a.x - b.x);
  const y = mod(lambda * (a.x - x) - a.y);
  return { x, y };
}

function scalarMultiply(scalar: bigint, point: Point): Point {
  let result: Point = null;
  let addend = point;
  let k = scalar;
  while (k > 0n) {
    if (k & 1n) result = pointAdd(result, addend);
    addend = pointAdd(addend, addend);
    k >>= 1n;
  }
  return result;
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  let result = 0n;
  for (const byte of bytes) result = (result << 8n) | BigInt(byte);
  return result;
}

function bigIntToBytes(value: bigint, length = 32): Uint8Array {
  const out = new Uint8Array(length);
  let current = value;
  for (let i = length - 1; i >= 0; i -= 1) {
    out[i] = Number(current & 0xffn);
    current >>= 8n;
  }
  return out;
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecode(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function importVapidPrivateKey(
  rawPrivate: string,
  rawPublic: string,
): Promise<{ privateKey: CryptoKey; publicKeyBytes: Uint8Array }> {
  let privateD: Uint8Array;
  let publicX: Uint8Array | null = null;
  let publicY: Uint8Array | null = null;

  if (rawPrivate.includes("BEGIN")) {
    const pemBody = rawPrivate
      .replace(/-----BEGIN [^-]+-----/g, "")
      .replace(/-----END [^-]+-----/g, "")
      .replace(/\s+/g, "");
    const der = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey(
      "pkcs8",
      der,
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign"],
    );
    const jwk = (await crypto.subtle.exportKey("jwk", key)) as JsonWebKey;
    if (!jwk.d || !jwk.x || !jwk.y) throw new Error("Kunci VAPID tidak lengkap.");
    privateD = base64UrlDecode(jwk.d);
    publicX = base64UrlDecode(jwk.x);
    publicY = base64UrlDecode(jwk.y);
  } else {
    privateD = base64UrlDecode(rawPrivate);
    if (privateD.length !== 32) throw new Error("Kunci VAPID harus 32 byte base64url atau PKCS8 PEM.");
    if (rawPublic) {
      const pub = base64UrlDecode(rawPublic);
      if (pub.length === 65 && pub[0] === 4) {
        publicX = pub.slice(1, 33);
        publicY = pub.slice(33, 65);
      }
    }
    if (!publicX || !publicY) {
      const scalar = bytesToBigInt(privateD);
      if (scalar <= 0n || scalar >= P256_P) throw new Error("Kunci VAPID tidak valid.");
      const point = scalarMultiply(scalar, { x: P256_GX, y: P256_GY });
      if (!point) throw new Error("Kunci VAPID tidak valid.");
      publicX = bigIntToBytes(point.x);
      publicY = bigIntToBytes(point.y);
    }
  }

  const jwk: JsonWebKey = {
    kty: "EC",
    crv: "P-256",
    x: base64UrlEncode(publicX),
    y: base64UrlEncode(publicY),
    d: base64UrlEncode(privateD),
    ext: true,
  };
  const privateKey = await crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const publicKeyBytes = concatBytes(new Uint8Array([4]), publicX, publicY);
  return { privateKey, publicKeyBytes };
}

async function loadVapid(): Promise<VapidConfig | null> {
  const subject = (Deno.env.get("VAPID_SUBJECT") ?? "").trim();
  const rawPrivate = (Deno.env.get("VAPID_PRIVATE_KEY") ?? "").trim();
  const rawPublic = (Deno.env.get("VAPID_PUBLIC_KEY") ?? Deno.env.get("NEXT_PUBLIC_VAPID_PUBLIC_KEY") ?? "").trim();
  if (!subject || !rawPrivate) return null;
  const { privateKey, publicKeyBytes } = await importVapidPrivateKey(rawPrivate, rawPublic);
  return {
    privateKey,
    publicKeyB64: base64UrlEncode(publicKeyBytes),
    subject,
  };
}

async function vapidAuthorization(vapid: VapidConfig, endpoint: string): Promise<string> {
  const aud = new URL(endpoint).origin;
  const header = base64UrlEncode(encoder.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const payload = base64UrlEncode(
    encoder.encode(
      JSON.stringify({
        aud,
        exp: Math.floor(Date.now() / 1000) + 12 * 3600,
        sub: vapid.subject,
      }),
    ),
  );
  const unsigned = `${header}.${payload}`;
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    vapid.privateKey,
    encoder.encode(unsigned),
  );
  const jwt = `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;
  return `vapid t=${jwt}, k=${vapid.publicKeyB64}`;
}

async function encryptAes128Gcm(
  payload: Uint8Array,
  p256dhB64: string,
  authB64: string,
): Promise<Uint8Array> {
  const uaPublic = base64UrlDecode(p256dhB64);
  if (uaPublic.length !== 65 || uaPublic[0] !== 4) throw new Error("Kunci p256dh langganan tidak valid.");
  const authSecret = base64UrlDecode(authB64);
  if (authSecret.length !== 16) throw new Error("Kunci auth langganan tidak valid.");

  const ephemeral = (await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  )) as CryptoKeyPair;
  const uaKey = await crypto.subtle.importKey(
    "raw",
    uaPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, ephemeral.privateKey, 256),
  );
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", ephemeral.publicKey));
  const salt = crypto.getRandomValues(new Uint8Array(16));

  const ecdhKey = await crypto.subtle.importKey("raw", ecdhSecret, { name: "HKDF" }, false, ["deriveBits"]);
  const keyInfo = concatBytes(encoder.encode("WebPush: info\0"), uaPublic, asPublic);
  const ikm = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt: authSecret, info: keyInfo },
      ecdhKey,
      256,
    ),
  );
  const ikmKey = await crypto.subtle.importKey("raw", ikm, { name: "HKDF" }, false, ["deriveBits"]);
  const cek = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt,
      info: encoder.encode("Content-Encoding: aes128gcm\0"),
    },
    ikmKey,
    128,
  );
  const nonce = await crypto.subtle.deriveBits(
    {
      name: "HKDF",
      hash: "SHA-256",
      salt,
      info: encoder.encode("Content-Encoding: nonce\0"),
    },
    ikmKey,
    96,
  );
  const aesKey = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const plaintext = concatBytes(payload, new Uint8Array([2]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce, tagLength: 128 }, aesKey, plaintext),
  );

  const header = new Uint8Array(86);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096, false);
  header[20] = 65;
  header.set(asPublic, 21);
  return concatBytes(header, ciphertext);
}

async function sendToSubscription(
  vapid: VapidConfig,
  row: PushSubscriptionRow,
  payload: Uint8Array,
): Promise<{ ok: boolean; gone: boolean }> {
  const body = await encryptAes128Gcm(payload, row.p256dh, row.auth);
  const authorization = await vapidAuthorization(vapid, row.endpoint);
  const res = await fetch(row.endpoint, {
    method: "POST",
    headers: {
      Authorization: authorization,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "3600",
      Urgency: "high",
    },
    body,
  });
  if (res.ok) return { ok: true, gone: false };
  const gone = res.status === 404 || res.status === 410;
  if (!gone) {
    const detail = await res.text().catch(() => "");
    console.warn("Web Push gagal:", res.status, detail.slice(0, 200));
  }
  return { ok: false, gone };
}

/** Sends a notification to every saved owner device. No-op when VAPID secrets are missing. */
export async function notifyOwners(
  sb: SupabaseClient,
  message: PushMessage,
): Promise<{ sent: number; skipped?: string }> {
  let vapid: VapidConfig | null = null;
  try {
    vapid = await loadVapid();
  } catch (error) {
    console.warn("Konfigurasi VAPID tidak valid:", error instanceof Error ? error.message : error);
    return { sent: 0, skipped: "invalid_vapid" };
  }
  if (!vapid) return { sent: 0, skipped: "missing_vapid" };

  const { data, error } = await sb.from("push_subscriptions").select("endpoint, p256dh, auth");
  if (error) {
    if (error.code === "42P01" || error.message.includes("push_subscriptions")) {
      // shortcut: tabel push_subscriptions belum ada sebelum migrasi 0008; lewati notifikasi.
      return { sent: 0, skipped: "missing_table" };
    }
    throw error;
  }
  const rows = (data ?? []) as PushSubscriptionRow[];
  if (rows.length === 0) return { sent: 0 };

  const payload = encoder.encode(
    JSON.stringify({
      title: message.title.slice(0, 120),
      body: message.body.slice(0, 300),
      url: message.url || "/admin",
      tag: message.tag || "riasflow-update",
    }),
  );

  let sent = 0;
  const goneEndpoints: string[] = [];
  const results = await Promise.allSettled(
    rows.map(async (row) => {
      const result = await sendToSubscription(vapid as VapidConfig, row, payload);
      if (result.ok) sent += 1;
      if (result.gone) goneEndpoints.push(row.endpoint);
    }),
  );
  for (const result of results) {
    if (result.status === "rejected") {
      console.warn("Web Push dilewati:", result.reason instanceof Error ? result.reason.message : result.reason);
    }
  }
  if (goneEndpoints.length > 0) {
    await sb.from("push_subscriptions").delete().in("endpoint", goneEndpoints);
  }
  return { sent };
}
