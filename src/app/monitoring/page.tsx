import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { MonitoringDashboard } from "@/components/dashboard/monitoring-dashboard";
import { AppHeader } from "@/components/layout/app-header";
import { AlertBanner } from "@/components/ui/alert-banner";
import { getSession } from "@/lib/auth/session";
import { getInitialDashboardData } from "@/lib/dashboard/queries";
import { translateErrorToFriendly } from "@/lib/error-messages";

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

  const initialPic = resolvedParams.pic?.trim() || "ALL";
  const initialSla = resolvedParams.sla?.trim() || "ALL";
  let initialData: Awaited<ReturnType<typeof getInitialDashboardData>> | null =
    null;
  let loadError: ReturnType<typeof translateErrorToFriendly> | null = null;

  try {
    initialData = await getInitialDashboardData(initialPic);
  } catch (err) {
    loadError = translateErrorToFriendly(err, "memuat halaman monitoring");
  }

  return (
    <>
      <AppHeader user={session} activePath="/monitoring" />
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
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-600">
            Memuat Halaman Monitoring SAPA...
          </div>
        }
      >
        <MonitoringPageContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
