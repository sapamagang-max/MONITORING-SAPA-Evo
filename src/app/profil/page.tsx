import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/layout/app-header";
import { PicProfileWorkspace } from "@/components/profile/pic-profile-workspace";
import { AlertBanner } from "@/components/ui/alert-banner";
import { getSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getPicDirectoryAndProfile } from "@/lib/pic/profile";

async function ProfilPageContent() {
  await connection();
  const session = await getSession();

  if (!session) {
    redirect("/login?reason=auth_required&next=/profil");
  }

  let data: Awaited<ReturnType<typeof getPicDirectoryAndProfile>> | null = null;
  let loadError: ReturnType<typeof translateErrorToFriendly> | null = null;

  try {
    data = await getPicDirectoryAndProfile(session.userId);
  } catch (err) {
    loadError = translateErrorToFriendly(err, "memuat halaman profil PIC");
  }

  return (
    <>
      <AppHeader
        user={session}
        activePath="/profil"
        displayName={data?.myProfile?.nama_panggilan || undefined}
      />
      <main className="mx-auto w-full max-w-7xl px-4 py-5 sm:px-6">
        {loadError ? (
          <AlertBanner
            variant="error"
            title={loadError.title}
            description={loadError.reason}
            actionHint={loadError.action}
          />
        ) : data ? (
          <PicProfileWorkspace
            currentUserId={session.userId}
            currentUserRole={session.role}
            initialDirectory={data.directory}
            initialProfileColumnsMissing={data.profileColumnsMissing}
          />
        ) : null}
      </main>
    </>
  );
}

export default function ProfilPage() {
  return (
    <div className="min-h-screen bg-[#FFFDF5]">
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm font-bold text-zinc-600">
            Memuat Profil &amp; Direktori PIC...
          </div>
        }
      >
        <ProfilPageContent />
      </Suspense>
    </div>
  );
}
