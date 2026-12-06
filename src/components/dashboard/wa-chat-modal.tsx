"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Save,
  Send,
  Settings2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { StoreGroupDetail } from "@/app/api/monitoring/group-detail/route";
import type { DashboardFilters } from "@/components/dashboard/filter-bar";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { FriendlyError } from "@/lib/error-messages";
import {
  checkExtensionWaStatus,
  openOrFocusWaTab,
  sendToOpenWaTab,
  type ExtensionWaStatus,
} from "@/lib/wa/extension-bridge";
import {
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
  userName: string;
  picDisplayName?: string;
  picOfficePhone?: string | null;
  picSignature?: string | null;
  waAutoSendDefault?: boolean;
  onClose: () => void;
}

const VARIABLE_GROUPS: Array<
  "Waktu & Sapaan" | "Kontak & Lokasi" | "Angka Rekap" | "Daftar & Detail"
> = ["Waktu & Sapaan", "Kontak & Lokasi", "Angka Rekap", "Daftar & Detail"];

export function WaChatModal({
  target,
  filters,
  userName,
  picDisplayName,
  picOfficePhone = null,
  picSignature = null,
  waAutoSendDefault = false,
  onClose,
}: WaChatModalProps) {
  if (!target) return null;

  const modalKey = [
    target.mode,
    target.cabang,
    target.namaAc,
    target.kodeToko ?? "",
    target.ticket?.id ?? "",
  ].join("|");

  return (
    <WaChatModalInner
      key={modalKey}
      target={target}
      filters={filters}
      userName={userName}
      picDisplayName={picDisplayName}
      picOfficePhone={picOfficePhone}
      picSignature={picSignature}
      waAutoSendDefault={waAutoSendDefault}
      onClose={onClose}
    />
  );
}

