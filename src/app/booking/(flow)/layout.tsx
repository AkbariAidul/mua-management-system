import { Suspense, type ReactNode } from "react";
import { PublicShell } from "@/components/public/PublicShell";
import { BookingProvider } from "@/components/booking/BookingProvider";
import { LoadingBlock } from "@/components/ui";

export default function BookingFlowLayout({ children }: { children: ReactNode }) {
  return (
    <PublicShell>
      <Suspense fallback={<LoadingBlock label="Menyiapkan halaman booking…" />}>
        <BookingProvider>{children}</BookingProvider>
      </Suspense>
    </PublicShell>
  );
}
