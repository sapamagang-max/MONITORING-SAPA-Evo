import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const storeUpsertSchema = z.object({
  kode_toko: z.string().trim().min(2, "Kode toko minimal 2 karakter.").max(20),
  nama_toko: z.string().trim().min(2, "Nama toko wajib diisi.").max(120),
  no_toko: z.string().trim().max(30).nullable().optional(),
  cabang: z.string().trim().max(80).nullable().optional(),
  tipe_toko: z.enum(["DS", "REG"]).nullable().optional(),
  nama_ac: z.string().trim().max(100).nullable().optional(),
  no_ac: z.string().trim().max(30).nullable().optional(),
  nama_am: z.string().trim().max(100).nullable().optional(),
  no_am: z.string().trim().max(30).nullable().optional(),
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

export async function GET(request: Request) {
  try {
    await requireSuperAdmin();
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const rawPage = Number(searchParams.get("page") ?? "1");
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
    const pageSize = 25;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("master_toko")
      .select(
        "kode_toko, nama_toko, no_toko, cabang, tipe_toko, nama_ac, no_ac, nama_am, no_am",
        { count: "exact" }
      );

    if (q) {
      const sanitized = q.replace(/[,%()]/g, " ").trim();
      if (sanitized) {
        query = query.or(
          `kode_toko.ilike.%${sanitized}%,nama_toko.ilike.%${sanitized}%,nama_ac.ilike.%${sanitized}%,nama_am.ilike.%${sanitized}%`
        );
      }
    }

    const { data, count, error } = await query
      .order("kode_toko", { ascending: true })
      .range(from, to);

    if (error) throw new Error(error.message);

    const totalCount = count ?? 0;

    return NextResponse.json({
      ok: true,
      stores: data ?? [],
      totalCount,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
    });
  } catch (error) {
    return handleAdminError(error, "memuat master toko");
  }
}

export async function POST(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const parsed = storeUpsertSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Data Toko Belum Lengkap",
            reason: parsed.error.issues[0]?.message ?? "Periksa kode dan nama toko.",
            action: "Pastikan Kode Toko dan Nama Toko sudah diisi.",
          },
        },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("master_toko")
      .upsert(
        {
          kode_toko: v.kode_toko.trim().toUpperCase(),
          nama_toko: v.nama_toko.trim(),
          no_toko: v.no_toko?.trim() || null,
          cabang: v.cabang?.trim().toUpperCase() || null,
          tipe_toko: v.tipe_toko ?? null,
          nama_ac: v.nama_ac?.trim() || null,
          no_ac: v.no_ac?.trim() || null,
          nama_am: v.nama_am?.trim() || null,
          no_am: v.no_am?.trim() || null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "kode_toko" }
      )
      .select(
        "kode_toko, nama_toko, no_toko, cabang, tipe_toko, nama_ac, no_ac, nama_am, no_am"
      )
      .single();

    if (error) throw new Error(error.message);

    revalidatePath("/upload");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true, store: data });
  } catch (error) {
    return handleAdminError(error, "menyimpan data master toko");
  }
}

export async function DELETE(request: Request) {
  try {
    await requireSuperAdmin();
    const { searchParams } = new URL(request.url);
    const kodeToko = searchParams.get("kode_toko")?.trim().toUpperCase();

    if (!kodeToko) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Kode Toko Diperlukan",
            reason: "Kode toko yang akan dihapus belum ditentukan.",
            action: "Pilih toko yang ingin dihapus lalu coba lagi.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("master_toko")
      .delete()
      .eq("kode_toko", kodeToko);

    if (error) throw new Error(error.message);

    revalidatePath("/upload");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true });
  } catch (error) {
    return handleAdminError(error, "menghapus data toko");
  }
}