function WaChatModalInner({
  target,
  filters,
  userName,
  picDisplayName,
  picOfficePhone = null,
  picSignature = null,
  waAutoSendDefault = false,
  onClose,
}: {
  target: WaChatTarget;
  filters: DashboardFilters;
  userName: string;
  picDisplayName?: string;
  picOfficePhone?: string | null;
  picSignature?: string | null;
  waAutoSendDefault?: boolean;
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
  const [autoSelectReason, setAutoSelectReason] = useState<string>(
    "Menyesuaikan kondisi data..."
  );

  // Teks pesan final yang bisa disunting bebas sebelum dikirim
  const [customMessage, setCustomMessage] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState<string>(target.noAc ?? "");
  const [autoSendMode, setAutoSendMode] = useState<boolean>(
    Boolean(waAutoSendDefault)
  );

  // Status Chrome Extension
  const [extStatus, setExtStatus] = useState<ExtensionWaStatus | null>(null);
  const [checkingExt, setCheckingExt] = useState(true);

  // Aksi kirim
  const [sending, setSending] = useState(false);
  const [sendFeedback, setSendFeedback] = useState<{
    variant: "success" | "warning" | "error";
    title: string;
    detail: string;
  } | null>(null);
  const [copiedMsg, setCopiedMsg] = useState(false);

  // State Editor Template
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

  // 1. Cek status Extension Chrome
  useEffect(() => {
    let active = true;
    checkExtensionWaStatus()
      .then((status) => {
        if (active) setExtStatus(status);
      })
      .finally(() => {
        if (active) setCheckingExt(false);
      });

    function onBridgeReady() {
      checkExtensionWaStatus().then((status) => {
        if (active) setExtStatus(status);
      });
    }
    window.addEventListener("message", onBridgeReady);
    return () => {
      active = false;
      window.removeEventListener("message", onBridgeReady);
    };
  }, []);

  // 2. Muat template WA & detail toko/shipment jika belum preloaded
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
        title: "Nomor WA AC Belum Terisi",
        detail:
          "Isi nomor WhatsApp AC terlebih dahulu (mis. 081234567890) atau upload Master Kontak AC & AM.",
      });
      return;
    }

    setSending(true);
    setSendFeedback(null);

    const result = await sendToOpenWaTab({
      phone: cleanPhone,
      message: finalMessage,
      autoSend: autoSendMode,
      focusTab: true,
    });

    setSending(false);

    if (result.ok) {
      setSendFeedback({
        variant: "success",
        title: result.autoSent
          ? "Pesan Terkirim ke WhatsApp Web!"
          : "Draft Pesan Terisi di WhatsApp Web!",
        detail: result.autoSent
          ? `Chat AC ${target.namaAc} (${cleanPhone}) dibuka di tab WA Web dan pesan langsung dikirim.`
          : result.warning ||
            `Chat AC ${target.namaAc} sudah terbuka di tab WhatsApp Web Anda dan teks siap dikirim (tinggal tekan Enter / klik Kirim).`,
      });
      return;
    }

    setSendFeedback({
      variant: "warning",
      title: "Belum Berhasil Mengirim Otomatis ke Tab WA Web",
      detail:
        result.error ||
        "Pastikan Extension SAPA WA Web terpasang dan tab web.whatsapp.com sudah terbuka & login.",
    });
  }

  async function handleCopyMessage() {
    try {
      await navigator.clipboard.writeText(finalMessage);
      setCopiedMsg(true);
      setTimeout(() => setCopiedMsg(false), 1800);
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
      "{{sapaan}} Bapak/Ibu *{{nama_ac}}* ({{cabang}}),\nMohon bantu cek {{total_pending}} shipment pending ({{tanggal}}):\n\n{{daftar_toko}}\n\nTerima kasih 🙏\n— {{nama_pic}}"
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
      const isCreate = saveAsNew || editingId === "new" || typeof editingId !== "number" || editingId <= 0;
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
        const nextList = exists
          ? withoutLocal.map((t) => (t.id === saved.id ? saved : t))
          : [...withoutLocal, saved];
        return nextList;
      });
      setTableMissing(false);
      setEditingId(saved.id);
      setSelectedTemplateId(saved.id);
      setCustomMessage(null);
      setTplSuccess(`Template "${saved.nama}" berhasil disimpan!`);
    } catch {
      setTplError({
        title: "Koneksi Terputus",
        reason: "Gagal menghubungi server saat menyimpan template.",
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

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/60 p-3 sm:p-5">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Chat WA ke AC ${target.namaAc}`}
        className="relative z-10 flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-[#FFFDF5] shadow-[6px_6px_0px_#18181B]"
      >
        {/* Header Modal */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b-2 border-zinc-900 bg-[#25D366] px-5 py-3.5 text-zinc-900">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md border-2 border-zinc-900 bg-white px-2 py-0.5 text-[11px] font-black">
                <MessageCircle className="h-3.5 w-3.5 text-[#128C7E]" />
                CHAT WA LANGSUNG KE AC
              </span>
              <Badge variant="neutral">{target.cabang}</Badge>
              <Badge variant="warning">{autoSelectReason}</Badge>
            </div>
            <h2 className="text-lg font-black text-zinc-950">
              AC: {target.namaAc}
              {target.kodeToko ? ` • Toko ${target.kodeToko}` : ""}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal chat WA"
            className="rounded-lg border-2 border-zinc-900 bg-white p-1.5 text-zinc-900 hover:bg-[#FFE4E6] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Bar Status Chrome Extension + Tab Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-zinc-900 bg-white px-5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {checkingExt ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Mengecek Chrome Extension...
              </span>
            ) : extStatus?.extensionInstalled && extStatus.waTabOpen ? (
              <Badge variant={extStatus.waLoggedIn ? "success" : "warning"}>
                <CheckCircle2 className="h-3 w-3" />
                {extStatus.waLoggedIn
                  ? `Extension v${extStatus.version ?? "1.0"} • Tab WA Web Siap`
                  : "Extension Aktif • Login QR WA Web dulu"}
              </Badge>
            ) : extStatus?.extensionInstalled ? (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="warning">
                  Extension Aktif • Tab WA Web Belum Dibuka
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    void openOrFocusWaTab().then(() => {
                      setTimeout(() => void refreshExt(), 1000);
                    });
                  }}
                >
                  Buka web.whatsapp.com
                </Button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="neutral">
                  Extension Chrome Belum Terdeteksi
                </Badge>
                <button
                  type="button"
                  onClick={() => void refreshExt()}
                  className="inline-flex items-center gap-1 text-xs font-extrabold text-[#00529B] underline cursor-pointer"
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
              className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-900 px-3 py-1 text-xs font-extrabold cursor-pointer ${
                activeTab === "compose"
                  ? "bg-[#00529B] text-white"
                  : "bg-[#FFFDF5] text-zinc-900 hover:bg-[#DBEAFE]"
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              Kirim Pesan
            </button>
            <button
              type="button"
              onClick={() => {
                if (editingId === null) {
                  startEditTemplate(activeTemplate);
                } else {
                  setActiveTab("templates");
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg border-2 border-zinc-900 px-3 py-1 text-xs font-extrabold cursor-pointer ${
                activeTab === "templates"
                  ? "bg-[#FFD100] text-zinc-900"
                  : "bg-[#FFFDF5] text-zinc-900 hover:bg-[#FFF8D6]"
              }`}
            >
              <Settings2 className="h-3.5 w-3.5" />
              Atur Template &amp; Variabel ({templates.length})
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {loadingContext ? (
            <div className="flex items-center gap-2 rounded-xl border-2 border-zinc-900 bg-[#DBEAFE] px-4 py-3 text-xs font-extrabold text-[#00529B]">
              <Loader2 className="h-4 w-4 animate-spin" />
              Menyiapkan rekap toko, shipment, dan jam muncul untuk pesan AC...
            </div>
          ) : null}

          {activeTab === "compose" ? (
            <div className="space-y-4">
              {!extStatus?.extensionInstalled && !checkingExt ? (
                <AlertBanner
                  variant="warning"
                  title="Tips Hubungkan ke Tab WhatsApp Web yang Terbuka"
                  description="Pasang ekstensi Chrome dari folder chrome-extension/ (di chrome://extensions -> Load unpacked, atau dari Chrome Web Store Anda) agar klik Kirim langsung mengisi chat di tab web.whatsapp.com yang sudah terbuka tanpa membuka tab baru."
                  actionHint="Sementara itu, Anda tetap bisa memakai tombol 'Copy Pesan' atau 'Buka wa.me' di bawah."
                />
              ) : null}

              {sendFeedback ? (
                <AlertBanner
                  variant={sendFeedback.variant}
                  title={sendFeedback.title}
                  description={sendFeedback.detail}
                />
              ) : null}

              {/* Baris Nomor Tujuan AC + Pilih Template */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="wa-phone-input"
                    className="block text-xs font-black uppercase text-zinc-700"
                  >
                    Nomor WhatsApp AC Tujuan
                  </label>
                  <input
                    id="wa-phone-input"
                    type="text"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="h-10 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 font-mono text-sm font-bold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
                  />
                  <span className="block text-[11px] font-semibold text-zinc-500">
                    Format internasional: {normalizedPhone || "-"}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="wa-template-select"
                      className="block text-xs font-black uppercase text-zinc-700"
                    >
                      Pilih Template Otomatis / Kustom
                    </label>
                    <button
                      type="button"
                      onClick={() => startEditTemplate(activeTemplate)}
                      className="text-[11px] font-extrabold text-[#00529B] underline cursor-pointer"
                    >
                      Edit Template Ini
                    </button>
                  </div>
                  <select
                    id="wa-template-select"
                    value={activeTemplate.id}
                    onChange={(e) => {
                      setSelectedTemplateId(Number(e.target.value));
                      setCustomMessage(null);
                    }}
                    className="h-10 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 text-sm font-bold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
                  >
                    {templates.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nama}
                        {t.auto_rule !== "manual" ? " ★" : ""}
                      </option>
                    ))}
                  </select>
                  <span className="block text-[11px] font-semibold text-zinc-500">
                    Bisa diedit bebas hasilnya di kotak pesan di bawah.
                  </span>
                </div>
              </div>

              {/* Kotak Pesan Siap Kirim */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="wa-final-message"
                    className="inline-flex items-center gap-1.5 text-xs font-black uppercase text-zinc-700"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-[#00529B]" />
                    Isi Pesan (Sudah Terisi Variabel Otomatis)
                  </label>
                  {customMessage !== null ? (
                    <button
                      type="button"
                      onClick={() => setCustomMessage(null)}
                      className="text-xs font-bold text-[#E31E24] underline cursor-pointer"
                    >
                      Kembalikan ke Hasil Template
                    </button>
                  ) : null}
                </div>
                <textarea
                  id="wa-final-message"
                  rows={10}
                  value={finalMessage}
                  onChange={(e) => setCustomMessage(e.target.value)}
                  className="w-full rounded-xl border-2 border-zinc-900 bg-white p-3.5 text-sm leading-relaxed text-zinc-900 shadow-[2px_2px_0px_#18181B] focus:bg-[#FFF8D6] focus:outline-none"
                />
              </div>

              {/* Mode Kirim Otomatis vs Draft */}
              <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border-2 border-zinc-900 bg-[#FFF8D6] px-3.5 py-2.5 text-xs font-bold text-zinc-900">
                <input
                  type="checkbox"
                  checked={autoSendMode}
                  onChange={(e) => setAutoSendMode(e.target.checked)}
                  className="h-4 w-4 accent-[#E31E24]"
                />
                <span>
                  Langsung klik tombol <strong>Kirim</strong> otomatis di WhatsApp
                  Web{" "}
                  <span className="font-normal text-zinc-600">
                    (Jika dimatikan, pesan diisi sebagai draft di kotak chat WA Web
                    supaya Anda bisa cek ulang sebelum tekan Enter).
                  </span>
                </span>
              </label>
            </div>
          ) : (
            /* TAB EDITOR TEMPLATE & VARIABEL */
            <div className="space-y-4">
              {tableMissing ? (
                <AlertBanner
                  variant="warning"
                  title="Tabel Template WA (009_wa_templates.sql) Belum Dijalankan"
                  description="Saat ini aplikasi memakai 4 template bawaan lokal. Untuk menyimpan template baru/editan secara permanen di database tim, jalankan file supabase/009_wa_templates.sql di Supabase SQL Editor."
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

              {tplSuccess ? (
                <AlertBanner variant="success" title={tplSuccess} />
              ) : null}

              {/* Daftar Template */}
              <div className="flex flex-wrap items-center gap-2">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => startEditTemplate(t)}
                    className={`rounded-lg border-2 border-zinc-900 px-3 py-1.5 text-xs font-extrabold cursor-pointer ${
                      editingId === t.id ||
                      (editingId === "new" && t.id < 0 && tplNama.startsWith(t.nama))
                        ? "bg-[#FFD100] text-zinc-900 shadow-[2px_2px_0px_#18181B]"
                        : "bg-white text-zinc-800 hover:bg-[#FFF8D6]"
                    }`}
                  >
                    {t.nama}
                    {t.auto_rule !== "manual" ? ` (${t.auto_rule})` : ""}
                  </button>
                ))}
                <Button size="sm" variant="outline" onClick={startNewTemplate}>
                  <Plus className="h-3.5 w-3.5" />
                  Buat Template Baru
                </Button>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                {/* Form Editor */}
                <div className="space-y-3 lg:col-span-7">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-black text-zinc-700">
                        Nama Template
                      </label>
                      <input
                        type="text"
                        value={tplNama}
                        onChange={(e) => setTplNama(e.target.value)}
                        placeholder="Misal: Follow-Up Siang AC"
                        className="h-9 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-black text-zinc-700">
                        Aturan Pilih Otomatis
                      </label>
                      <select
                        value={tplAutoRule}
                        onChange={(e) =>
                          setTplAutoRule(e.target.value as WaTemplateAutoRule)
                        }
                        className="h-9 w-full rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold"
                      >
                        <option value="manual">Pilih Manual Saja</option>
                        <option value="if_over_12h">
                          Otomatis jika ada pesanan &gt; 12 Jam
                        </option>
                        <option value="default_ac">
                          Otomatis Default Chat Per AC
                        </option>
                        <option value="default_store">
                          Otomatis Default Chat Per Toko
                        </option>
                        <option value="default_ticket">
                          Otomatis Default Detail 1 Shipment
                        </option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-black text-zinc-700">
                      Isi Template (Klik chip variabel di kanan untuk menyisipkan)
                    </label>
                    <textarea
                      ref={templateTextareaRef}
                      rows={9}
                      value={tplBody}
                      onChange={(e) => setTplBody(e.target.value)}
                      className="w-full rounded-xl border-2 border-zinc-900 bg-white p-3 font-mono text-xs leading-relaxed focus:bg-[#FFF8D6] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {typeof editingId === "number" && editingId > 0 ? (
                      <>
                        <Button
                          size="sm"
                          disabled={savingTpl}
                          onClick={() => void saveTemplate(false)}
                        >
                          <Save className="h-3.5 w-3.5" />
                          Simpan Perubahan
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={savingTpl}
                          onClick={() => void saveTemplate(true)}
                        >
                          Simpan Sebagai Baru
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={savingTpl}
                          onClick={() => void deleteTemplate(editingId)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Hapus
                        </Button>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        disabled={savingTpl}
                        onClick={() => void saveTemplate(true)}
                      >
                        <Save className="h-3.5 w-3.5" />
                        Simpan Template ke Database
                      </Button>
                    )}
                  </div>
                </div>

                {/* Daftar Variabel Hidup + Live Preview */}
                <div className="space-y-3 lg:col-span-5">
                  <div className="rounded-xl border-2 border-zinc-900 bg-white p-3">
                    <p className="mb-2 text-xs font-black text-zinc-900">
                      Klik Variabel untuk Menyisipkan:
                    </p>
                    <div className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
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

                  <div className="rounded-xl border-2 border-zinc-900 bg-[#E7F8ED] p-3">
                    <p className="mb-1 text-[10px] font-black uppercase text-emerald-900">
                      Live Preview Hasil Variabel:
                    </p>
                    <pre className="max-h-44 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-zinc-900">
                      {liveEditorPreview}
                    </pre>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Aksi */}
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
                  Pesan Tersalin!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Pesan
                </>
              )}
            </Button>

            {normalizedPhone ? (
              <Button
                size="sm"
                variant="outline"
                onClick={handleOpenFallbackWaMe}
                title="Buka link wa.me (jika tidak memakai Extension Chrome)"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Fallback wa.me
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
                className="inline-flex h-9 items-center gap-2 rounded-xl border-2 border-zinc-900 bg-[#25D366] px-4 text-xs font-black text-zinc-950 shadow-[2px_2px_0px_#18181B] transition-all hover:bg-[#1EBE5D] disabled:opacity-50 cursor-pointer"
              >
                {sending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Mengirim ke WA Web...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    {autoSendMode
                      ? "Buka & Kirim Otomatis di WA Web"
                      : "Buka & Isi Draft di WA Web"}
                  </>
                )}
              </button>
            ) : (
              <Button
                size="sm"
                onClick={() => setActiveTab("compose")}
              >
                <AlertTriangle className="hidden" />
                Kembali ke Kirim Pesan
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
