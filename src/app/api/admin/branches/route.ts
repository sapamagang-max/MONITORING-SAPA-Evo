import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { NATIONAL_BRANCH_PRESET_2026 } from "@/lib/admin/branch-preset";
import { requireSuperAdmin } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getTodayDateWIB } from "@/lib/utils";

const branchUpsertSchema = z.object({
  cabang: z.string().trim().min(2, "Nama cabang minimal 2 karakter.").max(80),
  region: z.string().trim().max(80).nullable().optional(),
  koordinator: z.string().trim().max(80).nullable().optional(),
  pic_utama: z.string().trim().max(80).nullable().optional(),
  pic_default: z.string().trim().max(80).nullable().optional(),
});

const bulkBranchSchema = z.object({
  action: z.literal("bulk_upsert"),
  rows: z.array(branchUpsertSchema).min(1).max(500),
});

const syncTicketsSchema = z.object({
  action: z.literal("sync_to_tickets"),
  overwriteExistingPic: z.boolean().optional(),
  tanggal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

function handleAdminError(error: unknown, context: string) {
  const msg = error instanceof Error ? error.message.toLowerCase() : "";
  const status = msg.includes("super admin")
    ? 403
    : msg.includes("sesi")
      ? 401
      : 500;
  return NextResponse.json(
    { ok: false, error: translateErrorToFriendly(error, context) },
    { status }
  );
}

async function upsertBranchesSafe(
  rows: Array<{
    cabang: string;
    region: string | null;
    koordinator: string | null;
    pic_utama: string | null;
    pic_default: string | null;
  }>
) {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from("master_cabang_pic")
    .upsert(rows, { onConflict: "cabang" })
    .select("id, cabang, region, koordinator, pic_utama, pic_default");

  if (!error) {
    return { data: data ?? [], warning: null as string | null };
  }

  // Fallback jika kolom pic_utama (006_branch_distribution.sql) belum dijalankan
  if (error.message.toLowerCase().includes("pic_utama")) {
    const fallbackRows = rows.map((r) => ({
      cabang: r.cabang,
      region: r.region,
      koordinator: r.koordinator,
      pic_default: r.pic_default,
    }));
    const { data: fbData, error: fbError } = await supabase
      .from("master_cabang_pic")
      .upsert(fallbackRows, { onConflict: "cabang" })
      .select("id, cabang, region, koordinator, pic_default");

    if (fbError) throw new Error(fbError.message);
    return {
      data: fbData ?? [],
      warning:
        "Pembagian cabang tersimpan, namun kolom PIC Utama dilewati karena SQL supabase/006_branch_distribution.sql belum dijalankan.",
    };
  }

  throw new Error(error.message);
}

export async function GET(request: Request) {
  try {
    await requireSuperAdmin();
    const { searchParams } = new URL(request.url);
    const includeTicketBranches = searchParams.get("discover") === "1";
    const tanggal = searchParams.get("tanggal")?.trim() || getTodayDateWIB();

    const supabase = getSupabaseAdmin();

    // Ambil master_cabang_pic (fallback jika kolom pic_utama belum ada)
    let branches: Array<{
      id: number;
      cabang: string;
      region: string | null;
      koordinator: string | null;
      pic_utama?: string | null;
      pic_default: string | null;
    }> = [];

    const branchRes = await supabase
      .from("master_cabang_pic")
      .select("id, cabang, region, koordinator, pic_utama, pic_default")
      .order("region", { ascending: true })
      .order("cabang", { ascending: true });

    if (branchRes.error) {
      if (branchRes.error.message.toLowerCase().includes("pic_utama")) {
        const fbRes = await supabase
          .from("master_cabang_pic")
          .select("id, cabang, region, koordinator, pic_default")
          .order("region", { ascending: true })
          .order("cabang", { ascending: true });
        if (fbRes.error) throw new Error(fbRes.error.message);
        branches = fbRes.data ?? [];
      } else {
        throw new Error(branchRes.error.message);
      }
    } else {
      branches = branchRes.data ?? [];
    }

    // Ambil statistik toko (Total Toko, DS, SAPA/REG) per cabang
    let storeStats: Array<{
      cabang: string;
      total_toko: number;
      ds_toko: number;
      reg_toko: number;
      total_tiket: number;
      pending_tiket: number;
    }> = [];

    const statsRpc = await supabase.rpc("get_branch_store_stats", {
      p_tanggal: tanggal,
    });

    if (!statsRpc.error && Array.isArray(statsRpc.data)) {
      storeStats = statsRpc.data.map((s) => ({
        cabang: s.cabang,
        total_toko: Number(s.total_toko ?? 0),
        ds_toko: Number(s.ds_toko ?? 0),
        reg_toko: Number(s.reg_toko ?? 0),
        total_tiket: Number(s.total_tiket ?? 0),
        pending_tiket: Number(s.pending_tiket ?? 0),
      }));
    }

    let discoveredBranches: Array<{
      cabang: string;
      region: string | null;
      total_tiket: number;
      unmapped_tiket: number;
    }> = [];

    if (includeTicketBranches) {
      const rpcRes = await supabase.rpc("get_ticket_branches");
      if (!rpcRes.error && Array.isArray(rpcRes.data)) {
        discoveredBranches = rpcRes.data.map((r) => ({
          cabang: r.cabang,
          region: r.region ?? null,
          total_tiket: Number(r.total_tiket ?? 0),
          unmapped_tiket: Number(r.unmapped_tiket ?? 0),
        }));
      }
    }

    return NextResponse.json({
      ok: true,
      branches,
      storeStats,
      discoveredBranches,
      statsAvailable: !statsRpc.error,
    });
  } catch (error) {
    return handleAdminError(error, "memuat daftar pembagian cabang");
  }
}

export async function POST(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const supabase = getSupabaseAdmin();

    // Aksi 1: Muat Template 28 Cabang Nasional (NEW PIC 2026)
    if (body?.action === "seed_preset_2026") {
      const payload = NATIONAL_BRANCH_PRESET_2026.map((p) => ({
        cabang: p.cabang,
        region: p.region,
        koordinator: p.koordinator,
        pic_utama: p.pic_utama,
        pic_default: p.pic_default,
      }));

      const { data, warning } = await upsertBranchesSafe(payload);
      revalidatePath("/");
      revalidatePath("/monitoring");
      revalidatePath("/upload");
      revalidatePath("/admin");

      return NextResponse.json({
        ok: true,
        count: data.length,
        warning,
      });
    }

    // Aksi 2: Sinkronkan pembagian Customize PIC ke tiket hari ini
    if (body?.action === "sync_to_tickets") {
      const parsedSync = syncTicketsSchema.safeParse(body);
      if (!parsedSync.success) {
        return NextResponse.json(
          {
            ok: false,
            error: translateErrorToFriendly(
              "Permintaan tidak valid",
              "sinkronisasi PIC"
            ),
          },
          { status: 400 }
        );
      }

      const targetDate = parsedSync.data.tanggal || getTodayDateWIB();

      const { data: branchRows, error: bErr } = await supabase
        .from("master_cabang_pic")
        .select("cabang, pic_default")
        .not("pic_default", "is", null);

      if (bErr) throw new Error(bErr.message);

      const validMappings = (branchRows ?? []).filter(
        (b) => b.cabang?.trim() && b.pic_default?.trim()
      );

      let updatedBranches = 0;
      for (const mapping of validMappings) {
        let updateQuery = supabase
          .from("monitoring_tickets")
          .update({ pic: mapping.pic_default!.trim().toUpperCase() })
          .eq("tanggal", targetDate)
          .eq("cabang", mapping.cabang.trim().toUpperCase());

        if (!parsedSync.data.overwriteExistingPic) {
          updateQuery = updateQuery.or("pic.is.null,pic.eq.");
        }

        const { error: uErr } = await updateQuery;
        if (uErr) throw new Error(uErr.message);
        updatedBranches += 1;
      }

      revalidatePath("/");
      revalidatePath("/monitoring");
      revalidatePath("/upload");
      revalidatePath("/admin");

      return NextResponse.json({
        ok: true,
        updatedBranches,
        tanggal: targetDate,
      });
    }

    // Aksi 3: Bulk upsert daftar cabang
    if (body?.action === "bulk_upsert") {
      const parsedBulk = bulkBranchSchema.safeParse(body);
      if (!parsedBulk.success) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              title: "Data Daftar Cabang Tidak Valid",
              reason:
                parsedBulk.error.issues[0]?.message ??
                "Format baris cabang tidak sesuai.",
              action: "Pastikan setiap baris memiliki nama cabang yang valid.",
            },
          },
          { status: 400 }
        );
      }

      const dedup = new Map<string, z.infer<typeof branchUpsertSchema>>();
      for (const row of parsedBulk.data.rows) {
        dedup.set(row.cabang.trim().toUpperCase(), row);
      }

      const payload = Array.from(dedup.values()).map((r) => ({
        cabang: r.cabang.trim().toUpperCase(),
        region: r.region?.trim().toUpperCase() || null,
        koordinator: r.koordinator?.trim().toUpperCase() || null,
        pic_utama: r.pic_utama?.trim().toUpperCase() || null,
        pic_default: r.pic_default?.trim().toUpperCase() || null,
      }));

      const { data, warning } = await upsertBranchesSafe(payload);
      revalidatePath("/");
      revalidatePath("/monitoring");
      revalidatePath("/upload");
      revalidatePath("/admin");

      return NextResponse.json({ ok: true, count: data.length, warning });
    }

    // Aksi 4: Tambah / Update 1 Cabang
    const parsedSingle = branchUpsertSchema.safeParse(body);
    if (!parsedSingle.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Data Cabang Belum Lengkap",
            reason:
              parsedSingle.error.issues[0]?.message ??
              "Nama cabang wajib diisi.",
            action: "Isi nama cabang (contoh: DC PEKANBARU) dan pilih PIC.",
          },
        },
        { status: 400 }
      );
    }

    const r = parsedSingle.data;
    const { data, warning } = await upsertBranchesSafe([
      {
        cabang: r.cabang.trim().toUpperCase(),
        region: r.region?.trim().toUpperCase() || null,
        koordinator: r.koordinator?.trim().toUpperCase() || null,
        pic_utama: r.pic_utama?.trim().toUpperCase() || null,
        pic_default: r.pic_default?.trim().toUpperCase() || null,
      },
    ]);

    revalidatePath("/");
    revalidatePath("/upload");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true, branch: data[0], warning });
  } catch (error) {
    return handleAdminError(error, "menyimpan pembagian cabang");
  }
}

export async function DELETE(request: Request) {
  try {
    await requireSuperAdmin();
    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get("id") ?? "0");

    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "ID Cabang Tidak Valid",
            reason: "ID cabang yang akan dihapus tidak dikenali.",
            action: "Muat ulang halaman lalu coba lagi.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("master_cabang_pic")
      .delete()
      .eq("id", id);

    if (error) throw new Error(error.message);

    revalidatePath("/upload");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleAdminError(error, "menghapus data cabang");
  }
}
