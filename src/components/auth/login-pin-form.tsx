"use client";

import { useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, KeyRound, Loader2, LogIn, UserCheck } from "lucide-react";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Button } from "@/components/ui/button";
import type { FriendlyError } from "@/lib/error-messages";
import type { UserRole } from "@/types/database";

export interface PublicPicUser {
  id: string;
  nama: string;
  role: UserRole;
}

interface LoginPinFormProps {
  users: PublicPicUser[];
  redirectTo?: string;
}

export function LoginPinForm({ users, redirectTo = "/" }: LoginPinFormProps) {
  const router = useRouter();
  const { refreshAuth } = useHoAuth();
  const [selectedUserId, setSelectedUserId] = useState<string>(
    users.length === 1 ? users[0].id : ""
  );
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<FriendlyError | null>(null);
  const pinInputRef = useRef<HTMLInputElement>(null);

  async function submitLogin(userId: string, pinValue: string) {
    if (!userId) {
      setError({
        title: "Nama PIC Belum Dipilih",
        reason: "Pilih nama Anda terlebih dahulu.",
        action: "Klik nama Anda di daftar lalu masukkan PIN.",
      });
      return;
    }

    if (!/^\d{4,6}$/.test(pinValue)) {
      setError({
        title: "Format PIN Salah",
        reason: "PIN harus 4–6 digit angka.",
        action: "Ketik 4–6 angka PIN lalu klik Masuk.",
      });
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, pin: pinValue }),
      });

      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "PIN Tidak Cocok",
            reason: "PIN yang dimasukkan salah.",
            action: "Coba lagi atau minta Super Admin reset PIN.",
          }
        );
        setPin("");
        pinInputRef.current?.focus();
        setIsSubmitting(false);
        return;
      }

      await refreshAuth();
      router.replace(redirectTo);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Tidak dapat menghubungi server.",
        action: "Cek internet Anda lalu coba lagi.",
      });
      setIsSubmitting(false);
    }
  }

  function handleUserSelect(userId: string) {
    setSelectedUserId(userId);
    setError(null);
    setPin("");
    setTimeout(() => {
      pinInputRef.current?.focus();
    }, 50);
  }

  function handlePinChange(rawValue: string) {
    const digitsOnly = rawValue.replace(/\D/g, "").slice(0, 6);
    setPin(digitsOnly);
    if (error) setError(null);

    if (digitsOnly.length === 6 && selectedUserId && !isSubmitting) {
      void submitLogin(selectedUserId, digitsOnly);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submitLogin(selectedUserId, pin);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      {error ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : null}

      <div className="space-y-2">
        <label
          htmlFor="pic-select"
          className="flex items-center gap-2 text-sm font-extrabold text-zinc-900"
        >
          <UserCheck className="h-4 w-4 text-[#00529B]" />
          1. Pilih Nama Anda
        </label>

        {users.length <= 8 ? (
          <div className="grid grid-cols-2 gap-2">
            {users.map((u) => {
              const active = u.id === selectedUserId;
              return (
                <button
                  key={u.id}
                  type="button"
                  onClick={() => handleUserSelect(u.id)}
                  className={`flex flex-col items-start rounded-xl border-2 border-zinc-900 px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                    active
                      ? "bg-[#FFD100] text-zinc-900 shadow-[2px_2px_0px_#18181B]"
                      : "bg-white text-zinc-900 hover:bg-[#FFF8D6]"
                  }`}
                >
                  <span className="text-sm font-extrabold">{u.nama}</span>
                  <span className="text-[11px] font-bold text-zinc-600">
                    {u.role === "executive"
                      ? "Petinggi (Executive)"
                      : u.role === "super_admin"
                        ? "Super Admin"
                        : "PIC Monitoring"}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <select
            id="pic-select"
            value={selectedUserId}
            onChange={(e) => handleUserSelect(e.target.value)}
            className="h-11 w-full rounded-xl border-2 border-zinc-900 bg-white px-3.5 text-sm font-bold text-zinc-900 focus:outline-none"
          >
            <option value="">-- Klik untuk memilih nama PIC --</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.nama}{" "}
                {u.role === "executive"
                  ? "(Petinggi / Executive)"
                  : u.role === "super_admin"
                    ? "(Super Admin)"
                    : ""}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="space-y-2">
        <label
          htmlFor="pin-input"
          className="flex items-center gap-2 text-sm font-extrabold text-zinc-900"
        >
          <KeyRound className="h-4 w-4 text-[#E31E24]" />
          2. Masukkan PIN (4–6 Digit Angka)
        </label>

        <div className="relative">
          <input
            ref={pinInputRef}
            id="pin-input"
            type={showPin ? "text" : "password"}
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="••••••"
            value={pin}
            onChange={(e) => handlePinChange(e.target.value)}
            disabled={isSubmitting}
            className="h-12 w-full rounded-xl border-2 border-zinc-900 bg-white px-4 pr-12 text-center font-mono text-xl font-bold tracking-[0.4em] text-zinc-900 placeholder:tracking-normal placeholder:text-zinc-400 focus:bg-[#FFF8D6] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShowPin((prev) => !prev)}
            aria-label={showPin ? "Sembunyikan PIN" : "Lihat PIN"}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-zinc-600 hover:bg-zinc-100 cursor-pointer"
          >
            {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting || !selectedUserId || pin.length < 4}
        className="w-full"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Sedang Memeriksa PIN...
          </>
        ) : (
          <>
            <LogIn className="h-4 w-4" />
            Masuk ke Dashboard
          </>
        )}
      </Button>
    </form>
  );
}
