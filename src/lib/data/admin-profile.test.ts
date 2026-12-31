import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequestPost } from "../../../functions/api/admin-profile";

const env = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

function profileRequest(body: unknown, token = "jwt"): Request {
  return new Request("https://example.pages.dev/api/admin-profile", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
}

describe("admin profile Pages Function", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects callers without an admin session", async () => {
    const res = await onRequestPost({ request: profileRequest({ name: "Aliya", email: "new@example.com" }, ""), env });
    expect(res.status).toBe(401);
  });

  it("updates auth email immediately and syncs admin_users", async () => {
    const calls: Array<{ url: string; method: string; body?: string }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, method: init?.method ?? "GET", body: init?.body as string | undefined });
        if (url.endsWith("/auth/v1/user")) {
          return jsonResponse({ id: "user-1", email: "old@example.com", user_metadata: { full_name: "Old" } });
        }
        if (url.endsWith("/rest/v1/rpc/is_admin")) return jsonResponse(true);
        if (url.includes("/auth/v1/admin/users/user-1")) return jsonResponse({ id: "user-1", email: "new@example.com" });
        if (url.includes("/rest/v1/admin_users?select=email")) return jsonResponse([]);
        if (url.includes("/rest/v1/admin_users?email=ilike.")) return jsonResponse([{ email: "new@example.com" }]);
        throw new Error(`unexpected fetch ${url}`);
      }),
    );

    const res = await onRequestPost({
      request: profileRequest({ name: "Aliya", email: "New@Example.com", password: "password" }),
      env,
    });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      data: { email: "new@example.com", name: "Aliya", avatarUrl: null },
    });

    const authUpdate = calls.find((call) => call.url.includes("/auth/v1/admin/users/user-1"));
    expect(authUpdate?.method).toBe("PUT");
    expect(JSON.parse(authUpdate?.body ?? "{}")).toMatchObject({
      email: "new@example.com",
      password: "password",
      email_confirm: true,
    });
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.url).toContain("admin_users?email=ilike.old%40example.com");
    expect(JSON.parse(patch?.body ?? "{}")).toEqual({ email: "new@example.com" });
  });
});
