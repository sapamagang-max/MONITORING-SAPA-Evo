import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { MonitoringDashboard } from "@/components/dashboard/monitoring-dashboard";
import { AppHeader } from "@/components/layout/app-header";
import { AlertBanner } from "@/components/ui/alert-banner";
import { PageLoader } from "@/components/ui/page-loader";
import { getSession } from "@/lib/auth/session";
import { getInitialDashboardData } from "@/lib/dashboard/queries";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getMyPicQuickProfile } from "@/lib/pic/profile";

interface MonitoringPageProps {
  searchParams: Promise<{ pic?: string; sla?: string; error?: string }>;
}

async function MonitoringPageContent({ searchParams }: MonitoringPageProps) {
  await connection();
  const resolvedParams = await searchParams;
  const session = await getSession();

  if (!session) {
    redirect("/login?reason=auth_required&next=/monitoring");
  }

  const urlPic = resolvedParams.pic?.trim() || "";
  const initialSla = resolvedParams.sla?.trim() || "ALL";

  let profileData: Awaited<ReturnType<typeof getMyPicQuickProfile>> = null;
  try {
    profileData = await getMyPicQuickProfile(session.userId);
  } catch {
    // Gunakan default jika profil belum termuat
  }

  const initialViewMode = profileData?.preferensi.default_monitoring_view ?? "ac";
  const initialPic =
    urlPic ||
    (profileData?.preferensi.auto_filter_my_pic ? session.nama : "ALL");

  let initialData: Awaited<ReturnType<typeof getInitialDashboardData>> | null =
    null;
  let loadError: ReturnType<typeof translateErrorToFriendly> | null = null;

  try {
    initialData = await getInitialDashboardData(initialPic, initialViewMode);
  } catch (err) {
    loadError = translateErrorToFriendly(err, "memuat halaman monitoring");
  }

  return (
    <>
      <AppHeader
        user={session}
        activePath="/monitoring"
        displayName={profileData?.nama_panggilan || undefined}
      />
      <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
        {loadError ? (
          <AlertBanner
            variant="error"
            title={loadError.title}
            description={loadError.reason}
            actionHint={loadError.action}
          />
        ) : initialData ? (
          <MonitoringDashboard
            initialData={initialData}
            initialPicFilter={initialPic}
            initialSlaFilter={initialSla}
            initialViewMode={profileData?.preferensi.default_monitoring_view ?? "ac"}
            initialPageSize={profileData?.preferensi.default_page_size ?? initialData.pageSize}
            picDisplayName={profileData?.nama_panggilan || undefined}
            picOfficePhone={profileData?.no_kantor ?? null}
            picSignature={profileData?.preferensi.wa_signature ?? null}
            forbiddenNotice={resolvedParams.error === "forbidden"}
            userName={session.nama}
          />
        ) : null}
      </main>
    </>
  );
}

export default function MonitoringPage(props: MonitoringPageProps) {
  return (
    <div className="min-h-screen bg-[#FFFDF5]">
      <Suspense fallback={<PageLoader variant="monitoring" />}>
        <MonitoringPageContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
