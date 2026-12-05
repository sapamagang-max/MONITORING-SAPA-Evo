import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { z } from "zod";

export const pinSchema = z
  .string()
  .trim()
  .regex(/^\d{4,6}$/, "PIN harus terdiri dari 4 sampai 6 digit angka (contoh: 123456).");

export function hashPin(pin: string): string {
  const validPin = pinSchema.parse(pin);
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(validPin, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const parsed = pinSchema.safeParse(pin);
  if (!parsed.success) return false;

  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;

  const [salt, hashHex] = parts;
  if (!salt || !hashHex) return false;

  const expectedBuffer = Buffer.from(hashHex, "hex");
  const actualBuffer = scryptSync(parsed.data, salt, 64);

  if (expectedBuffer.length !== actualBuffer.length) return false;
  return timingSafeEqual(expectedBuffer, actualBuffer);
}
