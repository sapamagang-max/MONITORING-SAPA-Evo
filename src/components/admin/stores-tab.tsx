"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Edit3,
  Loader2,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoPopup } from "@/components/ui/info-popup";
import { HELP_CONTENT } from "@/lib/help-content";
import type { FriendlyError } from "@/lib/error-messages";
import type { MasterToko } from "@/types/database";

interface StoresTabProps {
  branchNames: string[];
}

export function StoresTab({ branchNames }: StoresTabProps) {
  const [stores, setStores] = useState<MasterToko[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  const [kodeToko, setKodeToko] = useState("");
  const [namaToko, setNamaToko] = useState("");
  const [noToko, setNoToko] = useState("");
  const [cabang, setCabang] = useState("");
  const [tipeToko, setTipeToko] = useState<"" | "DS" | "REG">("");
  const [namaAc, setNamaAc] = useState("");
  const [noAc, setNoAc] = useState("");
  const [namaAm, setNamaAm] = useState("");
  const [noAm, setNoAm] = useState("");
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState<FriendlyError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const fetchStores = useCallback(async (searchText: string, targetPage: number) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        q: searchText,
        page: String(targetPage),
      });
      const res = await fetch(`/api/admin/stores?${params.toString()}`);
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Memuat Master Toko",
            reason: "Terjadi kendala saat mengambil daftar toko.",
            action: "Muat ulang halaman atau coba lagi.",
          }
        );
        return;
      }

      setStores(data.stores ?? []);
      setTotalCount(data.totalCount ?? 0);
      setTotalPages(data.totalPages ?? 1);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menghubungi server saat memuat Master Toko.",
        action: "Periksa internet Anda lalu coba lagi.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const delay = q ? 350 : 0;
    const timer = setTimeout(() => {
      void fetchStores(q, page);
    }, delay);
    return () => clearTimeout(timer);
  }, [q, page, fetchStores]);

  function fillFormForEdit(store: MasterToko) {
    setKodeToko(store.kode_toko);
    setNamaToko(store.nama_toko);
    setNoToko(store.no_toko ?? "");
    setCabang(store.cabang ?? "");
    setTipeToko(store.tipe_toko ?? "");
    setNamaAc(store.nama_ac ?? "");
    setNoAc(store.no_ac ?? "");
    setNamaAm(store.nama_am ?? "");
    setNoAm(store.no_am ?? "");
    setSuccessMsg(null);
    setError(null);
  }

  function clearForm() {
    setKodeToko("");
    setNamaToko("");
    setNoToko("");
    setCabang("");
    setTipeToko("");
    setNamaAc("");
    setNoAc("");
    setNamaAm("");
    setNoAm("");
  }

  async function handleSaveStore(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/admin/stores", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kode_toko: kodeToko,
          nama_toko: namaToko,
          no_toko: noToko || null,
          cabang: cabang || null,
          tipe_toko: tipeToko || null,
          nama_ac: namaAc || null,
          no_ac: noAc || null,
          nama_am: namaAm || null,
          no_am: noAm || null,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      setSuccessMsg(`Data toko ${data.store.kode_toko} berhasil disimpan.`);
      clearForm();
      void fetchStores(q, page);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menyimpan data toko.",
        action: "Periksa internet Anda lalu coba lagi.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteStore(code: string) {
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(
        `/api/admin/stores?kode_toko=${encodeURIComponent(code)}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      setSuccessMsg(`Toko ${code} berhasil dihapus.`);
      void fetchStores(q, page);
    } catch {
      setError({
        title: "Gagal Menghapus Toko",
        reason: "Koneksi ke server terputus.",
        action: "Coba lagi beberapa saat.",
      });
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <InfoPopup content={HELP_CONTENT.adminStores} buttonLabel="Info" />
        <Link href="/upload/" prefetch={false}>
          <Button variant="yellow" size="sm">
            <Upload className="h-3.5 w-3.5" />
            Import Kontak Bulanan
          </Button>
        </Link>
      </div>

      {error ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : null}

      {successMsg ? <AlertBanner variant="success" title={successMsg} /> : null}

      {/* Form Tambah / Edit 1 Toko */}
      <Card>
        <CardContent className="p-3">
          <form onSubmit={handleSaveStore} className="grid gap-2 sm:grid-cols-3">
            <input
              type="text"
              required
              placeholder="Kode Toko (1A03)"
              value={kodeToko}
              onChange={(e) => setKodeToko(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 px-2.5 text-xs font-bold uppercase"
            />
            <input
              type="text"
              required
              placeholder="Nama Toko"
              value={namaToko}
              onChange={(e) => setNamaToko(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 px-2.5 text-xs font-semibold"
            />
            <input
              type="text"
              placeholder="No Toko"
              value={noToko}
              onChange={(e) => setNoToko(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 px-2.5 font-mono text-xs"
            />

            <select
              value={cabang}
              onChange={(e) => setCabang(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold"
            >
              <option value="">Cabang (Opsional)</option>
              {branchNames.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <select
              value={tipeToko}
              onChange={(e) =>
                setTipeToko(e.target.value as "" | "DS" | "REG")
              }
              className="h-8 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold"
            >
              <option value="">Tipe (Opsional)</option>
              <option value="DS">DS</option>
              <option value="REG">REG</option>
            </select>

            <div className="hidden sm:block" />

            <input
              type="text"
              placeholder="Nama AC"
              value={namaAc}
              onChange={(e) => setNamaAc(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 px-2.5 text-xs"
            />
            <input
              type="text"
              placeholder="No AC"
              value={noAc}
              onChange={(e) => setNoAc(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 px-2.5 font-mono text-xs"
            />
            <input
              type="text"
              placeholder="Nama AM"
              value={namaAm}
              onChange={(e) => setNamaAm(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 px-2.5 text-xs"
            />
            <input
              type="text"
              placeholder="No AM"
              value={noAm}
              onChange={(e) => setNoAm(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 px-2.5 font-mono text-xs"
            />

            <div className="flex gap-2 sm:col-span-2">
              <Button
                type="submit"
                size="sm"
                disabled={saving || !kodeToko.trim() || !namaToko.trim()}
                className="h-8"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Simpan Toko
              </Button>
              {kodeToko ? (
                <Button type="button" size="sm" variant="ghost" onClick={clearForm}>
                  Batal
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Tabel Master Toko */}
      <Card>
        <CardHeader className="py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-xs uppercase">
              Master Toko ({totalCount.toLocaleString("id-ID")})
            </CardTitle>
            <div className="relative w-60">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                placeholder="Cari kode / nama / AC / AM..."
                value={q}
                onChange={(e) => {
                  setPage(1);
                  setQ(e.target.value);
                }}
                className="h-7 w-full rounded-lg border-2 border-zinc-900 pl-7 pr-2 text-xs font-semibold"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="overflow-x-auto rounded-lg border-2 border-zinc-900">
            <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
              <thead className="bg-zinc-900 text-[10px] font-black uppercase text-white">
                <tr>
                  <th className="px-2.5 py-2">Kode</th>
                  <th className="px-2.5 py-2">Toko</th>
                  <th className="px-2.5 py-2">AC</th>
                  <th className="px-2.5 py-2">AM</th>
                  <th className="px-2.5 py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 bg-white">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      <Loader2 className="mx-auto mb-1 h-5 w-5 animate-spin text-blue-600" />
                      Memuat data toko...
                    </td>
                  </tr>
                ) : stores.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Tidak ada toko yang cocok dengan pencarian Anda.
                    </td>
                  </tr>
                ) : (
                  stores.map((s) => (
                    <tr key={s.kode_toko}>
                      <td className="px-3 py-2.5 font-mono font-bold text-slate-900">
                        {s.kode_toko}
                        {s.tipe_toko ? (
                          <Badge variant="neutral" className="ml-1.5">
                            {s.tipe_toko}
                          </Badge>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-900">
                          {s.nama_toko}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {s.no_toko ?? "-"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{s.nama_ac ?? "-"}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {s.no_ac ?? "-"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div>{s.nama_am ?? "-"}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {s.no_am ?? "-"}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex gap-1">
                          <button
                            type="button"
                            onClick={() => fillFormForEdit(s)}
                            title="Edit toko ini"
                            className="rounded-lg p-1.5 text-slate-500 hover:bg-blue-50 hover:text-blue-700 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteStore(s.kode_toko)}
                            title="Hapus toko ini"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
            <span>
              Halaman <strong>{page}</strong> dari{" "}
              <strong>{totalPages.toLocaleString("id-ID")}</strong>
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" />
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Berikutnya
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
