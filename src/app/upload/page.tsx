import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AppHeader } from "@/components/layout/app-header";
import { AlertBanner } from "@/components/ui/alert-banner";
import { UploadWorkspace } from "@/components/upload/upload-workspace";
import { getSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";

async function UploadPageContent() {
  await connection();
  const session = await getSession();
  if (!session) {
    redirect("/login?reason=auth_required&next=/upload");
  }

  let cabangPicMap: Record<string, string> = {};
  let masterTokoCount = 0;
  let loadError: ReturnType<typeof translateErrorToFriendly> | null = null;

  try {
    const supabase = getSupabaseAdmin();

    const [cabangResult, tokoCountResult] = await Promise.all([
      supabase.from("master_cabang_pic").select("cabang, pic_default"),
      supabase.from("master_toko").select("kode_toko", { count: "exact", head: true }),
    ]);

    if (cabangResult.error) throw new Error(cabangResult.error.message);
    if (tokoCountResult.error) throw new Error(tokoCountResult.error.message);

    cabangPicMap = Object.fromEntries(
      (cabangResult.data ?? [])
        .filter((c) => c.cabang && c.pic_default)
        .map((c) => [c.cabang.trim().toUpperCase(), c.pic_default!.trim()])
    );
    masterTokoCount = tokoCountResult.count ?? 0;
  } catch (err) {
    loadError = translateErrorToFriendly(err, "memuat data referensi upload");
  }

  return (
    <>
      <AppHeader user={session} activePath="/upload" />
      <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
        <h1 className="text-xl font-black uppercase tracking-tight text-zinc-900 sm:text-2xl">
          Upload Data Monitoring &amp; Kontak AC/AM
        </h1>

        {loadError ? (
          <AlertBanner
            variant="error"
            title={loadError.title}
            description={loadError.reason}
            actionHint={loadError.action}
          />
        ) : (
          <UploadWorkspace
            userRole={session.role}
            cabangPicMap={cabangPicMap}
            masterTokoCount={masterTokoCount}
          />
        )}
      </main>
    </>
  );
}

export default function UploadPage() {
  return (
    <div className="min-h-screen bg-[#FFFDF5]">
      <Suspense
        fallback={
          <div className="px-4 py-12 text-center text-xs font-bold text-zinc-600">
            Memuat Upload...
          </div>
        }
      >
        <UploadPageContent />
      </Suspense>
    </div>
  );
}
