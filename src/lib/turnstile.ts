const PERMANENT_ERRORS = new Set([110100, 110110, 110200, 200100, 400020, 400021, 400070]);

export function isRetryableTurnstileError(code: unknown): boolean {
  return typeof code !== "number" || !PERMANENT_ERRORS.has(code);
}
