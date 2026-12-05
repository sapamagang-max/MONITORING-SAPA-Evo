import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPin, pinSchema } from "@/lib/auth/pin";
import { requireSuperAdmin } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const createUserSchema = z.object({
  nama: z
    .string()
    .trim()
    .min(2, "Nama petugas minimal 2 huruf.")
    .max(40, "Nama terlalu panjang (maksimal 40 karakter)."),
  pin: pinSchema,
  role: z.enum(["pic", "super_admin"]),
});

const updateUserSchema = z.object({
  id: z.string().uuid("ID akun tidak valid."),
  role: z.enum(["pic", "super_admin"]).optional(),
  is_active: z.boolean().optional(),
  newPin: pinSchema.optional(),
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
      .from("users_pic")
      .select("id, nama, role, is_active, created_at")
      .order("nama", { ascending: true });

    if (error) throw new Error(error.message);

    return NextResponse.json({ ok: true, users: data ?? [] });
  } catch (error) {
    return handleAdminError(error, "memuat daftar akun PIC");
  }
}

export async function POST(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Data Akun Baru Belum Valid",
            reason: parsed.error.issues[0]?.message ?? "Periksa kembali input Anda.",
            action: "Pastikan nama minimal 2 huruf dan PIN terdiri dari 4–6 digit angka.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const normalizedNama = parsed.data.nama.toUpperCase();
    const pinHash = hashPin(parsed.data.pin);

    const { data, error } = await supabase
      .from("users_pic")
      .insert({
        nama: normalizedNama,
        pin_hash: pinHash,
        role: parsed.data.role,
        is_active: true,
      })
      .select("id, nama, role, is_active, created_at")
      .single();

    if (error) throw new Error(error.message);

    revalidatePath("/login");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true, user: data });
  } catch (error) {
    return handleAdminError(error, "menambah akun PIC baru");
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSuperAdmin();
    const body = await request.json();
    const parsed = updateUserSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Data Perubahan Akun Tidak Valid",
            reason: parsed.error.issues[0]?.message ?? "Periksa kembali isian Anda.",
            action: "Pastikan format PIN baru 4–6 digit angka.",
          },
        },
        { status: 400 }
      );
    }

    const { id, role, is_active, newPin } = parsed.data;

    if (id === session.userId) {
      if (is_active === false) {
        return NextResponse.json(
          {
            ok: false,
            error: {
              title: "Tidak Dapat Menonaktifkan Akun Sendiri",
              reason: "Anda sedang login menggunakan akun ini.",
              action: "Gunakan akun Super Admin lain jika memang ingin menonaktifkan akun ini.",
            },
          },
          { status: 400 }
        );
      }
      if (role && role !== "super_admin") {
        return NextResponse.json(
          {
            ok: false,
            error: {
              title: "Tidak Dapat Menurunkan Role Sendiri",
              reason: "Anda tidak bisa mengubah akun sendiri dari Super Admin menjadi PIC agar tidak kehilangan akses Panel Admin.",
              action: "Pastikan ada Super Admin lain yang mengubahnya jika diperlukan.",
            },
          },
          { status: 400 }
        );
      }
    }

    const updates: Record<string, unknown> = {};
    if (role !== undefined) updates.role = role;
    if (is_active !== undefined) updates.is_active = is_active;
    if (newPin !== undefined) updates.pin_hash = hashPin(newPin);

    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Tidak Ada Perubahan",
            reason: "Tidak ada data yang diubah.",
            action: "Ubah role, status aktif, atau masukkan PIN baru sebelum menyimpan.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("users_pic")
      .update(updates)
      .eq("id", id)
      .select("id, nama, role, is_active, created_at")
      .single();

    if (error) throw new Error(error.message);

    revalidatePath("/login");
    revalidatePath("/admin");

    return NextResponse.json({ ok: true, user: data });
  } catch (error) {
    return handleAdminError(error, "memperbarui akun PIC");
  }
}
