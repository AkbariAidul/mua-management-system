import { describe, expect, it } from "vitest";
import { isRetryableTurnstileError } from "./turnstile";

describe("isRetryableTurnstileError", () => {
  it("retries transient challenge failures and unknown codes", () => {
    expect(isRetryableTurnstileError(600010)).toBe(true);
    expect(isRetryableTurnstileError(200500)).toBe(true);
    expect(isRetryableTurnstileError(110600)).toBe(true);
    expect(isRetryableTurnstileError(undefined)).toBe(true);
  });

  it("does not retry permanent configuration errors", () => {
    expect(isRetryableTurnstileError(110200)).toBe(false);
    expect(isRetryableTurnstileError(400070)).toBe(false);
  });
});
