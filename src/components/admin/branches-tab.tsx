"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Download,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoPopup } from "@/components/ui/info-popup";
import { InfoTip } from "@/components/ui/info-tip";
import { HELP_CONTENT } from "@/lib/help-content";
import type { FriendlyError } from "@/lib/error-messages";
import type { MasterCabangPic } from "@/types/database";

export interface BranchStoreStat {
  cabang: string;
  total_toko: number;
  ds_toko: number;
  reg_toko: number;
  total_tiket: number;
  pending_tiket: number;
}

interface BranchesTabProps {
  initialBranches: MasterCabangPic[];
  initialStoreStats: BranchStoreStat[];
  picNames: string[];
}

const REGION_BADGE_STYLES: Record<string, string> = {
  "REGION 1": "bg-[#FFE4E6] text-zinc-900 border-zinc-900",
  "REGION 2": "bg-[#FFD100] text-zinc-900 border-zinc-900",
  "REGION 3": "bg-[#DBEAFE] text-[#00529B] border-zinc-900",
  "REGION 4": "bg-[#D1FAE5] text-emerald-950 border-zinc-900",
  "REGION 5": "bg-purple-100 text-purple-950 border-zinc-900",
};

export function BranchesTab({
  initialBranches,
  initialStoreStats,
  picNames,
}: BranchesTabProps) {
  const [branches, setBranches] = useState<MasterCabangPic[]>(initialBranches);
  const [storeStats, setStoreStats] =
    useState<BranchStoreStat[]>(initialStoreStats);
  const [search, setSearch] = useState("");
  const [selectedPicFilter, setSelectedPicFilter] = useState<string>("ALL");
  const [overwriteOnSync, setOverwriteOnSync] = useState(true);

  const [cabang, setCabang] = useState("");
  const [region, setRegion] = useState("REGION 1");
  const [koordinator, setKoordinator] = useState("");
  const [picUtama, setPicUtama] = useState("");
  const [picDefault, setPicDefault] = useState("");

  const [saving, setSaving] = useState(false);
  const [seedingPreset, setSeedingPreset] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const [error, setError] = useState<FriendlyError | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/branches")
      .then((res) => res.json())
      .then((data) => {
        if (cancelled || !data.ok) return;
        setBranches(data.branches ?? []);
        setStoreStats(data.storeStats ?? []);
      })
      .catch(() => {
        // Tetap pakai initial data dari server
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const statsMap = useMemo(() => {
    const map = new Map<string, BranchStoreStat>();
    for (const s of storeStats) {
      map.set(s.cabang.trim().toUpperCase(), s);
    }
    return map;
  }, [storeStats]);

  // Daftar opsi PIC gabungan (akun aktif + nama customize PIC yang sudah ada di tabel)
  const allAssignablePics = useMemo(() => {
    const set = new Set<string>(picNames.map((n) => n.trim().toUpperCase()));
    for (const b of branches) {
      if (b.pic_default?.trim()) set.add(b.pic_default.trim().toUpperCase());
      if (b.pic_utama?.trim()) set.add(b.pic_utama.trim().toUpperCase());
    }
    return Array.from(set).sort();
  }, [picNames, branches]);

  // Ringkasan Beban Toko per PIC / Magang (untuk kontrol pembagian toko)
  const picWorkloadSummary = useMemo(() => {
    const summaryMap = new Map<
      string,
      {
        pic: string;
        branchCount: number;
        totalToko: number;
        dsToko: number;
        regToko: number;
        totalTiket: number;
      }
    >();

    for (const b of branches) {
      const picKey = b.pic_default?.trim().toUpperCase() || "BELUM DIATUR";
      const stat = statsMap.get(b.cabang.trim().toUpperCase());
      const cur = summaryMap.get(picKey) ?? {
        pic: picKey,
        branchCount: 0,
        totalToko: 0,
        dsToko: 0,
        regToko: 0,
        totalTiket: 0,
      };
      cur.branchCount += 1;
      cur.totalToko += stat?.total_toko ?? 0;
      cur.dsToko += stat?.ds_toko ?? 0;
      cur.regToko += stat?.reg_toko ?? 0;
      cur.totalTiket += stat?.total_tiket ?? 0;
      summaryMap.set(picKey, cur);
    }

    return Array.from(summaryMap.values()).sort(
      (a, b) => b.totalToko - a.totalToko || b.branchCount - a.branchCount
    );
  }, [branches, statsMap]);

  const nationalTotals = useMemo(() => {
    return branches.reduce(
      (acc, b) => {
        const stat = statsMap.get(b.cabang.trim().toUpperCase());
        acc.branches += 1;
        acc.totalToko += stat?.total_toko ?? 0;
        acc.dsToko += stat?.ds_toko ?? 0;
        acc.regToko += stat?.reg_toko ?? 0;
        acc.totalTiket += stat?.total_tiket ?? 0;
        return acc;
      },
      { branches: 0, totalToko: 0, dsToko: 0, regToko: 0, totalTiket: 0 }
    );
  }, [branches, statsMap]);

  const filteredBranches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      if (selectedPicFilter !== "ALL") {
        const picVal = b.pic_default?.trim().toUpperCase() || "BELUM DIATUR";
        if (picVal !== selectedPicFilter) return false;
      }
      if (!q) return true;
      return (
        b.cabang.toLowerCase().includes(q) ||
        (b.region ?? "").toLowerCase().includes(q) ||
        (b.koordinator ?? "").toLowerCase().includes(q) ||
        (b.pic_utama ?? "").toLowerCase().includes(q) ||
        (b.pic_default ?? "").toLowerCase().includes(q)
      );
    });
  }, [branches, search, selectedPicFilter]);

  async function refreshBranches() {
    const res = await fetch("/api/admin/branches");
    const data = await res.json();
    if (res.ok && data.ok) {
      setBranches(data.branches ?? []);
      setStoreStats(data.storeStats ?? []);
    }
  }

  async function handleSeedPreset() {
    setError(null);
    setWarning(null);
    setSuccessMsg(null);
    setSeedingPreset(true);

    try {
      const res = await fetch("/api/admin/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "seed_preset_2026" }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }
      if (data.warning) setWarning(data.warning);
      await refreshBranches();
      setSuccessMsg(
        `Berhasil memuat ${data.count} Cabang Nasional (REGION 1–5) sesuai tabel NEW PIC 2026! Klik "Terapkan ke Tiket Hari Ini" agar tiket yang sudah di-upload langsung terbagi ke masing-masing PIC.`
      );
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal memuat template 28 Cabang Nasional.",
        action: "Periksa internet Anda lalu coba lagi.",
      });
    } finally {
      setSeedingPreset(false);
    }
  }

  async function handleSyncToTickets() {
    setError(null);
    setSuccessMsg(null);
    setSyncing(true);

    try {
      const res = await fetch("/api/admin/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_to_tickets",
          overwriteExistingPic: overwriteOnSync,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      await refreshBranches();
      setSuccessMsg(
        `Pembagian Customize PIC dari ${data.updatedBranches} cabang berhasil diterapkan ke tiket tanggal ${data.tanggal}!`
      );
    } catch {
      setError({
        title: "Gagal Sinkronisasi Tiket",
        reason: "Koneksi terputus saat memperbarui PIC di tiket.",
        action: "Ulangi klik tombol sinkronisasi.",
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleSaveSingle(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setWarning(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      const res = await fetch("/api/admin/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cabang,
          region: region || null,
          koordinator: koordinator || null,
          pic_utama: picUtama || null,
          pic_default: picDefault || null,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      if (data.warning) setWarning(data.warning);
      await refreshBranches();
      setCabang("");
      setKoordinator("");
      setPicUtama("");
      setPicDefault("");
      setSuccessMsg(`Cabang ${data.branch.cabang} berhasil disimpan.`);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menyimpan data cabang ke server.",
        action: "Periksa internet Anda lalu coba lagi.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleInlinePicChange(
    row: MasterCabangPic,
    nextPic: string
  ) {
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/admin/branches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cabang: row.cabang,
          region: row.region,
          koordinator: row.koordinator,
          pic_utama: row.pic_utama ?? null,
          pic_default: nextPic || null,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      setBranches((prev) =>
        prev.map((b) => (b.id === row.id ? (data.branch as MasterCabangPic) : b))
      );
      setSuccessMsg(
        `Customize PIC cabang ${row.cabang} diubah ke ${nextPic || "Belum Diatur"}. Klik "Terapkan ke Tiket Hari Ini" jika ingin langsung memperbarui data hari ini.`
      );
    } catch {
      setError({
        title: "Gagal Mengubah PIC Cabang",
        reason: "Koneksi ke server terganggu.",
        action: "Coba pilih ulang PIC beberapa saat lagi.",
      });
    }
  }

  async function handleDelete(id: number, cabangName: string) {
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch(`/api/admin/branches?id=${id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }
      setBranches((prev) => prev.filter((b) => b.id !== id));
      setSuccessMsg(`Cabang ${cabangName} dihapus dari daftar pembagian.`);
    } catch {
      setError({
        title: "Gagal Menghapus Cabang",
        reason: "Koneksi terputus.",
        action: "Muat ulang halaman lalu coba lagi.",
      });
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="yellow"
            size="sm"
            disabled={seedingPreset}
            onClick={() => void handleSeedPreset()}
          >
            {seedingPreset ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Muat 28 Cabang Nasional
          </Button>

          <Button
            size="sm"
            disabled={syncing || branches.length === 0}
            onClick={() => void handleSyncToTickets()}
          >
            {syncing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Terapkan ke Tiket Hari Ini
          </Button>

          <label className="flex items-center gap-1.5 text-[11px] font-bold text-zinc-700 cursor-pointer">
            <input
              type="checkbox"
              checked={overwriteOnSync}
              onChange={(e) => setOverwriteOnSync(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-zinc-900"
            />
            <span>Timpa PIC terisi</span>
          </label>
        </div>

        <InfoPopup content={HELP_CONTENT.adminBranches} buttonLabel="Info" />
      </div>

      {error ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : null}

      {warning ? (
        <AlertBanner
          variant="warning"
          title="Perlu Jalankan SQL Tambahan (006_branch_distribution.sql)"
          description={warning}
          actionHint="Jalankan file supabase/006_branch_distribution.sql di Supabase SQL Editor."
        />
      ) : null}

      {successMsg ? <AlertBanner variant="success" title={successMsg} /> : null}

      {/* Kartu Kontrol Beban Toko per PIC / Magang */}
      {branches.length > 0 ? (
        <section className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-extrabold uppercase text-zinc-800">
              <Users className="h-3.5 w-3.5 text-[#00529B]" />
              <InfoTip
                label="Beban Toko PIC/Magang"
                explanation="Klik kartu untuk filter cabang PIC tersebut."
              />
            </div>
            {selectedPicFilter !== "ALL" ? (
              <button
                type="button"
                onClick={() => setSelectedPicFilter("ALL")}
                className="text-[11px] font-extrabold text-[#E31E24] hover:underline cursor-pointer"
              >
                Reset &times;
              </button>
            ) : null}
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1.5">
            <button
              type="button"
              onClick={() => setSelectedPicFilter("ALL")}
              className={`min-w-[170px] shrink-0 rounded-2xl border-2 border-zinc-900 p-3.5 text-left shadow-[3px_3px_0px_#18181B] transition-all cursor-pointer ${
                selectedPicFilter === "ALL"
                  ? "bg-[#FFD100]"
                  : "bg-white hover:bg-[#FFF8D6]"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-black uppercase text-zinc-900">
                  Nasional
                </span>
                <span className="text-xs font-bold text-zinc-700">
                  {nationalTotals.branches} Cabang
                </span>
              </div>
              <p className="mt-1.5 text-lg font-black text-zinc-900">
                {nationalTotals.totalToko.toLocaleString("id-ID")} Toko
              </p>
              <p className="text-[11px] font-bold text-zinc-600">
                {nationalTotals.dsToko} DS &bull; {nationalTotals.regToko} REG
              </p>
            </button>

            {picWorkloadSummary.map((item) => {
              const active = selectedPicFilter === item.pic;
              return (
                <button
                  key={item.pic}
                  type="button"
                  onClick={() =>
                    setSelectedPicFilter(active ? "ALL" : item.pic)
                  }
                  className={`min-w-[175px] shrink-0 rounded-2xl border-2 border-zinc-900 p-3.5 text-left shadow-[3px_3px_0px_#18181B] transition-all cursor-pointer ${
                    active ? "bg-[#FFD100]" : "bg-white hover:bg-[#FFF8D6]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-black uppercase text-zinc-900">
                      {item.pic}
                    </span>
                    <span className="text-xs font-bold text-zinc-600">
                      {item.branchCount} DC
                    </span>
                  </div>
                  <p className="mt-1.5 text-lg font-black text-zinc-900">
                    {item.totalToko.toLocaleString("id-ID")} Toko
                  </p>
                  <p className="text-[11px] font-bold text-zinc-600">
                    {item.dsToko} DS &bull; {item.regToko} REG
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Form Tambah / Update Manual 1 Cabang */}
      <Card>
        <CardContent className="p-3">
          <form onSubmit={handleSaveSingle} className="grid gap-2 sm:grid-cols-6">
            <select
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold"
            >
              <option value="REGION 1">REGION 1</option>
              <option value="REGION 2">REGION 2</option>
              <option value="REGION 3">REGION 3</option>
              <option value="REGION 4">REGION 4</option>
              <option value="REGION 5">REGION 5</option>
            </select>

            <input
              type="text"
              required
              placeholder="Cabang (DC ...)"
              value={cabang}
              onChange={(e) => setCabang(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 px-2.5 text-xs font-bold uppercase"
            />

            <input
              type="text"
              placeholder="Koordinator"
              value={koordinator}
              onChange={(e) => setKoordinator(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 px-2.5 text-xs font-bold uppercase"
            />

            <input
              type="text"
              placeholder="PIC Utama"
              value={picUtama}
              onChange={(e) => setPicUtama(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 px-2.5 text-xs font-bold uppercase"
            />

            <select
              value={picDefault}
              onChange={(e) => setPicDefault(e.target.value)}
              className="h-8 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold"
            >
              <option value="">Customize PIC...</option>
              {allAssignablePics.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>

            <Button
              type="submit"
              size="sm"
              disabled={saving || cabang.trim().length < 2}
              className="h-8 w-full"
            >
              <Plus className="h-3.5 w-3.5" />
              Simpan
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Tabel Pembagian Cabang */}
      <Card>
        <CardHeader className="py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-1.5 text-xs uppercase">
              <Sparkles className="h-3.5 w-3.5 text-[#00529B]" />
              Pembagian Cabang ({filteredBranches.length})
            </CardTitle>
            <div className="relative w-52">
              <Search className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                placeholder="Cari cabang / PIC..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-7 w-full rounded-lg border-2 border-zinc-900 pl-7 pr-2 text-xs font-semibold"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="overflow-x-auto rounded-xl border-2 border-zinc-900">
            <table className="min-w-full divide-y divide-zinc-200 text-left text-xs sm:text-sm">
              <thead className="bg-zinc-900 text-xs font-black uppercase text-white">
                <tr>
                  <th className="px-3.5 py-3">Region</th>
                  <th className="px-3.5 py-3">Cabang</th>
                  <th className="px-3.5 py-3 text-right">Total Toko</th>
                  <th className="px-3.5 py-3 text-right">DS</th>
                  <th className="px-3.5 py-3 text-right">SAPA (REG)</th>
                  <th className="px-3.5 py-3 text-right">Tiket</th>
                  <th className="px-3.5 py-3">Koordinator</th>
                  <th className="px-3.5 py-3">PIC Utama</th>
                  <th className="px-3.5 py-3">Customize PIC</th>
                  <th className="px-3.5 py-3 text-right">Hapus</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 bg-white">
                {filteredBranches.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="px-4 py-6 text-center text-xs font-bold text-zinc-500"
                    >
                      Belum ada data cabang. Klik &ldquo;Muat 28 Cabang Nasional&rdquo; di atas.
                    </td>
                  </tr>
                ) : (
                  filteredBranches.map((row) => {
                    const regionKey = (row.region ?? "").trim().toUpperCase();
                    const regionBadgeClass =
                      REGION_BADGE_STYLES[regionKey] ??
                      "bg-slate-100 text-slate-700 border-slate-200";
                    const stat = statsMap.get(row.cabang.trim().toUpperCase());

                    return (
                      <tr key={row.id} className="hover:bg-[#FFF8D6]">
                        <td className="whitespace-nowrap px-2.5 py-1.5">
                          <span
                            className={`inline-flex rounded border px-1.5 py-0.5 text-[10px] font-extrabold ${regionBadgeClass}`}
                          >
                            {row.region ?? "-"}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-extrabold text-zinc-900">
                          {row.cabang}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-black text-zinc-900">
                          {(stat?.total_toko ?? 0).toLocaleString("id-ID")}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-bold text-[#00529B]">
                          {stat?.ds_toko ?? 0}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-right font-semibold text-zinc-700">
                          {stat?.reg_toko ?? 0}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-right text-[11px] font-semibold text-zinc-500">
                          {(stat?.total_tiket ?? 0).toLocaleString("id-ID")}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 font-bold text-zinc-700">
                          {row.koordinator ?? "-"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5 text-[11px] font-semibold text-zinc-600">
                          {row.pic_utama || row.pic_default || "-"}
                        </td>
                        <td className="whitespace-nowrap px-2.5 py-1.5">
                          <select
                            value={row.pic_default ?? ""}
                            onChange={(e) =>
                              void handleInlinePicChange(row, e.target.value)
                            }
                            className="h-7 min-w-[125px] rounded-md border-2 border-zinc-900 bg-white px-1.5 text-[11px] font-extrabold text-zinc-900 focus:bg-[#FFD100]"
                          >
                            <option value="">-- Pilih --</option>
                            {allAssignablePics.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-2.5 py-1.5 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              void handleDelete(row.id, row.cabang)
                            }
                            title={`Hapus ${row.cabang}`}
                            className="rounded p-1 text-zinc-500 hover:bg-[#FFE4E6] hover:text-[#E31E24] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
