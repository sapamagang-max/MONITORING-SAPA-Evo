"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  LoginPinForm,
  type PublicPicUser,
} from "@/components/auth/login-pin-form";
import { SetupFirstAdminForm } from "@/components/auth/setup-first-admin-form";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Card, CardContent } from "@/components/ui/card";
import { PageLoader } from "@/components/ui/page-loader";
import { readDeviceCache, writeDeviceCache } from "@/lib/device-cache";
import type { FriendlyError } from "@/lib/error-messages";

interface CachedLoginUsers {
  users: PublicPicUser[];
  totalUsersCount: number;
}

const LOGIN_USERS_CACHE_KEY = "ho:login_users_v1";

function LoginContent() {
  const searchParams = useSearchParams();
  const nextParam = searchParams.get("next");
  const safeRedirect =
    nextParam && nextParam.startsWith("/") && !nextParam.startsWith("/login")
      ? nextParam
      : "/";

  const [users, setUsers] = useState<PublicPicUser[]>([]);
  const [totalUsersCount, setTotalUsersCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<FriendlyError | null>(null);

  useEffect(() => {
    let cancelled = false;

    void Promise.resolve().then(() => {
      if (cancelled) return;
      const cached = readDeviceCache<CachedLoginUsers>(
        LOGIN_USERS_CACHE_KEY,
        5 * 60 * 1000
      );
      if (cached) {
        setUsers(cached.users);
        setTotalUsersCount(cached.totalUsersCount);
        setLoading(false);
      }

      fetch("/api/auth/users", { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => {
          if (cancelled) return;
          if (!data.ok) {
            setError(
              data.error ?? {
                title: "Gagal Memuat Daftar Akun",
                reason: "Server belum merespons daftar PIC.",
                action: "Coba muat ulang halaman.",
              }
            );
            return;
          }
          const nextUsers = (data.users ?? []) as PublicPicUser[];
          const nextTotal = Number(data.totalUsersCount ?? nextUsers.length);
          setUsers(nextUsers);
          setTotalUsersCount(nextTotal);
          setError(null);
          writeDeviceCache<CachedLoginUsers>(LOGIN_USERS_CACHE_KEY, {
            users: nextUsers,
            totalUsersCount: nextTotal,
          });
        })
        .catch(() => {
          if (!cancelled) {
            setError({
              title: "Koneksi Terputus",
              reason: "Tidak dapat menghubungi server backend Rust.",
              action: "Pastikan server backend aktif lalu muat ulang halaman.",
            });
          }
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    });

    return () => {
      cancelled = true;
    };
  }, []);

  if (loading && totalUsersCount === null) {
    return <PageLoader variant="login" withHeaderSkeleton={false} />;
  }

  if (error) {
    return (
      <AlertBanner
        variant="error"
        title={error.title}
        description={error.reason}
        actionHint={error.action}
      />
    );
  }

  return (
    <div className="space-y-4">
      {totalUsersCount === 0 ? (
        <SetupFirstAdminForm />
      ) : users.length === 0 ? (
        <AlertBanner
          variant="warning"
          title="Semua Akun PIC Nonaktif"
          actionHint="Hubungi Super Admin untuk mengaktifkan akun."
        />
      ) : (
        <LoginPinForm users={users} redirectTo={safeRedirect} />
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen w-full flex-1 flex-col items-center justify-center bg-[#FFFDF5] px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="rounded-2xl border-2 border-zinc-900 bg-white p-5 text-center shadow-[4px_4px_0px_#18181B]">
          <div className="flex items-center justify-center gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logos/alfamart-logo.png"
              alt="Alfamart"
              className="h-8 w-auto object-contain"
            />
            <span className="text-base font-black text-zinc-400">&times;</span>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logos/alfagift-logo.png"
              alt="AlfaGift"
              className="h-9 w-auto object-contain"
            />
          </div>
          <div className="mt-3 flex items-center justify-center gap-2">
            <span className="rounded-md border-2 border-zinc-900 bg-[#FFD100] px-2.5 py-0.5 text-xs font-black text-zinc-900">
              HO OFFICIAL
            </span>
            <h1 className="text-lg font-black uppercase tracking-tight text-zinc-900">
              Sistem Monitoring SAPA
            </h1>
          </div>
        </div>

        <Card className="shadow-[4px_4px_0px_#18181B]">
          <CardContent className="p-6">
            <Suspense
              fallback={
                <PageLoader variant="login" withHeaderSkeleton={false} />
              }
            >
              <LoginContent />
            </Suspense>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
