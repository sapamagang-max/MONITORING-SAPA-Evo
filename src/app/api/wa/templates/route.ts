import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import {
  DEFAULT_LOCAL_TEMPLATES,
  type WaTemplateRecord,
} from "@/lib/wa/template-engine";

const createTemplateSchema = z.object({
  nama: z.string().trim().min(2, "Nama template minimal 2 huruf.").max(100),
  kategori: z
    .enum(["ac_followup", "ac_urgent", "store_followup", "ticket_detail"])
    .default("ac_followup"),
  isi_template: z
    .string()
    .trim()
    .min(5, "Isi template minimal 5 karakter.")
    .max(4000),
  auto_rule: z
    .enum(["manual", "default_ac", "if_over_12h", "default_store", "default_ticket"])
    .default("manual"),
});

export async function GET() {
  try {
    await requireSession();
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from("wa_templates")
      .select("id, nama, kategori, isi_template, auto_rule, is_active, created_by, updated_at")
      .order("id", { ascending: true });

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("does not exist") || msg.includes("could not find the table")) {
        return NextResponse.json({
          ok: true,
          templates: DEFAULT_LOCAL_TEMPLATES,
          tableMissing: true,
        });
      }
      throw new Error(error.message);
    }

    const rows = (data ?? []) as WaTemplateRecord[];
    return NextResponse.json({
      ok: true,
      templates: rows.length > 0 ? rows : DEFAULT_LOCAL_TEMPLATES,
      tableMissing: false,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "memuat daftar template WA"),
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSession();
    const body = await request.json();
    const parsed = createTemplateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Data Template Belum Lengkap",
            reason: parsed.error.issues[0]?.message ?? "Periksa kembali isi template.",
            action: "Isi nama template dan teks pesan minimal 5 karakter.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    // Jika auto_rule bukan manual, pastikan hanya 1 template aktif yang memegang rule tersebut
    if (parsed.data.auto_rule !== "manual") {
      await supabase
        .from("wa_templates")
        .update({ auto_rule: "manual" })
        .eq("auto_rule", parsed.data.auto_rule);
    }

    const { data, error } = await supabase
      .from("wa_templates")
      .insert({
        nama: parsed.data.nama,
        kategori: parsed.data.kategori,
        isi_template: parsed.data.isi_template,
        auto_rule: parsed.data.auto_rule,
        is_active: true,
        created_by: session.nama,
      })
      .select("id, nama, kategori, isi_template, auto_rule, is_active, created_by, updated_at")
      .single();

    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("does not exist") || msg.includes("could not find the table")) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              title: "Tabel Template WA Belum Dibuat",
              reason: "Database belum memiliki tabel wa_templates untuk menyimpan template kustom.",
              action: "Jalankan isi file supabase/009_wa_templates.sql di Supabase SQL Editor lalu coba simpan lagi.",
            },
          },
          { status: 400 }
        );
      }
      throw new Error(error.message);
    }

    return NextResponse.json({ ok: true, template: data });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "menyimpan template WA baru"),
      },
      { status: 500 }
    );
  }
}
