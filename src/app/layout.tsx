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
    default: "RiasFlow — Riasan yang bikin kamu percaya diri",
    template: "%s · RiasFlow",
  },
  description:
    "Company profile dan booking online RiasFlow. Layanan makeup wisuda, pernikahan, engagement, pesta, photoshoot, dan harian per jam di Banjarmasin, Kalimantan Selatan.",
  applicationName: "RiasFlow",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "RiasFlow",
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
    siteName: "RiasFlow",
    title: "RiasFlow — Riasan yang bikin kamu percaya diri",
    description: "Lihat layanan, galeri, dan booking jadwal makeup online di RiasFlow.",
    images: [{ url: "/images/og-cover.webp", width: 1200, height: 630, alt: "RiasFlow" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "RiasFlow",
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
