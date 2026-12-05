import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import type { UserRole } from "@/types/database";

export const SESSION_COOKIE_NAME = "sapa_session";
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 12; // 12 jam sesuai durasi shift

export interface SessionUser {
  userId: string;
  nama: string;
  role: UserRole;
}

export function getAuthSecretKey(): Uint8Array {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 16) {
    throw new Error(
      "AUTH_SECRET belum diatur atau terlalu pendek (minimal 16 karakter) di file .env.local."
    );
  }
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(user: SessionUser): Promise<string> {
  const secretKey = getAuthSecretKey();

  return new SignJWT({
    userId: user.userId,
    nama: user.nama,
    role: user.role,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secretKey);
}

export async function verifySessionToken(
  token: string
): Promise<SessionUser | null> {
  if (!token) return null;

  try {
    const secretKey = getAuthSecretKey();
    const { payload } = await jwtVerify(token, secretKey);

    if (
      typeof payload.userId !== "string" ||
      typeof payload.nama !== "string" ||
      (payload.role !== "pic" && payload.role !== "super_admin")
    ) {
      return null;
    }

    return {
      userId: payload.userId,
      nama: payload.nama,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) {
    throw new Error("Sesi login tidak ditemukan atau sudah berakhir.");
  }
  return session;
}

export async function requireSuperAdmin(): Promise<SessionUser> {
  const session = await requireSession();
  if (session.role !== "super_admin") {
    throw new Error(
      "Akses ditolak: Fitur ini hanya dapat digunakan oleh Super Admin."
    );
  }
  return session;
}
