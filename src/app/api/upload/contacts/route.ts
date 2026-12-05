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

interface ExistingContactRow {
  kode_toko: string;
  nama_toko: string;
  no_toko?: string | null;
  nama_am: string | null;
  no_am: string | null;
  nama_ac: string | null;
  no_ac: string | null;
}

function norm(val: string | null | undefined): string {
  return val?.trim() ?? "";
}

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
    let hasNoTokoColumn = true;

    // Ambil data kontak yang sudah ada untuk memisahkan Baru, Diperbarui, dan Sama Persis
    const storeCodes = rowsWithStorePhone.map((r) => r.kode_toko);
    const CHUNK = 200;
    const existingMap = new Map<string, ExistingContactRow>();

    const firstChunks = await Promise.all(
      Array.from({ length: Math.ceil(storeCodes.length / CHUNK) }, (_, idx) =>
        supabase
          .from("master_toko")
          .select("kode_toko, nama_toko, no_toko, nama_am, no_am, nama_ac, no_ac")
          .in("kode_toko", storeCodes.slice(idx * CHUNK, (idx + 1) * CHUNK))
      )
    );

    const missingNoToko = firstChunks.some(
      (res) =>
        res.error &&
        (res.error.message.toLowerCase().includes("no_toko") ||
          res.error.message.toLowerCase().includes("updated_at"))
    );

    if (missingNoToko) {
      hasNoTokoColumn = false;
      const fallbackChunks = await Promise.all(
        Array.from({ length: Math.ceil(storeCodes.length / CHUNK) }, (_, idx) =>
          supabase
            .from("master_toko")
            .select("kode_toko, nama_toko, nama_am, no_am, nama_ac, no_ac")
            .in("kode_toko", storeCodes.slice(idx * CHUNK, (idx + 1) * CHUNK))
        )
      );
      for (const res of fallbackChunks) {
        if (res.error) throw new Error(res.error.message);
        for (const row of (res.data ?? []) as ExistingContactRow[]) {
          existingMap.set(row.kode_toko.trim().toUpperCase(), row);
        }
      }
    } else {
      for (const res of firstChunks) {
        if (res.error) throw new Error(res.error.message);
        for (const row of (res.data ?? []) as ExistingContactRow[]) {
          existingMap.set(row.kode_toko.trim().toUpperCase(), row);
        }
      }
    }

    const toUpsert: typeof rowsWithStorePhone = [];
    let insertedCount = 0;
    let updatedCount = 0;
    let unchangedCount = 0;

    for (const incoming of rowsWithStorePhone) {
      const existing = existingMap.get(incoming.kode_toko);
      if (!existing) {
        insertedCount += 1;
        toUpsert.push(incoming);
        continue;
      }

      const isDifferent =
        norm(existing.nama_toko) !== norm(incoming.nama_toko) ||
        norm(existing.nama_am) !== norm(incoming.nama_am) ||
        norm(existing.no_am) !== norm(incoming.no_am) ||
        norm(existing.nama_ac) !== norm(incoming.nama_ac) ||
        norm(existing.no_ac) !== norm(incoming.no_ac) ||
        (hasNoTokoColumn && norm(existing.no_toko) !== norm(incoming.no_toko));

      if (isDifferent) {
        updatedCount += 1;
        toUpsert.push(incoming);
      } else {
        unchangedCount += 1;
      }
    }

    if (toUpsert.length > 0) {
      if (hasNoTokoColumn) {
        const { error } = await supabase
          .from("master_toko")
          .upsert(toUpsert, { onConflict: "kode_toko" });

        if (error) {
          const lower = error.message.toLowerCase();
          if (lower.includes("no_toko") || lower.includes("updated_at")) {
            hasNoTokoColumn = false;
          } else {
            throw new Error(error.message);
          }
        }
      }

      if (!hasNoTokoColumn) {
        const fallbackRows = toUpsert.map((r) => ({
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
      }
    }

    if (parsed.data.isLastBatch && (insertedCount > 0 || updatedCount > 0)) {
      revalidatePath("/");
      revalidatePath("/upload");
    }

    return NextResponse.json({
      ok: true,
      processedCount: rowsWithStorePhone.length,
      insertedCount,
      updatedCount,
      unchangedCount,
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
