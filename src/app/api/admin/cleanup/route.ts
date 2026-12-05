import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const cleanupSchema = z.object({
  beforeDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD."),
  confirmText: z.literal("HAPUS"),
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
    const beforeDate = searchParams.get("beforeDate")?.trim() || "";

    const supabase = getSupabaseAdmin();
    const totalRes = await supabase
      .from("monitoring_tickets")
      .select("id", { count: "exact", head: true });

    if (totalRes.error) throw new Error(totalRes.error.message);

    let olderCount: number | null = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(beforeDate)) {
      const olderRes = await supabase
        .from("monitoring_tickets")
        .select("id", { count: "exact", head: true })
        .lt("tanggal", beforeDate);

      if (olderRes.error) throw new Error(olderRes.error.message);
      olderCount = olderRes.count ?? 0;
    }

    return NextResponse.json({
      ok: true,
      totalTickets: totalRes.count ?? 0,
      olderCount,
    });
  } catch (error) {
    return handleAdminError(error, "memeriksa jumlah data lama");
  }
}

export async function POST(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const parsed = cleanupSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Konfirmasi Hapus Belum Sesuai",
            reason: "Tanggal batas harus valid dan kolom konfirmasi harus diketik HAPUS (huruf besar).",
            action: "Pilih tanggal batas lalu ketik HAPUS untuk menghindari penghapusan tidak sengaja.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { count, error } = await supabase
      .from("monitoring_tickets")
      .delete({ count: "exact" })
      .lt("tanggal", parsed.data.beforeDate);

    if (error) throw new Error(error.message);

    revalidatePath("/");
    revalidatePath("/admin");

    return NextResponse.json({
      ok: true,
      deletedCount: count ?? 0,
    });
  } catch (error) {
    return handleAdminError(error, "menghapus data monitoring lama");
  }
}
