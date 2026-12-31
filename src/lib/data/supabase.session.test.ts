import { afterEach, describe, expect, it, vi } from "vitest";

describe("supabase session recovery", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.doUnmock("@supabase/supabase-js");
    vi.resetModules();
  });

  it("keeps the stored admin session when token refresh times out", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://wawzhozeniyravmawfvj.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    const stored = {
      access_token: "expired",
      refresh_token: "refresh",
      user: {
        id: "admin-1",
        email: "admin@example.com",
        user_metadata: { full_name: "Admin RiasFlow" },
      },
    };
    const storage = new Map([["sb-wawzhozeniyravmawfvj-auth-token", JSON.stringify(stored)]]);
    vi.stubGlobal("window", {
      localStorage: { getItem: (key: string) => storage.get(key) ?? null },
    });
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({
        auth: {
          getSession: async () => ({
            data: { session: null },
            error: { name: "AuthRetryableFetchError", code: "refresh_timeout", message: "Session refresh timed out" },
          }),
        },
      }),
      isAuthRetryableFetchError: () => false,
    }));

    const { supabaseBackend } = await import("./supabase");
    await expect(supabaseBackend.getSession()).resolves.toMatchObject({
      email: "admin@example.com",
      name: "Admin RiasFlow",
    });
  });

  it("returns no session when stored credentials are genuinely invalid", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://wawzhozeniyravmawfvj.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubGlobal("window", { localStorage: { getItem: () => null } });
    vi.doMock("@supabase/supabase-js", () => ({
      createClient: () => ({
        auth: {
          getSession: async () => ({
            data: { session: null },
            error: { name: "AuthApiError", message: "Invalid Refresh Token" },
          }),
        },
      }),
      isAuthRetryableFetchError: () => false,
    }));

    const { supabaseBackend } = await import("./supabase");
    await expect(supabaseBackend.getSession()).resolves.toBeNull();
  });
});
