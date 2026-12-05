import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPin, pinSchema } from "@/lib/auth/pin";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";

const setupAdminSchema = z
  .object({
    nama: z
      .string()
      .trim()
      .min(2, "Nama Super Admin minimal 2 huruf.")
      .max(40, "Nama terlalu panjang (maksimal 40 karakter)."),
    pin: pinSchema,
    confirmPin: z.string().trim(),
  })
  .refine((data) => data.pin === data.confirmPin, {
    message: "Konfirmasi PIN tidak sama dengan PIN yang Anda ketik.",
    path: ["confirmPin"],
  });

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = setupAdminSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Data tidak valid.";
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Periksa Kembali Data Anda",
            reason: firstIssue,
            action: "Pastikan nama minimal 2 huruf dan kedua kolom PIN berisi 4–6 digit angka yang sama.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();

    const { count, error: countError } = await supabase
      .from("users_pic")
      .select("id", { count: "exact", head: true });

    if (countError) {
      throw new Error(countError.message);
    }

    if ((count ?? 0) > 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Akun Awal Sudah Pernah Dibuat",
            reason: "Sistem sudah memiliki akun terdaftar sehingga fitur pembuatan Super Admin pertama dikunci.",
            action: "Silakan login menggunakan akun yang sudah ada, atau minta Super Admin menambah akun baru di Panel Admin.",
          },
        },
        { status: 403 }
      );
    }

    const normalizedNama = parsed.data.nama.toUpperCase();
    const pinHash = hashPin(parsed.data.pin);

    const { data: created, error: insertError } = await supabase
      .from("users_pic")
      .insert({
        nama: normalizedNama,
        pin_hash: pinHash,
        role: "super_admin",
        is_active: true,
      })
      .select("id, nama, role")
      .single();

    if (insertError) {
      throw new Error(insertError.message);
    }

    const token = await createSessionToken({
      userId: created.id,
      nama: created.nama,
      role: "super_admin",
    });

    const response = NextResponse.json({
      ok: true,
      user: {
        userId: created.id,
        nama: created.nama,
        role: created.role,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    return response;
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "membuat akun Super Admin pertama"),
      },
      { status: 500 }
    );
  }
}
