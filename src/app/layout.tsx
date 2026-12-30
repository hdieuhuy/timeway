import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { AppProviders } from "@/providers/app-providers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "vietnamese"],
  variable: "--font-inter",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: "#0f172a",
};

export const metadata: Metadata = {
  title: "TimeWay 3D — Tìm đường nhanh nhất tránh kẹt xe Việt Nam",
  description:
    "Ứng dụng bản đồ 3D tìm đường thông minh theo giao thông thời gian thực, tránh kẹt xe giờ cao điểm tại Việt Nam với hiệu ứng di chuyển GPS mượt mà.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "TimeWay",
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>): React.ReactElement {
  return (
    <html lang="vi" className="dark" suppressHydrationWarning>
      <body className={`${inter.variable} font-sans antialiased`}>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
