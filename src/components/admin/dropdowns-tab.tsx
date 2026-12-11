"use client";

import { useMemo, useState } from "react";
import { CheckSquare, GitBranch, ListChecks, Loader2, Plus, Square, Trash2, X } from "lucide-react";
import { WorkflowNodeBuilder } from "@/components/admin/workflow-node-builder";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoPopup } from "@/components/ui/info-popup";
import { HELP_CONTENT } from "@/lib/help-content";
import type { FriendlyError } from "@/lib/error-messages";
import type { DropdownOption, WorkflowNode } from "@/types/database";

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
  initialWorkflowNodes?: WorkflowNode[];
}

function splitInputLines(raw: string): string[] {
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

export function DropdownsTab({
  initialOptions,
  initialWorkflowNodes = [],
}: DropdownsTabProps) {
  const [subMode, setSubMode] = useState<"nodes" | "flat">("nodes");
  const [options, setOptions] = useState<DropdownOption[]>(initialOptions);
  const [selectedKategori, setSelectedKategori] = useState<string>("status");
  const [draftItems, setDraftItems] = useState<string[]>([]);
  const [inputText, setInputText] = useState("");
  const [urutan, setUrutan] = useState("");
  const [saving, setSaving] = useState(false);

  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [deletingIds, setDeletingIds] = useState<Set<number>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);

  const [error, setError] = useState<FriendlyError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      options
        .filter((o) => o.kategori === selectedKategori)
        .sort((a, b) => a.urutan - b.urutan || a.id - b.id),
    [options, selectedKategori]
  );

  const existingLabelSet = useMemo(
    () => new Set(filtered.map((o) => o.label.trim().toLowerCase())),
    [filtered]
  );

  function appendUniqueDrafts(lines: string[]) {
    if (lines.length === 0) return;
    setDraftItems((prev) => {
      const seen = new Set(prev.map((x) => x.toLowerCase()));
      const next = [...prev];
      for (const line of lines) {
        const clean = line.trim().slice(0, 80);
        if (!clean) continue;
        const lower = clean.toLowerCase();
        if (!seen.has(lower)) {
          seen.add(lower);
          next.push(clean);
        }
      }
      return next;
    });
  }

  function handleInputChange(value: string) {
    if (value.includes("\n")) {
      const parts = splitInputLines(value);
      const endsWithNewline = /\r?\n$/.test(value);
      if (endsWithNewline) {
        appendUniqueDrafts(parts);
        setInputText("");
      } else {
        const last = parts.pop() ?? "";
        appendUniqueDrafts(parts);
        setInputText(last);
      }
      return;
    }
    setInputText(value);
  }

  function handleInputKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      const clean = inputText.trim();
      if (clean) {
        appendUniqueDrafts(splitInputLines(clean));
        setInputText("");
      } else if (draftItems.length > 0 && !saving) {
        void submitBulkAdd();
      }
    } else if (e.key === "Backspace" && !inputText && draftItems.length > 0) {
      setDraftItems((prev) => prev.slice(0, -1));
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLTextAreaElement>) {
    const pasted = e.clipboardData.getData("text");
    if (/\r?\n/.test(pasted)) {
      e.preventDefault();
      const combined = `${inputText}\n${pasted}`;
      appendUniqueDrafts(splitInputLines(combined));
      setInputText("");
    }
  }

  const pendingLabels = useMemo(() => {
    const seen = new Set<string>();
    const combined = [...draftItems, ...splitInputLines(inputText)];
    const unique: string[] = [];
    for (const item of combined) {
      const clean = item.trim().slice(0, 80);
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        unique.push(clean);
      }
    }
    return unique;
  }, [draftItems, inputText]);

  async function submitBulkAdd(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (pendingLabels.length === 0) return;

    setError(null);
    setSuccessMsg(null);
    setSaving(true);

    try {
      const baseNum = urutan.trim() ? Number(urutan.trim()) : undefined;
      const res = await fetch("/api/admin/dropdowns", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kategori: selectedKategori,
          labels: pendingLabels,
          baseUrutan:
            baseNum !== undefined && Number.isInteger(baseNum) && baseNum >= 0
              ? baseNum
              : undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      const added = (data.options ?? (data.option ? [data.option] : [])) as DropdownOption[];
      setOptions((prev) => [...prev, ...added]);
      setDraftItems([]);
      setInputText("");
      setUrutan("");
      const skippedMsg =
        data.skippedCount > 0 ? ` (${data.skippedCount} duplikat dilewati)` : "";
      setSuccessMsg(
        `${added.length} pilihan berhasil ditambahkan sekaligus${skippedMsg}.`
      );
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

  async function handleDeleteIds(ids: number[]) {
    if (ids.length === 0) return;
    setError(null);
    setSuccessMsg(null);
    if (ids.length > 1) setBulkDeleting(true);
    setDeletingIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });

    try {
      const res = await fetch("/api/admin/dropdowns", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error);
        return;
      }

      const idSet = new Set(ids);
      setOptions((prev) => prev.filter((o) => !idSet.has(o.id)));
      setSelectedIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
      setSuccessMsg(`${ids.length} pilihan berhasil dihapus.`);
    } catch {
      setError({
        title: "Gagal Menghapus Pilihan",
        reason: "Koneksi ke server terputus.",
        action: "Coba lagi beberapa saat.",
      });
    } finally {
      setBulkDeleting(false);
      setDeletingIds((prev) => {
        const next = new Set(prev);
        for (const id of ids) next.delete(id);
        return next;
      });
    }
  }

  function toggleSelectRow(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allSelected =
    filtered.length > 0 && filtered.every((o) => selectedIds.has(o.id));

  function toggleSelectAll() {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filtered.map((o) => o.id)));
    }
  }

  return (
    <div className="space-y-4">
      {/* Sub-Navigasi di dalam Menu Opsi Dropdown: Flow Node Aksi PIC vs Daftar Opsi Standar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-zinc-900 bg-white p-2 shadow-[2px_2px_0px_#18181B]">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubMode("nodes")}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-black transition cursor-pointer ${
              subMode === "nodes"
                ? "border-zinc-900 bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]"
                : "border-transparent text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" />
            <span>Flow Node Aksi PIC (Pengajuan AC/AM)</span>
          </button>
          <button
            type="button"
            onClick={() => setSubMode("flat")}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border-2 px-3 text-xs font-black transition cursor-pointer ${
              subMode === "flat"
                ? "border-zinc-900 bg-[#FFD100] text-zinc-900 shadow-[2px_2px_0px_#18181B]"
                : "border-transparent text-zinc-700 hover:bg-zinc-100"
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" />
            <span>Daftar Opsi Dropdown Standar ({options.length})</span>
          </button>
        </div>

        <InfoPopup content={HELP_CONTENT.adminDropdowns} buttonLabel="Info" />
      </div>

      {subMode === "nodes" ? (
        <WorkflowNodeBuilder
          key={initialWorkflowNodes.length > 0 ? "wf-ready" : "wf-init"}
          initialNodes={initialWorkflowNodes}
          dropdownOptions={options}
        />
      ) : (
        <div className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-zinc-600">
              {filtered.length} Opsi Aktif/Nonaktif di kategori{" "}
              <strong>{selectedKategori}</strong>
            </span>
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
            onClick={() => {
              setSelectedKategori(cat.key);
              setSelectedIds(new Set());
            }}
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

      {/* Form Tambah Opsi Cepat / Massal (Ketik + Enter) */}
      <Card>
        <CardContent className="space-y-2.5 p-3">
          <form onSubmit={submitBulkAdd} className="space-y-2.5">
            <div className="rounded-xl border-2 border-zinc-900 bg-white p-2 focus-within:ring-2 focus-within:ring-[#00529B]/25">
              {draftItems.length > 0 ? (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {draftItems.map((item, idx) => {
                    const isDup = existingLabelSet.has(item.toLowerCase());
                    return (
                      <span
                        key={`${item}-${idx}`}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-bold ${
                          isDup
                            ? "border-amber-400 bg-amber-50 text-amber-800"
                            : "border-zinc-900 bg-[#DBEAFE] text-[#00529B]"
                        }`}
                        title={
                          isDup
                            ? "Sudah ada di daftar (akan otomatis dilewati)"
                            : "Siap disimpan"
                        }
                      >
                        <span>{item}</span>
                        {isDup ? (
                          <span className="text-[10px] font-semibold">
                            (Ada)
                          </span>
                        ) : null}
                        <button
                          type="button"
                          onClick={() =>
                            setDraftItems((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="ml-0.5 rounded p-0.5 hover:bg-black/10 cursor-pointer"
                          aria-label={`Hapus ${item}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>
              ) : null}

              <textarea
                rows={2}
                placeholder="Ketik pilihan lalu tekan Enter untuk memecah otomatis, atau paste banyak baris langsung dari Excel/WA..."
                value={inputText}
                onChange={(e) => handleInputChange(e.target.value)}
                onKeyDown={handleInputKeyDown}
                onPaste={handlePaste}
                className="w-full resize-none bg-transparent px-1 py-0.5 text-xs font-semibold text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-zinc-500">
                Tekan <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1 py-0.5 font-mono text-[10px] font-bold">Enter</kbd> di akhir teks untuk memecah jadi pilihan terpisah. Tekan <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1 py-0.5 font-mono text-[10px] font-bold">Enter</kbd> lagi saat kosong untuk langsung simpan.
              </p>

              <div className="flex items-center gap-2">
                {draftItems.length > 0 ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setDraftItems([]);
                      setInputText("");
                    }}
                    className="h-8"
                  >
                    Bersihkan
                  </Button>
                ) : null}
                <input
                  type="number"
                  min={0}
                  max={999}
                  placeholder="Urutan awal"
                  value={urutan}
                  onChange={(e) => setUrutan(e.target.value)}
                  className="h-8 w-24 rounded-lg border-2 border-zinc-900 px-2 text-center text-xs font-bold"
                  title="Kosongkan untuk melanjutkan urutan terakhir otomatis"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={saving || pendingLabels.length === 0}
                  className="h-8"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  {pendingLabels.length > 1
                    ? `Simpan Semua (${pendingLabels.length})`
                    : "Tambah"}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Daftar Opsi */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 py-2.5">
          <div className="flex items-center gap-2.5">
            {filtered.length > 0 ? (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-bold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                title={allSelected ? "Batal pilih semua" : "Pilih semua"}
              >
                {allSelected ? (
                  <CheckSquare className="h-4 w-4 text-[#00529B]" />
                ) : (
                  <Square className="h-4 w-4 text-zinc-400" />
                )}
              </button>
            ) : null}
            <CardTitle className="flex items-center gap-1.5 text-xs uppercase">
              <ListChecks className="h-3.5 w-3.5 text-[#00529B]" />
              Daftar Pilihan ({filtered.length})
            </CardTitle>
          </div>

          {selectedIds.size > 0 ? (
            <Button
              type="button"
              size="sm"
              variant="danger"
              disabled={bulkDeleting}
              onClick={() => void handleDeleteIds(Array.from(selectedIds))}
              className="h-7 px-2.5 text-xs"
            >
              {bulkDeleting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Hapus Terpilih ({selectedIds.size})
            </Button>
          ) : null}
        </CardHeader>
        <CardContent className="pt-0">
          {filtered.length === 0 ? (
            <div className="rounded-lg border-2 border-dashed border-zinc-300 py-8 text-center text-xs font-semibold text-zinc-500">
              Belum ada pilihan dropdown di kategori ini.
            </div>
          ) : (
            <div className="divide-y divide-zinc-200 rounded-lg border-2 border-zinc-900">
              {filtered.map((item) => {
                const isSelected = selectedIds.has(item.id);
                const isDeleting = deletingIds.has(item.id);
                return (
                  <div
                    key={item.id}
                    className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs transition-colors ${
                      isSelected ? "bg-[#DBEAFE]/45" : ""
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => toggleSelectRow(item.id)}
                        className="rounded p-0.5 text-zinc-500 hover:bg-zinc-100 cursor-pointer"
                        aria-label={`Pilih ${item.label}`}
                      >
                        {isSelected ? (
                          <CheckSquare className="h-4 w-4 text-[#00529B]" />
                        ) : (
                          <Square className="h-4 w-4 text-zinc-400" />
                        )}
                      </button>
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

                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void handleToggleActive(item)}
                      >
                        {item.is_active ? "Nonaktifkan" : "Aktifkan"}
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={isDeleting}
                        onClick={() => void handleDeleteIds([item.id])}
                        title={`Hapus permanen "${item.label}"`}
                      >
                        {isDeleting ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
        </div>
      )}
    </div>
  );
}
