"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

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

/** Cloudflare Turnstile (free). Renders nothing when the site key is not configured. */
export function TurnstileWidget({ onToken }: { onToken: (token: string | null) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onToken);
  const [failed, setFailed] = useState(false);
  const [challengeError, setChallengeError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    if (!SITE_KEY) return;
    let active = true;
    setFailed(false);
    setChallengeError(false);
    loadScript()
      .then(() => {
        if (!active || !containerRef.current || !window.turnstile) return;
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          theme: "light",
          retry: "auto",
          "refresh-expired": "auto",
          callback: (token: string) => {
            setChallengeError(false);
            onTokenRef.current(token);
          },
          "expired-callback": () => {
            setChallengeError(false);
            onTokenRef.current(null);
          },
          "timeout-callback": () => {
            setChallengeError(true);
            onTokenRef.current(null);
          },
          "error-callback": () => {
            setChallengeError(true);
            onTokenRef.current(null);
          },
        });
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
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
    setChallengeError(false);
    const id = widgetIdRef.current;
    if (id && window.turnstile) {
      try {
        window.turnstile.reset(id);
        return;
      } catch {
        // fall through to remount
      }
    }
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
      ) : challengeError ? (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-danger">
          <span>Verifikasi keamanan belum berhasil.</span>
          <button type="button" onClick={retry} className="underline underline-offset-2">
            Coba lagi
          </button>
        </p>
      ) : null}
    </div>
  );
}

export const turnstileEnabled = Boolean(SITE_KEY);
