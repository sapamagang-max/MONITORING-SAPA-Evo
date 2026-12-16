"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquareShare,
  Phone,
  RotateCcw,
  Save,
  Search,
  Send,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import {
  checkExtensionWaStatus,
  sendToOpenWaTab,
} from "@/lib/wa/extension-bridge";
import {
  buildTempadSupervisorUrl,
  formatReadableWaPhone,
  getAutoSapaanWIB,
  normalizeWaPhone,
} from "@/lib/wa/template-engine";
import { formatTanggalIndo } from "@/lib/utils";
import { getStatusMonitoringPillClasses } from "@/lib/workflow-status";
import type { SpecialRequestItem, WorkflowNode } from "@/types/database";

type FeedbackTemplateStyle = "SEDERHANA" | "LENGKAP" | "BUTUH_TINDAKAN";
type RecipientRole = "AC" | "AM";
type AcListFilter = "ALL" | "NEEDS_ACTION" | "UNSENT";

interface SentFeedbackRecord {
  sentAt: string;
  signature: string;
  count: number;
}

interface AcFeedbackGroup {
  key: string;
  role: RecipientRole;
  namaAc: string;
  cabang: string;
  phone: string;
  items: SpecialRequestItem[];
  needsActionItems: SpecialRequestItem[];
  doneItems: SpecialRequestItem[];
  signature: string;
}

export interface AcFeedbackBatchModalProps {
  open: boolean;
  onClose: () => void;
  items: SpecialRequestItem[];
  workflowNodes: WorkflowNode[];
  tanggal: string;
  picName: string;
  initialRecipientKey?: string | null;
  initialRecipientRole?: RecipientRole;
  onContactUpdated?: () => void;
}

const FEEDBACK_STORAGE_PREFIX = "ho:pengajuan_ac_feedback_v1:";

/**
 * Menentukan apakah status hasil proses PIC HO butuh tindak lanjut lagi dari AC / Anak Toko
 * (mis. Pesanan POD Masih Terkunci, POD Ditolak, Pembatalan Ditolak, Eskalasi Pusat Bantuan).
 */
export function isSpecialRequestNeedsAcAction(
  item: SpecialRequestItem,
  workflowNodes: WorkflowNode[]
): boolean {
  const s = (item.status ?? "").trim().toLowerCase();
  if (!s || s === "belum") return false;

  const matchedNode = workflowNodes.find(
    (n) =>
      n.nextStatus.trim().toLowerCase() === s ||
      n.actionLabel.trim().toLowerCase() === s
  );

  if (
    s.includes("ditolak") ||
    s.includes("tolak") ||
    s.includes("terkunci") ||
    s.includes("kunci") ||
    s.includes("eskalasi") ||
    s.includes("revisi") ||
    s.includes("gagal") ||
    s.includes("ulang") ||
    s.includes("belum bisa") ||
    s.includes("tidak bisa") ||
    s.includes("butuh") ||
    s.includes("konfirmasi") ||
    s.includes("proses")
  ) {
    return true;
  }

  if (matchedNode && !matchedNode.marksProcessed) {
    return true;
  }

  return !item.is_processed;
}

/**
 * Mengecek apakah item pengajuan sudah mendapat respon/status dari PIC HO
 * sehingga layak dimasukkan ke batch feedback WA ke AC.
 */
export function isSpecialRequestFeedbackReady(
  item: SpecialRequestItem
): boolean {
  const s = (item.status ?? "").trim().toLowerCase();
  if (!s || s === "belum") return false;
  return Boolean(item.nama_ac?.trim() || item.nama_am?.trim());
}

function getKindShortLabel(item: SpecialRequestItem): string {
  if (item.request_kind === "REQ_BATAL") return "REQ BATAL";
  if (item.request_kind === "TIDAK_BISA_POD") return "Tidak Bisa POD";
  if (item.ac_sub_category === "DC_BELUM") return "DC Belum Kirim";
  return "Pengajuan AC";
}

