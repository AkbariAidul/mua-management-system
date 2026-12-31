"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isRetryableTurnstileError } from "@/lib/turnstile";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
const MAX_AUTO_RETRIES = 2;

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
  reset: (id?: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let scriptPromise: Promise<void> | null = null;
function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        script.remove();
        scriptPromise = null;
        reject(new Error("Gagal memuat verifikasi keamanan."));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

export function preloadTurnstile() {
  if (!SITE_KEY || typeof window === "undefined" || window.turnstile) return;
  void loadScript().catch(() => undefined);
}

/** Cloudflare Turnstile (free). Renders nothing when the site key is not configured. */
export function TurnstileWidget({ onToken }: { onToken: (token: string | null) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const [failed, setFailed] = useState(false);
  const [unsupported, setUnsupported] = useState(false);
  const [challengeError, setChallengeError] = useState(false);
  const [hasToken, setHasToken] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const autoRetriesRef = useRef(0);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!SITE_KEY) return;
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    setFailed(false);
    setUnsupported(false);
    setChallengeError(false);

    const retryLater = () => {
      if (!active) return;
      if (autoRetriesRef.current >= MAX_AUTO_RETRIES) {
        setChallengeError(true);
        return;
      }
      autoRetriesRef.current += 1;
      retryTimer = setTimeout(() => {
        if (active) setAttempt((value) => value + 1);
      }, 1000 * autoRetriesRef.current);
    };

    loadScript()
      .then(() => {
        if (!active || !containerRef.current || !window.turnstile) return;
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          theme: "light",
          retry: "never",
          "refresh-expired": "auto",
          callback: (token: string) => {
            autoRetriesRef.current = 0;
            setChallengeError(false);
            setHasToken(true);
            onTokenRef.current(token);
          },
          "expired-callback": () => {
            setHasToken(false);
            setChallengeError(false);
            onTokenRef.current(null);
          },
          "timeout-callback": () => {
            setHasToken(false);
            onTokenRef.current(null);
            retryLater();
          },
          "error-callback": (code?: number) => {
            setHasToken(false);
            onTokenRef.current(null);
            console.warn("Verifikasi keamanan Turnstile gagal:", code);
            if (isRetryableTurnstileError(code)) retryLater();
            else setChallengeError(true);
          },
          "unsupported-callback": () => {
            setHasToken(false);
            onTokenRef.current(null);
            setUnsupported(true);
          },
        });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
      onTokenRef.current(null);
      const id = widgetIdRef.current;
      widgetIdRef.current = null;
      if (id && window.turnstile) {
        try {
          window.turnstile.remove(id);
        } catch {
          // widget already gone
        }
      }
    };
  }, [attempt]);

  const retry = useCallback(() => {
    onTokenRef.current(null);
    setFailed(false);
    setUnsupported(false);
    setChallengeError(false);
    setHasToken(false);
    autoRetriesRef.current = 0;
    setAttempt((value) => value + 1);
  }, []);

  if (!SITE_KEY) return null;
  return (
    <div>
      <div ref={containerRef} />
      {failed ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-danger">
          <span>Verifikasi keamanan gagal dimuat.</span>
          <button type="button" onClick={retry} className="underline underline-offset-2">
            Coba lagi
          </button>
        </p>
      ) : unsupported ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-danger">
          <span>Browser ini belum mendukung verifikasi keamanan. Coba browser lain.</span>
          <button type="button" onClick={retry} className="underline underline-offset-2">
            Coba lagi
          </button>
        </p>
      ) : challengeError ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-danger">
          <span>Verifikasi keamanan belum berhasil. Matikan pemblokir atau coba browser lain, lalu klik coba lagi.</span>
          <button type="button" onClick={retry} className="underline underline-offset-2">
            Coba lagi
          </button>
        </p>
      ) : !hasToken ? (
        <p className="mt-2 text-xs text-muted">Menyiapkan verifikasi keamanan...</p>
      ) : null}
    </div>
  );
}

export const turnstileEnabled = Boolean(SITE_KEY);
