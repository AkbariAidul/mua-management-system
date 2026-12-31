import type { PushSubscriptionPayload } from "./types";

const VAPID_PUBLIC_KEY = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "").trim();

export function isPushConfigured(): boolean {
  return VAPID_PUBLIC_KEY.length > 0;
}

export function pushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function urlBase64ToUint8Array(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function subscriptionPayload(sub: PushSubscription): PushSubscriptionPayload | null {
  const p256dh = sub.getKey("p256dh");
  const auth = sub.getKey("auth");
  if (!sub.endpoint || !p256dh || !auth) return null;
  return {
    endpoint: sub.endpoint,
    keys: {
      p256dh: arrayBufferToBase64Url(p256dh),
      auth: arrayBufferToBase64Url(auth),
    },
  };
}

async function activeRegistration(): Promise<ServiceWorkerRegistration> {
  if (!("serviceWorker" in navigator)) {
    throw new Error("Browser ini belum mendukung notifikasi Web Push.");
  }
  const timeout = new Promise<never>((_, reject) => {
    window.setTimeout(() => reject(new Error("Service worker belum siap. Muat ulang halaman lalu coba lagi.")), 8000);
  });
  return Promise.race([navigator.serviceWorker.ready, timeout]);
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await activeRegistration();
  return registration.pushManager.getSubscription();
}

export async function subscribeToPush(): Promise<PushSubscriptionPayload> {
  if (!isPushConfigured()) {
    throw new Error("Kunci Web Push belum diatur. Isi NEXT_PUBLIC_VAPID_PUBLIC_KEY lalu deploy ulang.");
  }
  if (!pushSupported()) {
    throw new Error("Browser ini belum mendukung notifikasi Web Push.");
  }
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Izin notifikasi ditolak. Aktifkan izin notifikasi browser untuk situs ini.");
  }
  const registration = await activeRegistration();
  const key = urlBase64ToUint8Array(VAPID_PUBLIC_KEY);
  const existing = await registration.pushManager.getSubscription();
  const subscription =
    existing ??
    (await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: key as BufferSource,
    }));
  const payload = subscriptionPayload(subscription);
  if (!payload) throw new Error("Langganan notifikasi tidak lengkap. Coba lagi.");
  return payload;
}

export async function unsubscribeFromPush(): Promise<string | null> {
  if (!pushSupported()) return null;
  const registration = await activeRegistration();
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return null;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();
  return endpoint;
}
