// Shared HTTP helpers for Edge Functions.

export const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export function preflight(): Response {
  return new Response(null, { status: 204, headers: corsHeaders });
}

export function errorMessage(error: unknown): string {
  if (error instanceof HttpError) return error.message;
  if (error && typeof error === "object") {
    const e = error as { message?: unknown; details?: unknown };
    if (typeof e.message === "string" && e.message.trim()) {
      const details = typeof e.details === "string" && e.details.trim() ? ` (${e.details})` : "";
      return `${e.message}${details}`;
    }
  }
  if (typeof error === "string" && error.trim()) return error;
  return "Terjadi kesalahan pada server.";
}

export async function handle(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    console.error("Edge Function error:", error);
    return json({ error: errorMessage(error) }, 400);
  }
}
