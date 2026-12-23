"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Loader2,
  MessageSquareShare,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Search,
  Send,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  checkExtensionWaStatus,
  sendToOpenWaTab,
} from "@/lib/wa/extension-bridge";
import {
  buildTempadSupervisorUrl,
  DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES,
  formatReadableWaPhone,
  isOwnedByCurrentPic,
  isSystemWaTemplate,
  normalizeWaPhone,
  PENGAJUAN_FEEDBACK_VARIABLES,
  renderWaTemplate,
  type WaTemplateRecord,
} from "@/lib/wa/template-engine";
import { getStatusMonitoringPillClasses } from "@/lib/workflow-status";
import { WaConfirmBanner } from "@/components/wa/wa-confirm-banner";
import {
  logWaContactOpened,
  type PendingWaConfirmation,
} from "@/lib/wa/contact-audit";
import type { SpecialRequestItem, WorkflowNode } from "@/types/database";

type RecipientRole = "AC" | "AM";
type AcListFilter = "ALL" | "NEEDS_ACTION" | "PENDING_PIC" | "UNSENT";
export type SpecialRequestFeedbackCategory =
  | "NEEDS_ACTION"
  | "PENDING_PIC"
  | "DONE";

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
  pendingPicItems: SpecialRequestItem[];
  doneItems: SpecialRequestItem[];
  signature: string;
}

