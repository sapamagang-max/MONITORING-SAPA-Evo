"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  CopyPlus,
  ExternalLink,
  Globe,
  HelpCircle,
  History,
  Link2,
  Loader2,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Save,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { MonitoringTicket, StoreGroupDetail } from "@/types/database";
import type { DashboardFilters } from "@/components/dashboard/filter-bar";
import { AlertBanner } from "@/components/ui/alert-banner";
import { WaConfirmBanner } from "@/components/wa/wa-confirm-banner";
import {
  logWaContactOpened,
  type PendingWaConfirmation,
} from "@/lib/wa/contact-audit";
import type { FriendlyError } from "@/lib/error-messages";
import {
  checkExtensionWaStatus,
  openOrFocusWaTab,
  SAPA_EXTENSION_STORE_URL,
  sendToOpenWaTab,
  subscribeExtensionReady,
  type ExtensionWaStatus,
} from "@/lib/wa/extension-bridge";
import {
  buildTempadSupervisorUrl,
  buildTempadTokoUrl,
  DEFAULT_LOCAL_TEMPLATES,
  formatReadableWaPhone,
  isOwnedByCurrentPic,
  isSystemWaTemplate,
  normalizeWaPhone,
  readLastUsedWaTemplateId,
  renderWaTemplate,
  resolveLastUsedWaTemplate,
  saveLastUsedWaTemplateId,
  WA_TEMPLATE_VARIABLES,
  type WaContextData,
  type WaTemplateKategori,
  type WaTemplateRecord,
} from "@/lib/wa/template-engine";

export interface WaChatTarget {
  mode: "ac" | "store" | "ticket";
  cabang: string;
  namaAc: string;
  noAc?: string | null;
  namaAm?: string | null;
  noAm?: string | null;
  kodeToko?: string | null;
  namaToko?: string | null;
  noToko?: string | null;
  totalToko?: number;
  totalShipment?: number;
  totalPending?: number;
  totalSelesai?: number;
  jumlahDs?: number;
  jumlahReg?: number;
  slaTerberat?: string | null;
  tarikanTerbaru?: string | null;
  preloadedStores?: StoreGroupDetail[];
  ticket?: MonitoringTicket | null;
}

export interface ContactPhoneUpdatedPayload {
  scope: "ac" | "am" | "toko";
  cabang: string;
  namaAc: string;
  namaAm: string | null;
  kodeToko: string | null;
  phone: string;
  updatedBy: string;
  updatedStoresCount: number;
  updatedTicketsCount: number;
}

interface WaChatModalProps {
  target: WaChatTarget | null;
  filters: DashboardFilters;
  hideSampaiTujuan?: boolean;
  userId?: string;
  userName: string;
  picDisplayName?: string;
  picOfficePhone?: string | null;
  picSignature?: string | null;
  contactedInfo?: { at: string; by: string; count: number } | null;
  onContacted?: (target: WaChatTarget) => void;
  onContactUpdated?: (payload: ContactPhoneUpdatedPayload) => void;
  onClose: () => void;
}

const VARIABLE_GROUPS: Array<
  "Waktu & Sapaan" | "Kontak & Lokasi" | "Angka Rekap" | "Daftar & Detail"
> = ["Waktu & Sapaan", "Kontak & Lokasi", "Angka Rekap", "Daftar & Detail"];

function isMobileBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function WaChatModal({
  target,
  filters,
  hideSampaiTujuan = true,
  userId,
  userName,
  picDisplayName,
  picOfficePhone = null,
  picSignature = null,
  contactedInfo = null,
  onContacted,
  onContactUpdated,
  onClose,
}: WaChatModalProps) {
  if (!target) return null;

  const modalKey = [
    target.mode,
    target.cabang,
    target.namaAc,
    target.kodeToko ?? "",
    target.ticket?.id ?? "",
    hideSampaiTujuan ? "1" : "0",
  ].join("|");

  return (
    <WaChatModalInner
      key={modalKey}
      target={target}
      filters={filters}
      hideSampaiTujuan={hideSampaiTujuan}
      initialUserId={userId}
      userName={userName}
      picDisplayName={picDisplayName}
      picOfficePhone={picOfficePhone}
      picSignature={picSignature}
      contactedInfo={contactedInfo}
      onContacted={onContacted}
      onContactUpdated={onContactUpdated}
      onClose={onClose}
    />
  );
}

