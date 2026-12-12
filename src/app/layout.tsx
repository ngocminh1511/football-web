import type { Metadata, Viewport } from "next";
import { Archivo, Reddit_Sans, Spline_Sans_Mono } from "next/font/google";
import "./globals.css";
import { ServiceWorker } from "@/frontend/components/service-worker";

// Tiêu đề: Archivo; nội dung: Reddit Sans (đủ dấu tiếng Việt); số liệu: Spline Sans Mono.
const headline = Archivo({ subsets: ["latin", "vietnamese"], weight: ["600", "700"], variable: "--font-headline", display: "swap" });
const body = Reddit_Sans({ subsets: ["latin", "vietnamese"], weight: ["400", "500", "600", "700"], variable: "--font-body", display: "swap" });
const num = Spline_Sans_Mono({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-num", display: "swap" });

export const metadata: Metadata = {
  title: "Phân tích trận",
  description: "Theo dõi và phân tích trận bóng (dùng riêng).",
  manifest: "/manifest.webmanifest",
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
  appleWebApp: { capable: true, title: "Phân tích trận", statusBarStyle: "black-translucent" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0b0d12",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${headline.variable} ${body.variable} ${num.variable}`}>
      <body className="min-h-dvh font-sans antialiased">
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
