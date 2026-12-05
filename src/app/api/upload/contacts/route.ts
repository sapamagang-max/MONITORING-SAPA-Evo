import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const contactRowSchema = z.object({
  kode_toko: z.string().trim().min(1),
  nama_toko: z.string().trim().min(1),
  no_toko: z.string().nullable().optional(),
  nama_am: z.string().nullable().optional(),
  no_am: z.string().nullable().optional(),
  nama_ac: z.string().nullable().optional(),
  no_ac: z.string().nullable().optional(),
});

const uploadContactsPayloadSchema = z.object({
  isLastBatch: z.boolean().optional(),
  rows: z.array(contactRowSchema).min(1).max(1500),
});

export async function POST(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const parsed = uploadContactsPayloadSchema.safeParse(body);

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Data kontak toko tidak valid.";
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Data Kontak AC & AM Tidak Valid",
            reason: msg,
            action: "Pastikan kolom Store dan Store Name terisi di setiap baris.",
          },
        },
        { status: 400 }
      );
    }

    const dedupMap = new Map<string, z.infer<typeof contactRowSchema>>();
    for (const r of parsed.data.rows) {
      dedupMap.set(r.kode_toko.trim().toUpperCase(), r);
    }

    const rowsWithStorePhone = Array.from(dedupMap.values()).map((r) => ({
      kode_toko: r.kode_toko.trim().toUpperCase(),
      nama_toko: r.nama_toko.trim(),
      no_toko: r.no_toko?.trim() || null,
      nama_am: r.nama_am?.trim() || null,
      no_am: r.no_am?.trim() || null,
      nama_ac: r.nama_ac?.trim() || null,
      no_ac: r.no_ac?.trim() || null,
      updated_at: new Date().toISOString(),
    }));

    const supabase = getSupabaseAdmin();
    let warning: string | null = null;

    const { error } = await supabase
      .from("master_toko")
      .upsert(rowsWithStorePhone, { onConflict: "kode_toko" });

    if (error) {
      const lower = error.message.toLowerCase();
      if (lower.includes("no_toko") || lower.includes("updated_at")) {
        // Fallback jika admin belum menjalankan 003_add_no_toko_contacts.sql
        const fallbackRows = rowsWithStorePhone.map((r) => ({
          kode_toko: r.kode_toko,
          nama_toko: r.nama_toko,
          nama_am: r.nama_am,
          no_am: r.no_am,
          nama_ac: r.nama_ac,
          no_ac: r.no_ac,
        }));
        const { error: fallbackErr } = await supabase
          .from("master_toko")
          .upsert(fallbackRows, { onConflict: "kode_toko" });

        if (fallbackErr) {
          throw new Error(fallbackErr.message);
        }

        warning =
          "Nama & nomor AC/AM berhasil disimpan, tetapi kolom nomor toko (Cug Toko) dilewati karena SQL supabase/003_add_no_toko_contacts.sql belum dijalankan.";
      } else {
        throw new Error(error.message);
      }
    }

    if (parsed.data.isLastBatch) {
      revalidatePath("/");
      revalidatePath("/upload");
    }

    return NextResponse.json({
      ok: true,
      processedCount: rowsWithStorePhone.length,
      warning,
    });
  } catch (error) {
    const raw = error instanceof Error ? error.message : "";
    const status = raw.toLowerCase().includes("super admin") ? 403 : 500;
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "memperbarui kontak AC & AM"),
      },
      { status }
    );
  }
}
