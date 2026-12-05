import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import {
  LoginPinForm,
  type PublicPicUser,
} from "@/components/auth/login-pin-form";
import { SetupFirstAdminForm } from "@/components/auth/setup-first-admin-form";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Card, CardContent } from "@/components/ui/card";
import { getSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin, getSupabaseConfigStatus } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; reason?: string }>;
}

async function LoginContent({ searchParams }: LoginPageProps) {
  await connection();
  const resolvedParams = await searchParams;
  const session = await getSession();

  if (session) {
    redirect("/");
  }

  const config = getSupabaseConfigStatus();
  if (!config.configured) {
    return (
      <AlertBanner
        variant="warning"
        title="Pengaturan .env.local Belum Lengkap"
        description={`Variabel ${config.missingVars.join(", ")} belum diisi.`}
        actionHint="Salin .env.example menjadi .env.local, isi kredensial Supabase + AUTH_SECRET, lalu restart server."
      />
    );
  }

  let users: PublicPicUser[] = [];
  let totalUsersCount = 0;

  try {
    const supabase = getSupabaseAdmin();
    const { data, count, error } = await supabase
      .from("users_pic")
      .select("id, nama, role, is_active", { count: "exact" })
      .order("nama", { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    totalUsersCount = count ?? (data?.length ?? 0);
    users = (data ?? [])
      .filter((u) => u.is_active)
      .map((u) => ({
        id: u.id,
        nama: u.nama,
        role: u.role as UserRole,
      }));
  } catch (error) {
    const friendly = translateErrorToFriendly(error, "memuat daftar akun PIC");
    return (
      <AlertBanner
        variant="error"
        title={friendly.title}
        description={friendly.reason}
        actionHint={friendly.action}
      />
    );
  }

  const safeRedirect =
    resolvedParams.next && resolvedParams.next.startsWith("/")
      ? resolvedParams.next
      : "/";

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

export default function LoginPage(props: LoginPageProps) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FFFDF5] px-4 py-10">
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
                <div className="py-8 text-center text-sm font-semibold text-zinc-500">
                  Memuat daftar petugas PIC...
                </div>
              }
            >
              <LoginContent searchParams={props.searchParams} />
            </Suspense>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
