"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Save,
  Send,
  Settings2,
  Trash2,
  X,
} from "lucide-react";
import type { StoreGroupDetail } from "@/types/database";
import type { DashboardFilters } from "@/components/dashboard/filter-bar";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  normalizeWaPhone,
  pickAutoTemplate,
  renderWaTemplate,
  WA_TEMPLATE_VARIABLES,
  type WaContextData,
  type WaTemplateAutoRule,
  type WaTemplateKategori,
  type WaTemplateRecord,
} from "@/lib/wa/template-engine";
import type { MonitoringTicket } from "@/types/database";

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

interface WaChatModalProps {
  target: WaChatTarget | null;
  filters: DashboardFilters;
  hideSampaiTujuan?: boolean;
  userName: string;
  picDisplayName?: string;
  picOfficePhone?: string | null;
  picSignature?: string | null;
  onClose: () => void;
}

const VARIABLE_GROUPS: Array<
  "Waktu & Sapaan" | "Kontak & Lokasi" | "Angka Rekap" | "Daftar & Detail"
> = ["Waktu & Sapaan", "Kontak & Lokasi", "Angka Rekap", "Daftar & Detail"];

export function WaChatModal({
  target,
  filters,
  hideSampaiTujuan = true,
  userName,
  picDisplayName,
  picOfficePhone = null,
  picSignature = null,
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
      userName={userName}
      picDisplayName={picDisplayName}
      picOfficePhone={picOfficePhone}
      picSignature={picSignature}
      onClose={onClose}
    />
  );
}

