import type { UpdateProfileInput } from "./types";

export function validateProfileInput(input: UpdateProfileInput): { name: string; email: string; password?: string } {
  const name = input.name.trim();
  if (!name) throw new Error("Nama wajib diisi.");
  if (name.length > 80) throw new Error("Nama maksimal 80 karakter.");
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Format email tidak valid.");
  const password = input.password && input.password.length > 0 ? input.password : undefined;
  if (password !== undefined && password.length < 6) throw new Error("Password minimal 6 karakter.");
  return { name, email, password };
}