interface PicProfileMeta {
  namaPanggilan: string;
  noKantor: string;
  signatureWa: string;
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
const LAST_TEMPLATE_STORAGE_PREFIX = "ho:pengajuan_wa_last_tpl_v1:";

/**
 * Menentukan apakah status hasil proses PIC HO butuh tindak lanjut / proses ulang
 * oleh AC / Anak Toko (mis. Pesanan POD Masih Terkunci, POD Ditolak, Pembatalan Ditolak, Eskalasi).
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
 * Mengklasifikasikan status item pengajuan untuk tampilan daftar & ringkasan WA:
 * - PENDING_PIC: Belum diproses PIC (status "Belum")
 * - NEEDS_ACTION: Sudah dicek/diproses PIC tetapi butuh proses ulang / tindak lanjut AC/Toko
 * - DONE: Sudah selesai diproses PIC
 */
export function getSpecialRequestFeedbackCategory(
  item: SpecialRequestItem,
  workflowNodes: WorkflowNode[]
): SpecialRequestFeedbackCategory {
  const s = (item.status ?? "").trim().toLowerCase();
  if (!s || s === "belum") return "PENDING_PIC";
  if (isSpecialRequestNeedsAcAction(item, workflowNodes)) return "NEEDS_ACTION";
  return "DONE";
}

/**
 * Mengecek apakah item pengajuan memiliki penerima AC/AM untuk dikirim ringkasan WA.
 * Semua status (termasuk "Belum", "Pembatalan Ditolak", "Sudah Batal", dll.) diikutsertakan.
 */
export function isSpecialRequestFeedbackReady(
  item: SpecialRequestItem
): boolean {
  return Boolean(item.nama_ac?.trim() || item.nama_am?.trim());
}

function getKindShortLabel(item: SpecialRequestItem): string {
  if (item.request_kind === "REQ_BATAL") return "REQ BATAL";
  if (item.request_kind === "TIDAK_BISA_POD") return "Tidak Bisa POD";
  if (item.ac_sub_category === "DC_BELUM") return "DC Belum Kirim";
  return "Pengajuan AC";
}

function formatStatusNarrative(
  item: SpecialRequestItem,
  workflowNodes: WorkflowNode[]
): string {
  const rawStatus = item.status?.trim() || "Belum";
  const category = getSpecialRequestFeedbackCategory(item, workflowNodes);
  if (category === "PENDING_PIC") {
    return `*${rawStatus}* (Belum diproses PIC / Antrean)`;
  }
  if (category === "NEEDS_ACTION") {
    return `*${rawStatus}* (Perlu proses ulang / tindak lanjut)`;
  }
  return `*${rawStatus}* (Selesai diproses)`;
}

function formatPengajuanBullet(
  item: SpecialRequestItem,
  idx: number,
  workflowNodes: WorkflowNode[]
): string {
  const tokoLabel =
    [item.kode_toko, item.nama_toko].filter(Boolean).join(" - ") || "-";
  const kindLabel = getKindShortLabel(item);
  const konsumenPart = item.nama_konsumen ? ` | ${item.nama_konsumen}` : "";
  const kendalaPart = item.kendala?.trim()
    ? `\n   Ket: ${item.kendala.trim()}`
    : "";
  return [
    `${idx + 1}. *${item.shipment}* — ${tokoLabel}${konsumenPart}`,
    `   Pengajuan: ${kindLabel} | Status: ${formatStatusNarrative(item, workflowNodes)}${kendalaPart}`,
  ].join("\n");
}

function buildPengajuanCustomVars(params: {
  group: AcFeedbackGroup;
  selectedItems: SpecialRequestItem[];
  workflowNodes: WorkflowNode[];
}): Record<string, string> {
  const { group, selectedItems, workflowNodes } = params;
  const needsAction: SpecialRequestItem[] = [];
  const pendingPic: SpecialRequestItem[] = [];
  const doneList: SpecialRequestItem[] = [];

  for (const it of selectedItems) {
    const cat = getSpecialRequestFeedbackCategory(it, workflowNodes);
    if (cat === "NEEDS_ACTION") needsAction.push(it);
    else if (cat === "PENDING_PIC") pendingPic.push(it);
    else doneList.push(it);
  }

  const allLines = selectedItems.map((it, idx) =>
    formatPengajuanBullet(it, idx, workflowNodes)
  );
  const needsLines = needsAction.map((it, idx) =>
    formatPengajuanBullet(it, idx, workflowNodes)
  );
  const pendingLines = pendingPic.map((it, idx) =>
    formatPengajuanBullet(it, idx, workflowNodes)
  );
  const doneLines = doneList.map((it, idx) =>
    formatPengajuanBullet(it, idx, workflowNodes)
  );

  const resolvedLink = buildTempadSupervisorUrl(group.role, group.namaAc);

  return {
    nama_penerima: group.namaAc,
    jabatan_penerima: group.role,
    nama_ac: group.role === "AC" ? group.namaAc : selectedItems[0]?.nama_ac || "-",
    nama_am: group.role === "AM" ? group.namaAc : selectedItems[0]?.nama_am || "-",
    no_ac: group.role === "AC" ? group.phone || "-" : selectedItems[0]?.no_ac || "-",
    no_am: group.role === "AM" ? group.phone || "-" : selectedItems[0]?.no_am || "-",
    link_tempad: resolvedLink || "-",
    total_pesanan: selectedItems.length.toLocaleString("id-ID"),
    jumlah_belum_bisa: needsAction.length.toLocaleString("id-ID"),
    jumlah_belum_proses: pendingPic.length.toLocaleString("id-ID"),
    jumlah_selesai: doneList.length.toLocaleString("id-ID"),
    daftar_pesanan:
      allLines.length > 0 ? allLines.join("\n") : "- Belum ada pesanan dipilih -",
    daftar_belum_bisa:
      needsLines.length > 0 ? needsLines.join("\n") : "- Tidak ada -",
    daftar_belum_proses:
      pendingLines.length > 0 ? pendingLines.join("\n") : "- Tidak ada -",
    daftar_selesai:
      doneLines.length > 0 ? doneLines.join("\n") : "- Tidak ada -",
  };
}

function readSentFeedbackMap(
  tanggal: string
): Record<string, SentFeedbackRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(
      `${FEEDBACK_STORAGE_PREFIX}${tanggal}`
    );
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

function readLastFeedbackTemplateId(userKey: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const clean = (userKey || "default")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
    const raw = window.localStorage.getItem(
      `${LAST_TEMPLATE_STORAGE_PREFIX}${clean}`
    );
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function saveLastFeedbackTemplateId(userKey: string, templateId: number) {
  if (typeof window === "undefined") return;
  try {
    const clean = (userKey || "default")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_");
    window.localStorage.setItem(
      `${LAST_TEMPLATE_STORAGE_PREFIX}${clean}`,
      String(templateId)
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
  const [sentMap, setSentMap] = useState<Record<string, SentFeedbackRecord>>(
    {}
  );
  const [extInstalled, setExtInstalled] = useState(false);
  const [sendingWa, setSendingWa] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [pendingWaConfirm, setPendingWaConfirm] =
    useState<PendingWaConfirmation | null>(null);

  // State Template Dinamis + Profil PIC (sama seperti WaChatModal)
  const [templates, setTemplates] = useState<WaTemplateRecord[]>(
    DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState<number>(
    DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES[0].id
  );
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserName, setCurrentUserName] = useState<string>(picName);
  const [currentUserRole, setCurrentUserRole] = useState<string>("pic");
  const [picProfile, setPicProfile] = useState<PicProfileMeta>({
    namaPanggilan: picName,
    noKantor: "",
    signatureWa: "",
  });

  // State Editor Template Sederhana
  const [editingMode, setEditingMode] = useState<
    "none" | "create" | "edit"
  >("none");
  const [editingTemplateId, setEditingTemplateId] = useState<number | null>(null);
  const [tplNama, setTplNama] = useState("");
  const [tplIsi, setTplIsi] = useState("");
  const [tplShared, setTplShared] = useState(false);
  const [savingTpl, setSavingTpl] = useState(false);
  const [tplError, setTplError] = useState<string | null>(null);
  const tplTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const userStorageKey = currentUserId || currentUserName || picName || "default";

  // Kelompokkan semua pengajuan (termasuk status Belum) berdasarkan AC atau AM terpilih
  const acGroups = useMemo<AcFeedbackGroup[]>(() => {
    const map = new Map<string, AcFeedbackGroup>();
    for (const item of items) {
      if (!isSpecialRequestFeedbackReady(item)) continue;
      const rawName = recipientRole === "AM" ? item.nama_am : item.nama_ac;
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
          pendingPicItems: [],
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

      const cat = getSpecialRequestFeedbackCategory(item, workflowNodes);
      if (cat === "NEEDS_ACTION") {
        grp.needsActionItems.push(item);
      } else if (cat === "PENDING_PIC") {
        grp.pendingPicItems.push(item);
      } else {
        grp.doneItems.push(item);
      }
    }

    const catOrder: Record<SpecialRequestFeedbackCategory, number> = {
      NEEDS_ACTION: 0,
      PENDING_PIC: 1,
      DONE: 2,
    };

    const list = Array.from(map.values()).map((grp) => {
      grp.items.sort((a, b) => {
        const oa = catOrder[getSpecialRequestFeedbackCategory(a, workflowNodes)];
        const ob = catOrder[getSpecialRequestFeedbackCategory(b, workflowNodes)];
        if (oa !== ob) return oa - ob;
        return b.id - a.id;
      });
      grp.signature = grp.items
        .map((it) => `${it.id}:${it.status}`)
        .sort()
        .join("|");
      return grp;
    });

    list.sort((a, b) => {
      if (b.needsActionItems.length !== a.needsActionItems.length) {
        return b.needsActionItems.length - a.needsActionItems.length;
      }
      if (b.pendingPicItems.length !== a.pendingPicItems.length) {
        return b.pendingPicItems.length - a.pendingPicItems.length;
      }
      if (b.items.length !== a.items.length) {
        return b.items.length - a.items.length;
      }
      return a.namaAc.localeCompare(b.namaAc, "id");
    });

    return list;
  }, [items, workflowNodes, recipientRole]);

  // Hydrate sentMap, template pengajuan_feedback, & profil PIC saat modal dibuka
  useEffect(() => {
    if (!open) return;
    let active = true;

    Promise.resolve().then(() => {
      if (!active) return;
      setSentMap(readSentFeedbackMap(tanggal));
      setActionNotice(null);
      setPhoneFeedback(null);
      setEditingMode("none");
      setTplError(null);
      setRecipientRole(initialRecipientRole);
      if (initialRecipientKey) {
        setSelectedAcKey(
          `${initialRecipientRole}::${initialRecipientKey.trim().toUpperCase()}`
        );
      } else {
        setSelectedAcKey("");
      }
      setLoadingTemplates(true);
    });

    checkExtensionWaStatus()
      .then((res) => {
        if (active) setExtInstalled(res.extensionInstalled);
      })
      .catch(() => {
        if (active) setExtInstalled(false);
      });

    const tplReq = fetch("/api/wa/templates", { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => null);
    const profReq = fetch("/api/profile", { cache: "no-store" })
      .then((r) => r.json())
      .catch(() => null);

    Promise.all([tplReq, profReq])
      .then(([tplJson, profJson]) => {
        if (!active) return;

        let resolvedUid: string | null = null;
        let resolvedUname = picName;

        if (tplJson?.ok) {
          if (typeof tplJson.currentUserId === "string" && tplJson.currentUserId) {
            resolvedUid = tplJson.currentUserId;
            setCurrentUserId(tplJson.currentUserId);
          }
          if (
            typeof tplJson.currentUserName === "string" &&
            tplJson.currentUserName
          ) {
            resolvedUname = tplJson.currentUserName;
            setCurrentUserName(tplJson.currentUserName);
          }
          if (typeof tplJson.currentUserRole === "string" && tplJson.currentUserRole) {
            setCurrentUserRole(tplJson.currentUserRole);
          }

          const dbPengajuan = Array.isArray(tplJson.templates)
            ? (tplJson.templates as WaTemplateRecord[]).filter(
                (t) => t.kategori === "pengajuan_feedback"
              )
            : [];
          const merged = [...dbPengajuan, ...DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES];
          setTemplates(merged);

          const key = resolvedUid || resolvedUname || "default";
          const lastId = readLastFeedbackTemplateId(key);
          const exact =
            lastId != null ? merged.find((t) => t.id === lastId) : null;
          const firstOwn = merged.find((t) =>
            isOwnedByCurrentPic(t, resolvedUid, resolvedUname)
          );
          const chosen = exact || firstOwn || merged[0];
          setSelectedTemplateId(chosen.id);
        } else {
          setTemplates(DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES);
          setSelectedTemplateId(DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES[0].id);
        }

        if (profJson?.ok && profJson.myProfile) {
          const mp = profJson.myProfile;
          const pref =
            mp.preferensi && typeof mp.preferensi === "object"
              ? (mp.preferensi as Record<string, unknown>)
              : {};
          setPicProfile({
            namaPanggilan:
              (typeof mp.nama_panggilan === "string" && mp.nama_panggilan.trim()) ||
              (typeof mp.nama === "string" && mp.nama.trim()) ||
              picName,
            noKantor: typeof mp.no_kantor === "string" ? mp.no_kantor.trim() : "",
            signatureWa:
              typeof pref.signature_wa === "string" ? pref.signature_wa.trim() : "",
          });
        }
      })
      .finally(() => {
        if (active) setLoadingTemplates(false);
      });

    return () => {
      active = false;
    };
  }, [open, tanggal, initialRecipientKey, initialRecipientRole, picName]);

  const activeTemplate = useMemo(
    () =>
      templates.find((t) => t.id === selectedTemplateId) ??
      templates[0] ??
      DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES[0],
    [templates, selectedTemplateId]
  );

  // Filter daftar AC/AM di panel kiri
  const filteredAcGroups = useMemo(() => {
    const q = acSearch.trim().toLowerCase();
    return acGroups.filter((grp) => {
      if (acListFilter === "NEEDS_ACTION" && grp.needsActionItems.length === 0) {
        return false;
      }
      if (acListFilter === "PENDING_PIC" && grp.pendingPicItems.length === 0) {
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

  // Render pesan menggunakan engine template WA standar + variabel pengajuan
  const generatedMessage = useMemo(() => {
    if (!selectedGroup) return "";
    const tplBody =
      editingMode !== "none" && tplIsi.trim()
        ? tplIsi
        : activeTemplate.isi_template;
    const customVars = buildPengajuanCustomVars({
      group: selectedGroup,
      selectedItems: selectedItemsForCurrentAc,
      workflowNodes,
    });
    return renderWaTemplate(tplBody, {
      mode: "ac",
      tanggal,
      picLogin: currentUserName || picName,
      namaPanggilan: picProfile.namaPanggilan || picName,
      noKantorPic: picProfile.noKantor,
      signaturePic: picProfile.signatureWa || undefined,
      cabang: selectedGroup.cabang,
      namaAc: customVars.nama_ac,
      noAc: customVars.no_ac,
      namaAm: customVars.nama_am,
      noAm: customVars.no_am,
      customVars,
    });
  }, [
    selectedGroup,
    selectedItemsForCurrentAc,
    workflowNodes,
    activeTemplate,
    editingMode,
    tplIsi,
    tanggal,
    currentUserName,
    picName,
    picProfile,
  ]);

  const isMessageEdited = Boolean(
    customMessageDraft && customMessageDraft.base === generatedMessage
  );
  const messageText = isMessageEdited
    ? customMessageDraft!.text
    : generatedMessage;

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

  function selectTemplate(tpl: WaTemplateRecord) {
    setSelectedTemplateId(tpl.id);
    setCustomMessageDraft(null);
    setEditingMode("none");
    setTplError(null);
    saveLastFeedbackTemplateId(userStorageKey, tpl.id);
  }

  function openCreateTemplateEditor(copyFrom?: WaTemplateRecord) {
    setEditingMode("create");
    setEditingTemplateId(null);
    setTplNama(
      copyFrom
        ? `${copyFrom.nama.replace(/\s*\(Custom.*\)$/i, "")} (Custom)`
        : "Template Balasan Pengajuan"
    );
    setTplIsi(
      copyFrom
        ? copyFrom.isi_template
        : DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES[0].isi_template
    );
    setTplShared(false);
    setTplError(null);
  }

  function openEditTemplateEditor(tpl: WaTemplateRecord) {
    const canModify =
      tpl.id > 0 &&
      (isOwnedByCurrentPic(tpl, currentUserId, currentUserName) ||
        currentUserRole === "super_admin");
    if (!canModify) {
      openCreateTemplateEditor(tpl);
      return;
    }
    setEditingMode("edit");
    setEditingTemplateId(tpl.id);
    setTplNama(tpl.nama);
    setTplIsi(tpl.isi_template);
    setTplShared(Boolean(tpl.is_shared));
    setTplError(null);
  }

  function insertVariableAtCursor(variableLabel: string) {
    const el = tplTextareaRef.current;
    if (!el) {
      setTplIsi((prev) => `${prev}${prev.endsWith(" ") || !prev ? "" : " "}${variableLabel}`);
      return;
    }
    const start = el.selectionStart ?? tplIsi.length;
    const end = el.selectionEnd ?? tplIsi.length;
    const next =
      tplIsi.slice(0, start) + variableLabel + tplIsi.slice(end);
    setTplIsi(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const pos = start + variableLabel.length;
      el.setSelectionRange(pos, pos);
    });
  }

  async function handleSaveTemplate() {
    const nama = tplNama.trim();
    const isi = tplIsi.trim();
    if (nama.length < 2 || isi.length < 5) {
      setTplError("Nama template minimal 2 huruf dan isi minimal 5 karakter.");
      return;
    }
    setSavingTpl(true);
    setTplError(null);
    try {
      const isEdit = editingMode === "edit" && editingTemplateId != null && editingTemplateId > 0;
      const res = await fetch(
        isEdit ? `/api/wa/templates/${editingTemplateId}` : "/api/wa/templates",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            nama,
            kategori: "pengajuan_feedback",
            isi_template: isi,
            auto_rule: "manual",
            is_shared: tplShared,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.template) {
        throw new Error(
          data?.detail || data?.error || "Gagal menyimpan template pengajuan."
        );
      }
      const saved = data.template as WaTemplateRecord;
      setTemplates((prev) => {
        const dbOnly = prev.filter((t) => t.id > 0 && t.id !== saved.id);
        return [saved, ...dbOnly, ...DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES];
      });
      setSelectedTemplateId(saved.id);
      saveLastFeedbackTemplateId(userStorageKey, saved.id);
      setEditingMode("none");
      setCustomMessageDraft(null);
      setActionNotice(`Template "${saved.nama}" berhasil disimpan.`);
    } catch (err) {
      setTplError(
        err instanceof Error ? err.message : "Gagal menyimpan template WA."
      );
    } finally {
      setSavingTpl(false);
    }
  }

  async function handleDeleteTemplate(tpl: WaTemplateRecord) {
    if (tpl.id <= 0) return;
    setSavingTpl(true);
    setTplError(null);
    try {
      const res = await fetch(`/api/wa/templates/${tpl.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Gagal menghapus template.");
      }
      setTemplates((prev) => {
        const next = prev.filter((t) => t.id !== tpl.id);
        return next.length > 0 ? next : DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES;
      });
      if (selectedTemplateId === tpl.id) {
        setSelectedTemplateId(DEFAULT_PENGAJUAN_FEEDBACK_TEMPLATES[0].id);
      }
      setEditingMode("none");
      setActionNotice(`Template "${tpl.nama}" dihapus.`);
    } catch (err) {
      setTplError(
        err instanceof Error ? err.message : "Gagal menghapus template."
      );
    } finally {
      setSavingTpl(false);
    }
  }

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

  function applyQuickSelection(
    mode: "ALL" | "NEEDS_ACTION" | "PENDING_PIC" | "DONE"
  ) {
    if (!selectedGroup) return;
    const nextIds =
      mode === "ALL"
        ? selectedGroup.items.map((i) => i.id)
        : mode === "NEEDS_ACTION"
          ? selectedGroup.needsActionItems.map((i) => i.id)
          : mode === "PENDING_PIC"
            ? selectedGroup.pendingPicItems.map((i) => i.id)
            : selectedGroup.doneItems.map((i) => i.id);
    setSelectedIdsByAc((prev) => ({
      ...prev,
      [selectedGroup.key]: nextIds,
    }));
  }

  async function handleSavePhone() {
    if (!selectedGroup) return;
    const raw = currentPhoneValue.trim();
    if (!raw) {
      setPhoneFeedback(
        `Masukkan nomor WhatsApp ${selectedGroup.role} terlebih dahulu.`
      );
      return;
    }
    setSavingPhone(true);
    setPhoneFeedback(null);
    try {
      const payload =
        selectedGroup.role === "AM"
          ? {
              scope: "am",
              cabang:
                selectedGroup.cabang !== "-" ? selectedGroup.cabang : undefined,
              namaAm: selectedGroup.namaAc,
              phone: raw,
            }
          : {
              scope: "ac",
              cabang:
                selectedGroup.cabang !== "-" ? selectedGroup.cabang : undefined,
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
        throw new Error(
          data.error || `Gagal menyimpan nomor WhatsApp ${selectedGroup.role}.`
        );
      }
      setPhoneFeedback(
        `Nomor WA ${selectedGroup.role} tersimpan bersama untuk semua PIC.`
      );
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
        `Nomor WhatsApp untuk ${selectedGroup.role} ${selectedGroup.namaAc} masih kosong. Isi nomor WA terlebih dahulu atau gunakan tombol Salin Pesan.`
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
      const logged = await logWaContactOpened({
        tanggal,
        targetRole: selectedGroup.role,
        targetName: selectedGroup.namaAc,
        cabang: selectedGroup.cabang,
        phone: normalized,
        shipments: selectedItemsForCurrentAc.map((i) => i.shipment),
        shipmentCount: selectedItemsForCurrentAc.length,
        sourceMenu: "pengajuan",
        initialStatus: "OPENED",
      });
      setPendingWaConfirm({
        logId: logged.id,
        targetRole: selectedGroup.role,
        targetName: selectedGroup.namaAc,
        cabang: selectedGroup.cabang,
        shipmentCount: selectedItemsForCurrentAc.length,
        openedAt: new Date().toISOString(),
      });
      setActionNotice(
        `Tab WhatsApp untuk ${selectedGroup.namaAc} dibuka. Setelah menekan Kirim di WhatsApp, klik 'Ya, Sudah Terkirim' di bawah.`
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
      setActionNotice(
        `Pesan feedback untuk ${selectedGroup.namaAc} disalin ke clipboard.`
      );
      window.setTimeout(() => setCopiedMsg(false), 1800);
    } catch {
      setActionNotice(
        "Gagal menyalin pesan otomatis. Pilih teks lalu tekan Ctrl+C."
      );
    }
  }

  if (!open) return null;

  const totalNeedsActionAcs = acGroups.filter(
    (g) => g.needsActionItems.length > 0
  ).length;
  const totalPendingPicAcs = acGroups.filter(
    (g) => g.pendingPicItems.length > 0
  ).length;
  const totalSentAcs = acGroups.filter(
    (g) => sentMap[g.key]?.signature === g.signature
  ).length;

  const canEditActiveTemplate =
    activeTemplate.id > 0 &&
    (isOwnedByCurrentPic(activeTemplate, currentUserId, currentUserName) ||
      currentUserRole === "super_admin");

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-2 backdrop-blur-xs sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Kirim Feedback Batch ke AC/AM via WhatsApp"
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
                Chat Balik WA ke AC / AM (Semua Status Pengajuan)
              </h2>
              <p className="text-[11px] font-semibold text-blue-100">
                Gabung semua status per {recipientRole}:{" "}
                <span className="text-[#FFD100]">Perlu Proses Ulang</span>,{" "}
                <span className="text-sky-200">Belum Diproses PIC</span> &amp;{" "}
                <span className="text-emerald-200">Selesai</span> ({acGroups.length}{" "}
                {recipientRole} • {totalSentAcs} sudah di-WA)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal feedback AC"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border-2 border-zinc-900 bg-white text-zinc-900 hover:bg-red-50 hover:text-red-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {acGroups.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
            <Users className="h-10 w-10 text-zinc-300" aria-hidden="true" />
            <p className="text-base font-black text-zinc-800">
              Belum ada data pengajuan yang memiliki nama AC atau AM
            </p>
            <p className="max-w-md text-xs font-medium text-zinc-500">
              Daftar AC/AM muncul otomatis begitu ada pengajuan masuk (baik yang
              masih berstatus <strong>Belum</strong> maupun yang sudah diproses
              PIC).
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
                        label: `Ulang (${totalNeedsActionAcs})`,
                      },
                      {
                        id: "PENDING_PIC",
                        label: `Belum (${totalPendingPicAcs})`,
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
                      className={`h-7 rounded-lg border px-2 text-[10.5px] font-black transition cursor-pointer ${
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
                    Tidak ada {recipientRole} cocok dengan filter.
                  </p>
                ) : (
                  filteredAcGroups.map((grp) => {
                    const isSelected = selectedGroup?.key === grp.key;
                    const sentRec = sentMap[grp.key];
                    const isSentUpToDate = sentRec?.signature === grp.signature;
                    const hasNewUpdateAfterSent =
                      Boolean(sentRec) && !isSentUpToDate;
                    const resolvedPhone = phoneOverrides[grp.key] ?? grp.phone;

                    return (
                      <button
                        key={grp.key}
                        type="button"
                        onClick={() => {
                          setSelectedAcKey(grp.key);
                          setActionNotice(null);
                          setPhoneFeedback(null);
                        }}
                        className={`w-full rounded-xl border-2 p-2.5 text-left transition cursor-pointer ${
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
                              {grp.needsActionItems.length} Ulang
                            </span>
                          )}
                          {grp.pendingPicItems.length > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-md border border-sky-300 bg-sky-50 px-1.5 py-0.5 text-[10px] font-black text-sky-900">
                              <Clock className="h-2.5 w-2.5" />
                              {grp.pendingPicItems.length} Belum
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

            {/* Panel Kanan: Checklist Pesanan, Template Simpel & Preview Pesan WA */}
            {selectedGroup && (
              <div className="flex min-h-0 flex-col bg-white lg:col-span-8">
                {/* Bar Info AC/AM & Input Nomor WA */}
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
                      title={`Simpan nomor WA ${selectedGroup.role} ke database agar bisa dipakai semua PIC`}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-[11px] font-black text-zinc-900 hover:bg-[#FFF8D6] disabled:opacity-50 cursor-pointer"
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

                {/* Body Scrollable */}
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
                  {/* Checklist Pesanan */}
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
                          className="rounded-md border border-zinc-300 bg-white px-2 py-0.5 text-[10.5px] font-bold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                        >
                          Semua ({selectedGroup.items.length})
                        </button>
                        {selectedGroup.needsActionItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => applyQuickSelection("NEEDS_ACTION")}
                            className="rounded-md border border-orange-300 bg-orange-50 px-2 py-0.5 text-[10.5px] font-extrabold text-orange-800 hover:bg-orange-100 cursor-pointer"
                          >
                            Perlu Proses Ulang ({selectedGroup.needsActionItems.length})
                          </button>
                        )}
                        {selectedGroup.pendingPicItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => applyQuickSelection("PENDING_PIC")}
                            className="rounded-md border border-sky-300 bg-sky-50 px-2 py-0.5 text-[10.5px] font-extrabold text-sky-900 hover:bg-sky-100 cursor-pointer"
                          >
                            Belum Diproses ({selectedGroup.pendingPicItems.length})
                          </button>
                        )}
                        {selectedGroup.doneItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => applyQuickSelection("DONE")}
                            className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                          >
                            Sudah Selesai ({selectedGroup.doneItems.length})
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="max-h-40 space-y-1 overflow-y-auto pr-1">
                      {selectedGroup.items.map((item) => {
                        const checked = selectedIdsForCurrentAc.includes(item.id);
                        const cat = getSpecialRequestFeedbackCategory(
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
                                ? cat === "NEEDS_ACTION"
                                  ? "border-orange-300 bg-orange-50/70"
                                  : cat === "PENDING_PIC"
                                    ? "border-sky-300 bg-sky-50/50"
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
                              {item.status || "Belum"}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Pemilih Template WA Simpel & Dapat Diubah */}
                  <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50/60 p-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-zinc-700">
                          <Sparkles className="h-3.5 w-3.5 text-[#00529B]" />
                          Template Pesan:
                        </span>
                        {loadingTemplates ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-zinc-500" />
                        ) : (
                          templates.map((tpl) => {
                            const isActive = activeTemplate.id === tpl.id;
                            const isOwn = isOwnedByCurrentPic(
                              tpl,
                              currentUserId,
                              currentUserName
                            );
                            const isSys = isSystemWaTemplate(tpl);
                            return (
                              <button
                                key={tpl.id}
                                type="button"
                                onClick={() => selectTemplate(tpl)}
                                className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-black transition cursor-pointer ${
                                  isActive
                                    ? "border-zinc-900 bg-[#00529B] text-white"
                                    : "border-zinc-300 bg-white text-zinc-700 hover:bg-zinc-100"
                                }`}
                              >
                                <span>{tpl.nama}</span>
                                <span
                                  className={`rounded px-1 text-[9px] font-extrabold ${
                                    isActive
                                      ? "bg-white/20 text-white"
                                      : isOwn
                                        ? "bg-blue-50 text-[#00529B]"
                                        : isSys
                                          ? "bg-zinc-100 text-zinc-600"
                                          : "bg-amber-50 text-amber-800"
                                  }`}
                                >
                                  {isOwn ? "Saya" : isSys ? "Bawaan" : "Tim"}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            editingMode === "none"
                              ? openEditTemplateEditor(activeTemplate)
                              : setEditingMode("none")
                          }
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-zinc-900 bg-white px-2 text-[10.5px] font-black text-zinc-900 hover:bg-[#FFF8D6] cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>
                            {editingMode !== "none"
                              ? "Tutup Editor"
                              : canEditActiveTemplate
                                ? "Ubah Template"
                                : "Salin & Ubah"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openCreateTemplateEditor()}
                          className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#00529B] bg-blue-50 px-2 text-[10.5px] font-black text-[#00529B] hover:bg-blue-100 cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                          <span>Template Baru</span>
                        </button>
                      </div>
                    </div>

                    {/* Panel Editor Template Simpel + Variabel Siap Pakai */}
                    {editingMode !== "none" && (
                      <div className="space-y-2 rounded-xl border-2 border-zinc-900 bg-white p-3 shadow-[3px_3px_0px_#18181B]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-black text-zinc-900">
                            {editingMode === "edit"
                              ? "Ubah Template Balasan Pengajuan"
                              : "Buat Template Balasan Baru"}
                          </span>
                          <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-zinc-700">
                            <input
                              type="checkbox"
                              checked={tplShared}
                              onChange={(e) => setTplShared(e.target.checked)}
                              className="h-3.5 w-3.5 accent-[#00529B]"
                            />
                            <span>Bagikan ke semua PIC</span>
                          </label>
                        </div>

                        <input
                          type="text"
                          value={tplNama}
                          onChange={(e) => setTplNama(e.target.value)}
                          placeholder="Nama template (contoh: Balasan Batal & POD Simpel)"
                          className="h-8 w-full rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 text-xs font-bold text-zinc-900 focus:border-[#00529B] focus:bg-white focus:outline-none"
                        />

                        {/* Variabel Siap Pakai (1-Klik Sisipkan) */}
                        <div className="space-y-1">
                          <p className="text-[10.5px] font-bold text-zinc-500">
                            Klik variabel di bawah untuk menyisipkan otomatis ke
                            isi template:
                          </p>
                          <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto rounded-lg border border-zinc-200 bg-zinc-50 p-1.5">
                            {PENGAJUAN_FEEDBACK_VARIABLES.map((v) => (
                              <button
                                key={v.key}
                                type="button"
                                title={v.description}
                                onClick={() => insertVariableAtCursor(v.label)}
                                className="rounded border border-blue-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#00529B] hover:border-[#00529B] hover:bg-blue-50 cursor-pointer"
                              >
                                {v.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <textarea
                          ref={tplTextareaRef}
                          rows={6}
                          value={tplIsi}
                          onChange={(e) => setTplIsi(e.target.value)}
                          placeholder="Tulis template WA dengan variabel seperti {{sapaan}}, {{nama_penerima}}, {{daftar_pesanan}}, {{signature_pic}}..."
                          className="w-full rounded-lg border border-zinc-300 bg-white p-2.5 font-mono text-[11.5px] leading-relaxed text-zinc-900 focus:border-[#00529B] focus:outline-none"
                        />

                        {tplError && (
                          <p className="rounded-lg border border-red-300 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold text-red-700">
                            {tplError}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            {editingMode === "edit" &&
                              editingTemplateId != null &&
                              editingTemplateId > 0 && (
                                <button
                                  type="button"
                                  disabled={savingTpl}
                                  onClick={() =>
                                    void handleDeleteTemplate(activeTemplate)
                                  }
                                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2.5 text-[11px] font-black text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  <span>Hapus</span>
                                </button>
                              )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMode("none");
                                setTplError(null);
                              }}
                              className="inline-flex h-7 items-center rounded-lg border border-zinc-300 bg-white px-2.5 text-[11px] font-bold text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              disabled={savingTpl}
                              onClick={() => void handleSaveTemplate()}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#00529B] px-3 text-[11px] font-black text-white hover:bg-[#003E78] disabled:opacity-50 cursor-pointer"
                            >
                              {savingTpl ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Save className="h-3 w-3" />
                              )}
                              <span>Simpan Template</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Preview / Edit Langsung Pesan WhatsApp Siap Kirim */}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-black uppercase tracking-wide text-zinc-600">
                        Pratinjau &amp; Edit Pesan Siap Kirim
                      </span>
                      {isMessageEdited && (
                        <button
                          type="button"
                          onClick={() => setCustomMessageDraft(null)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00529B] hover:underline cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Reset ke Hasil Template</span>
                        </button>
                      )}
                    </div>

                    <textarea
                      rows={9}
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

                  <WaConfirmBanner
                    pending={pendingWaConfirm}
                    onConfirmed={() => {
                      setPendingWaConfirm(null);
                      if (selectedGroup) {
                        markGroupAsSent(
                          selectedGroup,
                          selectedItemsForCurrentAc.length
                        );
                      }
                      setActionNotice(
                        `Kontak WA ke ${selectedGroup?.namaAc ?? "AC"} terkonfirmasi terkirim & tercatat di audit.`
                      );
                    }}
                    onCancelled={() => {
                      setPendingWaConfirm(null);
                      setActionNotice(
                        "Kontak WA dibatalkan (belum dihitung terkirim)."
                      );
                    }}
                  />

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
                        Membuka WhatsApp via <code className="font-mono">wa.me</code>{" "}
                        atau salin pesan langsung
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={selectedItemsForCurrentAc.length === 0}
                      onClick={() => void handleCopyMessage()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#FFF8D6] disabled:opacity-50 cursor-pointer"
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
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#107C41] px-4 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] transition hover:bg-[#0B5A30] disabled:opacity-50 cursor-pointer"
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