function WaChatModalInner({
  target,
  filters,
  hideSampaiTujuan,
  userName,
  picDisplayName,
  picOfficePhone = null,
  picSignature = null,
  onClose,
}: {
  target: WaChatTarget;
  filters: DashboardFilters;
  hideSampaiTujuan: boolean;
  userName: string;
  picDisplayName?: string;
  picOfficePhone?: string | null;
  picSignature?: string | null;
  onClose: () => void;
}) {
  const [activeTab, setActiveTab] = useState<"compose" | "templates">("compose");
  const [stores, setStores] = useState<StoreGroupDetail[]>(
    target.preloadedStores ?? []
  );
  const [loadingContext, setLoadingContext] = useState(
    target.mode !== "ticket" && !target.preloadedStores
  );
  const [latestPullJam, setLatestPullJam] = useState<string | null>(
    target.tarikanTerbaru ?? target.ticket?.latest_pull_jam ?? null
  );

  const [templates, setTemplates] = useState<WaTemplateRecord[]>(
    DEFAULT_LOCAL_TEMPLATES
  );
  const [tableMissing, setTableMissing] = useState(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<number>(
    DEFAULT_LOCAL_TEMPLATES[0].id
  );
  const [autoSelectReason, setAutoSelectReason] = useState<string>("Otomatis");

  const [customMessage, setCustomMessage] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState<string>(target.noAc ?? "");

  const [extStatus, setExtStatus] = useState<ExtensionWaStatus | null>(null);
  const [checkingExt, setCheckingExt] = useState(true);

  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{
    variant: "success" | "warning" | "error";
    title: string;
    detail?: string;
  } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedLinkKey, setCopiedLinkKey] = useState<string | null>(null);

  // Editor Template
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [tplNama, setTplNama] = useState("");
  const [tplKategori, setTplKategori] =
    useState<WaTemplateKategori>("ac_followup");
  const [tplAutoRule, setTplAutoRule] =
    useState<WaTemplateAutoRule>("manual");
  const [tplBody, setTplBody] = useState("");
  const [savingTpl, setSavingTpl] = useState(false);
  const [tplError, setTplError] = useState<FriendlyError | null>(null);
  const [tplSuccess, setTplSuccess] = useState<string | null>(null);

  const templateTextareaRef = useRef<HTMLTextAreaElement | null>(null);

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

  useEffect(() => {
    let active = true;

    const templateReq = fetch("/api/wa/templates")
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
        if (tplJson?.ok && Array.isArray(tplJson.templates)) {
          loadedTemplates = tplJson.templates as WaTemplateRecord[];
          setTemplates(loadedTemplates);
          setTableMissing(Boolean(tplJson.tableMissing));
        }

        let loadedStores = target.preloadedStores ?? [];
        let resolvedLatestPull = latestPullJam;

        if (detailJson?.ok && Array.isArray(detailJson.stores)) {
          loadedStores = detailJson.stores as StoreGroupDetail[];
          setStores(loadedStores);
          if (detailJson.latestPullJam) {
            resolvedLatestPull = String(detailJson.latestPullJam);
            setLatestPullJam(resolvedLatestPull);
          }
          const firstStore = loadedStores[0];
          if (!phoneInput && firstStore?.no_ac) {
            setPhoneInput(firstStore.no_ac);
          }
        }

        const autoCtx: WaContextData = {
          mode: target.mode,
          tanggal: filters.tanggal,
          tarikanTerbaru: resolvedLatestPull,
          picLogin: userName,
          namaPanggilan: picDisplayName ?? null,
          noKantorPic: picOfficePhone ?? null,
          signaturePic: picSignature ?? null,
          cabang: target.cabang,
          namaAc: target.namaAc,
          noAc: target.noAc ?? loadedStores[0]?.no_ac ?? null,
          namaAm: target.namaAm ?? loadedStores[0]?.nama_am ?? null,
          noAm: target.noAm ?? loadedStores[0]?.no_am ?? null,
          kodeToko: target.kodeToko ?? loadedStores[0]?.kode_toko ?? null,
          namaToko: target.namaToko ?? loadedStores[0]?.nama_toko ?? null,
          noToko: target.noToko ?? loadedStores[0]?.no_toko ?? null,
          totalToko: target.totalToko,
          totalShipment: target.totalShipment,
          totalPending: target.totalPending,
          totalSelesai: target.totalSelesai,
          jumlahDs: target.jumlahDs,
          jumlahReg: target.jumlahReg,
          slaTerberat: target.slaTerberat,
          stores: loadedStores,
          ticket: target.ticket ?? null,
        };

        const picked = pickAutoTemplate(loadedTemplates, autoCtx);
        setSelectedTemplateId(picked.template.id);
        setAutoSelectReason(picked.reason);
      })
      .finally(() => {
        if (active) setLoadingContext(false);
      });

    return () => {
      active = false;
    };
  }, [
    target,
    filters,
    hideSampaiTujuan,
    userName,
    picDisplayName,
    picOfficePhone,
    picSignature,
    latestPullJam,
    phoneInput,
  ]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const waContext: WaContextData = useMemo(
    () => ({
      mode: target.mode,
      tanggal: filters.tanggal,
      tarikanTerbaru: latestPullJam,
      picLogin: userName,
      namaPanggilan: picDisplayName ?? null,
      noKantorPic: picOfficePhone ?? null,
      signaturePic: picSignature ?? null,
      cabang: target.cabang,
      namaAc: target.namaAc,
      noAc: phoneInput || target.noAc || stores[0]?.no_ac || null,
      namaAm: target.namaAm ?? stores[0]?.nama_am ?? null,
      noAm: target.noAm ?? stores[0]?.no_am ?? null,
      kodeToko: target.kodeToko ?? stores[0]?.kode_toko ?? null,
      namaToko: target.namaToko ?? stores[0]?.nama_toko ?? null,
      noToko: target.noToko ?? stores[0]?.no_toko ?? null,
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
      userName,
      picDisplayName,
      picOfficePhone,
      picSignature,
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

  async function refreshExt() {
    setCheckingExt(true);
    const status = await checkExtensionWaStatus();
    setExtStatus(status);
    setCheckingExt(false);
  }

  async function handleSendViaExtension() {
    const cleanPhone = normalizeWaPhone(phoneInput);
    if (!cleanPhone) {
      setSendFeedback({
        variant: "error",
        title: "Isi Nomor WA AC terlebih dahulu",
      });
      return;
    }

    setSending(true);
    setSendFeedback(null);

    const result = await sendToOpenWaTab({
      phone: cleanPhone,
      message: finalMessage,
    });

    setSending(false);

    if (result.ok) {
      setSendFeedback({
        variant: "success",
        title: `Draf chat AC ${target.namaAc} dibuka di tab WhatsApp Web!`,
        detail: "Tinggal periksa & tekan Enter di WhatsApp Web.",
      });
      return;
    }

    setSendFeedback({
      variant: "warning",
      title: "Tab WhatsApp Web belum terbuka atau ekstensi belum aktif",
      detail: result.error,
    });
  }

  async function handleCopyMessage() {
    try {
      await navigator.clipboard.writeText(finalMessage);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 1600);
    } catch {
      // Abaikan
    }
  }

  function handleOpenFallbackWaMe() {
    const cleanPhone = normalizeWaPhone(phoneInput);
    if (!cleanPhone) return;
    const url = `https://wa.me/${encodeURIComponent(cleanPhone)}?text=${encodeURIComponent(finalMessage)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function startEditTemplate(tpl: WaTemplateRecord) {
    setEditingId(tpl.id > 0 ? tpl.id : "new");
    setTplNama(tpl.id > 0 ? tpl.nama : `${tpl.nama} (Custom)`);
    setTplKategori(tpl.kategori);
    setTplAutoRule(tpl.auto_rule);
    setTplBody(tpl.isi_template);
    setTplError(null);
    setTplSuccess(null);
    setActiveTab("templates");
  }

  function startNewTemplate() {
    setEditingId("new");
    setTplNama("");
    setTplKategori("ac_followup");
    setTplAutoRule("manual");
    setTplBody(
      "{{sapaan}} Bapak/Ibu *{{nama_ac}}* ({{cabang}}),\nMohon bantu cek {{total_pending}} shipment pending ({{tanggal}}):\n\n{{daftar_toko}}\n\nTerima kasih 🙏\n{{signature_pic}}"
    );
    setTplError(null);
    setTplSuccess(null);
    setActiveTab("templates");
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
    setSavingTpl(true);
    setTplError(null);
    setTplSuccess(null);

    try {
      const isCreate =
        saveAsNew ||
        editingId === "new" ||
        typeof editingId !== "number" ||
        editingId <= 0;
      const endpoint = isCreate
        ? "/api/wa/templates"
        : `/api/wa/templates/${editingId}`;
      const method = isCreate ? "POST" : "PATCH";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nama: tplNama.trim() || "Template Custom AC",
          kategori: tplKategori,
          isi_template: tplBody,
          auto_rule: tplAutoRule,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setTplError(
          data.error ?? {
            title: "Gagal Menyimpan Template",
            reason: "Terjadi kesalahan saat menyimpan ke database.",
            action: "Pastikan supabase/009_wa_templates.sql sudah dijalankan.",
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
      setSelectedTemplateId(saved.id);
      setCustomMessage(null);
      setTplSuccess(`Template "${saved.nama}" tersimpan!`);
    } catch {
      setTplError({
        title: "Koneksi Terputus",
        reason: "Gagal menghubungi server.",
        action: "Coba simpan ulang.",
      });
    } finally {
      setSavingTpl(false);
    }
  }

  async function deleteTemplate(id: number) {
    if (id <= 0) return;
    setSavingTpl(true);
    setTplError(null);
    try {
      const res = await fetch(`/api/wa/templates/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setTplError(data.error);
        return;
      }
      const next = templates.filter((t) => t.id !== id);
      const fallback = next.length > 0 ? next : DEFAULT_LOCAL_TEMPLATES;
      setTemplates(fallback);
      setSelectedTemplateId(fallback[0].id);
      setEditingId(null);
      setTplSuccess("Template dihapus.");
    } finally {
      setSavingTpl(false);
    }
  }

  const normalizedPhone = normalizeWaPhone(phoneInput);
  const directAcLink = buildTempadSupervisorUrl("AC", waContext.namaAc);
  const directTokoLink = buildTempadTokoUrl(
    waContext.kodeToko ?? target.ticket?.kode_toko ?? null
  );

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

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 p-3 sm:p-5">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Chat WA ke AC ${target.namaAc}`}
        className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-[#FFFDF5] shadow-[6px_6px_0px_#18181B]"
      >
        {/* Header Simpel */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-zinc-900 bg-[#25D366] px-5 py-3 text-zinc-950">
          <div className="flex flex-wrap items-center gap-2">
            <MessageCircle className="h-5 w-5 text-zinc-950" />
            <h2 className="text-base font-black sm:text-lg">
              Chat WA: {target.namaAc}
            </h2>
            <Badge variant="neutral">{target.cabang}</Badge>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="rounded-lg border-2 border-zinc-900 bg-white p-1 text-zinc-900 hover:bg-[#FFE4E6] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Bar Status Extension Ringkas & Tab */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-white px-5 py-2">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {checkingExt ? (
              <span className="inline-flex items-center gap-1 font-bold text-zinc-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Cek Ekstensi...
              </span>
            ) : extStatus?.extensionInstalled ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={extStatus.waTabOpen ? "success" : "warning"}>
                  <CheckCircle2 className="h-3 w-3" />
                  {extStatus.waTabOpen
                    ? `Ekstensi Siap${extStatus.version ? ` v${extStatus.version}` : ""} • Tab WA Terbuka`
                    : `Ekstensi Aktif${extStatus.version ? ` v${extStatus.version}` : ""} • Tab WA Belum Terbuka`}
                </Badge>
                {!extStatus.waTabOpen && (
                  <button
                    type="button"
                    onClick={() => void openOrFocusWaTab().then(() => void refreshExt())}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-900 bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-black text-emerald-950 hover:bg-emerald-200 cursor-pointer"
                  >
                    <ExternalLink className="h-3 w-3" />
                    Buka Tab WA
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void refreshExt()}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00529B] underline cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Cek
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={SAPA_EXTENSION_STORE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2.5 py-1 text-[11px] font-black text-zinc-900 hover:bg-[#F2C600]"
                >
                  <ExternalLink className="h-3 w-3" />
                  Pasang / Update Ekstensi
                </a>
                <button
                  type="button"
                  onClick={() => void refreshExt()}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#00529B] underline cursor-pointer"
                >
                  <RefreshCw className="h-3 w-3" />
                  Cek Ulang
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setActiveTab("compose")}
              className={`rounded-lg border-2 border-zinc-900 px-3 py-1 text-xs font-extrabold cursor-pointer ${
                activeTab === "compose"
                  ? "bg-[#00529B] text-white"
                  : "bg-[#FFFDF5] text-zinc-800 hover:bg-[#DBEAFE]"
              }`}
            >
              Pesan
            </button>
            <button
              type="button"
              onClick={() => {
                if (editingId === null) startEditTemplate(activeTemplate);
                else setActiveTab("templates");
              }}
              className={`inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 px-3 py-1 text-xs font-extrabold cursor-pointer ${
                activeTab === "templates"
                  ? "bg-[#FFD100] text-zinc-900"
                  : "bg-[#FFFDF5] text-zinc-800 hover:bg-[#FFF8D6]"
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Template
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-3.5 overflow-y-auto p-5">
          {loadingContext ? (
            <div className="flex items-center gap-2 rounded-xl border-2 border-zinc-900 bg-[#DBEAFE] px-3.5 py-2 text-xs font-extrabold text-[#00529B]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Memuat data toko &amp; shipment...
            </div>
          ) : null}

          {activeTab === "compose" ? (
            <div className="space-y-3.5">
              {sendFeedback ? (
                <AlertBanner
                  variant={sendFeedback.variant}
                  title={sendFeedback.title}
                  description={sendFeedback.detail}
                />
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="wa-phone-input"
                    className="mb-1 block text-xs font-black text-zinc-700"
                  >
                    No. WA AC
                  </label>
                  <input
                    id="wa-phone-input"
                    type="text"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="081234567890"
                    className="h-9 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 font-mono text-sm font-bold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
                  />
                </div>

                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label
                      htmlFor="wa-template-select"
                      className="text-xs font-black text-zinc-700"
                    >
                      Template{" "}
                      <span className="font-bold text-[#00529B]">
                        ({autoSelectReason})
                      </span>
                    </label>
                    {customMessage !== null ? (
                      <button
                        type="button"
                        onClick={() => setCustomMessage(null)}
                        className="text-[11px] font-bold text-[#E31E24] underline cursor-pointer"
                      >
                        Reset
                      </button>
                    ) : null}
                  </div>
                  <select
                    id="wa-template-select"
                    value={activeTemplate.id}
                    onChange={(e) => {
                      setSelectedTemplateId(Number(e.target.value));
                      setCustomMessage(null);
                    }}
                    className="h-9 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-bold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
                  >
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nama}
                        {t.auto_rule !== "manual" ? " ★" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(directAcLink || directTokoLink) && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-zinc-900 bg-[#F0FDF4] px-3 py-2 text-xs">
                  <span className="inline-flex items-center gap-1 font-black text-[#107C41]">
                    <Link2 className="h-3.5 w-3.5" />
                    Link TemPad:
                  </span>
                  {directAcLink && (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2 py-0.5">
                      <span className="max-w-[190px] truncate font-mono text-[11px] font-bold text-zinc-800" title={directAcLink}>
                        {directAcLink.replace(/^https?:\/\/[^/]+/, "")}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyQuickLink("ac", directAcLink)}
                        className="rounded px-1.5 py-0.5 text-[10px] font-black text-[#107C41] hover:bg-emerald-50 cursor-pointer"
                        title="Salin link khusus AC"
                      >
                        {copiedLinkKey === "ac" ? "Tersalin" : "Salin"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAppendQuickLink("Link Pengisian TemPad AC", directAcLink)
                        }
                        className="rounded bg-[#107C41] px-1.5 py-0.5 text-[10px] font-black text-white hover:bg-[#0B5A30] cursor-pointer"
                        title="Sisipkan link AC ke pesan"
                      >
                        + Pesan
                      </button>
                    </div>
                  )}
                  {directTokoLink && (
                    <div className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-2 py-0.5">
                      <span className="max-w-[140px] truncate font-mono text-[11px] font-bold text-zinc-800" title={directTokoLink}>
                        {directTokoLink.replace(/^https?:\/\/[^/]+/, "")}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyQuickLink("toko", directTokoLink)}
                        className="rounded px-1.5 py-0.5 text-[10px] font-black text-[#00529B] hover:bg-blue-50 cursor-pointer"
                        title="Salin link khusus Toko"
                      >
                        {copiedLinkKey === "toko" ? "Tersalin" : "Salin"}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleAppendQuickLink("Link Pengisian TemPad Toko", directTokoLink)
                        }
                        className="rounded bg-[#00529B] px-1.5 py-0.5 text-[10px] font-black text-white hover:bg-[#003F7D] cursor-pointer"
                        title="Sisipkan link Toko ke pesan"
                      >
                        + Pesan
                      </button>
                    </div>
                  )}
                </div>
              )}

              <textarea
                id="wa-final-message"
                rows={11}
                value={finalMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                className="w-full rounded-xl border-2 border-zinc-900 bg-white p-3.5 text-sm leading-relaxed text-zinc-900 shadow-[2px_2px_0px_#18181B] focus:bg-[#FFF8D6] focus:outline-none"
              />
            </div>
          ) : (
            /* TAB TEMPLATE RINGKAS */
            <div className="space-y-3.5">
              {tableMissing ? (
                <AlertBanner
                  variant="warning"
                  title="Jalankan supabase/009_wa_templates.sql agar template kustom tersimpan di database."
                />
              ) : null}
              {tplError ? (
                <AlertBanner
                  variant="error"
                  title={tplError.title}
                  description={tplError.reason}
                  actionHint={tplError.action}
                />
              ) : null}
              {tplSuccess ? <AlertBanner variant="success" title={tplSuccess} /> : null}

              <div className="flex flex-wrap items-center gap-1.5">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => startEditTemplate(t)}
                    className={`rounded-lg border-2 border-zinc-900 px-2.5 py-1 text-xs font-extrabold cursor-pointer ${
                      editingId === t.id
                        ? "bg-[#FFD100] text-zinc-900"
                        : "bg-white text-zinc-800 hover:bg-[#FFF8D6]"
                    }`}
                  >
                    {t.nama}
                  </button>
                ))}
                <Button size="sm" variant="outline" onClick={startNewTemplate}>
                  <Plus className="h-3.5 w-3.5" />
                  Baru
                </Button>
              </div>

              <div className="grid gap-3 lg:grid-cols-12">
                <div className="space-y-2.5 lg:col-span-7">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={tplNama}
                      onChange={(e) => setTplNama(e.target.value)}
                      placeholder="Nama Template"
                      className="h-9 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold"
                    />
                    <select
                      value={tplAutoRule}
                      onChange={(e) =>
                        setTplAutoRule(e.target.value as WaTemplateAutoRule)
                      }
                      className="h-9 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold"
                    >
                      <option value="manual">Pilih Manual</option>
                      <option value="if_over_12h">Otomatis jika &gt; 12 Jam</option>
                      <option value="default_ac">Otomatis Default AC</option>
                      <option value="default_store">Otomatis Default Toko</option>
                      <option value="default_ticket">Otomatis Default 1 Tiket</option>
                    </select>
                  </div>

                  <textarea
                    ref={templateTextareaRef}
                    rows={8}
                    value={tplBody}
                    onChange={(e) => setTplBody(e.target.value)}
                    className="w-full rounded-xl border-2 border-zinc-900 bg-white p-3 font-mono text-xs leading-relaxed focus:bg-[#FFF8D6] focus:outline-none"
                  />

                  <div className="flex flex-wrap gap-2">
                    {typeof editingId === "number" && editingId > 0 ? (
                      <>
                        <Button
                          size="sm"
                          disabled={savingTpl}
                          onClick={() => void saveTemplate(false)}
                        >
                          <Save className="h-3.5 w-3.5" />
                          Simpan
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={savingTpl}
                          onClick={() => void saveTemplate(true)}
                        >
                          Simpan Baru
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={savingTpl}
                          onClick={() => void deleteTemplate(editingId)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        disabled={savingTpl}
                        onClick={() => void saveTemplate(true)}
                      >
                        <Save className="h-3.5 w-3.5" />
                        Simpan Template
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-2.5 lg:col-span-5">
                  <div className="rounded-xl border-2 border-zinc-900 bg-white p-2.5">
                    <p className="mb-1.5 text-[11px] font-black text-zinc-900">
                      Klik Variabel untuk Sisipkan:
                    </p>
                    <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
                      {VARIABLE_GROUPS.map((grp) => (
                        <div key={grp}>
                          <p className="mb-1 text-[10px] font-black uppercase text-[#00529B]">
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
                                className="rounded border border-zinc-900 bg-[#FFFDF5] px-1.5 py-0.5 font-mono text-[10px] font-bold text-zinc-900 hover:bg-[#FFD100] cursor-pointer"
                              >
                                {v.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl border-2 border-zinc-900 bg-[#E7F8ED] p-2.5">
                    <p className="mb-1 text-[10px] font-black uppercase text-emerald-900">
                      Preview:
                    </p>
                    <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-zinc-900">
                      {liveEditorPreview}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Simpel */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-zinc-900 bg-white px-5 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleCopyMessage()}
            >
              {copiedMsg ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" />
                  Tersalin
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy
                </>
              )}
            </Button>

            {normalizedPhone ? (
              <Button
                size="sm"
                variant="outline"
                onClick={handleOpenFallbackWaMe}
                title="Alternatif jika ekstensi tidak dipakai"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                wa.me
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={onClose}>
              Tutup
            </Button>
            {activeTab === "compose" ? (
              <button
                type="button"
                disabled={sending || !normalizedPhone}
                onClick={() => void handleSendViaExtension()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#25D366] px-4 text-xs font-black text-zinc-950 shadow-[2px_2px_0px_#18181B] hover:bg-[#1EBE5D] disabled:opacity-50 cursor-pointer"
              >
                {sending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Membuka...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Buka Chat di Tab WA Web
                  </>
                )}
              </button>
            ) : (
              <Button size="sm" onClick={() => setActiveTab("compose")}>
                Kembali ke Pesan
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
