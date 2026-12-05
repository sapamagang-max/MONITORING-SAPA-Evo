import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPin, pinSchema } from "@/lib/auth/pin";
import {
  createSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { UserRole } from "@/types/database";

const loginRequestSchema = z.object({
  userId: z.string().uuid("Silakan pilih nama PIC yang valid dari daftar."),
  pin: pinSchema,
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginRequestSchema.safeParse(body);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message ?? "Input login tidak valid.";
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Data Login Belum Lengkap",
            reason: firstIssue,
            action: "Pilih nama Anda terlebih dahulu, lalu masukkan 4–6 digit PIN angka.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: user, error } = await supabase
      .from("users_pic")
      .select("id, nama, pin_hash, role, is_active")
      .eq("id", parsed.data.userId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }

    if (!user) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Akun PIC Tidak Ditemukan",
            reason: "Nama yang Anda pilih tidak terdaftar atau sudah dihapus.",
            action: "Muat ulang halaman ini atau hubungi Super Admin untuk cek akun Anda.",
          },
        },
        { status: 404 }
      );
    }

    if (!user.is_active) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: `Akun ${user.nama} Sedang Nonaktif`,
            reason: "Akun ini telah dinonaktifkan sementara oleh Super Admin.",
            action: "Hubungi Super Admin jika Anda masih bertugas dan perlu mengaktifkan akun.",
          },
        },
        { status: 403 }
      );
    }

    const isPinValid = verifyPin(parsed.data.pin, user.pin_hash);
    if (!isPinValid) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "PIN Salah",
            reason: `PIN yang dimasukkan tidak cocok untuk akun ${user.nama}.`,
            action:
              "Periksa kembali 4–6 digit PIN Anda (pastikan NumLock aktif jika memakai keyboard angka). Jika lupa PIN, minta Super Admin melakukan reset PIN.",
          },
        },
        { status: 401 }
      );
    }

    const role = user.role as UserRole;
    const token = await createSessionToken({
      userId: user.id,
      nama: user.nama,
      role,
    });

    const response = NextResponse.json({
      ok: true,
      user: {
        userId: user.id,
        nama: user.nama,
        role,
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
        error: translateErrorToFriendly(error, "melakukan login"),
      },
      { status: 500 }
    );
  }
}
