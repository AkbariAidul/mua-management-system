import { afterEach, describe, expect, it, vi } from "vitest";
import { createAuthFetch } from "./supabase";

describe("supabase auth fetch", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("aborts hung refresh token requests with a non-retryable response", async () => {
    let aborted = false;
    vi.stubGlobal(
      "fetch",
      (_input: unknown, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            aborted = true;
            reject(new DOMException("Aborted", "AbortError"));
          });
        }),
    );
    const authFetch = createAuthFetch(20);
    const response = await authFetch("https://example.supabase.co/auth/v1/token?grant_type=refresh_token", {
      method: "POST",
    });
    expect(aborted).toBe(true);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({ error_code: "refresh_timeout" });
  });

  it("leaves other requests untouched", async () => {
    const response = new Response("{}");
    const fetchMock = vi.fn(async () => response);
    vi.stubGlobal("fetch", fetchMock);
    const authFetch = createAuthFetch(20);
    await expect(authFetch("https://example.supabase.co/rest/v1/bookings")).resolves.toBe(response);
    expect(fetchMock).toHaveBeenCalledWith("https://example.supabase.co/rest/v1/bookings", undefined);
  });
});
