import type { Metadata } from "next";
import { Suspense } from "react";
import { DeployMaintenanceGuard } from "@/components/layout/deploy-maintenance-guard";
import { HoAppShell } from "@/components/layout/ho-app-shell";
import { NavigationProgress } from "@/components/layout/navigation-progress";
import "./globals.css";

export const metadata: Metadata = {
  title: "HO SAPA Monitoring | Alfamart × AlfaGift",
  description:
    "Sistem Monitoring Pesanan SAPA HO Alfamart & AlfaGift (DS & REG).",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#FFFDF5] text-zinc-900">
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <Suspense fallback={null}>
          <HoAppShell>{children}</HoAppShell>
        </Suspense>
        <DeployMaintenanceGuard />
      </body>
    </html>
  );
}
