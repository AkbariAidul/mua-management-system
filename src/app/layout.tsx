import type { Metadata, Viewport } from "next";
import "@fontsource/poppins/400.css";
import "@fontsource/poppins/500.css";
import "@fontsource/poppins/600.css";
import "@fontsource/poppins/700.css";
import "./globals.css";
import { ToastProvider } from "@/components/ui";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://aliyya-makeup.pages.dev";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Aliyya Beauty — Riasan yang bikin kamu percaya diri",
    template: "%s · Aliyya Beauty",
  },
  description:
    "Company profile dan booking online Aliyya Beauty. Layanan makeup wisuda, pernikahan, engagement, pesta, photoshoot, dan harian per jam di Banjarmasin, Kalimantan Selatan.",
  applicationName: "Aliyya Beauty",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Aliyya Beauty",
  },
  icons: {
    icon: [
      { url: "/favicon.png", sizes: "64x64", type: "image/png" },
      { url: "/icon.svg", type: "image/svg+xml" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    locale: "id_ID",
    url: "/",
    siteName: "Aliyya Beauty",
    title: "Aliyya Beauty — Riasan yang bikin kamu percaya diri",
    description: "Lihat layanan, galeri, dan booking jadwal makeup online di Aliyya Beauty.",
    images: [{ url: "/images/og-cover.webp", width: 1200, height: 630, alt: "Aliyya Beauty" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Aliyya Beauty",
    description: "Riasan yang bikin kamu percaya diri di setiap momen.",
    images: ["/images/og-cover.webp"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#fbf6f4",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" data-scroll-behavior="smooth">
      <body className="min-h-dvh antialiased">
        <ToastProvider>{children}</ToastProvider>
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
