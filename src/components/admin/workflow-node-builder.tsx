"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  GitBranch,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Zap,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  getWorkflowToneMeta,
  WORKFLOW_TONE_OPTIONS,
} from "@/lib/workflow-status";
import type {
  DropdownOption,
  WorkflowBadgeTone,
  WorkflowNode,
  WorkflowTriggerKey,
} from "@/types/database";

const TRIGGER_DEFINITIONS: Array<{
  key: WorkflowTriggerKey;
  title: string;
  subtitle: string;
  accentClass: string;
  wireColor: string;
}> = [
  {
    key: "REQ_BATAL",
    title: "REQ BATAL",
    subtitle: "AC/AM mengajukan pembatalan pesanan",
    accentClass: "border-red-900 bg-[#E31E24] text-white",
    wireColor: "#E31E24",
  },
  {
    key: "TIDAK_BISA_POD",
    title: "TIDAK BISA POD",
    subtitle: "Barang sudah diterima tapi terkendala POD",
    accentClass: "border-amber-900 bg-amber-600 text-white",
    wireColor: "#D97706",
  },
  {
    key: "DC_BELUM",
    title: "DC BELUM KIRIM",
    subtitle: "Barang dari DC / gudang belum dikirim",
    accentClass: "border-zinc-900 bg-zinc-800 text-white",
    wireColor: "#3F3F46",
  },
  {
    key: "LAINNYA",
    title: "INPUT AC/AM LAINNYA",
    subtitle: "Pengajuan AC/AM lainnya di luar 3 kategori utama",
    accentClass: "border-zinc-900 bg-zinc-600 text-white",
    wireColor: "#52525B",
  },
];

interface WorkflowWire {
  id: string;
  d: string;
  color: string;
  dashed?: boolean;
}

interface WorkflowNodeBuilderProps {
  initialNodes: WorkflowNode[];
  dropdownOptions: DropdownOption[];
  onSaved?: (nodes: WorkflowNode[]) => void;
}