function WaChatModalInner({
  target,
  filters,
  hideSampaiTujuan,
  initialUserId,
  userName,
  picDisplayName,
  picOfficePhone = null,
  picSignature = null,
  contactedInfo = null,
  onContacted,
  onContactUpdated,
  onClose,
}: {
  target: WaChatTarget;
  filters: DashboardFilters;
  hideSampaiTujuan: boolean;
  initialUserId?: string;
  userName: string;
  picDisplayName?: string;
  picOfficePhone?: string | null;
  picSignature?: string | null;
  contactedInfo?: { at: string; by: string; count: number } | null;
  onContacted?: (target: WaChatTarget) => void;
  onContactUpdated?: (payload: ContactPhoneUpdatedPayload) => void;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const pressedOutsideRef = useRef(false);
  const titleId = useId();
  const templateTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [activeTab, setActiveTab] = useState<"compose" | "templates">("compose");
  const [showBeginnerGuide, setShowBeginnerGuide] = useState(false);

  const [stores, setStores] = useState<StoreGroupDetail[]>(
    target.preloadedStores ?? []
  );
  const [loadingContext, setLoadingContext] = useState(
    target.mode !== "ticket" && !target.preloadedStores
  );
  const [latestPullJam, setLatestPullJam] = useState<string | null>(
    target.tarikanTerbaru ?? target.ticket?.latest_pull_jam ?? null
  );

  // Identitas PIC aktif untuk kepemilikan template pribadi & share
  const [currentUserId, setCurrentUserId] = useState<string | null>(
    initialUserId ?? null
  );
  const [currentUserName, setCurrentUserName] = useState<string>(userName);
  const [currentUserRole, setCurrentUserRole] = useState<string>("pic");

  const userStorageKey = currentUserId || currentUserName || "default";

  const [templates, setTemplates] = useState<WaTemplateRecord[]>(
    DEFAULT_LOCAL_TEMPLATES
  );
  const [tableMissing, setTableMissing] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number>(() => {
    const localLast = readLastUsedWaTemplateId(initialUserId || userName || "default");
    return localLast ?? DEFAULT_LOCAL_TEMPLATES[0].id;
  });
  const [usedLastTemplateBadge, setUsedLastTemplateBadge] = useState(false);

  const [customMessage, setCustomMessage] = useState<string | null>(null);
  const [activeContactScope, setActiveContactScope] = useState<"ac" | "toko" | "am">(() => {
    if (target.noAc?.trim()) return "ac";
    if (target.noToko?.trim()) return "toko";
    if (target.noAm?.trim()) return "am";
    return "ac";
  });
  const [savedPhones, setSavedPhones] = useState<{ ac: string; toko: string; am: string }>(() => ({
    ac: target.noAc ?? "",
    toko: target.noToko ?? "",
    am: target.noAm ?? "",
  }));
  const [phoneInput, setPhoneInput] = useState<string>(
    () => target.noAc || target.noToko || target.noAm || ""
  );
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [savingContact, setSavingContact] = useState(false);
  const [contactSaveSuccess, setContactSaveSuccess] = useState<string | null>(null);

  const [extStatus, setExtStatus] = useState<ExtensionWaStatus | null>(null);
  const [checkingExt, setCheckingExt] = useState(true);

  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{
    variant: "success" | "warning" | "error" | "info";
    title: string;
    detail?: string;
    showDirectFallback?: boolean;
  } | null>(null);
  const [pendingWaConfirm, setPendingWaConfirm] =
    useState<PendingWaConfirmation | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);
  const [copiedRawTpl, setCopiedRawTpl] = useState(false);

  // Editor Template Pribadi & Bagikan
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [tplNama, setTplNama] = useState("");
  const [tplKategori, setTplKategori] =
    useState<WaTemplateKategori>("ac_followup");
  const [tplIsShared, setTplIsShared] = useState<boolean>(false);
  const [tplBody, setTplBody] = useState("");
  const [savingTpl, setSavingTpl] = useState(false);
  const [togglingShareId, setTogglingShareId] = useState<number | null>(null);
  const [tplError, setTplError] = useState<FriendlyError | null>(null);
  const [tplSuccess, setTplSuccess] = useState<string | null>(null);

  // Buka native <dialog> via showModal() (Modern Web Guidance)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      dialog.showModal();
    }
  }, []);

  // Safari fallback untuk light-dismiss klik di luar dialog (closedby="any")
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const onDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close();
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  // Cek status ekstensi WhatsApp Web secara diam-diam (tanpa memblokir orang awam)
  useEffect(() => {
    let active = true;
    const syncStatus = () => {
      void checkExtensionWaStatus()
        .then((status) => {
          if (active) setExtStatus(status);
        })
        .finally(() => {
          if (active) setCheckingExt(false);
        });
    };

    syncStatus();
    const unsubReady = subscribeExtensionReady(() => syncStatus());
    const onFocus = () => syncStatus();
    const onVisChange = () => {
      if (document.visibilityState === "visible") syncStatus();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisChange);

    return () => {
      active = false;
      unsubReady();
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisChange);
    };
  }, []);

  // Simpan pilihan template terakhir yang dipakai PIC (localStorage + sinkron server)
  const rememberLastUsedTemplate = useCallback(
    (templateId: number, explicitUserKey?: string) => {
      const key = explicitUserKey || userStorageKey;
      saveLastUsedWaTemplateId(key, templateId);
      if (templateId > 0) {
        void fetch("/api/wa/templates/last-used", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ templateId }),
        }).catch(() => {});
      }
    },
    [userStorageKey]
  );

  // Muat daftar template + data detail toko/shipment
  useEffect(() => {
    let active = true;

    const templateReq = fetch("/api/wa/templates", { cache: "no-store" })
      .then((res) => res.json())
      .catch(() => null);

    const shouldFetchDetail =
      target.mode !== "ticket" && !target.preloadedStores;

    let detailReq: Promise<Record<string, unknown> | null> =
      Promise.resolve(null);

    if (shouldFetchDetail) {
      const params = new URLSearchParams({
        mode: target.mode === "store" ? "store" : "ac",
        tanggal: filters.tanggal,
        tipe: filters.tipe,
        jam: filters.jam,
        sla: filters.sla,
        status: filters.status,
        pic: filters.pic,
        cabang: target.cabang,
        hideSampaiTujuan: hideSampaiTujuan ? "1" : "0",
      });
      if (target.mode === "ac") params.set("nama_ac", target.namaAc);
      if (target.mode === "store" && target.kodeToko) {
        params.set("kode_toko", target.kodeToko);
      }
      detailReq = fetch(`/api/monitoring/group-detail?${params.toString()}`)
        .then((res) => res.json())
        .catch(() => null);
    }

    Promise.all([templateReq, detailReq])
      .then(([tplJson, detailJson]) => {
        if (!active) return;

        let loadedTemplates = DEFAULT_LOCAL_TEMPLATES;
        let resolvedUid = initialUserId ?? null;
        let resolvedUname = userName;
        let serverLastId: number | null = null;

        if (tplJson?.ok) {
          if (Array.isArray(tplJson.templates) && tplJson.templates.length > 0) {
            const monitoringOnly = (tplJson.templates as WaTemplateRecord[]).filter(
              (t) => t.kategori !== "pengajuan_feedback"
            );
            loadedTemplates =
              monitoringOnly.length > 0 ? monitoringOnly : DEFAULT_LOCAL_TEMPLATES;
            setTemplates(loadedTemplates);
          } else if (Array.isArray(tplJson.templates)) {
            setTemplates(DEFAULT_LOCAL_TEMPLATES);
          }
          setTableMissing(Boolean(tplJson.tableMissing));
          if (typeof tplJson.currentUserId === "string" && tplJson.currentUserId) {
            resolvedUid = tplJson.currentUserId;
            setCurrentUserId(tplJson.currentUserId);
          }
          if (typeof tplJson.currentUserName === "string" && tplJson.currentUserName) {
            resolvedUname = tplJson.currentUserName;
            setCurrentUserName(tplJson.currentUserName);
          }
          if (typeof tplJson.currentUserRole === "string" && tplJson.currentUserRole) {
            setCurrentUserRole(tplJson.currentUserRole);
          }
          if (typeof tplJson.lastUsedTemplateId === "number") {
            serverLastId = tplJson.lastUsedTemplateId;
          }
        }

        if (detailJson?.ok && Array.isArray(detailJson.stores)) {
          const loadedStores = detailJson.stores as StoreGroupDetail[];
          setStores(loadedStores);
          if (detailJson.latestPullJam) {
            setLatestPullJam(String(detailJson.latestPullJam));
          }
          const firstStore = loadedStores[0];
          setSavedPhones((prev) => ({
            ac: firstStore?.no_ac || prev.ac || "",
            toko: firstStore?.no_toko || prev.toko || "",
            am: firstStore?.no_am || prev.am || "",
          }));
          setPhoneInput((prev) => {
            if (prev.trim()) return prev;
            return firstStore?.no_ac || firstStore?.no_toko || firstStore?.no_am || "";
          });
        }

        // Pilih berdasarkan TEMPLATE TERAKHIR YANG DIPAKAI (tanpa rekomendasi otomatis!)
        const localLastId =
          readLastUsedWaTemplateId(resolvedUid || resolvedUname || "default") ??
          readLastUsedWaTemplateId(userName || "default");
        const preferredId = localLastId ?? serverLastId;

        const resolved = resolveLastUsedWaTemplate(
          loadedTemplates,
          preferredId,
          resolvedUid,
          resolvedUname
        );
        setSelectedTemplateId(resolved.template.id);
        setUsedLastTemplateBadge(resolved.isLastUsed);
      })
      .finally(() => {
        if (active) setLoadingContext(false);
      });

    return () => {
      active = false;
    };
  }, [target, filters, hideSampaiTujuan, initialUserId, userName]);

  // Pengelompokan Template: Pribadi Saya | Dibagikan PIC Lain | Bawaan Sistem
  const groupedTemplates = useMemo(() => {
    const myTemplates: WaTemplateRecord[] = [];
    const sharedByOthers: WaTemplateRecord[] = [];
    const systemTemplates: WaTemplateRecord[] = [];

    for (const tpl of templates) {
      if (isOwnedByCurrentPic(tpl, currentUserId, currentUserName)) {
        myTemplates.push(tpl);
      } else if (isSystemWaTemplate(tpl)) {
        systemTemplates.push(tpl);
      } else {
        sharedByOthers.push(tpl);
      }
    }

    return { myTemplates, sharedByOthers, systemTemplates };
  }, [templates, currentUserId, currentUserName]);

  // Daftar nomor kontak cepat (AC, Toko, AM) agar orang awam tinggal 1-klik atau perbarui nomor bersama
  const quickContacts = useMemo(() => {
    const firstStore = stores[0];
    const items: Array<{ key: "ac" | "toko" | "am"; role: string; name: string; phone: string }> = [];
    const acPhone = savedPhones.ac || target.noAc || firstStore?.no_ac || "";
    const amPhone = savedPhones.am || target.noAm || firstStore?.no_am || "";
    const tokoPhone = savedPhones.toko || target.noToko || firstStore?.no_toko || "";
    const resolvedKodeToko = target.kodeToko ?? firstStore?.kode_toko ?? "";
    const resolvedNamaAm = target.namaAm ?? firstStore?.nama_am ?? "";

    if (target.namaAc?.trim()) {
      items.push({
        key: "ac",
        role: "AC",
        name: target.namaAc,
        phone: acPhone.trim(),
      });
    }
    if (resolvedKodeToko.trim() || tokoPhone.trim()) {
      items.push({
        key: "toko",
        role: "Toko",
        name: resolvedKodeToko || "Toko",
        phone: tokoPhone.trim(),
      });
    }
    if (resolvedNamaAm.trim() || amPhone.trim()) {
      items.push({
        key: "am",
        role: "AM",
        name: resolvedNamaAm || "AM",
        phone: amPhone.trim(),
      });
    }
    return items;
  }, [target, stores, savedPhones]);

  const waContext: WaContextData = useMemo(
    () => ({
      mode: target.mode,
      tanggal: filters.tanggal,
      tarikanTerbaru: latestPullJam,
      picLogin: currentUserName,
      namaPanggilan: picDisplayName ?? null,
      noKantorPic: picOfficePhone ?? null,
      signaturePic: picSignature ?? null,
      cabang: target.cabang,
      namaAc: target.namaAc,
      noAc:
        activeContactScope === "ac"
          ? phoneInput.trim() || savedPhones.ac || target.noAc || stores[0]?.no_ac || null
          : savedPhones.ac || target.noAc || stores[0]?.no_ac || null,
      namaAm: target.namaAm ?? stores[0]?.nama_am ?? null,
      noAm:
        activeContactScope === "am"
          ? phoneInput.trim() || savedPhones.am || target.noAm || stores[0]?.no_am || null
          : savedPhones.am || target.noAm || stores[0]?.no_am || null,
      kodeToko: target.kodeToko ?? stores[0]?.kode_toko ?? null,
      namaToko: target.namaToko ?? stores[0]?.nama_toko ?? null,
      noToko:
        activeContactScope === "toko"
          ? phoneInput.trim() || savedPhones.toko || target.noToko || stores[0]?.no_toko || null
          : savedPhones.toko || target.noToko || stores[0]?.no_toko || null,
      totalToko: target.totalToko,
      totalShipment: target.totalShipment,
      totalPending: target.totalPending,
      totalSelesai: target.totalSelesai,
      jumlahDs: target.jumlahDs,
      jumlahReg: target.jumlahReg,
      slaTerberat: target.slaTerberat,
      stores,
      ticket: target.ticket ?? null,
    }),
    [
      target,
      filters.tanggal,
      latestPullJam,
      currentUserName,
      picDisplayName,
      picOfficePhone,
      picSignature,
      activeContactScope,
      savedPhones,
      phoneInput,
      stores,
    ]
  );

  const activeTemplate = useMemo(
    () =>
      templates.find((t) => t.id === selectedTemplateId) ??
      templates[0] ??
      DEFAULT_LOCAL_TEMPLATES[0],
    [templates, selectedTemplateId]
  );

  const renderedAutoMessage = useMemo(
    () => renderWaTemplate(activeTemplate.isi_template, waContext),
    [activeTemplate.isi_template, waContext]
  );

  const finalMessage =
    customMessage !== null ? customMessage : renderedAutoMessage;

  const liveEditorPreview = useMemo(
    () => renderWaTemplate(tplBody, waContext),
    [tplBody, waContext]
  );

  const normalizedPhone = normalizeWaPhone(phoneInput);
  const readablePhone = formatReadableWaPhone(phoneInput);
  const isPhoneValid = normalizedPhone.length >= 10;

  const directAcLink = buildTempadSupervisorUrl("AC", waContext.namaAc);
  const directTokoLink = buildTempadTokoUrl(
    waContext.kodeToko ?? target.ticket?.kode_toko ?? null
  );

  const editingTemplateRecord = useMemo(
    () =>
      typeof editingId === "number"
        ? templates.find((t) => t.id === editingId) ?? null
        : null,
    [editingId, templates]
  );

  const canModifyEditingTemplate = useMemo(() => {
    if (editingId === "new") return true;
    if (!editingTemplateRecord || editingTemplateRecord.id <= 0) return false;
    if (currentUserRole === "super_admin") return true;
    return isOwnedByCurrentPic(
      editingTemplateRecord,
      currentUserId,
      currentUserName
    );
  }, [
    editingId,
    editingTemplateRecord,
    currentUserId,
    currentUserName,
    currentUserRole,
  ]);

  function selectTemplateForCompose(tplId: number) {
    setSelectedTemplateId(tplId);
    setCustomMessage(null);
    setUsedLastTemplateBadge(true);
    rememberLastUsedTemplate(tplId);
  }

  async function refreshExt() {
    setCheckingExt(true);
    const status = await checkExtensionWaStatus();
    setExtStatus(status);
    setCheckingExt(false);
  }

  const activeSavedPhone = savedPhones[activeContactScope] ?? "";
  const canSavePhoneToMaster =
    normalizedPhone.length >= 8 &&
    normalizeWaPhone(phoneInput) !== normalizeWaPhone(activeSavedPhone);

  async function handleSaveContactPhone() {
    const cleaned = phoneInput.trim();
    if (normalizeWaPhone(cleaned).length < 8) {
      setSendFeedback({
        variant: "error",
        title: "Nomor HP minimal 8 digit",
        detail: "Masukkan nomor WhatsApp aktif (contoh: 081234567890) sebelum menyimpan.",
      });
      return;
    }

    setSavingContact(true);
    setContactSaveSuccess(null);
    setSendFeedback(null);
    try {
      const res = await fetch("/api/contacts/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope: activeContactScope,
          cabang: target.cabang,
          namaAc: target.namaAc,
          namaAm: waContext.namaAm,
          kodeToko: waContext.kodeToko,
          phone: cleaned,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        setSendFeedback({
          variant: "error",
          title: data?.error?.title || "Gagal menyimpan nomor kontak",
          detail:
            data?.error?.reason ||
            "Periksa nomor HP atau koneksi Anda lalu coba lagi.",
        });
        return;
      }

      const savedPhone = String(data.phone ?? cleaned);
      setSavedPhones((prev) => ({
        ...prev,
        [activeContactScope]: savedPhone,
      }));
      setPhoneInput(savedPhone);
      setStores((prev) =>
        prev.map((st) => ({
          ...st,
          no_ac: activeContactScope === "ac" ? savedPhone : st.no_ac,
          no_am: activeContactScope === "am" ? savedPhone : st.no_am,
          no_toko: activeContactScope === "toko" ? savedPhone : st.no_toko,
        }))
      );
      const roleLabel =
        activeContactScope === "ac"
          ? "AC"
          : activeContactScope === "am"
            ? "AM"
            : "Toko";
      setContactSaveSuccess(
        `No. ${roleLabel} diperbarui (${savedPhone}) ke Master Toko & dipakai semua PIC.`
      );
      onContactUpdated?.({
        scope: activeContactScope,
        cabang: target.cabang,
        namaAc: target.namaAc,
        namaAm: waContext.namaAm ?? null,
        kodeToko: waContext.kodeToko ?? null,
        phone: savedPhone,
        updatedBy: String(data.updatedBy ?? currentUserName),
        updatedStoresCount: Number(data.updatedStoresCount ?? 0),
        updatedTicketsCount: Number(data.updatedTicketsCount ?? 0),
      });
    } catch {
      setSendFeedback({
        variant: "error",
        title: "Koneksi Terputus",
        detail: "Gagal menghubungi server saat menyimpan pembaruan nomor kontak.",
      });
    } finally {
      setSavingContact(false);
    }
  }

  function triggerWaAuditOpen() {
    const resolvedRole: "AC" | "AM" | "TOKO" =
      target.mode === "store" ? "TOKO" : "AC";
    const resolvedName =
      target.mode === "store"
        ? target.namaToko || target.kodeToko || target.namaAc
        : target.namaAc;
    const shipmentList = target.ticket?.shipment
      ? [target.ticket.shipment]
      : (target.preloadedStores ?? []).flatMap((s) =>
          (s.tickets ?? []).map((t) => t.shipment)
        );
    void logWaContactOpened({
      tanggal: filters.tanggal,
      targetRole: resolvedRole,
      targetName: resolvedName,
      cabang: target.cabang,
      kodeToko: target.kodeToko ?? null,
      phone: normalizedPhone || null,
      shipments: shipmentList,
      shipmentCount: target.totalPending ?? target.totalShipment ?? shipmentList.length,
      sourceMenu: "monitoring",
      initialStatus: "OPENED",
    }).then((logged) => {
      setPendingWaConfirm({
        logId: logged.id,
        targetRole: resolvedRole,
        targetName: resolvedName,
        cabang: target.cabang,
        shipmentCount: target.totalPending ?? target.totalShipment ?? shipmentList.length,
        openedAt: new Date().toISOString(),
      });
    });
  }

  function openWhatsAppWebDirect() {
    if (!isPhoneValid) {
      setSendFeedback({
        variant: "error",
        title: "Nomor WhatsApp belum diisi atau kurang lengkap",
        detail: "Masukkan nomor HP aktif (contoh: 081234567890) terlebih dahulu.",
      });
      return;
    }
    rememberLastUsedTemplate(activeTemplate.id);
    const url = isMobileBrowser()
      ? `https://wa.me/${encodeURIComponent(normalizedPhone)}?text=${encodeURIComponent(finalMessage)}`
      : `https://web.whatsapp.com/send?phone=${encodeURIComponent(normalizedPhone)}&text=${encodeURIComponent(finalMessage)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    triggerWaAuditOpen();
    setSendFeedback({
      variant: "info",
      title: "WhatsApp dibuka di tab baru",
      detail: "Setelah menekan Kirim di WhatsApp, klik 'Ya, Sudah Terkirim' di bawah agar tercatat valid.",
    });
  }

  function openWhatsAppAppWaMe() {
    if (!isPhoneValid) {
      setSendFeedback({
        variant: "error",
        title: "Nomor WhatsApp belum diisi atau kurang lengkap",
        detail: "Masukkan nomor HP tujuan (contoh: 081234567890).",
      });
      return;
    }
    rememberLastUsedTemplate(activeTemplate.id);
    const url = `https://wa.me/${encodeURIComponent(normalizedPhone)}?text=${encodeURIComponent(finalMessage)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    triggerWaAuditOpen();
    setSendFeedback({
      variant: "info",
      title: "Membuka Aplikasi WhatsApp...",
      detail: "Setelah pesan benar-benar terkirim di WhatsApp, klik konfirmasi di bawah.",
    });
  }

  // Tombol Kirim Utama Pintar: pakai ekstensi jika terpasang, otomatis buka WA Web jika belum terpasang!
  async function handleSmartPrimarySend() {
    if (!isPhoneValid) {
      setSendFeedback({
        variant: "error",
        title: "Nomor WhatsApp belum diisi atau kurang lengkap",
        detail: "Isi kolom Nomor WhatsApp tujuan (minimal 10 angka, mis. 0812xxxx).",
      });
      return;
    }

    rememberLastUsedTemplate(activeTemplate.id);

    // Jika ekstensi tidak terpasang atau sedang di HP -> langsung buka WhatsApp Web / wa.me tanpa ribet!
    if (!extStatus?.extensionInstalled || isMobileBrowser()) {
      openWhatsAppWebDirect();
      return;
    }

    setSending(true);
    setSendFeedback(null);

    const result = await sendToOpenWaTab({
      phone: normalizedPhone,
      message: finalMessage,
    });

    setSending(false);

    if (result.ok) {
      triggerWaAuditOpen();
      setSendFeedback({
        variant: "info",
        title: `Pesan siap di tab WhatsApp Web Anda`,
        detail: "Tekan Enter di WhatsApp Web lalu klik 'Ya, Sudah Terkirim' di bawah.",
      });
      return;
    }

    setSendFeedback({
      variant: "warning",
      title: "Tab WhatsApp Web belum merespons",
      detail:
        "Tidak masalah — klik tombol 'Buka Langsung di Tab Baru' di bawah agar pesan tetap langsung terkirim.",
      showDirectFallback: true,
    });
  }

  async function handleCopyMessage() {
    try {
      await navigator.clipboard.writeText(finalMessage);
      rememberLastUsedTemplate(activeTemplate.id);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 1800);
    } catch {
      // Abaikan jika clipboard ditolak
    }
  }

  async function handleCopyPhone() {
    if (!normalizedPhone) return;
    try {
      await navigator.clipboard.writeText(normalizedPhone);
      setCopiedPhone(true);
      setTimeout(() => setCopiedPhone(false), 1500);
    } catch {
      // Abaikan
    }
  }

  function handleCopyQuickLink(key: string, url: string) {
    if (!url) return;
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedLinkKey(key);
    setTimeout(() => {
      setCopiedLinkKey((cur) => (cur === key ? null : cur));
    }, 1500);
  }

  function handleAppendQuickLink(label: string, url: string) {
    if (!url) return;
    const base = finalMessage.trimEnd();
    if (base.includes(url)) return;
    setCustomMessage(`${base}\n\n${label}:\n${url}`);
  }

  function startInspectOrEditTemplate(tpl: WaTemplateRecord) {
    setEditingId(tpl.id > 0 ? tpl.id : "new");
    setTplNama(tpl.id > 0 ? tpl.nama : `${tpl.nama} (Pribadi)`);
    setTplKategori(tpl.kategori);
    setTplIsShared(Boolean(tpl.is_shared));
    setTplBody(tpl.isi_template);
    setTplError(null);
    setTplSuccess(null);
    setActiveTab("templates");
  }

  function startNewPersonalTemplate() {
    setEditingId("new");
    setTplNama("");
    setTplKategori("ac_followup");
    setTplIsShared(false); // Default Pribadi PIC!
    setTplBody(
      "{{sapaan}} Bapak/Ibu *{{nama_ac}}* ({{cabang}}),\nMohon bantu cek {{total_pending}} shipment pending ({{tanggal}}):\n\n{{daftar_toko}}\n\nLink TemPad:\n{{link_tempad_ac}}\n\nTerima kasih 🙏\n{{signature_pic}}"
    );
    setTplError(null);
    setTplSuccess(null);
    setActiveTab("templates");
  }

  async function cloneTemplateToPersonal(source: WaTemplateRecord) {
    setSavingTpl(true);
    setTplError(null);
    setTplSuccess(null);
    try {
      const res = await fetch("/api/wa/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: `${source.nama} (Versi Saya)`.slice(0, 90),
          kategori: source.kategori,
          isi_template: source.isi_template,
          auto_rule: "manual",
          is_shared: false,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setTplError(
          data.error ?? {
            title: "Gagal Menyalin Template",
            reason: "Tidak dapat menyimpan salinan ke database.",
            action: "Periksa koneksi internet lalu coba salin ulang.",
          }
        );
        return;
      }
      const saved = data.template as WaTemplateRecord;
      setTemplates((prev) => [...prev.filter((t) => t.id > 0), saved]);
      setEditingId(saved.id);
      setTplNama(saved.nama);
      setTplKategori(saved.kategori);
      setTplIsShared(Boolean(saved.is_shared));
      setTplBody(saved.isi_template);
      selectTemplateForCompose(saved.id);
      setTplSuccess(
        `Berhasil disalin ke Template Pribadi Anda ("${saved.nama}")!`
      );
    } catch {
      setTplError({
        title: "Koneksi Terputus",
        reason: "Gagal menyalin template ke server.",
        action: "Pastikan internet stabil lalu coba lagi.",
      });
    } finally {
      setSavingTpl(false);
    }
  }

  async function toggleTemplateShare(tpl: WaTemplateRecord) {
    if (tpl.id <= 0) return;
    const nextShared = !tpl.is_shared;
    setTogglingShareId(tpl.id);
    setTplError(null);
    setTplSuccess(null);
    try {
      const res = await fetch(`/api/wa/templates/${tpl.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_shared: nextShared }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setTplError(
          data.error ?? {
            title: "Gagal Mengubah Status Berbagi",
            reason: "Terjadi kesalahan saat menyimpan ke server.",
            action: "Coba klik ulang tombol Share/Pribadi beberapa saat lagi.",
          }
        );
        return;
      }
      const updated = data.template as WaTemplateRecord;
      setTemplates((prev) =>
        prev.map((t) => (t.id === updated.id ? updated : t))
      );
      if (editingId === updated.id) {
        setTplIsShared(Boolean(updated.is_shared));
      }
      setTplSuccess(
        updated.is_shared
          ? `Template "${updated.nama}" sekarang DIBAGIKAN ke semua PIC!`
          : `Template "${updated.nama}" sekarang menjadi PRIBADI (hanya Anda).`
      );
    } catch {
      setTplError({
        title: "Koneksi Terputus",
        reason: "Gagal menghubungi server.",
        action: "Periksa koneksi internet lalu coba lagi.",
      });
    } finally {
      setTogglingShareId(null);
    }
  }

  function insertVariableAtCursor(variableToken: string) {
    const el = templateTextareaRef.current;
    if (!el) {
      setTplBody((prev) => `${prev}${variableToken}`);
      return;
    }
    const start = el.selectionStart ?? tplBody.length;
    const end = el.selectionEnd ?? tplBody.length;
    const updated =
      tplBody.slice(0, start) + variableToken + tplBody.slice(end);
    setTplBody(updated);

    window.requestAnimationFrame(() => {
      el.focus();
      const nextPos = start + variableToken.length;
      el.setSelectionRange(nextPos, nextPos);
    });
  }

  async function saveTemplate(saveAsNew = false) {
    const cleanName = tplNama.trim();
    if (cleanName.length < 2) {
      setTplError({
        title: "Nama Template Wajib Diisi",
        reason: "Tulis nama template minimal 2 huruf agar mudah dikenali.",
        action: "Isi kolom Nama Template lalu klik Simpan.",
      });
      return;
    }
    if (tplBody.trim().length < 5) {
      setTplError({
        title: "Isi Template Terlalu Singkat",
        reason: "Isi pesan minimal 5 karakter.",
        action: "Lengkapi teks pesan pada kolom Isi Template.",
      });
      return;
    }

    setSavingTpl(true);
    setTplError(null);
    setTplSuccess(null);

    try {
      const isCreate =
        saveAsNew ||
        editingId === "new" ||
        typeof editingId !== "number" ||
        editingId <= 0 ||
        !canModifyEditingTemplate;

      const endpoint = isCreate
        ? "/api/wa/templates"
        : `/api/wa/templates/${editingId}`;
      const method = isCreate ? "POST" : "PATCH";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: cleanName,
          kategori: tplKategori,
          isi_template: tplBody,
          auto_rule: "manual",
          is_shared: tplIsShared,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setTplError(
          data.error ?? {
            title: "Gagal Menyimpan Template",
            reason: "Terjadi kesalahan saat menyimpan ke database.",
            action: "Periksa kembali isian lalu coba simpan ulang.",
          }
        );
        return;
      }

      const saved = data.template as WaTemplateRecord;
      setTemplates((prev) => {
        const withoutLocal = prev.filter((t) => t.id > 0);
        const exists = withoutLocal.some((t) => t.id === saved.id);
        return exists
          ? withoutLocal.map((t) => (t.id === saved.id ? saved : t))
          : [...withoutLocal, saved];
      });
      setTableMissing(false);
      setEditingId(saved.id);
      setTplIsShared(Boolean(saved.is_shared));
      selectTemplateForCompose(saved.id);
      setTplSuccess(
        saved.is_shared
          ? `Template "${saved.nama}" tersimpan & dibagikan ke semua PIC!`
          : `Template pribadi "${saved.nama}" berhasil disimpan!`
      );
    } catch {
      setTplError({
        title: "Koneksi Terputus",
        reason: "Gagal menghubungi server.",
        action: "Coba simpan ulang beberapa saat lagi.",
      });
    } finally {
      setSavingTpl(false);
    }
  }

  async function deleteTemplate(id: number) {
    if (id <= 0) return;
    setSavingTpl(true);
    setTplError(null);
    setTplSuccess(null);
    try {
      const res = await fetch(`/api/wa/templates/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setTplError(
          data.error ?? {
            title: "Gagal Menghapus Template",
            reason: "Anda hanya bisa menghapus template pribadi Anda sendiri.",
            action: "Pilih template pribadi milik Anda untuk dihapus.",
          }
        );
        return;
      }
      const next = templates.filter((t) => t.id !== id);
      const fallback = next.length > 0 ? next : DEFAULT_LOCAL_TEMPLATES;
      setTemplates(fallback);
      if (selectedTemplateId === id) {
        selectTemplateForCompose(fallback[0].id);
      }
      setEditingId(null);
      setTplSuccess("Template pribadi telah dihapus.");
    } finally {
      setSavingTpl(false);
    }
  }

  function handleCopyRawTemplate() {
    navigator.clipboard?.writeText(tplBody).catch(() => {});
    setCopiedRawTpl(true);
    setTimeout(() => setCopiedRawTpl(false), 1600);
  }

  const recipientSubtitle =
    target.mode === "ticket" && target.ticket
      ? `Shipment ${target.ticket.shipment} • Toko ${target.kodeToko || "-"}`
      : target.mode === "store" && target.kodeToko
        ? `Toko ${target.kodeToko} ${target.namaToko || ""} • ${target.cabang}`
        : `Cabang ${target.cabang}${
            typeof target.totalPending === "number"
              ? ` • ${target.totalPending} Pending`
              : ""
          }`;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="wa-chat-dialog"
    >
      <div className="flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header Modern & Tenang (WhatsApp Brand) */}
        <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-[#075E54] via-[#0E7A6D] to-[#128C7E] px-5 py-3.5 text-white">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
              <MessageCircle className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  id={titleId}
                  className="truncate text-base font-extrabold tracking-tight text-white sm:text-lg"
                >
                  Hubungi WhatsApp — {target.namaAc}
                </h1>
              </div>
              <p className="truncate text-xs font-medium text-emerald-100">
                {recipientSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Tutup jendela kirim WhatsApp"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white/25 cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Sub-Bar: Tab Navigasi + Status Koneksi WhatsApp Ramah Orang Awam */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200 bg-slate-50/90 px-4 py-2.5 sm:px-5">
          {/* Tab Switcher */}
          <div
            role="tablist"
            aria-label="Menu kirim pesan dan kelola template"
            className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "compose"}
              onClick={() => setActiveTab("compose")}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold transition cursor-pointer ${
                activeTab === "compose"
                  ? "bg-[#075E54] text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Kirim Pesan</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "templates"}
              onClick={() => {
                if (editingId === null) {
                  startInspectOrEditTemplate(activeTemplate);
                } else {
                  setActiveTab("templates");
                }
              }}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold transition cursor-pointer ${
                activeTab === "templates"
                  ? "bg-[#00529B] text-white shadow-2xs"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Template Saya &amp; Berbagi</span>
              <span
                className={`rounded-full px-1.5 py-0.25 text-[10px] font-black ${
                  activeTab === "templates"
                    ? "bg-white/20 text-white"
                    : "bg-slate-100 text-slate-600"
                }`}
              >
                {templates.length}
              </span>
            </button>
          </div>

          {/* Indikator Mode Kirim (Bahasa Awam, Tidak Membingungkan) */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {checkingExt ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                Mengecek koneksi WhatsApp...
              </span>
            ) : extStatus?.extensionInstalled ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                    extStatus.waTabOpen
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-amber-200 bg-amber-50 text-amber-900"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {extStatus.waTabOpen
                    ? "Mode 1-Tab Aktif (WhatsApp Web Siap)"
                    : "WhatsApp Web Belum Dibuka"}
                </span>
                {!extStatus.waTabOpen && (
                  <button
                    type="button"
                    onClick={() =>
                      void openOrFocusWaTab().then(() => void refreshExt())
                    }
                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 text-[11px] font-bold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                  >
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    Buka WhatsApp Web
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void refreshExt()}
                  aria-label="Cek ulang status tab WhatsApp"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-[#00529B]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Siap Kirim (Mode Langsung)
                </span>
                <button
                  type="button"
                  onClick={() => setShowBeginnerGuide((v) => !v)}
                  aria-expanded={showBeginnerGuide}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <HelpCircle className="h-3.5 w-3.5 text-[#00529B]" aria-hidden="true" />
                  <span>Cara Pakai</span>
                  <ChevronDown
                    className={`h-3 w-3 transition-transform ${
                      showBeginnerGuide ? "rotate-180" : ""
                    }`}
                    aria-hidden="true"
                  />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Panel Bantuan Singkat untuk Orang Awam (Collapsible) */}
        {showBeginnerGuide && (
          <div className="border-b border-blue-200 bg-blue-50/75 px-4 py-3 text-xs text-slate-700 sm:px-5">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <p className="font-extrabold text-[#00529B]">
                  Panduan Cepat Menghubungi via WhatsApp (Tanpa Ribet):
                </p>
                <ol className="list-decimal space-y-1 pl-4 leading-relaxed">
                  <li>
                    Pastikan <strong>Nomor WhatsApp tujuan</strong> sudah terisi
                    (bisa klik tombol cepat <em>No. AC / Toko / AM</em> di bawah).
                  </li>
                  <li>
                    Pilih template pesan yang diinginkan (sistem otomatis mengingat{" "}
                    <strong>template terakhir yang Anda pakai</strong>).
                  </li>
                  <li>
                    Klik tombol hijau <strong>&ldquo;Kirim via WhatsApp Web&rdquo;</strong>{" "}
                    untuk membuka chat di browser, atau <strong>&ldquo;Aplikasi WA&rdquo;</strong>{" "}
                    jika memakai WhatsApp Desktop / HP.
                  </li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-[11px] text-slate-600">
                    Opsional (khusus pengguna Chrome di PC agar tidak membuka banyak tab):
                  </span>
                  <a
                    href={SAPA_EXTENSION_STORE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-2.5 py-1 text-[11px] font-bold text-[#00529B] hover:bg-blue-50"
                  >
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    Pasang Ekstensi 1-Tab
                  </a>
                  <button
                    type="button"
                    onClick={() => void refreshExt()}
                    className="text-[11px] font-bold text-[#00529B] underline cursor-pointer"
                  >
                    Cek Ulang
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBeginnerGuide(false)}
                aria-label="Tutup panduan"
                className="rounded-lg p-1 text-slate-500 hover:bg-blue-100 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Body Utama */}
        <div className="flex-1 overflow-y-auto bg-slate-50/40 p-4 sm:p-5">
          {loadingContext && (
            <div className="mb-3 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-bold text-[#00529B]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Memuat rincian toko &amp; shipment terbaru...
            </div>
          )}

          {activeTab === "compose" ? (
            <div className="space-y-4">
              {/* Info Status Kirim WA Sebelum/Sesudah Kirim agar tidak dobel kirim */}
              {contactedInfo ? (
                <div className="flex items-start gap-2.5 rounded-xl border-2 border-emerald-600 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-950">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="font-black">
                      Sudah Pernah Di-WA Hari Ini ({contactedInfo.count}x
                      {contactedInfo.at ? ` • terakhir jam ${contactedInfo.at} WIB` : ""})
                    </p>
                    <p className="mt-0.5 text-[11px] font-semibold text-emerald-900/90">
                      {contactedInfo.by
                        ? `Terakhir dikirim oleh PIC ${contactedInfo.by}. `
                        : ""}
                      Periksa kembali agar tidak mengirim pesan yang sama 2 kali ke WA ini.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700">
                  <span className="inline-flex h-2 w-2 rounded-full bg-amber-500" />
                  <span>
                    Status WA Hari Ini: <strong className="text-amber-800">Belum pernah dikirim WA</strong> — aman untuk mengirim pesan.
                  </span>
                </div>
              )}

              <WaConfirmBanner
                pending={pendingWaConfirm}
                onConfirmed={() => {
                  setPendingWaConfirm(null);
                  onContacted?.(target);
                  setSendFeedback({
                    variant: "success",
                    title: "Terkonfirmasi Terkirim!",
                    detail:
                      "Riwayat kontak WhatsApp telah diverifikasi dan dicatat ke sistem monitoring.",
                  });
                }}
                onCancelled={() => {
                  setPendingWaConfirm(null);
                  setSendFeedback({
                    variant: "warning",
                    title: "Kontak Dibatalkan",
                    detail: "Status tidak dihitung sebagai 'Sudah Dihubungi'.",
                  });
                }}
              />
              {sendFeedback && (
                <div className="space-y-2">
                  <AlertBanner
                    variant={sendFeedback.variant}
                    title={sendFeedback.title}
                    description={sendFeedback.detail}
                  />
                  {sendFeedback.showDirectFallback && isPhoneValid && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={openWhatsAppWebDirect}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#075E54] px-3 text-xs font-bold text-white hover:bg-[#064E46] cursor-pointer"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        Buka Langsung di Tab Baru
                      </button>
                      <button
                        type="button"
                        onClick={openWhatsAppAppWaMe}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 cursor-pointer"
                      >
                        <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                        Buka Aplikasi WA
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Baris Atas: Nomor Tujuan + Pilih Template Terakhir Dipakai */}
              <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                {/* Kartu Nomor Tujuan */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="wa-phone-input"
                      className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800"
                    >
                      <Phone className="h-3.5 w-3.5 text-[#128C7E]" aria-hidden="true" />
                      <span>Nomor WhatsApp Tujuan</span>
                    </label>
                    {isPhoneValid ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-700">
                        <Check className="h-3 w-3" aria-hidden="true" />
                        {readablePhone}
                      </span>
                    ) : (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                        Isi nomor HP
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      id="wa-phone-input"
                      type="tel"
                      value={phoneInput}
                      onChange={(e) => {
                        setPhoneInput(e.target.value);
                        setSendFeedback(null);
                        setContactSaveSuccess(null);
                      }}
                      placeholder="Contoh: 081234567890"
                      className="h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 font-mono text-sm font-bold text-slate-900 placeholder:font-sans placeholder:font-normal placeholder:text-slate-400 focus:border-[#128C7E] focus:outline-none focus:ring-2 focus:ring-[#128C7E]/20"
                    />
                    {canSavePhoneToMaster && (
                      <button
                        type="button"
                        onClick={() => void handleSaveContactPhone()}
                        disabled={savingContact}
                        title={`Simpan nomor ${activeContactScope.toUpperCase()} ini agar semua PIC langsung memakai nomor terbaru`}
                        className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-3 text-xs font-black text-zinc-950 shadow-[2px_2px_0px_#18181B] transition hover:bg-amber-300 disabled:opacity-50 cursor-pointer"
                      >
                        {savingContact ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {savingContact
                            ? "Menyimpan..."
                            : `Simpan No. ${activeContactScope.toUpperCase()}`}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyPhone()}
                      disabled={!isPhoneValid}
                      title="Salin nomor HP"
                      aria-label="Salin nomor WhatsApp"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-slate-50 text-slate-600 transition hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                    >
                      {copiedPhone ? (
                        <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  {contactSaveSuccess ? (
                    <p className="mt-1.5 flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-extrabold text-emerald-800">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{contactSaveSuccess}</span>
                    </p>
                  ) : (
                    <p className="mt-1.5 text-[10.5px] font-semibold text-slate-500">
                      Nomor {activeContactScope.toUpperCase()} salah / sudah ganti? Ubah angka di atas lalu tekan{" "}
                      <span className="font-extrabold text-slate-700">Simpan No. {activeContactScope.toUpperCase()}</span>{" "}
                      agar langsung tersimpan untuk semua PIC.
                    </p>
                  )}

                  {/* Pintasan Pilih Nomor AC / Toko / AM */}
                  {quickContacts.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                        Kontak Cepat:
                      </span>
                      {quickContacts.map((c) => {
                        const isSelected = activeContactScope === c.key;
                        return (
                          <button
                            key={c.key}
                            type="button"
                            onClick={() => {
                              setActiveContactScope(c.key);
                              setPhoneInput(c.phone);
                              setSendFeedback(null);
                              setContactSaveSuccess(null);
                            }}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                              isSelected
                                ? "border-[#128C7E] bg-emerald-50 text-[#075E54]"
                                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                            }`}
                          >
                            <span>{c.role}:</span>
                            <span className="max-w-[110px] truncate">{c.name}</span>
                            {!c.phone && (
                              <span className="text-[9.5px] font-extrabold text-amber-700">
                                (kosong)
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Kartu Pilih Template (Terakhir Dipakai — Tanpa Rekomendasi) */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label
                      htmlFor="wa-template-select"
                      className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800"
                    >
                      <BookOpen className="h-3.5 w-3.5 text-[#00529B]" aria-hidden="true" />
                      <span>Template Pesan</span>
                    </label>

                    <div className="flex items-center gap-1.5">
                      {usedLastTemplateBadge && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          <History className="h-3 w-3 text-[#00529B]" aria-hidden="true" />
                          Terakhir Dipakai
                        </span>
                      )}
                      {customMessage !== null && (
                        <button
                          type="button"
                          onClick={() => setCustomMessage(null)}
                          className="text-[11px] font-bold text-red-600 hover:underline cursor-pointer"
                        >
                          Reset Teks
                        </button>
                      )}
                    </div>
                  </div>

                  <select
                    id="wa-template-select"
                    value={activeTemplate.id}
                    onChange={(e) =>
                      selectTemplateForCompose(Number(e.target.value))
                    }
                    className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 focus:border-[#00529B] focus:outline-none focus:ring-2 focus:ring-[#00529B]/20"
                  >
                    {groupedTemplates.myTemplates.length > 0 && (
                      <optgroup
                        label={`Template Pribadi Saya (${groupedTemplates.myTemplates.length})`}
                      >
                        {groupedTemplates.myTemplates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nama} {t.is_shared ? "(Dibagikan)" : "(Pribadi)"}
                          </option>
                        ))}
                      </optgroup>
                    )}

                    {groupedTemplates.sharedByOthers.length > 0 && (
                      <optgroup
                        label={`Dibagikan PIC Lain (${groupedTemplates.sharedByOthers.length})`}
                      >
                        {groupedTemplates.sharedByOthers.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nama} — oleh {t.created_by || "PIC"}
                          </option>
                        ))}
                      </optgroup>
                    )}

                    {groupedTemplates.systemTemplates.length > 0 && (
                      <optgroup
                        label={`Template Bawaan (${groupedTemplates.systemTemplates.length})`}
                      >
                        {groupedTemplates.systemTemplates.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.nama}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-500">
                      {isOwnedByCurrentPic(
                        activeTemplate,
                        currentUserId,
                        currentUserName
                      )
                        ? activeTemplate.is_shared
                          ? "Template Anda • Dibagikan ke PIC lain"
                          : "Template Pribadi Anda"
                        : isSystemWaTemplate(activeTemplate)
                          ? "Template Bawaan Sistem"
                          : `Dibagikan oleh ${activeTemplate.created_by || "PIC lain"}`}
                    </span>

                    <button
                      type="button"
                      onClick={startNewPersonalTemplate}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-[#00529B] hover:bg-blue-100 cursor-pointer"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                      <span>Buat Template Baru</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Pintasan Sisipkan Link TemPad */}
              {(directAcLink || directTokoLink) && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-[#075E54]">
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Link Cepat TemPad:
                  </span>
                  {directAcLink && (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-white px-2 py-1">
                      <span
                        className="max-w-[180px] truncate font-mono text-[11px] font-bold text-slate-700"
                        title={directAcLink}
                      >
                        {directAcLink.replace(/^https?:\/\/[^/]+/, "")}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyQuickLink("ac", directAcLink)}
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                      >
                        {copiedLinkKey === "ac" ? "Tersalin" : "Salin"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAppendQuickLink(
                            "Link Pengisian TemPad AC",
                            directAcLink
                          )
                        }
                        className="rounded bg-[#075E54] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-[#064E46] cursor-pointer"
                      >
                        + Masukkan ke Pesan
                      </button>
                    </div>
                  )}
                  {directTokoLink && (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2 py-1">
                      <span
                        className="max-w-[140px] truncate font-mono text-[11px] font-bold text-slate-700"
                        title={directTokoLink}
                      >
                        {directTokoLink.replace(/^https?:\/\/[^/]+/, "")}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyQuickLink("toko", directTokoLink)
                        }
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold text-[#00529B] hover:bg-blue-50 cursor-pointer"
                      >
                        {copiedLinkKey === "toko" ? "Tersalin" : "Salin"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAppendQuickLink(
                            "Link Pengisian TemPad Toko",
                            directTokoLink
                          )
                        }
                        className="rounded bg-[#00529B] px-2 py-0.5 text-[10px] font-bold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        + Masukkan ke Pesan
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Area Isi Pesan Siap Kirim */}
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <label
                    htmlFor="wa-final-message"
                    className="text-xs font-extrabold text-slate-800"
                  >
                    Isi Pesan WhatsApp (Bisa Langsung Diedit Sebelum Dikirim)
                  </label>
                  <span className="font-mono text-[11px] font-medium text-slate-400">
                    {finalMessage.length.toLocaleString("id-ID")} karakter
                  </span>
                </div>

                <textarea
                  id="wa-final-message"
                  rows={10}
                  value={finalMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  className="w-full resize-y rounded-xl border border-slate-200 bg-[#F7FBF8] p-3.5 text-sm leading-relaxed text-slate-900 focus:border-[#128C7E] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#128C7E]/20"
                />
              </div>
            </div>
          ) : (
            /* TAB 2: KELOLA TEMPLATE PRIBADI PIC & BAGIKAN KE PIC LAIN */
            <div className="space-y-3.5">
              {tableMissing && (
                <AlertBanner
                  variant="warning"
                  title="Tabel template di database belum siap. Jalankan supabase/009_wa_templates.sql agar template pribadi tersimpan permanen."
                />
              )}
              {tplError && (
                <AlertBanner
                  variant="error"
                  title={tplError.title}
                  description={tplError.reason}
                  actionHint={tplError.action}
                />
              )}
              {tplSuccess && <AlertBanner variant="success" title={tplSuccess} />}

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                {/* KIRI (5 kolom): Daftar Template Terkelompok */}
                <div className="space-y-3 lg:col-span-5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xs font-black uppercase tracking-wide text-slate-700">
                      Koleksi Template
                    </h2>
                    <button
                      type="button"
                      onClick={startNewPersonalTemplate}
                      className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#075E54] px-3 text-xs font-bold text-white shadow-2xs hover:bg-[#064E46] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Buat Template Pribadi</span>
                    </button>
                  </div>

                  <div className="max-h-[430px] space-y-3.5 overflow-y-auto pr-1">
                    {/* 1. Template Pribadi Saya */}
                    <section className="space-y-1.5">
                      <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#075E54]">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        <span>
                          Template Saya ({groupedTemplates.myTemplates.length})
                        </span>
                      </p>
                      {groupedTemplates.myTemplates.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-3 text-center text-xs text-slate-500">
                          Anda belum punya template pribadi. Klik{" "}
                          <strong>Buat Template Pribadi</strong> di atas!
                        </div>
                      ) : (
                        groupedTemplates.myTemplates.map((tpl) => {
                          const isSelectedEdit = editingId === tpl.id;
                          const isToggling = togglingShareId === tpl.id;
                          return (
                            <div
                              key={tpl.id}
                              className={`rounded-xl border p-2.5 transition ${
                                isSelectedEdit
                                  ? "border-[#00529B] bg-blue-50/70 ring-2 ring-[#00529B]/15"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => startInspectOrEditTemplate(tpl)}
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <p className="truncate text-xs font-extrabold text-slate-900">
                                    {tpl.nama}
                                  </p>
                                  <div className="mt-1 flex flex-wrap items-center gap-1">
                                    {tpl.is_shared ? (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.25 text-[10px] font-bold text-emerald-800">
                                        <Globe className="h-2.5 w-2.5" aria-hidden="true" />
                                        Dibagikan ke PIC
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.25 text-[10px] font-bold text-slate-600">
                                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                        Pribadi
                                      </span>
                                    )}
                                    {selectedTemplateId === tpl.id && (
                                      <span className="rounded-full bg-blue-100 px-2 py-0.25 text-[10px] font-bold text-[#00529B]">
                                        Aktif
                                      </span>
                                    )}
                                  </div>
                                </button>

                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={isToggling}
                                    onClick={() => void toggleTemplateShare(tpl)}
                                    title={
                                      tpl.is_shared
                                        ? "Berhenti membagikan (jadikan pribadi)"
                                        : "Bagikan template ini ke semua PIC lain"
                                    }
                                    className={`inline-flex h-7 items-center gap-1 rounded-lg border px-2 text-[10px] font-bold transition cursor-pointer ${
                                      tpl.is_shared
                                        ? "border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
                                        : "border-slate-200 bg-white text-slate-600 hover:border-[#00529B] hover:text-[#00529B]"
                                    }`}
                                  >
                                    {isToggling ? (
                                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                    ) : (
                                      <Share2 className="h-3 w-3" aria-hidden="true" />
                                    )}
                                    <span>{tpl.is_shared ? "Shared" : "Share"}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      selectTemplateForCompose(tpl.id);
                                      setActiveTab("compose");
                                    }}
                                    className="inline-flex h-7 items-center rounded-lg bg-[#075E54] px-2 text-[10px] font-bold text-white hover:bg-[#064E46] cursor-pointer"
                                  >
                                    Pakai
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </section>

                    {/* 2. Dibagikan oleh PIC Lain */}
                    <section className="space-y-1.5">
                      <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-[#00529B]">
                        <Users className="h-3 w-3" aria-hidden="true" />
                        <span>
                          Dibagikan PIC Lain (
                          {groupedTemplates.sharedByOthers.length})
                        </span>
                      </p>
                      {groupedTemplates.sharedByOthers.length === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-white/70 p-2.5 text-center text-[11px] text-slate-400">
                          Belum ada template yang dibagikan oleh PIC lain.
                        </div>
                      ) : (
                        groupedTemplates.sharedByOthers.map((tpl) => {
                          const isSelectedEdit = editingId === tpl.id;
                          return (
                            <div
                              key={tpl.id}
                              className={`rounded-xl border p-2.5 transition ${
                                isSelectedEdit
                                  ? "border-[#00529B] bg-blue-50/70 ring-2 ring-[#00529B]/15"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => startInspectOrEditTemplate(tpl)}
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <p className="truncate text-xs font-extrabold text-slate-900">
                                    {tpl.nama}
                                  </p>
                                  <p className="mt-0.5 text-[10px] font-semibold text-[#00529B]">
                                    Dibagikan oleh {tpl.created_by || "PIC Lain"}
                                  </p>
                                </button>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={savingTpl}
                                    onClick={() =>
                                      void cloneTemplateToPersonal(tpl)
                                    }
                                    title="Salin ke Template Pribadi Anda agar bisa diedit"
                                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 text-[10px] font-bold text-[#00529B] hover:bg-blue-100 cursor-pointer"
                                  >
                                    <CopyPlus className="h-3 w-3" aria-hidden="true" />
                                    <span>Salin</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      selectTemplateForCompose(tpl.id);
                                      setActiveTab("compose");
                                    }}
                                    className="inline-flex h-7 items-center rounded-lg bg-[#075E54] px-2 text-[10px] font-bold text-white hover:bg-[#064E46] cursor-pointer"
                                  >
                                    Pakai
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </section>

                    {/* 3. Template Bawaan Sistem */}
                    {groupedTemplates.systemTemplates.length > 0 && (
                      <section className="space-y-1.5">
                        <p className="flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                          <Sparkles className="h-3 w-3" aria-hidden="true" />
                          <span>
                            Template Bawaan (
                            {groupedTemplates.systemTemplates.length})
                          </span>
                        </p>
                        {groupedTemplates.systemTemplates.map((tpl) => {
                          const isSelectedEdit = editingId === tpl.id;
                          return (
                            <div
                              key={tpl.id}
                              className={`rounded-xl border p-2.5 transition ${
                                isSelectedEdit
                                  ? "border-[#00529B] bg-blue-50/70 ring-2 ring-[#00529B]/15"
                                  : "border-slate-200 bg-white hover:border-slate-300"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <button
                                  type="button"
                                  onClick={() => startInspectOrEditTemplate(tpl)}
                                  className="min-w-0 flex-1 text-left cursor-pointer"
                                >
                                  <p className="truncate text-xs font-bold text-slate-800">
                                    {tpl.nama}
                                  </p>
                                </button>
                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={savingTpl}
                                    onClick={() =>
                                      void cloneTemplateToPersonal(tpl)
                                    }
                                    title="Salin menjadi Template Pribadi Anda"
                                    className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[10px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                  >
                                    <CopyPlus className="h-3 w-3" aria-hidden="true" />
                                    <span>Salin</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      selectTemplateForCompose(tpl.id);
                                      setActiveTab("compose");
                                    }}
                                    className="inline-flex h-7 items-center rounded-lg bg-[#075E54] px-2 text-[10px] font-bold text-white hover:bg-[#064E46] cursor-pointer"
                                  >
                                    Pakai
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </section>
                    )}
                  </div>
                </div>

                {/* KANAN (7 kolom): Editor Template Pribadi + Toggle Share + Variabel + Live Preview */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-2xs lg:col-span-7">
                  {!canModifyEditingTemplate && editingTemplateRecord && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-2 text-xs text-[#00529B]">
                      <p className="font-semibold">
                        Ini template{" "}
                        <strong>
                          {isSystemWaTemplate(editingTemplateRecord)
                            ? "Bawaan Sistem"
                            : `dibagikan oleh ${editingTemplateRecord.created_by || "PIC lain"}`}
                        </strong>
                        . Klik <strong>Salin ke Template Saya</strong> jika ingin
                        mengubah versi pribadi Anda.
                      </p>
                      <button
                        type="button"
                        disabled={savingTpl}
                        onClick={() =>
                          void cloneTemplateToPersonal(editingTemplateRecord)
                        }
                        className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg bg-[#00529B] px-2.5 text-[11px] font-bold text-white hover:bg-blue-800 cursor-pointer"
                      >
                        <CopyPlus className="h-3 w-3" aria-hidden="true" />
                        <span>Salin ke Template Saya</span>
                      </button>
                    </div>
                  )}

                  {/* Nama Template & Pilihan Visibilitas (Pribadi vs Bagikan ke PIC Lain) */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="tpl-name-input"
                        className="mb-1 block text-[11px] font-extrabold uppercase tracking-wide text-slate-500"
                      >
                        Nama Template
                      </label>
                      <input
                        id="tpl-name-input"
                        type="text"
                        value={tplNama}
                        onChange={(e) => setTplNama(e.target.value)}
                        placeholder="Misal: Follow-Up Ramah Versi Saya"
                        className="h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-900 focus:border-[#00529B] focus:outline-none"
                      />
                    </div>

                    <div>
                      <span className="mb-1 block text-[11px] font-extrabold uppercase tracking-wide text-slate-500">
                        Visibilitas Template
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setTplIsShared(false)}
                          aria-pressed={!tplIsShared}
                          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                            !tplIsShared
                              ? "border-slate-800 bg-slate-900 text-white"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Pribadi</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTplIsShared(true)}
                          aria-pressed={tplIsShared}
                          className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition cursor-pointer ${
                            tplIsShared
                              ? "border-emerald-700 bg-emerald-600 text-white"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                          }`}
                        >
                          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Share ke PIC</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Isi Template */}
                  <div>
                    <div className="mb-1 flex items-center justify-between">
                      <label
                        htmlFor="tpl-body-textarea"
                        className="text-[11px] font-extrabold uppercase tracking-wide text-slate-500"
                      >
                        Isi Template Pesan
                      </label>
                      <button
                        type="button"
                        onClick={handleCopyRawTemplate}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00529B] hover:underline cursor-pointer"
                      >
                        {copiedRawTpl ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                            Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" aria-hidden="true" />
                            Salin Teks Mentah
                          </>
                        )}
                      </button>
                    </div>
                    <textarea
                      id="tpl-body-textarea"
                      ref={templateTextareaRef}
                      rows={6}
                      value={tplBody}
                      onChange={(e) => setTplBody(e.target.value)}
                      className="w-full resize-y rounded-xl border border-slate-300 bg-slate-50/60 p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-[#00529B] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {/* Variabel Dinamis (Klik untuk sisipkan) */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5">
                    <p className="mb-1.5 text-[11px] font-extrabold text-slate-700">
                      Klik Variabel Otomatis untuk Disisipkan:
                    </p>
                    <div className="max-h-28 space-y-2 overflow-y-auto pr-1">
                      {VARIABLE_GROUPS.map((grp) => (
                        <div key={grp}>
                          <p className="mb-1 text-[10px] font-extrabold uppercase text-[#00529B]">
                            {grp}
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {WA_TEMPLATE_VARIABLES.filter(
                              (v) => v.group === grp
                            ).map((v) => (
                              <button
                                key={v.key}
                                type="button"
                                title={v.description}
                                onClick={() => insertVariableAtCursor(v.label)}
                                className="rounded-md border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-800 hover:border-[#00529B] hover:bg-blue-50 cursor-pointer"
                              >
                                {v.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Preview Langsung */}
                  <div className="rounded-xl border border-emerald-200 bg-[#F0FDF4] p-2.5">
                    <p className="mb-1 text-[10px] font-extrabold uppercase tracking-wide text-emerald-900">
                      Pratinjau Hasil Pesan:
                    </p>
                    <pre className="max-h-28 overflow-y-auto whitespace-pre-wrap font-sans text-[11.5px] leading-relaxed text-slate-800">
                      {liveEditorPreview}
                    </pre>
                  </div>

                  {/* Tombol Aksi Simpan / Hapus */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {canModifyEditingTemplate &&
                      typeof editingId === "number" &&
                      editingId > 0 ? (
                        <>
                          <button
                            type="button"
                            disabled={savingTpl}
                            onClick={() => void saveTemplate(false)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#00529B] px-3.5 text-xs font-bold text-white shadow-2xs hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                          >
                            {savingTpl ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Save className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            <span>Simpan Perubahan</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingTpl}
                            onClick={() => void saveTemplate(true)}
                            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-60 cursor-pointer"
                          >
                            <CopyPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Simpan Sebagai Baru</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={savingTpl}
                          onClick={() => void saveTemplate(true)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#075E54] px-4 text-xs font-bold text-white shadow-2xs hover:bg-[#064E46] disabled:opacity-60 cursor-pointer"
                        >
                          {savingTpl ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Save className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {tplIsShared
                              ? "Simpan & Bagikan ke Semua PIC"
                              : "Simpan sebagai Template Pribadi"}
                          </span>
                        </button>
                      )}
                    </div>

                    {canModifyEditingTemplate &&
                      typeof editingId === "number" &&
                      editingId > 0 && (
                        <button
                          type="button"
                          disabled={savingTpl}
                          onClick={() => void deleteTemplate(editingId)}
                          className="inline-flex h-9 items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Aksi Jelas & Ramah Orang Awam */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-200 bg-white px-4 py-3 sm:px-5">
          {/* Opsi Alternatif (Salin & Aplikasi WA) */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCopyMessage()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 cursor-pointer"
            >
              {copiedMsg ? (
                <>
                  <Check className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                  <span className="text-emerald-700">Pesan Tersalin</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-slate-500" aria-hidden="true" />
                  <span>Salin Pesan</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!isPhoneValid}
              onClick={openWhatsAppAppWaMe}
              title="Buka lewat Aplikasi WhatsApp Desktop / HP (wa.me)"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 disabled:opacity-45 cursor-pointer"
            >
              <Smartphone className="h-4 w-4 text-[#128C7E]" aria-hidden="true" />
              <span>Aplikasi WA</span>
            </button>
          </div>

          {/* Tombol Utama */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              className="inline-flex min-h-[40px] items-center rounded-xl border border-slate-200 bg-slate-50 px-3.5 text-xs font-bold text-slate-600 transition hover:bg-slate-100 cursor-pointer"
            >
              Tutup
            </button>

            {activeTab === "compose" ? (
              <button
                type="button"
                disabled={sending || !isPhoneValid}
                onClick={() => void handleSmartPrimarySend()}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#25D366] px-4.5 text-xs font-black text-slate-950 shadow-sm transition hover:bg-[#1EBE5D] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer sm:text-sm"
              >
                {sending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Membuka WhatsApp...</span>
                  </>
                ) : extStatus?.extensionInstalled ? (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Kirim di Tab WA Aktif</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Kirim via WhatsApp Web</span>
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTab("compose")}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#075E54] px-4 text-xs font-bold text-white shadow-2xs hover:bg-[#064E46] cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Lanjut Kirim Pesan</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
