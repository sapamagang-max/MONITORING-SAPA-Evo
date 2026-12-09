import { getSupabaseAdmin } from "@/lib/supabase/server";
import type {
  MasterCabangPic,
  PicBranchAssignment,
  PicPreferences,
  PicProfileDetail,
  UserPic,
} from "@/types/database";

export const DEFAULT_PIC_PREFERENCES: Required<PicPreferences> = {
  wa_signature: "",
  wa_auto_send: false,
  default_monitoring_view: "ac",
  default_page_size: 25,
  auto_filter_my_pic: false,
  custom_settings: [],
};

export function normalizePreferences(
  raw: PicPreferences | null | undefined
): Required<PicPreferences> {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    wa_signature:
      typeof src.wa_signature === "string" ? src.wa_signature : "",
    wa_auto_send: Boolean(src.wa_auto_send),
    default_monitoring_view:
      src.default_monitoring_view === "store" ||
      src.default_monitoring_view === "shipment"
        ? src.default_monitoring_view
        : "ac",
    default_page_size: src.default_page_size === 50 ? 50 : 25,
    auto_filter_my_pic: Boolean(src.auto_filter_my_pic),
    custom_settings: Array.isArray(src.custom_settings)
      ? src.custom_settings.filter(
          (item) =>
            item &&
            typeof item.key === "string" &&
            typeof item.label === "string" &&
            typeof item.value === "string"
        )
      : [],
  };
}

export function normalizeOfficePhone(raw: string | null | undefined): string {
  if (!raw) return "";
  const cleaned = raw.trim().replace(/[^\d+]/g, "");
  if (!cleaned) return "";
  const digits = cleaned.replace(/\D/g, "");
  if (digits.startsWith("62")) return `0${digits.slice(2)}`;
  if (digits.startsWith("8")) return `0${digits}`;
  return digits;
}

export async function getPicDirectoryAndProfile(currentUserId: string): Promise<{
  myProfile: PicProfileDetail | null;
  directory: PicProfileDetail[];
  profileColumnsMissing: boolean;
}> {
  const supabase = getSupabaseAdmin();
  let profileColumnsMissing = false;

  const [usersWithProfileRes, branchesRes] = await Promise.all([
    supabase
      .from("users_pic")
      .select(
        "id, nama, role, is_active, created_at, nama_panggilan, no_kantor, jam_shift, catatan_pribadi, preferensi, updated_at"
      )
      .order("nama", { ascending: true }),
    supabase
      .from("master_cabang_pic")
      .select("cabang, region, koordinator, pic_utama, pic_default")
      .order("region", { ascending: true })
      .order("cabang", { ascending: true }),
  ]);

  let userRows: UserPic[] = [];

  if (usersWithProfileRes.error) {
    const lower = usersWithProfileRes.error.message.toLowerCase();
    if (
      lower.includes("nama_panggilan") ||
      lower.includes("no_kantor") ||
      lower.includes("preferensi") ||
      lower.includes("column")
    ) {
      profileColumnsMissing = true;
      const fallbackRes = await supabase
        .from("users_pic")
        .select("id, nama, role, is_active, created_at")
        .order("nama", { ascending: true });
      if (fallbackRes.error) throw new Error(fallbackRes.error.message);
      userRows = (fallbackRes.data ?? []) as UserPic[];
    } else {
      throw new Error(usersWithProfileRes.error.message);
    }
  } else {
    userRows = (usersWithProfileRes.data ?? []) as UserPic[];
  }

  if (branchesRes.error) {
    throw new Error(branchesRes.error.message);
  }

  const cabangRows = (branchesRes.data ?? []) as MasterCabangPic[];
  const branchByPic = new Map<string, PicBranchAssignment[]>();

  for (const b of cabangRows) {
    const picKey = (b.pic_default ?? "").trim().toUpperCase();
    if (!picKey) continue;
    const list = branchByPic.get(picKey) ?? [];
    list.push({
      cabang: b.cabang,
      region: b.region ?? null,
      koordinator: b.koordinator ?? null,
    });
    branchByPic.set(picKey, list);
  }

  const directory: PicProfileDetail[] = userRows.map((u) => {
    const picKey = u.nama.trim().toUpperCase();
    const branches = branchByPic.get(picKey) ?? [];
    const regionSet = new Set<string>();
    for (const b of branches) {
      if (b.region && b.region.trim()) {
        regionSet.add(b.region.trim().toUpperCase());
      }
    }

    return {
      ...u,
      nama_panggilan: u.nama_panggilan ?? null,
      no_kantor: u.no_kantor ?? null,
      jam_shift: u.jam_shift ?? null,
      catatan_pribadi: u.catatan_pribadi ?? null,
      preferensi: normalizePreferences(u.preferensi),
      regions: Array.from(regionSet).sort(),
      branches,
    };
  });

  const myProfile =
    directory.find((item) => item.id === currentUserId) ?? null;

  return {
    myProfile,
    directory,
    profileColumnsMissing,
  };
}

/**
 * Lookup ringan profil 1 PIC aktif (tanpa mengunduh seluruh direktori & cabang).
 */
export async function getMyPicQuickProfile(
  currentUserId: string
): Promise<PicProfileDetail | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("users_pic")
    .select(
      "id, nama, role, is_active, created_at, nama_panggilan, no_kantor, jam_shift, catatan_pribadi, preferensi, updated_at"
    )
    .eq("id", currentUserId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    ...(data as UserPic),
    role: data.role as UserPic["role"],
    nama_panggilan: data.nama_panggilan ?? null,
    no_kantor: data.no_kantor ?? null,
    jam_shift: data.jam_shift ?? null,
    catatan_pribadi: data.catatan_pribadi ?? null,
    preferensi: normalizePreferences(data.preferensi as PicPreferences | null),
    regions: [],
    branches: [],
  };
}
