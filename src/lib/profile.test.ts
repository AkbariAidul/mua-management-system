import { describe, expect, it } from "vitest";
import { validateProfileInput } from "./profile";

describe("validateProfileInput", () => {
  it("normalizes name and email and omits empty password", () => {
    expect(validateProfileInput({ name: "  Ayu  ", email: " Ayu@Example.COM ", password: "" })).toEqual({
      name: "Ayu",
      email: "ayu@example.com",
      password: undefined,
    });
  });

  it("rejects invalid fields", () => {
    expect(() => validateProfileInput({ name: " ", email: "a@b.co" })).toThrow("Nama wajib diisi.");
    expect(() => validateProfileInput({ name: "A".repeat(81), email: "a@b.co" })).toThrow("Nama maksimal 80 karakter.");
    expect(() => validateProfileInput({ name: "Ayu", email: "bukan-email" })).toThrow("Format email tidak valid.");
    expect(() => validateProfileInput({ name: "Ayu", email: "a@b.co", password: "12345" })).toThrow("Password minimal 6 karakter.");
  });
});
