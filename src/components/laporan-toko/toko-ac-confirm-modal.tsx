"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  ExternalLink,
  Loader2,
  MessageSquareShare,
  Phone,
  RotateCcw,
  Save,
  Send,
  Store,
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
import { getEffectiveSlaDisplay } from "@/lib/day-sla";
import { WaConfirmBanner } from "@/components/wa/wa-confirm-banner";
import {
  logWaContactOpened,
  type PendingWaConfirmation,
} from "@/lib/wa/contact-audit";
import { formatJamColon } from "@/lib/utils";
import type { QuickPicProfile, TokoPendingReportItem } from "@/types/database";

type RecipientRole = "AC" | "AM";

export interface TokoAcGroupRecipient {
  key: string;
  cabang: string;
  namaAc: string;
  noAc: string;
  namaAm: string;
  noAm: string;
  items: TokoPendingReportItem[];
}

export interface SentTokoConfirmRecord {
  sentAt: string;
  count: number;
}

const SENT_STORAGE_PREFIX = "ho:toko_pending_wa_v1:";

export function readTokoSentMap(
  tanggal: string
): Record<string, SentTokoConfirmRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(`${SENT_STORAGE_PREFIX}${tanggal}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SentTokoConfirmRecord>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeTokoSentMap(
  tanggal: string,
  map: Record<string, SentTokoConfirmRecord>
) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${SENT_STORAGE_PREFIX}${tanggal}`,
      JSON.stringify(map)
    );
  } catch {
    // Abaikan jika storage penuh
  }
}

function buildDefaultValidationMessage(params: {
  recipientRole: RecipientRole;
  recipientName: string;
  selectedItems: TokoPendingReportItem[];
  picDisplayName: string;
  picSignature: string;
}): string {
  const {
    recipientRole,
    recipientName,
    selectedItems,
    picDisplayName,
    picSignature,
  } = params;
  const sapaan = getAutoSapaanWIB();
  const byToko = new Map<string, TokoPendingReportItem[]>();
  for (const item of selectedItems) {
    const tokoLabel =
      [item.kode_toko, item.nama_toko].filter(Boolean).join(" - ") ||
      "Toko Tidak Diketahui";
    const list = byToko.get(tokoLabel) ?? [];
    list.push(item);
    byToko.set(tokoLabel, list);
  }

  const lines: string[] = [];
  let idx = 1;
  for (const [tokoLabel, storeItems] of byToko.entries()) {
    const pelapor = storeItems.find((i) => i.nama_pejabat?.trim())?.nama_pejabat?.trim();
    lines.push(`*${tokoLabel}*${pelapor ? ` (Pelapor: ${pelapor})` : ""}`);
    for (const it of storeItems) {
      const kindLabel =
        it.report_kind === "BATAL" ? "Pembatalan Order" : "Kendala POD";
      const reason =
        it.toko_sub_category?.trim() || it.grouping?.trim() || kindLabel;
      const note = it.clean_kendala.trim();
      const jamPart = formatJamColon(it.jam);
      const effSla = getEffectiveSlaDisplay(it);
      const slaText = effSla.isDaySla || it.sla ? effSla.label : "";
      lines.push(
        `${idx}. *${it.shipment}* (${it.tipe}${slaText ? ` • ${slaText}` : ""}${jamPart !== "-" ? ` • Jam ${jamPart}` : ""})`
      );
      lines.push(
        `   Laporan Toko: ${kindLabel} — *${reason}*${note ? ` | Ket: ${note}` : ""}`
      );
      idx += 1;
    }
    lines.push("");
  }

  const tempadLink = buildTempadSupervisorUrl(recipientRole, recipientName);
  const footerLines = [
    "Mohon bantu dicek ke toko terkait apakah pesanan di atas *benar ingin dibatalkan / kendala POD*?",
    "• Jika *BENAR batal*, mohon validasi & lampirkan *Bukti / Otorisasi* pada link TemPad-SAPA di bawah agar langsung kami proses:",
    tempadLink || "(Buka TemPad-SAPA AC/AM)",
    "• Jika *TIDAK jadi batal / masih dikirim*, mohon infokan agar tidak perlu diajukan batal.",
    "",
    picSignature.trim() || `Terima kasih 🙏\n— ${picDisplayName} (HO SAPA)`,
  ];

  return [
    `${sapaan} Bapak/Ibu ${recipientRole} *${recipientName}*,`,
    "Berikut laporan dari *Anak Toko* yang belum divalidasi AC/AM:",
    "",
    ...lines,
    ...footerLines,
  ].join("\n");
}

