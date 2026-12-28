"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
import { Button, Field, Input, LoadingBlock, useToast } from "@/components/ui";
import { SmartImage } from "@/components/SmartImage";
import { backend } from "@/lib/data";

export default function AdminLoginPage() {
  return (
    <Suspense fallback={<LoadingBlock label="Menyiapkan halaman masuk…" />}>
      <LoginView />
    </Suspense>
  );
}

function LoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { show } = useToast();
  const rawNext = searchParams.get("next") ?? "/admin";
  const nextPath = rawNext.startsWith("/admin") && !rawNext.startsWith("/admin/login") && !rawNext.startsWith("//") ? rawNext : "/admin";

  const [email, setEmail] = useState(backend.isDemo ? "admin@aliyya.local" : "");
  const [password, setPassword] = useState(backend.isDemo ? "demo1234" : "");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    backend
      .getSession()
      .then((session) => {
        if (cancelled) return;
        if (session) router.replace(nextPath);
        else setChecking(false);
      })
      .catch(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nextPath, router]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      show("Isi email dan password.", "error");
      return;
    }
    setBusy(true);
    try {
      await backend.login(email, password);
      show("Berhasil masuk. Selamat datang kembali!", "success");
      router.replace(nextPath);
    } catch (err) {
      show(err instanceof Error ? err.message : "Gagal masuk.", "error");
    } finally {
      setBusy(false);
    }
  };

  if (checking) return <LoadingBlock label="Memeriksa sesi…" />;

  return (
    <div className="grid min-h-dvh lg:grid-cols-12">
      {/* Visual side */}
      <div className="relative hidden overflow-hidden bg-ink lg:col-span-6 lg:flex lg:flex-col lg:justify-between xl:col-span-7">
        <SmartImage
          src="/images/stock/hero-1440.webp"
          alt=""
          sizes="60vw"
          className="absolute inset-0 h-full w-full object-cover object-top opacity-45"
        />
        <div className="absolute inset-0 bg-ink/55" aria-hidden />
        <div className="relative z-10 flex h-full flex-col justify-between p-10 xl:p-14">
          <Link href="/" className="inline-flex flex-col self-start">
            <span className="font-display text-xl font-medium tracking-tight text-white">Aliyya MakeUp</span>
            <span className="mt-1 text-xs text-white/55">Panel admin</span>
          </Link>

          <div className="max-w-lg">
            <p className="text-sm font-medium text-white/60">Semua kebutuhan studio dalam satu panel</p>
            <h1 className="mt-4 font-display text-4xl leading-[1.1] font-medium tracking-tight text-white xl:text-[3.1rem]">
              Kelola booking, pembayaran, dan pembukuan dengan rapi.
            </h1>
            <ul className="mt-8 border-t border-white/20 text-sm text-white/70">
              {[
                "Verifikasi pembayaran DP atau lunas dan sinkron kalender",
                "Jadwal real-time dengan jam kosong dan blok waktu",
                "Akuntansi double-entry: jurnal, buku besar, laporan keuangan",
              ].map((item) => (
                <li key={item} className="border-b border-white/15 py-3">
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <p className="text-xs text-white/55">Hanya untuk owner dan admin Aliyya MakeUp.</p>
        </div>
      </div>

      {/* Form side */}
      <div className="flex flex-col bg-paper lg:col-span-6 xl:col-span-5">
        <div className="flex items-center justify-between p-5 sm:px-8">
          <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 transition-colors hover:text-ink">
            <ArrowLeft className="h-4 w-4" />
            Kembali ke situs
          </Link>
          <span className="text-xs text-muted">{backend.isDemo ? "Mode demo lokal" : "Supabase"}</span>
        </div>

        <div className="flex flex-1 items-center justify-center px-5 pb-10 sm:px-8">
          <div className="w-full max-w-md">
            <div className="mb-7 lg:hidden">
              <p className="font-display text-xl font-medium text-ink">Aliyya MakeUp</p>
              <p className="mt-1 text-xs text-muted">Panel admin</p>
            </div>
            <p className="eyebrow">Panel admin</p>
            <h2 className="mt-2 font-display text-[2rem] leading-tight font-medium tracking-tight text-ink sm:text-4xl">
              Selamat datang kembali.
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Masuk untuk mengelola booking, pembayaran, konten, dan laporan keuangan.
            </p>

            {backend.isDemo ? (
              <div className="mt-5 rounded-lg border border-ochre/25 bg-ochre-soft px-4 py-3 text-xs leading-relaxed text-ochre">
                <strong className="font-medium">Mode demo (tanpa Supabase).</strong> Masuk dengan email apa pun yang valid
                dan password minimal 6 karakter. Data tersimpan di browser ini saja. Kredensial contoh sudah terisi.
              </div>
            ) : null}

            <form onSubmit={submit} className="mt-6 space-y-4">
              <Field label="Email admin">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  autoComplete="username"
                  required
                />
              </Field>
              <Field label="Password">
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    autoComplete="current-password"
                    className="pr-11"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                    className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted transition-colors hover:text-ink"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </Field>
              <Button type="submit" variant="dark" size="lg" loading={busy} className="w-full">
                {busy ? "Memeriksa…" : "Masuk ke panel admin"}
              </Button>
            </form>

            <p className="mt-6 text-center text-xs leading-relaxed text-muted">
              Lupa password? {backend.isDemo ? "Di mode demo, gunakan kredensial contoh di atas." : "Reset password melalui dashboard Supabase Auth (lihat docs/SETUP.md)."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
