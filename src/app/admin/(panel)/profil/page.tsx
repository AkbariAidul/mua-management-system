"use client";

import { useState } from "react";
import { KeyRound, Save, UserRound } from "lucide-react";
import { useAdmin } from "@/components/admin/AdminShell";
import { ImageDropzone } from "@/components/ImageDropzone";
import { Button, Card, Field, Input, PageHeader, useAction } from "@/components/ui";
import { backend } from "@/lib/data";
import { compressImage } from "@/lib/image";
import { formatBytes } from "@/lib/utils";

export default function AdminProfilePage() {
  const { session, updateSession } = useAdmin();
  const { busy, run, show } = useAction();
  const [name, setName] = useState(session.name?.trim() || session.email.split("@")[0] || "");
  const [email, setEmail] = useState(session.email);
  const [password, setPassword] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(session.avatarUrl ?? null);
  const [uploading, setUploading] = useState(false);

  const uploadAvatar = async (file: File) => {
    setUploading(true);
    try {
      const blob = await compressImage(file, { maxWidth: 512, quality: 0.85 });
      const url = await backend.uploadAsset("avatar", blob);
      setAvatarUrl(url);
      show(`Foto profil diunggah (${formatBytes(blob.size)}). Klik Simpan perubahan untuk menerapkan.`, "success");
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    await run(
      "save",
      async () => {
        const updated = await backend.updateProfile({
          name: cleanName,
          email: cleanEmail,
          password: password || undefined,
          avatarUrl,
        });
        updateSession(updated);
        setName(updated.name ?? cleanName);
        setEmail(updated.email || cleanEmail);
        setPassword("");
        setAvatarUrl(updated.avatarUrl ?? null);
      },
      "Profil disimpan.",
    );
  };

  return (
    <div className="space-y-5 pb-4">
      <PageHeader title="Profil" description="Kelola nama, email, password, dan foto profil admin." />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="p-4 sm:p-5">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-ink">
            <UserRound className="h-4 w-4 text-brand" />
            Foto profil
          </h2>
          <ImageDropzone
            value={avatarUrl}
            onFile={uploadAvatar}
            onRemove={() => setAvatarUrl(null)}
            busy={uploading}
            compact
            label="Foto profil"
            hint="JPG, PNG, atau WebP · maks 15 MB"
            recommended="Ukuran disarankan 512 × 512 px (persegi). Geser dan atur zoom setelah memilih foto."
            cropAspect={1}
            cropMaxWidth={512}
            previewClassName="aspect-square max-h-40 object-cover"
          />
          <p className="mt-2 text-xs leading-relaxed text-muted">
            Klik Simpan perubahan untuk menyimpan foto atau penghapusannya.
          </p>
        </Card>

        <Card className="p-4 sm:p-5 lg:col-span-2">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-medium text-ink">
            <KeyRound className="h-4 w-4 text-brand" />
            Akun admin
          </h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama" className="sm:col-span-2" hint="Dipakai di header dan sapaan Dashboard.">
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                autoComplete="name"
                required
              />
            </Field>
            <Field
              label="Email"
              hint={
                session.isDemo
                  ? "Email login demo lokal."
                  : "Email langsung aktif setelah disimpan. Gunakan email ini untuk masuk berikutnya."
              }
            >
              <Input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                maxLength={254}
                required
              />
            </Field>
            <Field label="Password baru" hint="Minimal 6 karakter. Kosongkan jika tidak diubah. Password baru langsung aktif setelah disimpan.">
              <Input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                minLength={6}
                placeholder="••••••••"
              />
            </Field>
          </div>
          <div className="mt-4 flex justify-end">
            <Button variant="primary" onClick={save} loading={busy === "save"}>
              <Save className="h-4 w-4" />
              Simpan perubahan
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
