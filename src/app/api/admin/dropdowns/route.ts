import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const createOptionSchema = z.object({
  kategori: z.string().trim().min(1),
  label: z.string().trim().min(1, "Nama pilihan wajib diisi.").max(80),
  urutan: z.number().int().min(0).max(999).default(10),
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
    const { data, error } = await supabase
      .from("dropdown_options")
      .insert({
        kategori: parsed.data.kategori,
        label: parsed.data.label,
        urutan: parsed.data.urutan,
        is_active: true,
      })
      .select("id, kategori, label, urutan, is_active")
      .single();

    if (error) throw new Error(error.message);

    revalidatePath("/");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true, option: data });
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
