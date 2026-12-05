import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AdminWorkspace } from "@/components/admin/admin-workspace";
import type { BranchStoreStat } from "@/components/admin/branches-tab";
import { AppHeader } from "@/components/layout/app-header";
import { AlertBanner } from "@/components/ui/alert-banner";
import { getSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getTodayDateWIB } from "@/lib/utils";
import type {
  DropdownOption,
  MasterCabangPic,
  UserPic,
  UserRole,
} from "@/types/database";

interface AdminPageProps {
  searchParams: Promise<{ tab?: string }>;
}

const VALID_TABS = new Set(["users", "branches", "stores", "dropdowns", "cleanup"]);

async function AdminPageContent({ searchParams }: AdminPageProps) {
  await connection();
  const resolvedParams = await searchParams;
  const session = await getSession();

  if (!session) {
    redirect("/login?reason=auth_required&next=/admin");
  }

  if (session.role !== "super_admin") {
    redirect("/?error=forbidden");
  }

  const initialTab = VALID_TABS.has(resolvedParams.tab ?? "")
    ? (resolvedParams.tab as "users" | "branches" | "stores" | "dropdowns" | "cleanup")
    : "users";

  let initialUsers: UserPic[] = [];
  let initialBranches: MasterCabangPic[] = [];
  let initialStoreStats: BranchStoreStat[] = [];
  let initialDropdowns: DropdownOption[] = [];
  let loadError: ReturnType<typeof translateErrorToFriendly> | null = null;

  try {
    const supabase = getSupabaseAdmin();
    const today = getTodayDateWIB();

    const [usersRes, dropdownsRes, statsRpc] = await Promise.all([
      supabase
        .from("users_pic")
        .select("id, nama, role, is_active, created_at")
        .order("nama", { ascending: true }),
      supabase
        .from("dropdown_options")
        .select("id, kategori, label, urutan, is_active")
        .order("kategori", { ascending: true })
        .order("urutan", { ascending: true }),
      supabase.rpc("get_branch_store_stats", { p_tanggal: today }),
    ]);

    const branchRes = await supabase
      .from("master_cabang_pic")
      .select("id, cabang, region, koordinator, pic_utama, pic_default")
      .order("region", { ascending: true })
      .order("cabang", { ascending: true });

    if (branchRes.error) {
      if (branchRes.error.message.toLowerCase().includes("pic_utama")) {
        const fbBranchRes = await supabase
          .from("master_cabang_pic")
          .select("id, cabang, region, koordinator, pic_default")
          .order("region", { ascending: true })
          .order("cabang", { ascending: true });
        if (fbBranchRes.error) throw new Error(fbBranchRes.error.message);
        initialBranches = (fbBranchRes.data ?? []) as MasterCabangPic[];
      } else {
        throw new Error(branchRes.error.message);
      }
    } else {
      initialBranches = (branchRes.data ?? []) as MasterCabangPic[];
    }

    if (usersRes.error) throw new Error(usersRes.error.message);
    if (dropdownsRes.error) throw new Error(dropdownsRes.error.message);

    initialUsers = (usersRes.data ?? []).map((u) => ({
      ...u,
      role: u.role as UserRole,
    }));
    initialDropdowns = (dropdownsRes.data ?? []) as DropdownOption[];

    if (!statsRpc.error && Array.isArray(statsRpc.data)) {
      initialStoreStats = statsRpc.data.map((s) => ({
        cabang: s.cabang,
        total_toko: Number(s.total_toko ?? 0),
        ds_toko: Number(s.ds_toko ?? 0),
        reg_toko: Number(s.reg_toko ?? 0),
        total_tiket: Number(s.total_tiket ?? 0),
        pending_tiket: Number(s.pending_tiket ?? 0),
      }));
    }
  } catch (err) {
    loadError = translateErrorToFriendly(err, "memuat Panel Super Admin");
  }

  return (
    <>
      <AppHeader
        user={session}
        activePath="/admin"
        activeAdminTab={initialTab}
      />
      <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        <h1 className="text-xl font-black uppercase tracking-tight text-zinc-900 sm:text-2xl">
          Panel Super Admin
        </h1>

        {loadError ? (
          <AlertBanner
            variant="error"
            title={loadError.title}
            description={loadError.reason}
            actionHint={loadError.action}
          />
        ) : (
          <AdminWorkspace
            key={initialTab}
            currentUserId={session.userId}
            initialTab={initialTab}
            initialUsers={initialUsers}
            initialBranches={initialBranches}
            initialStoreStats={initialStoreStats}
            initialDropdowns={initialDropdowns}
          />
        )}
      </main>
    </>
  );
}

export default function AdminPage(props: AdminPageProps) {
  return (
    <div className="min-h-screen bg-[#FFFDF5]">
      <Suspense
        fallback={
          <div className="px-4 py-12 text-center text-sm text-slate-600">
            Memuat Panel Super Admin...
          </div>
        }
      >
        <AdminPageContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
