import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const updateTemplateSchema = z.object({
  nama: z.string().trim().min(2).max(100).optional(),
  kategori: z
    .enum(["ac_followup", "ac_urgent", "store_followup", "ticket_detail"])
    .optional(),
  isi_template: z.string().trim().min(5).max(4000).optional(),
  auto_rule: z
    .enum(["manual", "default_ac", "if_over_12h", "default_store", "default_ticket"])
    .optional(),
  is_active: z.boolean().optional(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireSession();
    const { id } = await context.params;
    const numericId = Number(id);

    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Template Bawaan Lokal",
            reason: "Tabel wa_templates di Supabase belum aktif sehingga template bawaan belum bisa disimpan permanen.",
            action: "Jalankan file supabase/009_wa_templates.sql di Supabase SQL Editor.",
          },
        },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = updateTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Perubahan Template Tidak Valid",
            reason: parsed.error.issues[0]?.message ?? "Periksa kembali data template.",
            action: "Pastikan nama dan isi template tidak kosong.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    if (parsed.data.auto_rule && parsed.data.auto_rule !== "manual") {
      await supabase
        .from("wa_templates")
        .update({ auto_rule: "manual" })
        .eq("auto_rule", parsed.data.auto_rule)
        .neq("id", numericId);
    }

    const { data, error } = await supabase
      .from("wa_templates")
      .update({
        ...parsed.data,
        updated_at: new Date().toISOString(),
      })
      .eq("id", numericId)
      .select("id, nama, kategori, isi_template, auto_rule, is_active, created_by, updated_at")
      .single();

    if (error) throw new Error(error.message);

    return NextResponse.json({ ok: true, template: data });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "memperbarui template WA"),
      },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireSession();
    const { id } = await context.params;
    const numericId = Number(id);

    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "ID Template Tidak Valid",
            reason: "Template bawaan lokal tidak dapat dihapus.",
            action: "Pilih template tersimpan di database.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("wa_templates")
      .delete()
      .eq("id", numericId);

    if (error) throw new Error(error.message);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "menghapus template WA"),
      },
      { status: 500 }
    );
  }
}
