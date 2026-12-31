import { Suspense, type ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";
import { LoadingBlock } from "@/components/ui";

export default function AdminPanelLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<LoadingBlock label="Memuat panel admin…" />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}