function formatOrderBullet(
  item: SpecialRequestItem,
  idx: number,
  simple: boolean
): string {
  const tokoLabel = [item.kode_toko, item.nama_toko].filter(Boolean).join(" - ") || "-";
  const kindLabel = getKindShortLabel(item);
  const statusLabel = item.status?.trim() || "Diproses";
  if (simple) {
    return `${idx + 1}. \`${item.shipment}\` (${tokoLabel}) → *${statusLabel}*`;
  }
  const konsumenPart = item.nama_konsumen ? ` | ${item.nama_konsumen}` : "";
  return [
    `${idx + 1}. *${item.shipment}* — ${tokoLabel}${konsumenPart}`,
    `   Pengajuan: ${kindLabel} → Status PIC: *${statusLabel}*`,
  ].join("\n");
}

function buildFeedbackMessage(params: {
  group: AcFeedbackGroup;
  selectedItems: SpecialRequestItem[];
  workflowNodes: WorkflowNode[];
  style: FeedbackTemplateStyle;
  tanggal: string;
  picName: string;
}): string {
  const { group, selectedItems, workflowNodes, style, tanggal, picName } = params;
  const sapaan = getAutoSapaanWIB();
  const tglIndo = formatTanggalIndo(tanggal);
  const linkTempad = buildTempadSupervisorUrl(group.role, group.namaAc);

  const needsAction = selectedItems.filter((it) =>
    isSpecialRequestNeedsAcAction(it, workflowNodes)
  );
  const doneList = selectedItems.filter(
    (it) => !isSpecialRequestNeedsAcAction(it, workflowNodes)
  );

  const simple = style === "SEDERHANA";
  const lines: string[] = [];

  lines.push(`${sapaan} Bapak/Ibu *${group.namaAc}* (${group.cabang}),`);

  if (style === "BUTUH_TINDAKAN") {
    lines.push(
      `Berikut *Balasan Pengajuan SAPA* (${tglIndo}) yang *belum bisa diproses & butuh tindak lanjut toko*:`
    );
    lines.push("");
    if (needsAction.length > 0) {
      lines.push(`❌ *BELUM BISA DIPROSES / BUTUH TINDAK LANJUT (${needsAction.length}):*`);
      needsAction.forEach((it, i) => lines.push(formatOrderBullet(it, i, true)));
    } else {
      lines.push("_Tidak ada pesanan yang dipilih pada kategori belum bisa diproses._");
    }
    lines.push("");
    lines.push(
      "Mohon bantu koordinasi dengan toko terkait agar bisa segera kami proses ulang."
    );
  } else {
    lines.push(
      simple
        ? `Berikut info hasil pengajuan Anda (${tglIndo}):`
        : `Berikut *Update Hasil Proses Pengajuan SAPA* tanggal ${tglIndo} (${selectedItems.length} pesanan):`
    );
    lines.push("");

    if (needsAction.length > 0) {
      lines.push(
        simple
          ? `❌ *Belum Bisa Diproses (${needsAction.length}):*`
          : `⚠️ *BELUM BISA DIPROSES / PERLU TINDAK LANJUT (${needsAction.length}):*`
      );
      needsAction.forEach((it, i) =>
        lines.push(formatOrderBullet(it, i, simple))
      );
      lines.push("");
    }

    if (doneList.length > 0) {
      lines.push(
        simple
          ? `✅ *Sudah Selesai Diproses (${doneList.length}):*`
          : `✅ *SUDAH SELESAI DIPROSES PIC (${doneList.length}):*`
      );
      doneList.forEach((it, i) => lines.push(formatOrderBullet(it, i, simple)));
      lines.push("");
    }

    if (needsAction.length > 0) {
      lines.push(
        "Mohon bantu follow-up ke toko untuk pesanan ❌ agar bisa diproses ulang."
      );
    } else {
      lines.push("Semua pengajuan di atas sudah selesai diproses.");
    }
  }

  if (linkTempad) {
    lines.push("");
    lines.push(`Link TemPad ${group.role}: ${linkTempad}`);
  }

  lines.push("");
  lines.push(`Terima kasih 🙏 — *${picName || "Tim SAPA HO"}*`);

  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

function readSentFeedbackMap(tanggal: string): Record<string, SentFeedbackRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(`${FEEDBACK_STORAGE_PREFIX}${tanggal}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SentFeedbackRecord>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeSentFeedbackMap(
  tanggal: string,
  map: Record<string, SentFeedbackRecord>
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${FEEDBACK_STORAGE_PREFIX}${tanggal}`,
      JSON.stringify(map)
    );
  } catch {
    // Abaikan jika storage penuh
  }
}