interface TokoAcConfirmModalProps {
  open: boolean;
  onClose: () => void;
  groups: TokoAcGroupRecipient[];
  initialGroupKey: string | null;
  initialFilterTokoCode?: string | null;
  tanggal: string;
  picName: string;
  onContactUpdated?: () => void;
  onSentUpdated?: (sentMap: Record<string, SentTokoConfirmRecord>) => void;
}

export function TokoAcConfirmModal({
  open,
  onClose,
  groups,
  initialGroupKey,
  initialFilterTokoCode = null,
  tanggal,
  picName,
  onContactUpdated,
  onSentUpdated,
}: TokoAcConfirmModalProps) {
  const [selectedKey, setSelectedKey] = useState<string>("");
  const [recipientRole, setRecipientRole] = useState<RecipientRole>("AC");
  const [selectedIds, setSelectedIds] = useState<Record<number, boolean>>({});
  const [messageText, setMessageText] = useState("");
  const [messageEdited, setMessageEdited] = useState(false);

  const [editingPhone, setEditingPhone] = useState(false);
  const [phoneInput, setPhoneInput] = useState("");
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneNotice, setPhoneNotice] = useState<string | null>(null);

  const [extInstalled, setExtInstalled] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);
  const [copied, setCopied] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [pendingWaConfirm, setPendingWaConfirm] =
    useState<PendingWaConfirmation | null>(null);
  const [picMeta, setPicMeta] = useState<{ nama: string; signature: string }>({
    nama: picName,
    signature: "",
  });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    checkExtensionWaStatus()
      .then((s) => {
        if (!cancelled) setExtInstalled(s.extensionInstalled);
      })
      .catch(() => {});

    fetch("/api/profile", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data?.ok || !data.myProfile) return;
        const mp = data.myProfile as QuickPicProfile & {
          preferensi?: Record<string, unknown>;
        };
        const pref =
          mp.preferensi && typeof mp.preferensi === "object"
            ? (mp.preferensi as Record<string, unknown>)
            : {};
        const sig =
          (typeof pref.wa_signature === "string" && pref.wa_signature.trim()) ||
          (typeof pref.signature_wa === "string" && pref.signature_wa.trim()) ||
          "";
        setPicMeta({
          nama: mp.nama_panggilan?.trim() || mp.nama?.trim() || picName,
          signature: sig,
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [open, picName]);

  useEffect(() => {
    if (!open) return;
    const targetKey =
      (initialGroupKey && groups.some((g) => g.key === initialGroupKey)
        ? initialGroupKey
        : groups[0]?.key) || "";
    setSelectedKey(targetKey);
    const chosenGroup = groups.find((g) => g.key === targetKey);
    if (chosenGroup) {
      setRecipientRole(chosenGroup.namaAc ? "AC" : "AM");
      const nextSelected: Record<number, boolean> = {};
      for (const it of chosenGroup.items) {
        const matchToko =
          !initialFilterTokoCode ||
          (it.kode_toko ?? "").toUpperCase() ===
            initialFilterTokoCode.toUpperCase();
        nextSelected[it.id] = matchToko;
      }
      setSelectedIds(nextSelected);
    }
    setMessageEdited(false);
    setEditingPhone(false);
    setPhoneNotice(null);
    setActionNotice(null);
  }, [open, initialGroupKey, initialFilterTokoCode, groups]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.key === selectedKey) ?? groups[0] ?? null,
    [groups, selectedKey]
  );

  const selectedItems = useMemo(() => {
    if (!activeGroup) return [];
    return activeGroup.items.filter((it) => selectedIds[it.id]);
  }, [activeGroup, selectedIds]);

  const recipientName = useMemo(() => {
    if (!activeGroup) return "";
    return recipientRole === "AM"
      ? activeGroup.namaAm || activeGroup.namaAc
      : activeGroup.namaAc || activeGroup.namaAm;
  }, [activeGroup, recipientRole]);

  const currentPhone = useMemo(() => {
    if (!activeGroup) return "";
    return recipientRole === "AM" ? activeGroup.noAm : activeGroup.noAc;
  }, [activeGroup, recipientRole]);

  const defaultMessage = useMemo(() => {
    if (!activeGroup || selectedItems.length === 0) {
      return "Pilih minimal 1 pesanan untuk dibuatkan pesan konfirmasi ke AC/AM.";
    }
    return buildDefaultValidationMessage({
      recipientRole,
      recipientName: recipientName || "AC/AM",
      selectedItems,
      picDisplayName: picMeta.nama || picName,
      picSignature: picMeta.signature,
    });
  }, [activeGroup, selectedItems, recipientRole, recipientName, picMeta, picName]);

  useEffect(() => {
    if (!messageEdited) {
      setMessageText(defaultMessage);
    }
  }, [defaultMessage, messageEdited]);

  if (!open || !activeGroup) return null;

  function selectGroup(group: TokoAcGroupRecipient) {
    setSelectedKey(group.key);
    setRecipientRole(group.namaAc ? "AC" : "AM");
    const nextSelected: Record<number, boolean> = {};
    for (const it of group.items) nextSelected[it.id] = true;
    setSelectedIds(nextSelected);
    setMessageEdited(false);
    setEditingPhone(false);
    setPhoneNotice(null);
    setActionNotice(null);
  }

  function toggleItem(id: number) {
    setSelectedIds((prev) => ({ ...prev, [id]: !prev[id] }));
    setMessageEdited(false);
  }

  async function handleSavePhone() {
    if (!activeGroup || !recipientName) return;
    const raw = phoneInput.trim();
    if (!raw) {
      setPhoneNotice("Masukkan nomor WhatsApp yang valid.");
      return;
    }
    setSavingPhone(true);
    setPhoneNotice(null);
    try {
      const payload =
        recipientRole === "AM"
          ? {
              scope: "am",
              cabang: activeGroup.cabang !== "-" ? activeGroup.cabang : undefined,
              namaAm: recipientName,
              phone: raw,
            }
          : {
              scope: "ac",
              cabang: activeGroup.cabang !== "-" ? activeGroup.cabang : undefined,
              namaAc: recipientName,
              phone: raw,
            };
      const res = await fetch("/api/contacts/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal menyimpan nomor WhatsApp.");
      }
      setEditingPhone(false);
      setPhoneNotice(`Nomor WA ${recipientRole} tersimpan permanen.`);
      onContactUpdated?.();
    } catch (err) {
      setPhoneNotice(
        err instanceof Error ? err.message : "Gagal menyimpan nomor WA."
      );
    } finally {
      setSavingPhone(false);
    }
  }

  function recordSent() {
    if (!activeGroup) return;
    const existing = readTokoSentMap(tanggal);
    const updated = {
      ...existing,
      [activeGroup.key]: {
        sentAt: new Date().toISOString(),
        count: selectedItems.length,
      },
    };
    writeTokoSentMap(tanggal, updated);
    onSentUpdated?.(updated);
  }

  async function handleSendWhatsApp() {
    if (selectedItems.length === 0) return;
    const normalized = normalizeWaPhone(currentPhone);
    if (!normalized) {
      setActionNotice(
        `Nomor WA ${recipientRole} ${recipientName} masih kosong. Isi nomor terlebih dahulu atau klik Salin Pesan.`
      );
      return;
    }
    setSendingWa(true);
    setActionNotice(null);
    try {
      let openedViaExt = false;
      if (extInstalled) {
        const res = await sendToOpenWaTab({
          phone: normalized,
          message: messageText,
        });
        openedViaExt = Boolean(res.ok);
      }
      if (!openedViaExt) {
        const url = `https://wa.me/${encodeURIComponent(normalized)}?text=${encodeURIComponent(messageText)}`;
        window.open(url, "_blank", "noopener,noreferrer");
      }
      const logged = await logWaContactOpened({
        tanggal,
        targetRole: recipientRole,
        targetName: recipientName,
        cabang: activeGroup?.cabang !== "-" ? activeGroup?.cabang : null,
        phone: normalized,
        shipments: selectedItems.map((i) => i.shipment),
        shipmentCount: selectedItems.length,
        sourceMenu: "laporan_toko",
        initialStatus: "OPENED",
      });
      setPendingWaConfirm({
        logId: logged.id,
        targetRole: recipientRole,
        targetName: recipientName,
        cabang: activeGroup?.cabang ?? null,
        shipmentCount: selectedItems.length,
        openedAt: new Date().toISOString(),
      });
      setActionNotice(
        `Tab WhatsApp untuk ${recipientName} dibuka. Klik 'Ya, Sudah Terkirim' di bawah setelah benar-benar terkirim.`
      );
    } finally {
      setSendingWa(false);
    }
  }

  async function handleCopy() {
    if (!messageText.trim()) return;
    await navigator.clipboard.writeText(messageText);
    setCopied(true);
    recordSent();
    setActionNotice(`Pesan konfirmasi untuk ${recipientName} disalin ke clipboard.`);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const tempadUrl = buildTempadSupervisorUrl(recipientRole, recipientName);
  const sentMap = readTokoSentMap(tanggal);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-3 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="toko-wa-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[6px_6px_0px_#18181B]">
        {/* Header Modal */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-zinc-900 bg-[#FFF8D6] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border-2 border-zinc-900 bg-[#107C41] text-white">
              <MessageSquareShare className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="toko-wa-modal-title"
                className="text-sm font-black uppercase tracking-tight text-zinc-900 sm:text-base"
              >
                Kirim WA Minta Validasi AC/AM
              </h2>
              <p className="text-[11px] font-semibold text-zinc-600">
                Konfirmasi apakah laporan Pembatalan Order / POD dari Anak Toko benar batal atau tetap dikirim.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-zinc-900 bg-white text-zinc-800 hover:bg-red-50 hover:text-red-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 overflow-hidden lg:grid-cols-12">
          {/* Kiri: Daftar AC */}
          <aside className="flex min-h-0 flex-col border-b-2 border-zinc-900 bg-zinc-50 lg:col-span-4 lg:border-b-0 lg:border-r-2">
            <div className="border-b border-zinc-200 px-3 py-2 text-[11px] font-black uppercase tracking-wide text-zinc-600">
              Daftar AC / Supervisi ({groups.length})
            </div>
            <div className="max-h-48 divide-y divide-zinc-200 overflow-y-auto lg:max-h-none lg:flex-1">
              {groups.map((grp) => {
                const isSelected = grp.key === activeGroup.key;
                const sentInfo = sentMap[grp.key];
                const tokoCount = new Set(
                  grp.items.map((i) => i.kode_toko || i.nama_toko || String(i.id))
                ).size;
                return (
                  <button
                    key={grp.key}
                    type="button"
                    onClick={() => selectGroup(grp)}
                    className={`flex w-full items-start justify-between gap-2 px-3 py-2.5 text-left transition ${
                      isSelected
                        ? "bg-[#DBEAFE] ring-1 ring-inset ring-[#00529B]"
                        : "hover:bg-white"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-black text-zinc-900">
                        {grp.namaAc || grp.namaAm || "Tanpa Nama AC"}
                      </p>
                      <p className="truncate text-[10.5px] font-semibold text-zinc-600">
                        {grp.cabang} • {tokoCount} Toko • {grp.items.length} Order
                      </p>
                    </div>
                    {sentInfo ? (
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-emerald-700 bg-emerald-50 px-1.5 py-0.5 text-[9.5px] font-black text-emerald-800">
                        <CheckCircle2 className="h-2.5 w-2.5" />
                        Terkirim
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </aside>

          {/* Kanan: Kontak + Checklist Order + Pesan */}
          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto p-4 lg:col-span-8">
            {/* Target Role & Nomor WA */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-zinc-900 bg-zinc-50 p-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!activeGroup.namaAc}
                    onClick={() => {
                      setRecipientRole("AC");
                      setMessageEdited(false);
                    }}
                    className={`rounded-lg border px-2 py-0.5 text-[11px] font-black ${
                      recipientRole === "AC"
                        ? "border-zinc-900 bg-[#00529B] text-white"
                        : "border-zinc-300 bg-white text-zinc-700 disabled:opacity-40"
                    }`}
                  >
                    AC: {activeGroup.namaAc || "-"}
                  </button>
                  <button
                    type="button"
                    disabled={!activeGroup.namaAm}
                    onClick={() => {
                      setRecipientRole("AM");
                      setMessageEdited(false);
                    }}
                    className={`rounded-lg border px-2 py-0.5 text-[11px] font-black ${
                      recipientRole === "AM"
                        ? "border-zinc-900 bg-[#00529B] text-white"
                        : "border-zinc-300 bg-white text-zinc-700 disabled:opacity-40"
                    }`}
                  >
                    AM: {activeGroup.namaAm || "-"}
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-bold text-zinc-700">
                    <Phone className="h-3.5 w-3.5 text-[#107C41]" />
                    {currentPhone ? (
                      <span className="font-mono text-zinc-900">
                        {formatReadableWaPhone(currentPhone)}
                      </span>
                    ) : (
                      <span className="text-red-600">Nomor WA belum ada</span>
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPhoneInput(currentPhone || "");
                      setEditingPhone((v) => !v);
                    }}
                    className="inline-flex items-center gap-1 rounded border border-zinc-300 bg-white px-2 py-0.5 text-[10.5px] font-bold text-zinc-700 hover:border-zinc-900"
                  >
                    <Edit3 className="h-3 w-3" />
                    <span>{currentPhone ? "Ganti No" : "Isi No WA"}</span>
                  </button>
                  {tempadUrl && (
                    <a
                      href={tempadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#00529B] hover:underline"
                    >
                      <span>Link TemPad {recipientRole}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>

              {editingPhone && (
                <div className="flex w-full items-center gap-2 pt-1">
                  <input
                    type="text"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="h-8 flex-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 font-mono text-xs font-bold focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={savingPhone}
                    onClick={() => void handleSavePhone()}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#107C41] px-3 text-xs font-black text-white hover:bg-[#0B5A30] disabled:opacity-60"
                  >
                    {savingPhone ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    <span>Simpan</span>
                  </button>
                </div>
              )}
              {phoneNotice && (
                <p className="w-full text-[11px] font-bold text-[#00529B]">
                  {phoneNotice}
                </p>
              )}
            </div>

            {/* Checklist Pesanan */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-black uppercase text-zinc-600">
                  Pesanan yang Ditanyakan ({selectedItems.length}/{activeGroup.items.length})
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const allSelected = selectedItems.length === activeGroup.items.length;
                    const next: Record<number, boolean> = {};
                    for (const it of activeGroup.items) next[it.id] = !allSelected;
                    setSelectedIds(next);
                    setMessageEdited(false);
                  }}
                  className="text-[11px] font-extrabold text-[#00529B] hover:underline"
                >
                  {selectedItems.length === activeGroup.items.length
                    ? "Batal Pilih Semua"
                    : "Pilih Semua"}
                </button>
              </div>
              <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-zinc-300 bg-zinc-50/70 p-2">
                {activeGroup.items.map((it) => {
                  const checked = Boolean(selectedIds[it.id]);
                  return (
                    <label
                      key={it.id}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        checked
                          ? "border-[#00529B] bg-white"
                          : "border-transparent bg-transparent text-zinc-500"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleItem(it.id)}
                          className="h-3.5 w-3.5 rounded border-zinc-400 text-[#00529B]"
                        />
                        <Store className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        <span className="truncate font-bold text-zinc-900">
                          {it.kode_toko} {it.nama_toko}
                        </span>
                        <span className="font-mono font-bold text-[#00529B]">
                          {it.shipment}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-black ${
                          it.report_kind === "BATAL"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {it.toko_sub_category || it.grouping || it.report_kind}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Editor Pesan WA */}
            <div className="flex flex-1 flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="toko-wa-message"
                  className="text-[11px] font-black uppercase text-zinc-600"
                >
                  Isi Pesan WhatsApp (Bisa Diedit)
                </label>
                {messageEdited && (
                  <button
                    type="button"
                    onClick={() => setMessageEdited(false)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00529B] hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Reset Template</span>
                  </button>
                )}
              </div>
              <textarea
                id="toko-wa-message"
                rows={9}
                value={messageText}
                onChange={(e) => {
                  setMessageText(e.target.value);
                  setMessageEdited(true);
                }}
                className="w-full rounded-xl border-2 border-zinc-900 bg-white p-3 font-sans text-xs leading-relaxed text-zinc-900 focus:outline-none focus:ring-2 focus:ring-[#00529B]/25"
              />
            </div>

            <WaConfirmBanner
              pending={pendingWaConfirm}
              onConfirmed={() => {
                setPendingWaConfirm(null);
                recordSent();
                setActionNotice(
                  `Kontak konfirmasi ke ${recipientName} terverifikasi terkirim & dicatat ke audit.`
                );
              }}
              onCancelled={() => {
                setPendingWaConfirm(null);
                setActionNotice(
                  "Kontak dibatalkan (tidak dihitung sudah dihubungi)."
                );
              }}
            />

            {actionNotice && (
              <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                {actionNotice}
              </p>
            )}
          </div>
        </div>

        {/* Footer Modal */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-zinc-900 bg-zinc-50 px-4 py-3">
          <p className="text-[11px] font-semibold text-zinc-600">
            {extInstalled
              ? "Ekstensi WA terdeteksi: pesan dikirim langsung ke tab WhatsApp Web."
              : "Membuka WhatsApp via wa.me dengan pesan sudah terisi otomatis."}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopy()}
              disabled={selectedItems.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-black text-zinc-800 hover:bg-zinc-100 disabled:opacity-50"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-[#107C41]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              <span>{copied ? "Tersalin" : "Salin Pesan"}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleSendWhatsApp()}
              disabled={sendingWa || selectedItems.length === 0}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#107C41] px-4 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:bg-[#0B5A30] disabled:opacity-50"
            >
              {sendingWa ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              <span>Kirim WhatsApp ke {recipientRole}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
