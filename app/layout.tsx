import type { Metadata } from "next";
import "./globals.css";
import "./creation.css";
import "./word-cloud.css";

export const metadata: Metadata = {
  title: "墨文 · 创作工作台",
  description: "墨文，本地优先的小说创作工作台。",
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body className="antialiased">{children}</body>
    </html>
  );
}