export function AcFeedbackBatchModal({
  open,
  onClose,
  items,
  workflowNodes,
  tanggal,
  picName,
  initialRecipientKey = null,
  initialRecipientRole = "AC",
  onContactUpdated,
}: AcFeedbackBatchModalProps) {
  const [recipientRole, setRecipientRole] = useState<RecipientRole>(
    initialRecipientRole
  );
  const [acSearch, setAcSearch] = useState("");
  const [acListFilter, setAcListFilter] = useState<AcListFilter>("ALL");
  const [selectedAcKey, setSelectedAcKey] = useState<string>("");
  const [templateStyle, setTemplateStyle] =
    useState<FeedbackTemplateStyle>("SEDERHANA");
  const [selectedIdsByAc, setSelectedIdsByAc] = useState<
    Record<string, number[]>
  >({});
  const [phoneOverrides, setPhoneOverrides] = useState<Record<string, string>>(
    {}
  );
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneFeedback, setPhoneFeedback] = useState<string | null>(null);
  const [customMessageDraft, setCustomMessageDraft] = useState<{
    base: string;
    text: string;
  } | null>(null);
  const [sentMap, setSentMap] = useState<Record<string, SentFeedbackRecord>>({});
  const [extInstalled, setExtInstalled] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  // Kelompokkan semua pengajuan yang sudah direspon PIC berdasarkan AC atau AM terpilih
  const acGroups = useMemo<AcFeedbackGroup[]>(() => {
    const map = new Map<string, AcFeedbackGroup>();
    for (const item of items) {
      if (!isSpecialRequestFeedbackReady(item)) continue;
      const rawName =
        recipientRole === "AM" ? item.nama_am : item.nama_ac;
      const rawPhone = recipientRole === "AM" ? item.no_am : item.no_ac;
      if (!rawName?.trim()) continue;

      const namaTarget = rawName.trim();
      const key = `${recipientRole}::${namaTarget.toUpperCase()}`;
      let grp = map.get(key);
      if (!grp) {
        grp = {
          key,
          role: recipientRole,
          namaAc: namaTarget,
          cabang: item.cabang?.trim() || "-",
          phone: rawPhone?.trim() || "",
          items: [],
          needsActionItems: [],
          doneItems: [],
          signature: "",
        };
        map.set(key, grp);
      }
      if (!grp.phone && rawPhone?.trim()) {
        grp.phone = rawPhone.trim();
      }
      if (grp.cabang === "-" && item.cabang?.trim()) {
        grp.cabang = item.cabang.trim();
      }
      grp.items.push(item);
      if (isSpecialRequestNeedsAcAction(item, workflowNodes)) {
        grp.needsActionItems.push(item);
      } else {
        grp.doneItems.push(item);
      }
    }

    const list = Array.from(map.values()).map((grp) => {
      // Urutkan item: Butuh Tindakan di atas, lalu terbaru
      grp.items.sort((a, b) => {
        const aNeed = isSpecialRequestNeedsAcAction(a, workflowNodes) ? 0 : 1;
        const bNeed = isSpecialRequestNeedsAcAction(b, workflowNodes) ? 0 : 1;
        if (aNeed !== bNeed) return aNeed - bNeed;
        return b.id - a.id;
      });
      grp.signature = grp.items
        .map((it) => `${it.id}:${it.status}`)
        .sort()
        .join("|");
      return grp;
    });

    // Prioritaskan AC yang punya pesanan Butuh Tindakan paling banyak
    list.sort((a, b) => {
      if (b.needsActionItems.length !== a.needsActionItems.length) {
        return b.needsActionItems.length - a.needsActionItems.length;
      }
      if (b.items.length !== a.items.length) {
        return b.items.length - a.items.length;
      }
      return a.namaAc.localeCompare(b.namaAc, "id");
    });

    return list;
  }, [items, workflowNodes, recipientRole]);

  // Hydrate sentMap & pre-select target AC/AM saat modal dibuka
  useEffect(() => {
    if (!open) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setSentMap(readSentFeedbackMap(tanggal));
      setActionNotice(null);
      setPhoneFeedback(null);
      setRecipientRole(initialRecipientRole);
      if (initialRecipientKey) {
        setSelectedAcKey(`${initialRecipientRole}::${initialRecipientKey.trim().toUpperCase()}`);
      } else {
        setSelectedAcKey("");
      }
    });
    checkExtensionWaStatus()
      .then((res) => {
        if (active) setExtInstalled(res.extensionInstalled);
      })
      .catch(() => {
        if (active) setExtInstalled(false);
      });
    return () => {
      active = false;
    };
  }, [open, tanggal, initialRecipientKey, initialRecipientRole]);

  // Filter daftar AC di panel kiri
  const filteredAcGroups = useMemo(() => {
    const q = acSearch.trim().toLowerCase();
    return acGroups.filter((grp) => {
      if (acListFilter === "NEEDS_ACTION" && grp.needsActionItems.length === 0) {
        return false;
      }
      if (acListFilter === "UNSENT") {
        const rec = sentMap[grp.key];
        if (rec && rec.signature === grp.signature) return false;
      }
      if (q) {
        const hay = `${grp.namaAc} ${grp.cabang} ${grp.phone}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [acGroups, acSearch, acListFilter, sentMap]);

  const selectedGroup = useMemo(
    () => acGroups.find((g) => g.key === selectedAcKey) ?? acGroups[0] ?? null,
    [acGroups, selectedAcKey]
  );

  // Item yang dicentang untuk AC terpilih
  const selectedIdsForCurrentAc = useMemo(() => {
    if (!selectedGroup) return [];
    const custom = selectedIdsByAc[selectedGroup.key];
    if (custom) {
      const validSet = new Set(selectedGroup.items.map((i) => i.id));
      return custom.filter((id) => validSet.has(id));
    }
    return selectedGroup.items.map((i) => i.id);
  }, [selectedGroup, selectedIdsByAc]);

  const selectedItemsForCurrentAc = useMemo(() => {
    if (!selectedGroup) return [];
    const idSet = new Set(selectedIdsForCurrentAc);
    return selectedGroup.items.filter((it) => idSet.has(it.id));
  }, [selectedGroup, selectedIdsForCurrentAc]);

  // Generate ulang pesan template setiap kali AC / pilihan item / gaya template berubah
  const generatedMessage = useMemo(() => {
    if (!selectedGroup) return "";
    return buildFeedbackMessage({
      group: selectedGroup,
      selectedItems: selectedItemsForCurrentAc,
      workflowNodes,
      style: templateStyle,
      tanggal,
      picName,
    });
  }, [
    selectedGroup,
    selectedItemsForCurrentAc,
    workflowNodes,
    templateStyle,
    tanggal,
    picName,
  ]);

  const isMessageEdited = Boolean(
    customMessageDraft && customMessageDraft.base === generatedMessage
  );
  const messageText = isMessageEdited
    ? customMessageDraft!.text
    : generatedMessage;

  // Tutup dengan tombol Escape
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const currentPhoneValue = selectedGroup
    ? phoneOverrides[selectedGroup.key] ?? selectedGroup.phone
    : "";

  const markGroupAsSent = useCallback(
    (grp: AcFeedbackGroup, count: number) => {
      setSentMap((prev) => {
        const next: Record<string, SentFeedbackRecord> = {
          ...prev,
          [grp.key]: {
            sentAt: new Date().toISOString(),
            signature: grp.signature,
            count,
          },
        };
        writeSentFeedbackMap(tanggal, next);
        return next;
      });
    },
    [tanggal]
  );

  function toggleItemSelection(itemId: number) {
    if (!selectedGroup) return;
    const current = new Set(selectedIdsForCurrentAc);
    if (current.has(itemId)) current.delete(itemId);
    else current.add(itemId);
    setSelectedIdsByAc((prev) => ({
      ...prev,
      [selectedGroup.key]: Array.from(current),
    }));
  }

  function applyQuickSelection(mode: "ALL" | "NEEDS_ACTION" | "DONE") {
    if (!selectedGroup) return;
    const nextIds =
      mode === "ALL"
        ? selectedGroup.items.map((i) => i.id)
        : mode === "NEEDS_ACTION"
          ? selectedGroup.needsActionItems.map((i) => i.id)
          : selectedGroup.doneItems.map((i) => i.id);
    setSelectedIdsByAc((prev) => ({
      ...prev,
      [selectedGroup.key]: nextIds,
    }));
    if (mode === "NEEDS_ACTION") {
      setTemplateStyle("BUTUH_TINDAKAN");
    } else if (templateStyle === "BUTUH_TINDAKAN") {
      setTemplateStyle("SEDERHANA");
    }
  }

  async function handleSavePhone() {
    if (!selectedGroup) return;
    const raw = currentPhoneValue.trim();
    if (!raw) {
      setPhoneFeedback(`Masukkan nomor WhatsApp ${selectedGroup.role} terlebih dahulu.`);
      return;
    }
    setSavingPhone(true);
    setPhoneFeedback(null);
    try {
      const payload =
        selectedGroup.role === "AM"
          ? {
              scope: "am",
              cabang: selectedGroup.cabang !== "-" ? selectedGroup.cabang : undefined,
              namaAm: selectedGroup.namaAc,
              phone: raw,
            }
          : {
              scope: "ac",
              cabang: selectedGroup.cabang !== "-" ? selectedGroup.cabang : undefined,
              namaAc: selectedGroup.namaAc,
              phone: raw,
            };
      const res = await fetch("/api/contacts/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `Gagal menyimpan nomor WhatsApp ${selectedGroup.role}.`);
      }
      setPhoneFeedback(`Nomor WA ${selectedGroup.role} tersimpan bersama untuk semua PIC.`);
      onContactUpdated?.();
    } catch (err) {
      setPhoneFeedback(
        err instanceof Error ? err.message : "Gagal menyimpan nomor WA."
      );
    } finally {
      setSavingPhone(false);
    }
  }

  async function handleSendWhatsApp() {
    if (!selectedGroup) return;
    const normalized = normalizeWaPhone(currentPhoneValue);
    if (!normalized) {
      setActionNotice(
        `Nomor WhatsApp untuk AC ${selectedGroup.namaAc} masih kosong. Isi nomor WA terlebih dahulu atau gunakan tombol Salin Pesan.`
      );
      return;
    }
    if (!messageText.trim()) return;

    setSendingWa(true);
    setActionNotice(null);
    try {
      let openedViaExt = false;
      if (extInstalled) {
        const extRes = await sendToOpenWaTab({
          phone: normalized,
          message: messageText,
        });
        openedViaExt = Boolean(extRes.ok);
      }
      if (!openedViaExt) {
        const waUrl = `https://wa.me/${encodeURIComponent(
          normalized
        )}?text=${encodeURIComponent(messageText)}`;
        window.open(waUrl, "_blank", "noopener,noreferrer");
      }
      markGroupAsSent(selectedGroup, selectedItemsForCurrentAc.length);
      setActionNotice(
        openedViaExt
          ? `Pesan feedback ke ${selectedGroup.namaAc} dibuka di tab WhatsApp Web.`
          : `Tab WhatsApp untuk ${selectedGroup.namaAc} dibuka. Tinggal klik Kirim di WhatsApp.`
      );
    } finally {
      setSendingWa(false);
    }
  }

  async function handleCopyMessage() {
    if (!selectedGroup || !messageText.trim()) return;
    try {
      await navigator.clipboard.writeText(messageText);
      setCopiedMsg(true);
      markGroupAsSent(selectedGroup, selectedItemsForCurrentAc.length);
      setActionNotice(`Pesan feedback untuk ${selectedGroup.namaAc} disalin ke clipboard.`);
      window.setTimeout(() => setCopiedMsg(false), 1800);
    } catch {
      setActionNotice("Gagal menyalin pesan otomatis. Pilih teks lalu tekan Ctrl+C.");
    }
  }

  if (!open) return null;

  const totalNeedsActionAcs = acGroups.filter(
    (g) => g.needsActionItems.length > 0
  ).length;
  const totalSentAcs = acGroups.filter(
    (g) => sentMap[g.key]?.signature === g.signature
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-2 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Kirim Feedback Batch ke AC via WhatsApp"
        className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[8px_8px_0px_#18181B]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-[#00529B] px-4 py-3 text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-900 bg-[#FFD100] text-zinc-900">
              <MessageSquareShare className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-sm font-black uppercase tracking-wide sm:text-base">
                Chat Balik WA ke AC / AM (Pengajuan &amp; Validasi)
              </h2>
              <p className="text-[11px] font-semibold text-blue-100">
                Otomatis kumpulkan banyak pesanan per {recipientRole} • Pisahkan{" "}
                <span className="text-[#FFD100]">Belum Bisa Diproses</span>{" "}
                &amp; <span className="text-emerald-200">Sudah Selesai</span> ({acGroups.length} {recipientRole} • {totalSentAcs} sudah di-WA)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal feedback AC"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-zinc-900 bg-white text-zinc-900 hover:bg-red-50 hover:text-red-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {acGroups.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
            <Users className="h-10 w-10 text-zinc-300" aria-hidden="true" />
            <p className="text-base font-black text-zinc-800">
              Belum ada pengajuan yang diproses PIC untuk dikirim feedback
            </p>
            <p className="max-w-md text-xs font-medium text-zinc-500">
              Ubah kolom <strong>STATUS MONITORING</strong> pada pengajuan AC (misal{" "}
              <em>Sudah Batal</em>, <em>Pesanan POD Masih Terkunci</em>, atau{" "}
              <em>POD Ditolak</em>) terlebih dahulu, lalu buka menu ini untuk mengirim
              rekap feedback ke AC secara serentak.
            </p>
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
            {/* Panel Kiri: Daftar AC / AM */}
            <div className="flex min-h-0 flex-col border-b-2 border-zinc-900 bg-zinc-50 lg:col-span-4 lg:border-r-2 lg:border-b-0">
              <div className="space-y-2 border-b border-zinc-200 bg-white p-3">
                {/* Switch Target Penerima: AC atau AM */}
                <div className="grid grid-cols-2 gap-1 rounded-xl border-2 border-zinc-900 bg-zinc-100 p-0.5">
                  {(["AC", "AM"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        setRecipientRole(r);
                        setSelectedAcKey("");
                        setPhoneFeedback(null);
                        setActionNotice(null);
                      }}
                      className={`h-7 rounded-lg text-[11px] font-black transition cursor-pointer ${
                        recipientRole === r
                          ? "bg-[#00529B] text-white"
                          : "text-zinc-700 hover:bg-zinc-200"
                      }`}
                    >
                      Balas ke {r}
                    </button>
                  ))}
                </div>

                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={acSearch}
                    onChange={(e) => setAcSearch(e.target.value)}
                    placeholder={`Cari nama ${recipientRole} atau cabang...`}
                    className="h-8 w-full rounded-lg border border-zinc-300 bg-white pl-8 pr-2.5 text-xs font-semibold text-zinc-900 focus:border-[#00529B] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {(
                    [
                      { id: "ALL", label: `Semua (${acGroups.length})` },
                      {
                        id: "NEEDS_ACTION",
                        label: `Butuh Tindakan (${totalNeedsActionAcs})`,
                      },
                      {
                        id: "UNSENT",
                        label: `Belum WA (${Math.max(0, acGroups.length - totalSentAcs)})`,
                      },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setAcListFilter(f.id)}
                      className={`h-7 rounded-lg border px-2 text-[10.5px] font-black transition ${
                        acListFilter === f.id
                          ? "border-zinc-900 bg-zinc-900 text-white"
                          : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-2.5">
                {filteredAcGroups.length === 0 ? (
                  <p className="py-8 text-center text-xs font-bold text-zinc-500">
                    Tidak ada AC cocok dengan filter.
                  </p>
                ) : (
                  filteredAcGroups.map((grp) => {
                    const isSelected = selectedGroup?.key === grp.key;
                    const sentRec = sentMap[grp.key];
                    const isSentUpToDate = sentRec?.signature === grp.signature;
                    const hasNewUpdateAfterSent =
                      Boolean(sentRec) && !isSentUpToDate;
                    const resolvedPhone =
                      phoneOverrides[grp.key] ?? grp.phone;

                    return (
                      <button
                        key={grp.key}
                        type="button"
                        onClick={() => {
                          setSelectedAcKey(grp.key);
                          setActionNotice(null);
                          setPhoneFeedback(null);
                        }}
                        className={`w-full rounded-xl border-2 p-2.5 text-left transition ${
                          isSelected
                            ? "border-zinc-900 bg-[#FFF8D6] shadow-[3px_3px_0px_#18181B]"
                            : "border-zinc-200 bg-white hover:border-zinc-400"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-xs font-black text-zinc-900">
                              {grp.namaAc}
                            </p>
                            <p className="truncate text-[10.5px] font-semibold text-zinc-500">
                              {grp.cabang}
                              {resolvedPhone
                                ? ` • ${formatReadableWaPhone(resolvedPhone)}`
                                : " • No WA belum ada"}
                            </p>
                          </div>
                          {isSentUpToDate ? (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-emerald-600 bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-black text-emerald-800">
                              <Check className="h-2.5 w-2.5" />
                              Sudah WA
                            </span>
                          ) : hasNewUpdateAfterSent ? (
                            <span className="shrink-0 rounded-full border border-amber-500 bg-amber-50 px-1.5 py-0.5 text-[9.5px] font-black text-amber-800">
                              Update Baru
                            </span>
                          ) : null}
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          {grp.needsActionItems.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-md border border-orange-400 bg-orange-50 px-1.5 py-0.5 text-[10px] font-black text-orange-800">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              {grp.needsActionItems.length} Butuh Tindakan
                            </span>
                          )}
                          {grp.doneItems.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-black text-emerald-800">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              {grp.doneItems.length} Selesai
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            {/* Panel Kanan: Detail AC Terpilih, Checklist Pesanan & Editor Pesan WA */}
            {selectedGroup && (
              <div className="flex min-h-0 flex-col bg-white lg:col-span-8">
                {/* Bar Info AC & Input Nomor WA */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50/80 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-black text-zinc-900">
                        {selectedGroup.namaAc}
                      </h3>
                      <span className="rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-[10.5px] font-extrabold text-zinc-700">
                        {selectedGroup.cabang}
                      </span>
                    </div>
                    {phoneFeedback && (
                      <p className="mt-0.5 text-[11px] font-bold text-[#00529B]">
                        {phoneFeedback}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="relative">
                      <Phone
                        className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                        aria-hidden="true"
                      />
                      <input
                        type="tel"
                        value={currentPhoneValue}
                        onChange={(e) => {
                          setPhoneOverrides((prev) => ({
                            ...prev,
                            [selectedGroup.key]: e.target.value,
                          }));
                          setPhoneFeedback(null);
                        }}
                        placeholder={`08xxxxxxxxxx (No WA ${selectedGroup.role})`}
                        className={`h-8 w-44 rounded-lg border pl-8 pr-2 text-xs font-bold text-zinc-900 focus:border-[#00529B] focus:outline-none ${
                          !currentPhoneValue.trim()
                            ? "border-amber-400 bg-amber-50"
                            : "border-zinc-300 bg-white"
                        }`}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={savingPhone || !currentPhoneValue.trim()}
                      onClick={() => void handleSavePhone()}
                      title="Simpan nomor WA AC ke database agar bisa dipakai semua PIC"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-[11px] font-black text-zinc-900 hover:bg-[#FFF8D6] disabled:opacity-50"
                    >
                      {savingPhone ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Save className="h-3 w-3" />
                      )}
                      <span>Simpan WA</span>
                    </button>
                  </div>
                </div>

                {/* Body Scrollable: Checklist Pesanan + Template & Preview Pesan */}
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                  {/* Checklist Pesanan yang Disertakan */}
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-2.5">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[11px] font-black uppercase tracking-wide text-zinc-700">
                        Pesanan Disertakan ({selectedItemsForCurrentAc.length}/
                        {selectedGroup.items.length})
                      </span>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() => applyQuickSelection("ALL")}
                          className="rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-[10.5px] font-bold text-zinc-700 hover:bg-zinc-100"
                        >
                          Semua ({selectedGroup.items.length})
                        </button>
                        {selectedGroup.needsActionItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => applyQuickSelection("NEEDS_ACTION")}
                            className="rounded-md border border-orange-300 bg-orange-50 px-2 py-0.5 text-[10.5px] font-extrabold text-orange-800 hover:bg-orange-100"
                          >
                            Hanya Butuh Tindakan ({selectedGroup.needsActionItems.length})
                          </button>
                        )}
                        {selectedGroup.doneItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => applyQuickSelection("DONE")}
                            className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-800 hover:bg-emerald-100"
                          >
                            Hanya Selesai ({selectedGroup.doneItems.length})
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                      {selectedGroup.items.map((item) => {
                        const checked = selectedIdsForCurrentAc.includes(item.id);
                        const needsAction = isSpecialRequestNeedsAcAction(
                          item,
                          workflowNodes
                        );
                        const statusPill = getStatusMonitoringPillClasses(
                          item.status,
                          item.request_kind,
                          workflowNodes,
                          item.is_processed
                        );
                        return (
                          <label
                            key={item.id}
                            className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                              checked
                                ? needsAction
                                  ? "border-orange-300 bg-orange-50/70"
                                  : "border-emerald-200 bg-white"
                                : "border-zinc-200 bg-zinc-100/60 opacity-60"
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleItemSelection(item.id)}
                                className="h-3.5 w-3.5 shrink-0 accent-[#00529B]"
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-[11px] font-extrabold text-zinc-900">
                                    {item.shipment}
                                  </span>
                                  <span className="truncate text-[11px] font-semibold text-zinc-600">
                                    {item.kode_toko} {item.nama_toko}
                                  </span>
                                </div>
                                <p className="text-[10px] font-semibold text-zinc-500">
                                  Pengajuan: {getKindShortLabel(item)}
                                  {item.nama_konsumen
                                    ? ` • ${item.nama_konsumen}`
                                    : ""}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-black ${statusPill}`}
                            >
                              {item.status}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Gaya Template + Editor Pesan WhatsApp */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-zinc-600">
                          <Sparkles className="h-3.5 w-3.5 text-[#00529B]" />
                          Format Pesan:
                        </span>
                        {(
                          [
                            { id: "SEDERHANA", label: "Sederhana (Cepat)" },
                            { id: "LENGKAP", label: "Lengkap + Detail" },
                            { id: "BUTUH_TINDAKAN", label: "Khusus Belum Diproses" },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setTemplateStyle(opt.id)}
                            className={`h-7 rounded-lg border px-2.5 text-[11px] font-extrabold transition ${
                              templateStyle === opt.id
                                ? "border-[#00529B] bg-[#00529B] text-white"
                                : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>

                      {isMessageEdited && (
                        <button
                          type="button"
                          onClick={() => setCustomMessageDraft(null)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00529B] hover:underline"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Reset Template</span>
                        </button>
                      )}
                    </div>

                    <textarea
                      rows={11}
                      value={messageText}
                      onChange={(e) =>
                        setCustomMessageDraft({
                          base: generatedMessage,
                          text: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border-2 border-zinc-300 bg-white p-3 font-sans text-xs font-medium leading-relaxed text-zinc-900 focus:border-[#00529B] focus:outline-none"
                    />
                  </div>

                  {actionNotice && (
                    <div className="flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{actionNotice}</span>
                    </div>
                  )}
                </div>

                {/* Footer Aksi */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-zinc-900 bg-zinc-50 px-4 py-2.5">
                  <div className="text-[11px] font-semibold text-zinc-600">
                    {extInstalled ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Ekstensi WA Aktif (kirim langsung di tab WhatsApp Web)
                      </span>
                    ) : (
                      <span>
                        Membuka WhatsApp via <code className="font-mono">wa.me</code> atau salin pesan langsung
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={selectedItemsForCurrentAc.length === 0}
                      onClick={() => void handleCopyMessage()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#FFF8D6] disabled:opacity-50"
                    >
                      {copiedMsg ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-700" />
                          <span>Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Salin Pesan</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={
                        sendingWa || selectedItemsForCurrentAc.length === 0
                      }
                      onClick={() => void handleSendWhatsApp()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#107C41] px-4 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] transition hover:bg-[#0B5A30] disabled:opacity-50"
                    >
                      {sendingWa ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : extInstalled ? (
                        <Send className="h-3.5 w-3.5" />
                      ) : (
                        <ExternalLink className="h-3.5 w-3.5" />
                      )}
                      <span>
                        Kirim WA ke {selectedGroup.namaAc} (
                        {selectedItemsForCurrentAc.length})
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
