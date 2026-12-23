"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  Activity,
  BarChart3,
  Crown,
  Inbox,
  LayoutGrid,
  LogOut,
  ShieldCheck,
  Store,
  Upload,
  User,
  UserCheck,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { SessionUser } from "@/types/database";
import { cn } from "@/lib/utils";

export type AppActivePath =
  | "/"
  | "/eksekutif"
  | "/monitoring"
  | "/pengajuan"
  | "/laporan-toko"
  | "/upload"
  | "/analytics"
  | "/profil"
  | "/admin";

interface AppHeaderProps {
  user: SessionUser;
  activePath: AppActivePath;
  activeAdminTab?: string;
  displayName?: string;
  onLogout?: () => Promise<void>;
}

export function AppHeader({
  user,
  activePath,
  displayName,
  onLogout,
}: AppHeaderProps) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      if (onLogout) {
        await onLogout();
      } else {
        await fetch("/api/auth/logout", { method: "POST" });
        router.replace("/login");
      }
    } finally {
      setLoggingOut(false);
    }
  }

  const isExecutive = user.role === "executive";

  const navItems: Array<{
    key: string;
    href: string;
    label: string;
    icon: typeof LayoutGrid;
    adminOnly?: boolean;
    execOnly?: boolean;
    hideForExec?: boolean;
    isActive: boolean;
  }> = [
    {
      key: "eksekutif",
      href: "/eksekutif/",
      label: "Panel Eksekutif",
      icon: Crown,
      execOnly: true,
      isActive: activePath === "/eksekutif",
    },
    {
      key: "home",
      href: "/",
      label: "Menu Utama",
      icon: LayoutGrid,
      hideForExec: true,
      isActive: activePath === "/",
    },
    {
      key: "monitoring",
      href: "/monitoring/",
      label: "Monitoring",
      icon: Activity,
      isActive: activePath === "/monitoring",
    },
    {
      key: "pengajuan",
      href: "/pengajuan/",
      label: "Pengajuan AC/AM",
      icon: Inbox,
      hideForExec: true,
      isActive: activePath === "/pengajuan",
    },
    {
      key: "laporan-toko",
      href: "/laporan-toko/",
      label: "Laporan Toko",
      icon: Store,
      hideForExec: true,
      isActive: activePath === "/laporan-toko",
    },
    {
      key: "analytics",
      href: "/analytics/",
      label: "Analytics BI",
      icon: BarChart3,
      execOnly: true,
      isActive: activePath === "/analytics",
    },
    {
      key: "upload",
      href: "/upload/",
      label: "Upload Data",
      icon: Upload,
      hideForExec: true,
      isActive: activePath === "/upload",
    },
    {
      key: "profil",
      href: "/profil/",
      label: isExecutive ? "Profil & PIN" : "Profil PIC",
      icon: UserCheck,
      isActive: activePath === "/profil",
    },
    {
      key: "admin",
      href: "/admin/",
      label: "Panel Admin",
      icon: ShieldCheck,
      adminOnly: true,
      isActive: activePath === "/admin",
    },
  ];

  return (
    <header className="sticky top-0 z-30 border-b-2 border-zinc-900 bg-white">
      <div className="flex w-full flex-wrap items-center justify-between gap-3 px-3 py-3 sm:px-5 lg:px-6">
        <div className="flex flex-wrap items-center gap-4 sm:gap-6">
          <Link
            href={isExecutive ? "/eksekutif/" : "/"}
            prefetch={false}
            className="flex items-center gap-2.5"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logos/alfamart-logo.png"
              alt="Alfamart"
              className="h-6 w-auto object-contain"
            />
            <span className="text-sm font-black text-zinc-400">&times;</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logos/alfagift-logo.png"
              alt="AlfaGift"
              className="h-7 w-auto object-contain"
            />
            <span className="hidden rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2 py-0.5 text-[11px] font-black tracking-wide text-zinc-900 sm:inline-block">
              HO SAPA
            </span>
          </Link>

          <nav className="flex flex-wrap items-center gap-1.5">
            {navItems
              .filter((item) => {
                if (item.adminOnly) return user.role === "super_admin";
                if (item.execOnly) return isExecutive;
                if (item.hideForExec && isExecutive) return false;
                return true;
              })
              .map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    prefetch={false}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-2 text-sm font-bold transition-all",
                      item.isActive
                        ? "border-zinc-900 bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]"
                        : "border-transparent text-zinc-700 hover:border-zinc-900 hover:bg-[#FFF8D6] hover:text-zinc-900"
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
          </nav>
        </div>

        <div className="flex items-center gap-2.5">
          <Link
            href="/profil/"
            prefetch={false}
            title="Buka Profil & Settingan Pribadi Saya"
            className="flex items-center gap-2 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] px-3 py-1.5 transition-colors hover:bg-[#FFF8D6]"
          >
            <User className="h-4 w-4 text-[#00529B]" />
            <span className="text-xs font-extrabold text-zinc-900 sm:text-sm">
              {displayName ? `${displayName} (${user.nama})` : user.nama}
            </span>
            <Badge
              variant={
                user.role === "executive"
                  ? "danger"
                  : user.role === "super_admin"
                    ? "warning"
                    : "info"
              }
              className="text-[11px]"
            >
              {user.role === "executive"
                ? "Petinggi"
                : user.role === "super_admin"
                  ? "Super Admin"
                  : "PIC"}
            </Badge>
          </Link>

          <Button
            variant="outline"
            size="sm"
            onClick={handleLogout}
            disabled={loggingOut}
            title="Keluar dari akun saat ini"
          >
            <LogOut className="h-3.5 w-3.5 text-[#E31E24]" />
            <span className="hidden sm:inline">
              {loggingOut ? "Keluar..." : "Keluar"}
            </span>
          </Button>
        </div>
      </div>
      <div className="flex h-1.5 w-full">
        <div className="h-full w-2/3 bg-[#E31E24]" />
        <div className="h-full w-1/3 bg-[#FFD100]" />
      </div>
    </header>
  );
}
