import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import {
  getPicDirectoryAndProfile,
  normalizeOfficePhone,
  normalizePreferences,
} from "@/lib/pic/profile";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const customSettingSchema = z.object({
  key: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(80),
  value: z.string().trim().max(300),
});

const patchProfileSchema = z.object({
  targetUserId: z.string().uuid().optional(),
  nama_panggilan: z.string().trim().max(60).nullable().optional(),
  no_kantor: z.string().trim().max(30).nullable().optional(),
  jam_shift: z.string().trim().max(80).nullable().optional(),
  catatan_pribadi: z.string().trim().max(500).nullable().optional(),
  preferensi: z
    .object({
      wa_signature: z.string().trim().max(150).optional(),
      wa_auto_send: z.boolean().optional(),
      default_monitoring_view: z.enum(["ac", "store", "shipment"]).optional(),
      default_page_size: z.union([z.literal(25), z.literal(50)]).optional(),
      auto_filter_my_pic: z.boolean().optional(),
      custom_settings: z.array(customSettingSchema).max(30).optional(),
    })
    .optional(),
});

export async function GET() {
  try {
    const session = await requireSession();
    const result = await getPicDirectoryAndProfile(session.userId);
    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "memuat direktori profil PIC"),
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSession();
    const body = await request.json();
    const parsed = patchProfileSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Data Profil Tidak Valid",
            reason:
              parsed.error.issues[0]?.message ??
              "Periksa kembali isian profil PIC Anda.",
            action: "Pastikan panjang teks dan format nomor HP sudah benar.",
          },
        },
        { status: 400 }
      );
    }

    const targetId = parsed.data.targetUserId ?? session.userId;

    if (targetId !== session.userId && session.role !== "super_admin") {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Akses Ditolak",
            reason:
              "Akun PIC hanya dapat mengubah profil & settingan pribadinya sendiri.",
            action:
              "Hubungi Super Admin jika perlu memperbarui nomor kantor PIC lain.",
          },
        },
        { status: 403 }
      );
    }

    const normalizedPhone = parsed.data.no_kantor
      ? normalizeOfficePhone(parsed.data.no_kantor) || null
      : null;

    const cleanPreferensi = parsed.data.preferensi
      ? normalizePreferences(parsed.data.preferensi)
      : undefined;

    const supabase = getSupabaseAdmin();
    const updatePayload: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };

    if (parsed.data.nama_panggilan !== undefined) {
      updatePayload.nama_panggilan = parsed.data.nama_panggilan || null;
    }
    if (parsed.data.no_kantor !== undefined) {
      updatePayload.no_kantor = normalizedPhone;
    }
    if (parsed.data.jam_shift !== undefined) {
      updatePayload.jam_shift = parsed.data.jam_shift || null;
    }
    if (parsed.data.catatan_pribadi !== undefined) {
      updatePayload.catatan_pribadi = parsed.data.catatan_pribadi || null;
    }
    if (cleanPreferensi !== undefined) {
      updatePayload.preferensi = cleanPreferensi;
    }

    const { error } = await supabase
      .from("users_pic")
      .update(updatePayload)
      .eq("id", targetId);

    if (error) {
      const lower = error.message.toLowerCase();
      if (
        lower.includes("nama_panggilan") ||
        lower.includes("no_kantor") ||
        lower.includes("preferensi") ||
        lower.includes("column")
      ) {
        return NextResponse.json(
          {
            ok: false,
            columnsMissing: true,
            error: {
              title: "Kolom Profil PIC Belum Dibuat di Database",
              reason:
                "Database membutuhkan migrasi supabase/010_pic_profiles.sql untuk menyimpan nama panggilan, nomor kantor, dan settingan pribadi.",
              action:
                "Buka Supabase SQL Editor lalu jalankan isi file supabase/010_pic_profiles.sql, setelah itu klik Simpan lagi.",
            },
          },
          { status: 400 }
        );
      }
      throw new Error(error.message);
    }

    revalidatePath("/");
    revalidatePath("/profil");
    revalidatePath("/monitoring");

    const updated = await getPicDirectoryAndProfile(session.userId);
    return NextResponse.json({
      ok: true,
      ...updated,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "menyimpan profil PIC"),
      },
      { status: 500 }
    );
  }
}
