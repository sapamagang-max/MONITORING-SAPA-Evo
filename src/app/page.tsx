import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Store } from "lucide-react";
import { PicBentoGrid } from "@/components/home/pic-bento-grid";
import { AppHeader } from "@/components/layout/app-header";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { getSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getPicBentoSummary } from "@/lib/home/bento-queries";
import { getPicDirectoryAndProfile } from "@/lib/pic/profile";
import { getSupabaseConfigStatus } from "@/lib/supabase/server";

interface HomePageProps {
  searchParams: Promise<{ error?: string }>;
}

async function HomeContent({ searchParams }: HomePageProps) {
  await connection();
  const resolvedParams = await searchParams;
  const config = getSupabaseConfigStatus();
  const hasAuthSecret = Boolean(
    process.env.AUTH_SECRET?.trim() && process.env.AUTH_SECRET.trim().length >= 16
  );

  if (!config.configured || !hasAuthSecret) {
    return (
      <>
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
                <Store className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-900 sm:text-xl">
                  Sistem Monitoring SAPA
                </h1>
                <p className="text-xs text-slate-600 sm:text-sm">
                  Alfamart Digital &bull; Monitoring Pesanan DS &amp; REG
                </p>
              </div>
            </div>
            <Badge variant="warning">Menunggu Pengaturan .env.local</Badge>
          </div>
        </header>
        <main className="mx-auto max-w-4xl space-y-4 px-4 py-8 sm:px-6">
          <AlertBanner
            variant="warning"
            title="Pengaturan Database & Kunci Login (.env.local) Belum Lengkap"
            description={`Variabel yang belum terisi: ${
              !config.configured ? config.missingVars.join(", ") : "AUTH_SECRET"
            }.`}
            actionHint="Salin .env.example menjadi .env.local, isi kredensial Supabase serta AUTH_SECRET (minimal 32 karakter), lalu restart server."
          />
        </main>
      </>
    );
  }

  const session = await getSession();
  if (!session) {
    redirect("/login?reason=auth_required");
  }

  let summary: Awaited<ReturnType<typeof getPicBentoSummary>> | null = null;
  let myProfile: Awaited<ReturnType<typeof getPicDirectoryAndProfile>>["myProfile"] = null;
  let loadError: ReturnType<typeof translateErrorToFriendly> | null = null;

  try {
    const [bentoData, profileData] = await Promise.all([
      getPicBentoSummary(session.nama),
      getPicDirectoryAndProfile(session.userId),
    ]);
    summary = bentoData;
    myProfile = profileData.myProfile;
  } catch (err) {
    loadError = translateErrorToFriendly(err, "memuat menu utama PIC");
  }

  return (
    <>
      <AppHeader
        user={session}
        activePath="/"
        displayName={myProfile?.nama_panggilan || undefined}
      />
      <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
        {loadError ? (
          <AlertBanner
            variant="error"
            title={loadError.title}
            description={loadError.reason}
            actionHint={loadError.action}
          />
        ) : summary ? (
          <PicBentoGrid
            summary={summary}
            profile={myProfile}
            userRole={session.role}
            forbiddenNotice={resolvedParams.error === "forbidden"}
          />
        ) : null}
      </main>
    </>
  );
}

export default function HomePage(props: HomePageProps) {
  return (
    <div className="min-h-screen bg-[#FFFDF5]">
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-600">
            Memuat Menu Utama PIC...
          </div>
        }
      >
        <HomeContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
