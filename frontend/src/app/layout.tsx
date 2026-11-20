import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "../styles/globals.css";
import { Providers } from "./providers";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "Panelbird — Simple Dashboards for Small Business",
  description: "Connect your data and see beautiful, live dashboards within minutes. No query language, no JSON editing.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} dark`} suppressHydrationWarning>
      <body className="min-h-screen bg-panelbird-bg text-panelbird-text">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}