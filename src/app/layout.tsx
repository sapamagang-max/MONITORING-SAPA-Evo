import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "HO SAPA Monitoring | Alfamart × AlfaGift",
  description:
    "Sistem Monitoring Pesanan SAPA HO Alfamart & AlfaGift (DS & REG).",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#FFFDF5] text-zinc-900">
        {children}
      </body>
    </html>
  );
}
