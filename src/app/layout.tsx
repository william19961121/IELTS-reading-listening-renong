import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "PASSAGE STUDIO · 本地雅思听读单篇刷题台",
  description: "轻量级本地雅思听力与阅读单篇增量刷题、双栏机考复盘与本地错题本",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen bg-[#faf8f5] text-[#1f1d24]">{children}</body>
    </html>
  );
}
