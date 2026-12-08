"use client";

import { useMemo, useState } from "react";
import { ListChecks, Loader2, Plus } from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoPopup } from "@/components/ui/info-popup";
import { HELP_CONTENT } from "@/lib/help-content";
import type { FriendlyError } from "@/lib/error-messages";
import type { DropdownOption } from "@/types/database";

const CATEGORY_LABELS: Array<{ key: string; label: string }> = [
  { key: "status", label: "Status Penanganan" },
  { key: "kondisi_motor", label: "Kondisi Motor" },
  { key: "grouping", label: "Grouping Kendala" },
  { key: "status_konfirmasi", label: "Status Konfirmasi Toko" },
  { key: "alasan_pembatalan", label: "Alasan Pembatalan (Toko)" },
  { key: "alasan_req_batal", label: "Alasan Req Batal (AC/AM)" },
  { key: "input_pusat_bantuan", label: "Input Pusat Bantuan" },
  { key: "kategori_pusat_bantuan", label: "Kategori Pusat Bantuan" },
  { key: "input_admin_tools", label: "Input Admin Tools" },
];

interface DropdownsTabProps {
  initialOptions: DropdownOption[];
}

export function DropdownsTab({ initialOptions }: DropdownsTabProps) {
  const [options, setOptions] = useState<DropdownOption[]>(initialOptions);
  const [selectedKategori, setSelectedKategori] = useState<string>("status");
  const [label, setLabel] = useState("");
  const [urutan, setUrutan] = useState("10");
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState<FriendlyError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      options
        .filter((o) => o.kategori === selectedKategori)
        .sort((a, b) => a.urutan - b.urutan),
    [options, selectedKategori]
  );

  async function handleAddOption(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      const res = await fetch("/api/admin/dropdowns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kategori: selectedKategori,
          label,
          urutan: Number(urutan) || 10,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      setOptions((prev) => [...prev, data.option as DropdownOption]);
      setLabel("");
      setSuccessMsg(`Pilihan "${data.option.label}" berhasil ditambahkan.`);
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menyimpan pilihan dropdown.",
        action: "Coba ulangi beberapa saat lagi.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(item: DropdownOption) {
    setError(null);
    setSuccessMsg(null);

    try {
      const res = await fetch("/api/admin/dropdowns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: item.id, is_active: !item.is_active }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      setOptions((prev) =>
        prev.map((o) => (o.id === item.id ? (data.option as DropdownOption) : o))
      );
      setSuccessMsg(
        `Opsi "${item.label}" ${
          item.is_active ? "disembunyikan" : "diaktifkan kembali"
        }.`
      );
    } catch {
      setError({
        title: "Gagal Mengubah Status Opsi",
        reason: "Koneksi ke server terputus.",
        action: "Coba lagi beberapa saat.",
      });
    }
  }

  return (
    <div className="space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-zinc-600">
          {filtered.length} Opsi Aktif/Nonaktif
        </span>
        <InfoPopup content={HELP_CONTENT.adminDropdowns} buttonLabel="Info" />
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

      {/* Pilih Kategori */}
      <div className="flex flex-wrap gap-2">
        {CATEGORY_LABELS.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setSelectedKategori(cat.key)}
            className={`rounded-xl border-2 border-zinc-900 px-3 py-2 text-xs font-extrabold transition-all cursor-pointer ${
              selectedKategori === cat.key
                ? "bg-[#FFD100] text-zinc-900 shadow-[2px_2px_0px_#18181B]"
                : "bg-white text-zinc-700 hover:bg-[#FFF8D6]"
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Form Tambah Opsi */}
      <Card>
        <CardContent className="p-3">
          <form onSubmit={handleAddOption} className="flex flex-wrap gap-2">
            <input
              type="text"
              required
              placeholder="Pilihan baru..."
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="h-8 min-w-[200px] flex-1 rounded-lg border-2 border-zinc-900 px-2.5 text-xs font-semibold"
            />
            <input
              type="number"
              min={0}
              max={999}
              placeholder="Urutan"
              value={urutan}
              onChange={(e) => setUrutan(e.target.value)}
              className="h-8 w-20 rounded-lg border-2 border-zinc-900 px-2 text-center text-xs font-bold"
            />
            <Button type="submit" size="sm" disabled={saving || !label.trim()} className="h-8">
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              Tambah
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Daftar Opsi */}
      <Card>
        <CardHeader className="py-2.5">
          <CardTitle className="flex items-center gap-1.5 text-xs uppercase">
            <ListChecks className="h-3.5 w-3.5 text-[#00529B]" />
            Daftar Pilihan ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="divide-y divide-zinc-200 rounded-lg border-2 border-zinc-900">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 text-center font-mono text-[11px] font-bold text-zinc-400">
                    #{item.urutan}
                  </span>
                  <span className="font-bold text-zinc-900">
                    {item.label}
                  </span>
                  <Badge
                    variant={item.is_active ? "success" : "neutral"}
                    className="px-1.5 py-0 text-[10px]"
                  >
                    {item.is_active ? "Aktif" : "Nonaktif"}
                  </Badge>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleToggleActive(item)}
                >
                  {item.is_active ? "Nonaktifkan" : "Aktifkan"}
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
