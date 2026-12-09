import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const createOptionSchema = z.union([
  z.object({
    kategori: z.string().trim().min(1),
    labels: z.array(z.string().trim().min(1).max(80)).min(1, "Minimal 1 pilihan."),
    baseUrutan: z.number().int().min(0).max(999).optional(),
  }),
  z.object({
    kategori: z.string().trim().min(1),
    label: z.string().trim().min(1, "Nama pilihan wajib diisi.").max(80),
    urutan: z.number().int().min(0).max(999).default(10),
  }),
]);

const deleteOptionSchema = z.object({
  id: z.number().int().positive().optional(),
  ids: z.array(z.number().int().positive()).min(1).optional(),
});

const updateOptionSchema = z.object({
  id: z.number().int().positive(),
  label: z.string().trim().min(1).max(80).optional(),
  urutan: z.number().int().min(0).max(999).optional(),
  is_active: z.boolean().optional(),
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

export async function GET() {
  try {
    await requireSuperAdmin();
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("dropdown_options")
      .select("id, kategori, label, urutan, is_active")
      .order("kategori", { ascending: true })
      .order("urutan", { ascending: true });

    if (error) throw new Error(error.message);

    return NextResponse.json({ ok: true, options: data ?? [] });
  } catch (error) {
    return handleAdminError(error, "memuat opsi dropdown");
  }
}

export async function POST(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const parsed = createOptionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Opsi Dropdown Belum Valid",
            reason: parsed.error.issues[0]?.message ?? "Periksa nama opsi yang diisi.",
            action: "Pilih kategori dan ketik nama pilihan dengan benar.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const kategori = parsed.data.kategori;
    const rawLabels =
      "labels" in parsed.data ? parsed.data.labels : [parsed.data.label];

    const { data: existingRows, error: existingErr } = await supabase
      .from("dropdown_options")
      .select("label, urutan")
      .eq("kategori", kategori);

    if (existingErr) throw new Error(existingErr.message);

    const seen = new Set(
      (existingRows ?? []).map((r) => String(r.label ?? "").trim().toLowerCase())
    );
    const maxUrutan = (existingRows ?? []).reduce(
      (max, r) => Math.max(max, Number(r.urutan ?? 0)),
      0
    );

    const uniqueNewLabels: string[] = [];
    let skippedCount = 0;
    for (const raw of rawLabels) {
      const clean = raw.trim().slice(0, 80);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) {
        skippedCount += 1;
        continue;
      }
      seen.add(key);
      uniqueNewLabels.push(clean);
    }

    if (uniqueNewLabels.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Pilihan Sudah Ada",
            reason: "Semua pilihan yang dimasukkan sudah terdaftar pada kategori ini.",
            action: "Ketik nama pilihan baru yang belum ada di daftar.",
          },
        },
        { status: 400 }
      );
    }

    const startUrutan =
      "labels" in parsed.data
        ? (parsed.data.baseUrutan ?? Math.min(990, maxUrutan + 10))
        : parsed.data.urutan;

    const rowsToInsert = uniqueNewLabels.map((lbl, idx) => ({
      kategori,
      label: lbl,
      urutan: Math.min(999, startUrutan + ("labels" in parsed.data ? idx * 10 : 0)),
      is_active: true,
    }));

    const { data, error } = await supabase
      .from("dropdown_options")
      .insert(rowsToInsert)
      .select("id, kategori, label, urutan, is_active");

    if (error) throw new Error(error.message);

    const inserted = data ?? [];
    revalidatePath("/");
    revalidatePath("/admin");

    return NextResponse.json({
      ok: true,
      option: inserted[0] ?? null,
      options: inserted,
      skippedCount,
    });
  } catch (error) {
    return handleAdminError(error, "menambah opsi dropdown");
  }
}

export async function PATCH(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const parsed = updateOptionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Perubahan Opsi Tidak Valid",
            reason: parsed.error.issues[0]?.message ?? "Periksa input Anda.",
            action: "Pastikan label dan urutan sudah sesuai.",
          },
        },
        { status: 400 }
      );
    }

    const { id, label, urutan, is_active } = parsed.data;
    const updates: Record<string, unknown> = {};
    if (label !== undefined) updates.label = label;
    if (urutan !== undefined) updates.urutan = urutan;
    if (is_active !== undefined) updates.is_active = is_active;

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("dropdown_options")
      .update(updates)
      .eq("id", id)
      .select("id, kategori, label, urutan, is_active")
      .single();

    if (error) throw new Error(error.message);

    revalidatePath("/");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true, option: data });
  } catch (error) {
    return handleAdminError(error, "memperbarui opsi dropdown");
  }
}

export async function DELETE(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const parsed = deleteOptionSchema.safeParse(body);

    const idsToDelete = parsed.success
      ? parsed.data.ids ?? (parsed.data.id ? [parsed.data.id] : [])
      : [];

    if (idsToDelete.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Pilihan Hapus Tidak Valid",
            reason: "Tidak ada ID pilihan dropdown yang dipilih untuk dihapus.",
            action: "Pilih minimal satu opsi dropdown lalu coba hapus lagi.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("dropdown_options")
      .delete()
      .in("id", idsToDelete);

    if (error) throw new Error(error.message);

    revalidatePath("/");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true, deletedIds: idsToDelete });
  } catch (error) {
    return handleAdminError(error, "menghapus opsi dropdown");
  }
}