export function WorkflowNodeBuilder({
  initialNodes,
  dropdownOptions,
  onSaved,
}: WorkflowNodeBuilderProps) {
  const [nodes, setNodes] = useState<WorkflowNode[]>(initialNodes);
  const [selectedTrigger, setSelectedTrigger] =
    useState<WorkflowTriggerKey>("REQ_BATAL");
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [wires, setWires] = useState<WorkflowWire[]>([]);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const triggerNodeRef = useRef<HTMLDivElement | null>(null);
  const actionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const targetRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const statusChoices = useMemo(() => {
    const dbStatuses = dropdownOptions
      .filter((d) => d.kategori === "status" && d.is_active)
      .map((d) => d.label);
    return Array.from(
      new Set([
        ...dbStatuses,
        "Sudah Batal",
        "Pembatalan Selesai",
        "Pembatalan Ditolak",
        "Sudah Dikirim",
        "Titik Sudah Disesuaikan",
        "POD Ditolak",
        "Status Pesanan Sudah Selesai",
        "Selesai",
        "Proses",
        "Eskalasi Pusat Bantuan",
      ])
    );
  }, [dropdownOptions]);

  const groupingChoices = useMemo(() => {
    return Array.from(
      new Set(
        dropdownOptions
          .filter((d) => d.kategori === "grouping" && d.is_active)
          .map((d) => d.label)
      )
    );
  }, [dropdownOptions]);

  const activeTriggerDef =
    TRIGGER_DEFINITIONS.find((t) => t.key === selectedTrigger) ??
    TRIGGER_DEFINITIONS[0];

  const triggerNodes = useMemo(
    () =>
      nodes
        .filter((n) => n.triggerKey === selectedTrigger)
        .sort((a, b) => a.urutan - b.urutan || a.id.localeCompare(b.id)),
    [nodes, selectedTrigger]
  );

  const recomputeWires = useCallback(() => {
    const canvas = canvasRef.current;
    const trigEl = triggerNodeRef.current;
    if (!canvas || !trigEl) {
      setWires([]);
      return;
    }

    const canvasRect = canvas.getBoundingClientRect();
    const trigRect = trigEl.getBoundingClientRect();
    const startX = trigRect.right - canvasRect.left;
    const startY = trigRect.top - canvasRect.top + trigRect.height / 2;

    const nextWires: WorkflowWire[] = [];
    for (const node of triggerNodes) {
      const actEl = actionRefs.current[node.id];
      const tgtEl = targetRefs.current[node.id];
      if (!actEl) continue;

      const actRect = actEl.getBoundingClientRect();
      const actLeft = actRect.left - canvasRect.left;
      const actMidY = actRect.top - canvasRect.top + actRect.height / 2;
      const dx1 = Math.max(24, (actLeft - startX) * 0.55);

      nextWires.push({
        id: `t-${node.id}`,
        d: `M ${startX} ${startY} C ${startX + dx1} ${startY}, ${actLeft - dx1} ${actMidY}, ${actLeft} ${actMidY}`,
        color: node.isActive ? activeTriggerDef.wireColor : "#D4D4D8",
        dashed: !node.isActive,
      });

      if (tgtEl) {
        const tgtRect = tgtEl.getBoundingClientRect();
        const actRight = actRect.right - canvasRect.left;
        const tgtLeft = tgtRect.left - canvasRect.left;
        const tgtMidY = tgtRect.top - canvasRect.top + tgtRect.height / 2;
        const dx2 = Math.max(20, (tgtLeft - actRight) * 0.55);

        nextWires.push({
          id: `o-${node.id}`,
          d: `M ${actRight} ${actMidY} C ${actRight + dx2} ${actMidY}, ${tgtLeft - dx2} ${tgtMidY}, ${tgtLeft} ${tgtMidY}`,
          color: node.isActive ? "#107C41" : "#D4D4D8",
          dashed: !node.isActive,
        });
      }
    }
    setWires(nextWires);
  }, [triggerNodes, activeTriggerDef.wireColor]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(recomputeWires);
    window.addEventListener("resize", recomputeWires);
    const canvas = canvasRef.current;
    let observer: ResizeObserver | null = null;
    if (canvas && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => recomputeWires());
      observer.observe(canvas);
    }
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", recomputeWires);
      observer?.disconnect();
    };
  }, [recomputeWires]);

  function addNodeForTrigger(triggerKey: WorkflowTriggerKey) {
    const existingForTrigger = nodes.filter((n) => n.triggerKey === triggerKey);
    const maxOrder = existingForTrigger.reduce(
      (max, n) => Math.max(max, n.urutan),
      0
    );
    const slug = `${triggerKey.toLowerCase()}_${Date.now().toString(36)}`;
    const defaultStatus =
      triggerKey === "REQ_BATAL"
        ? "Sudah Batal"
        : triggerKey === "TIDAK_BISA_POD"
          ? "Sudah Dikirim"
          : "Selesai";
    const newNode: WorkflowNode = {
      id: slug,
      triggerKey,
      actionLabel: "Opsi Aksi Baru",
      nextStatus: defaultStatus,
      nextGrouping: null,
      badgeTone: triggerKey === "REQ_BATAL" ? "purple" : "emerald",
      marksProcessed: true,
      urutan: maxOrder + 10,
      posX: 340,
      posY: 40 + existingForTrigger.length * 80,
      isActive: true,
    };
    setNodes((prev) => [...prev, newNode]);
    setDirty(true);
    setSuccessMsg(null);
  }

  function updateNode(id: string, patch: Partial<WorkflowNode>) {
    setNodes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, ...patch } : n))
    );
    setDirty(true);
    setSuccessMsg(null);
  }

  function moveNodeOrder(id: string, dir: -1 | 1) {
    const list = [...triggerNodes];
    const idx = list.findIndex((n) => n.id === id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= list.length) return;
    [list[idx], list[targetIdx]] = [list[targetIdx], list[idx]];
    const orderById = new Map(list.map((n, i) => [n.id, (i + 1) * 10]));
    setNodes((prev) =>
      prev.map((n) =>
        orderById.has(n.id) ? { ...n, urutan: orderById.get(n.id)! } : n
      )
    );
    setDirty(true);
    setSuccessMsg(null);
  }

  function removeNode(id: string) {
    setNodes((prev) => prev.filter((n) => n.id !== id));
    setDirty(true);
    setSuccessMsg(null);
  }

  async function handleSave(resetDefault = false) {
    setSaving(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch("/api/admin/workflow-nodes", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodes,
          resetDefault,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(
          data?.error?.reason ||
            data?.error?.title ||
            "Gagal menyimpan konfigurasi Flow Node."
        );
      }
      const savedList = (data.nodes ?? []) as WorkflowNode[];
      setNodes(savedList);
      setDirty(false);
      setSuccessMsg(
        resetDefault
          ? "Flow Node berhasil dikembalikan ke bawaan awal dan langsung aktif di menu Pengajuan AC/AM."
          : "Konfigurasi Flow Node tersimpan & langsung aktif di dropdown Aksi Proses PIC."
      );
      onSaved?.(savedList);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Koneksi terputus saat menyimpan Flow Node."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header Penjelasan & Tombol Simpan */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-zinc-900 bg-[#FFF8D6] p-3.5 shadow-[3px_3px_0px_#18181B]">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#00529B]" />
            <h3 className="text-sm font-black uppercase text-zinc-900">
              Flow Node Saling Sambung: Aksi Proses PIC
            </h3>
            {dirty && (
              <Badge variant="warning" className="text-[10px]">
                Belum Disimpan
              </Badge>
            )}
          </div>
          <p className="text-xs font-semibold text-zinc-700">
            Atur daftar pilihan <strong>STATUS MONITORING</strong> &amp; <strong>warna</strong> secara terpisah untuk setiap jenis pengajuan AC/AM. Pesanan yang belum diproses PIC otomatis berstatus <strong>Belum</strong>; sedangkan <strong>AKAN DIKIRIM</strong> &amp; <strong>SELESAI KIRIM</strong> otomatis tidak masuk antrean Pengajuan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving}
            onClick={() => void handleSave(true)}
            className="h-9 bg-white"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={() => void handleSave(false)}
            className="h-9 bg-emerald-600 text-white hover:bg-emerald-700"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{saving ? "Menyimpan..." : "Simpan Flow Node"}</span>
          </Button>
        </div>
      </div>

      {errorMsg && (
        <AlertBanner
          variant="error"
          title="Gagal Menyimpan Flow Node"
          description={errorMsg}
        />
      )}
      {successMsg && <AlertBanner variant="success" title={successMsg} />}

      {/* Pemilih Kondisi Trigger (Input AC/AM) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {TRIGGER_DEFINITIONS.map((trig) => {
          const count = nodes.filter(
            (n) => n.triggerKey === trig.key && n.isActive
          ).length;
          const active = selectedTrigger === trig.key;
          return (
            <button
              key={trig.key}
              type="button"
              onClick={() => setSelectedTrigger(trig.key)}
              className={`flex flex-col items-start justify-between gap-1 rounded-xl border-2 border-zinc-900 p-2.5 text-left transition ${
                active
                  ? "bg-zinc-900 text-white shadow-[3px_3px_0px_#FFD100]"
                  : "bg-white text-zinc-900 hover:bg-[#FFFDF5]"
              }`}
            >
              <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase">
                <Zap className="h-3 w-3 shrink-0 text-[#FFD100]" />
                {trig.title}
              </span>
              <span
                className={`text-[10px] font-bold ${
                  active ? "text-zinc-300" : "text-zinc-500"
                }`}
              >
                {count} node aktif
              </span>
            </button>
          );
        })}
      </div>

      {/* Kanvas Node Saling Sambung (3 Kolom + SVG Kabel Dinamis) */}
      <div
        ref={canvasRef}
        className="relative overflow-x-auto rounded-2xl border-2 border-zinc-900 bg-[radial-gradient(#e4e4e7_1px,transparent_1px)] bg-[length:16px_16px] bg-white p-4 sm:p-5"
      >
        {/* SVG Kawat Penghubung Node (hanya tampil di desktop lg+) */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
        >
          {wires.map((wire) => (
            <path
              key={wire.id}
              d={wire.d}
              fill="none"
              stroke={wire.color}
              strokeWidth={2.5}
              strokeDasharray={wire.dashed ? "5 5" : undefined}
              strokeLinecap="round"
            />
          ))}
        </svg>

        <div className="relative z-10 grid min-w-[780px] grid-cols-12 items-start gap-6">
          {/* KOLOM 1: NODE TRIGGER */}
          <div className="col-span-3 flex flex-col gap-3 pt-2">
            <p className="text-[10px] font-black uppercase tracking-wider text-zinc-500">
              1. Input Dari AC/AM
            </p>
            <div
              ref={triggerNodeRef}
              className="rounded-2xl border-2 border-zinc-900 bg-white p-3.5 shadow-[4px_4px_0px_#18181B]"
            >
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-black ${activeTriggerDef.accentClass}`}
              >
                <Zap className="h-3.5 w-3.5" />
                {activeTriggerDef.title}
              </span>
              <p className="mt-2 text-xs font-semibold text-zinc-600">
                {activeTriggerDef.subtitle}
              </p>

              <button
                type="button"
                onClick={() => addNodeForTrigger(selectedTrigger)}
                className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-3 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] transition hover:bg-amber-300"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Node Aksi</span>
              </button>
            </div>
          </div>

          {/* KOLOM 2 & 3: NODE AKSI PIC -> NODE EFEK MONITORING */}
          <div className="col-span-9 space-y-3">
            <div className="grid grid-cols-9 gap-6">
              <p className="col-span-4 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                2. Opsi Dropdown &ldquo;Aksi Proses PIC&rdquo;
              </p>
              <p className="col-span-5 text-[10px] font-black uppercase tracking-wider text-zinc-500">
                3. Hasil Otomatis ke Monitoring
              </p>
            </div>

            {triggerNodes.length === 0 ? (
              <div className="rounded-xl border-2 border-dashed border-zinc-300 bg-white/90 p-8 text-center">
                <p className="text-xs font-bold text-zinc-600">
                  Belum ada node aksi untuk trigger{" "}
                  <strong>{activeTriggerDef.title}</strong>.
                </p>
                <button
                  type="button"
                  onClick={() => addNodeForTrigger(selectedTrigger)}
                  className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-3 text-xs font-black text-zinc-900"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Buat Node Pertama</span>
                </button>
              </div>
            ) : (
              triggerNodes.map((node, idx) => (
                <div
                  key={node.id}
                  className="grid grid-cols-9 items-center gap-6"
                >
                  {/* Node Tengah: Opsi Aksi PIC */}
                  <div
                    ref={(el) => {
                      actionRefs.current[node.id] = el;
                    }}
                    className={`col-span-4 rounded-xl border-2 p-3 transition ${
                      node.isActive
                        ? "border-zinc-900 bg-white shadow-[3px_3px_0px_#18181B]"
                        : "border-zinc-300 bg-zinc-50 opacity-70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-mono text-[10px] font-black text-zinc-400">
                        NODE #{idx + 1}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveNodeOrder(node.id, -1)}
                          aria-label="Naikkan urutan node"
                          className="rounded border border-zinc-300 p-0.5 text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === triggerNodes.length - 1}
                          onClick={() => moveNodeOrder(node.id, 1)}
                          aria-label="Turunkan urutan node"
                          className="rounded border border-zinc-300 p-0.5 text-zinc-600 hover:bg-zinc-100 disabled:opacity-30"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateNode(node.id, { isActive: !node.isActive })
                          }
                          className={`rounded px-1.5 py-0.5 text-[10px] font-black ${
                            node.isActive
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-zinc-200 text-zinc-600"
                          }`}
                        >
                          {node.isActive ? "Aktif" : "Mati"}
                        </button>
                        <button
                          type="button"
                          onClick={() => removeNode(node.id)}
                          aria-label={`Hapus node ${node.actionLabel}`}
                          className="rounded border border-red-200 bg-red-50 p-1 text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <label className="mt-2 block">
                      <span className="text-[10px] font-extrabold uppercase text-zinc-500">
                        Teks Pilihan di Dropdown STATUS MONITORING
                      </span>
                      <input
                        type="text"
                        value={node.actionLabel}
                        onChange={(e) => {
                          const nextVal = e.target.value;
                          const shouldSyncStatus =
                            !node.nextStatus.trim() ||
                            node.nextStatus.trim() === node.actionLabel.trim() ||
                            node.actionLabel === "Opsi Aksi Baru";
                          updateNode(node.id, {
                            actionLabel: nextVal,
                            ...(shouldSyncStatus ? { nextStatus: nextVal } : {}),
                          });
                        }}
                        maxLength={100}
                        placeholder="Misal: Pembatalan Selesai / Titik Sudah Disesuaikan"
                        className="mt-1 h-8 w-full rounded-lg border-2 border-zinc-900 bg-[#FFFDF5] px-2.5 text-xs font-extrabold text-zinc-900 focus:border-[#00529B] focus:outline-none"
                      />
                    </label>
                  </div>

                  {/* Node Kanan: Target Efek ke Monitoring */}
                  <div
                    ref={(el) => {
                      targetRefs.current[node.id] = el;
                    }}
                    className={`col-span-5 rounded-xl border-2 p-3 transition ${
                      node.isActive
                        ? "border-emerald-800 bg-emerald-50/40 shadow-[3px_3px_0px_#065F46]"
                        : "border-zinc-300 bg-zinc-50 opacity-70"
                    }`}
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-emerald-900">
                        <ArrowRight className="h-3 w-3" />
                        Update Otomatis ke Monitoring
                      </span>
                      <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-bold text-zinc-700">
                        <input
                          type="checkbox"
                          checked={node.marksProcessed}
                          onChange={(e) =>
                            updateNode(node.id, {
                              marksProcessed: e.target.checked,
                            })
                          }
                          className="h-3.5 w-3.5 accent-emerald-700"
                        />
                        <span>Tandai Selesai Diproses</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-[10px] font-bold text-zinc-600">
                          Status Tersimpan (Monitoring &amp; TemPad AC/AM)
                        </span>
                        <input
                          type="text"
                          list={`status-opts-${node.id}`}
                          value={node.nextStatus}
                          onChange={(e) =>
                            updateNode(node.id, { nextStatus: e.target.value })
                          }
                          maxLength={80}
                          placeholder="Status Monitoring..."
                          className="mt-0.5 h-8 w-full rounded-lg border border-zinc-300 bg-white px-2 text-xs font-extrabold text-zinc-900 focus:border-[#00529B] focus:outline-none"
                        />
                        <datalist id={`status-opts-${node.id}`}>
                          {statusChoices.map((st) => (
                            <option key={st} value={st} />
                          ))}
                        </datalist>
                      </label>

                      <label className="block">
                        <span className="text-[10px] font-bold text-zinc-600">
                          Auto Grouping / Alasan (Opsional)
                        </span>
                        <select
                          value={node.nextGrouping ?? ""}
                          onChange={(e) =>
                            updateNode(node.id, {
                              nextGrouping: e.target.value || null,
                            })
                          }
                          className="mt-0.5 h-8 w-full rounded-lg border border-zinc-300 bg-white px-2 text-xs font-bold text-zinc-900 focus:border-[#00529B] focus:outline-none"
                        >
                          <option value="">— Biarkan PIC pilih —</option>
                          {node.nextGrouping &&
                            !groupingChoices.includes(node.nextGrouping) && (
                              <option value={node.nextGrouping}>
                                {node.nextGrouping}
                              </option>
                            )}
                          {groupingChoices.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>

                    <div className="mt-2">
                      <span className="block text-[10px] font-bold text-zinc-600">
                        Pilih Warna Status (tampil di PIC &amp; TemPad AC/AM)
                      </span>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {WORKFLOW_TONE_OPTIONS.map((tone) => {
                          const selected = node.badgeTone === tone.value;
                          return (
                            <button
                              key={tone.value}
                              type="button"
                              onClick={() =>
                                updateNode(node.id, {
                                  badgeTone: tone.value as WorkflowBadgeTone,
                                })
                              }
                              title={tone.label}
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black transition cursor-pointer ${
                                selected
                                  ? `${tone.solidPillClass} ring-2 ring-zinc-900 ring-offset-1`
                                  : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900"
                              }`}
                            >
                              <span
                                className={`h-2 w-2 rounded-full ${tone.swatchClass} ${
                                  selected ? "ring-1 ring-white" : ""
                                }`}
                              />
                              <span>{tone.shortLabel}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center gap-2 text-[11px]">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-700" />
                      <span className="font-semibold text-zinc-600">
                        Pratinjau di PIC &amp; AC/AM:{" "}
                        <span
                          className={`inline-block rounded-full border px-2 py-0.25 text-[10px] font-black ${
                            getWorkflowToneMeta(node.badgeTone).solidPillClass
                          }`}
                        >
                          {node.nextStatus || node.actionLabel || "-"}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
