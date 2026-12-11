import type { Metadata } from "next";
import { SiteShell } from "@/components/site-shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Data Hygeine Steward", template: "%s · Data Hygeine Steward" },
  description: "Explore the paper, benchmark, and recorded agent runs behind Data Hygeine Steward.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body><SiteShell>{children}</SiteShell></body>
    </html>
  );
}
