"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldPlus } from "lucide-react";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Button } from "@/components/ui/button";
import { InfoPopup } from "@/components/ui/info-popup";
import { HELP_CONTENT } from "@/lib/help-content";
import type { FriendlyError } from "@/lib/error-messages";

export function SetupFirstAdminForm() {
  const router = useRouter();
  const { refreshAuth } = useHoAuth();
  const [nama, setNama] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<FriendlyError | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      const res = await fetch("/api/auth/setup-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nama, pin, confirmPin }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Membuat Akun",
            reason: "Data belum sesuai.",
            action: "Cek nama & PIN 4–6 angka.",
          }
        );
        setIsSubmitting(false);
        return;
      }

      await refreshAuth();
      router.replace("/");
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menghubungi server.",
        action: "Cek internet lalu coba lagi.",
      });
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-4 py-2.5">
        <span className="text-sm font-black text-zinc-900">
          Buat Akun Super Admin Pertama
        </span>
        <InfoPopup content={HELP_CONTENT.setupFirstAdmin} variant="icon" />
      </div>

      {error ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor="admin-nama" className="block text-sm font-bold text-zinc-900">
          Nama Super Admin
        </label>
        <input
          id="admin-nama"
          type="text"
          required
          placeholder="Contoh: SYAIFUL"
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          className="h-11 w-full rounded-xl border-2 border-zinc-900 bg-white px-3.5 text-sm font-bold uppercase text-zinc-900 focus:outline-none"
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="admin-pin" className="block text-sm font-bold text-zinc-900">
            Buat PIN (4–6 Angka)
          </label>
          <input
            id="admin-pin"
            type="password"
            inputMode="numeric"
            required
            placeholder="123456"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="h-11 w-full rounded-xl border-2 border-zinc-900 bg-white px-3.5 font-mono text-base font-bold text-zinc-900 focus:outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="admin-confirm-pin" className="block text-sm font-bold text-zinc-900">
            Ulangi PIN
          </label>
          <input
            id="admin-confirm-pin"
            type="password"
            inputMode="numeric"
            required
            placeholder="123456"
            value={confirmPin}
            onChange={(e) =>
              setConfirmPin(e.target.value.replace(/\D/g, "").slice(0, 6))
            }
            className="h-11 w-full rounded-xl border-2 border-zinc-900 bg-white px-3.5 font-mono text-base font-bold text-zinc-900 focus:outline-none"
          />
        </div>
      </div>

      <Button
        type="submit"
        size="lg"
        disabled={isSubmitting || nama.trim().length < 2 || pin.length < 4}
        className="w-full"
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Menyimpan...
          </>
        ) : (
          <>
            <ShieldPlus className="h-4 w-4" />
            Buat Akun &amp; Masuk
          </>
        )}
      </Button>
    </form>
  );
}
