"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  EyeOff,
  FileText,
  KeyRound,
  Loader2,
  MessageSquareWarning,
  Phone,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WaConfirmBanner } from "@/components/wa/wa-confirm-banner";
import {
  buildFullExecutiveTextReport,
  ExecutiveAcActivityCharts,
  ExecutiveNationalCharts,
  ExecutivePicCharts,
  type ExecGroupingParetoRow,
  type ExecHourlyRow,
  type ExecSlaBucket,
} from "@/components/executive/executive-charts-deck";
import {
  logWaContactOpened,
  type PendingWaConfirmation,
} from "@/lib/wa/contact-audit";
import {
  buildTempadSupervisorUrl,
  formatReadableWaPhone,
  getAutoSapaanWIB,
  normalizeWaPhone,
} from "@/lib/wa/template-engine";

function getTodayJakarta(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
}

type ExecTab = "nasional" | "pic" | "aktivitas_ac" | "audit_wa" | "direktori";

interface ExecutiveSummary {
  total: number;
  pending: number;
  done: number;
  completionPct: number;
  dsTotal: number;
  dsPending: number;
  dsDone: number;
  regTotal: number;
  regPending: number;
  regDone: number;
  daySlaTotal: number;
  daySlaPending: number;
  over12hPending: number;
  activeAcCount: number;
  neverOpenedAcCount: number;
  waConfirmedCount: number;
  waOpenedUnconfirmedCount: number;
  unresponsiveAfterWaCount: number;
}

interface RegionRow {
  region: string;
  branchCount: number;
  total: number;
  pending: number;
  done: number;
  completionPct: number;
  dsTotal: number;
  dsPending: number;
  regTotal: number;
  regPending: number;
  daySlaPending: number;
  over12hPending: number;
  activeAcCount: number;
}

interface BranchRow {
  region: string;
  cabang: string;
  pic: string;
  koordinator: string;
  total: number;
  pending: number;
  done: number;
  completionPct: number;
  dsTotal: number;
  dsPending: number;
  regTotal: number;
  regPending: number;
  daySlaPending: number;
  over12hPending: number;
}

interface PicPerfRow {
  pic: string;
  role: string;
  branchesCount: number;
  totalTickets: number;
  pendingTickets: number;
  doneTickets: number;
  completionPct: number;
  daySlaPending: number;
  waConfirmedCount: number;
  waOpenedCount: number;
  waUniqueTargets: number;
}

interface ActiveAcRow {
  actorRole: string;
  actorName: string;
  cabang: string;
  region: string;
  sessionCount: number;
  totalActiveSeconds: number;
  durationLabel: string;
  totalPageViews: number;
  firstSeenAt: string;
  lastSeenAt: string;
  deviceType: string;
  pendingCount: number;
  doneCount: number;
  daySlaPending: number;
  waConfirmedCount: number;
  phone: string | null;
}

interface NeverOpenedAcRow {
  namaAc: string;
  namaAm: string;
  cabang: string;
  region: string;
  phone: string | null;
  noAm: string | null;
  totalTickets: number;
  pendingCount: number;
  doneCount: number;
  dsPending: number;
  regPending: number;
  daySlaPending: number;
  maxDaySla: number;
  storeCount: number;
  waConfirmedCount: number;
}

interface UnresponsiveWaRow {
  targetRole: string;
  targetName: string;
  namaAm: string;
  cabang: string;
  region: string;
  phone: string | null;
  noAm: string | null;
  confirmedCount: number;
  openedCount: number;
  picNames: string[];
  lastContactedAt: string | null;
  pendingCount: number;
  doneCount: number;
  daySlaPending: number;
  maxDaySla: number;
  tempadOpenedToday: boolean;
  tempadActiveSeconds: number;
  tempadDurationLabel: string;
}

interface WaRecentLogRow {
  id: number;
  tanggal: string;
  picNama: string;
  targetRole: string;
  targetName: string;
  cabang: string | null;
  kodeToko: string | null;
  phone: string | null;
  shipmentCount: number;
  status: string;
  sourceMenu: string;
  openedAt: string;
  confirmedAt: string | null;
}

interface ExecutiveOverviewPayload {
  tanggal: string;
  latestAvailableDate: string | null;
  isFallbackDate: boolean;
  tempadPublicUrl: string;
  summary: ExecutiveSummary;
  regions: RegionRow[];
  branches: BranchRow[];
  picPerformance: PicPerfRow[];
  slaBreakdown?: ExecSlaBucket[];
  groupingPareto?: ExecGroupingParetoRow[];
  hourlyTrend?: ExecHourlyRow[];
  acActivity: {
    activeList: ActiveAcRow[];
    neverOpenedList: NeverOpenedAcRow[];
  };
  waAudit: {
    unresponsiveAfterWa: UnresponsiveWaRow[];
    recentLogs: WaRecentLogRow[];
  };
  filterOptions: {
    regions: string[];
    branches: string[];
  };
}

interface DirectoryItem {
  role: "AC" | "AM";
  nama: string;
  cabang: string;
  region: string;
  storeCount: number;
  phone: string | null;
  totalTickets: number;
  pendingTickets: number;
  daySlaPending: number;
  tempadSessionCount: number;
  tempadActiveSeconds: number;
  tempadDurationLabel: string;
  waConfirmedCount: number;
}

interface ExecutiveAccountRow {
  id: string;
  nama: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

interface ReprimandTarget {
  role: "AC" | "AM";
  name: string;
  cabang: string;
  phone: string | null;
  pendingCount: number;
  daySlaPending: number;
  waConfirmedCount: number;
  tempadOpened: boolean;
  reasonContext: string;
}

function formatWibTime(iso: string | null): string {
  if (!iso) return "-";
  try {
    return new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Jakarta",
    });
  } catch {
    return "-";
  }
}

export function ExecutiveWorkspace({
  currentUserId,
  currentUserName,
}: {
  currentUserId: string;
  currentUserName: string;
}) {
  const [activeTab, setActiveTab] = useState<ExecTab>("nasional");
  const [tanggal, setTanggal] = useState<string>("");
  const [regionFilter, setRegionFilter] = useState<string>("ALL");
  const [cabangFilter, setCabangFilter] = useState<string>("ALL");
  const [tipeFilter, setTipeFilter] = useState<"ALL" | "DS" | "REG">("ALL");

  const [data, setData] = useState<ExecutiveOverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedFullReport, setCopiedFullReport] = useState(false);

  // Directory state
  const [dirItems, setDirItems] = useState<DirectoryItem[]>([]);
  const [dirTotal, setDirTotal] = useState(0);
  const [dirLoading, setDirLoading] = useState(false);
  const [dirSearch, setDirSearch] = useState("");
  const [dirRole, setDirRole] = useState<"ALL" | "AC" | "AM">("ALL");

  // Executive account management state
  const [execUsers, setExecUsers] = useState<ExecutiveAccountRow[]>([]);
  const [showExecUsers, setShowExecUsers] = useState(false);
  const [newExecNama, setNewExecNama] = useState("");
  const [newExecPin, setNewExecPin] = useState("");
  const [savingExecUser, setSavingExecUser] = useState(false);
  const [execUserNotice, setExecUserNotice] = useState<string | null>(null);
  const [resetExecId, setResetExecId] = useState<string | null>(null);
  const [resetExecPin, setResetExecPin] = useState("");

  // Direct WA Reprimand modal state
  const [waModalTarget, setWaModalTarget] = useState<ReprimandTarget | null>(null);
  const [waPhoneInput, setWaPhoneInput] = useState("");
  const [waMessage, setWaMessage] = useState("");
  const [pendingWaConfirm, setPendingWaConfirm] =
    useState<PendingWaConfirmation | null>(null);
  const [waSuccessNotice, setWaSuccessNotice] = useState<string | null>(null);

  const fetchOverview = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) setLoading(true);
      setErrorMsg(null);
      try {
        const params = new URLSearchParams();
        if (tanggal) params.set("tanggal", tanggal);
        if (regionFilter !== "ALL") params.set("region", regionFilter);
        if (cabangFilter !== "ALL") params.set("cabang", cabangFilter);
        if (tipeFilter !== "ALL") params.set("tipe", tipeFilter);

        const res = await fetch(`/api/executive/overview?${params.toString()}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          throw new Error(
            json.error?.reason || "Gagal memuat dashboard eksekutif."
          );
        }
        setData(json as ExecutiveOverviewPayload);
        if (!tanggal && json.tanggal) {
          setTanggal(json.tanggal);
        }
      } catch (err) {
        setErrorMsg(
          err instanceof Error ? err.message : "Gagal menghubungi server."
        );
      } finally {
        setLoading(false);
      }
    },
    [tanggal, regionFilter, cabangFilter, tipeFilter]
  );

  const fetchDirectory = useCallback(async () => {
    setDirLoading(true);
    try {
      const params = new URLSearchParams();
      if (tanggal || data?.tanggal) params.set("tanggal", tanggal || data?.tanggal || getTodayJakarta());
      if (regionFilter !== "ALL") params.set("region", regionFilter);
      if (cabangFilter !== "ALL") params.set("cabang", cabangFilter);
      if (dirRole !== "ALL") params.set("role", dirRole);
      if (dirSearch.trim()) params.set("q", dirSearch.trim());

      const res = await fetch(`/api/executive/directory?${params.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setDirItems((json.items ?? []) as DirectoryItem[]);
        setDirTotal(Number(json.totalMatched ?? 0));
      }
    } finally {
      setDirLoading(false);
    }
  }, [tanggal, data?.tanggal, regionFilter, cabangFilter, dirRole, dirSearch]);

  const fetchExecUsers = useCallback(async () => {
    try {
      const res = await fetch("/api/executive/users", { cache: "no-store" });
      const json = await res.json();
      if (res.ok && json.ok) {
        setExecUsers((json.users ?? []) as ExecutiveAccountRow[]);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (activeTab === "direktori") {
      void fetchDirectory();
    }
  }, [activeTab, fetchDirectory]);

  useEffect(() => {
    if (showExecUsers) {
      void fetchExecUsers();
    }
  }, [showExecUsers, fetchExecUsers]);

  function openReprimandModal(target: ReprimandTarget) {
    const sapaan = getAutoSapaanWIB();
    const tempadLink = buildTempadSupervisorUrl(target.role, target.name);
    const lines = [
      `${sapaan} Bapak/Ibu ${target.role} *${target.name}* (${target.cabang}),`,
      "",
      `Kami dari Manajemen HO SAPA memantau masih terdapat *${target.pendingCount} pesanan pending*${
        target.daySlaPending > 0
          ? ` (termasuk *⚠️ ${target.daySlaPending} order lintas hari / Day SLA*)`
          : ""
      } di wilayah supervisi Anda hari ini.`,
    ];
    if (target.reasonContext) {
      lines.push(`Catatan pantauan: ${target.reasonContext}`);
    }
    if (target.waConfirmedCount > 0) {
      lines.push(
        `Tim PIC HO tercatat sudah menghubungi Anda *${target.waConfirmedCount}x* hari ini.`
      );
    }
    if (!target.tempadOpened) {
      lines.push(
        `Selain itu, tercatat Anda *belum membuka portal TemPad-SAPA* hari ini.`
      );
    }
    lines.push(
      "",
      "Mohon segera ditindaklanjuti dan diupdate statusnya melalui TemPad-SAPA:",
      tempadLink || "(Buka TemPad-SAPA)",
      "",
      `Terima kasih.\n— ${currentUserName} (Manajemen HO SAPA)`
    );

    setWaModalTarget(target);
    setWaPhoneInput(target.phone || "");
    setWaMessage(lines.join("\n"));
    setPendingWaConfirm(null);
    setWaSuccessNotice(null);
  }

  async function handleOpenReprimandWa() {
    if (!waModalTarget) return;
    const norm = normalizeWaPhone(waPhoneInput);
    if (!norm) {
      setWaSuccessNotice("Nomor WhatsApp belum diisi. Isi nomor HP aktif terlebih dahulu.");
      return;
    }

    const url = `https://wa.me/${encodeURIComponent(norm)}?text=${encodeURIComponent(waMessage)}`;
    window.open(url, "_blank", "noopener,noreferrer");

    const logged = await logWaContactOpened({
      tanggal: data?.tanggal || tanggal || getTodayJakarta(),
      targetRole: waModalTarget.role,
      targetName: waModalTarget.name,
      cabang: waModalTarget.cabang,
      phone: norm,
      shipmentCount: waModalTarget.pendingCount,
      sourceMenu: "executive_reprimand",
      initialStatus: "OPENED",
    });

    setPendingWaConfirm({
      logId: logged.id,
      targetRole: waModalTarget.role,
      targetName: waModalTarget.name,
      cabang: waModalTarget.cabang,
      shipmentCount: waModalTarget.pendingCount,
      openedAt: new Date().toISOString(),
    });
  }

  async function handleCreateExecUser(e: React.FormEvent) {
    e.preventDefault();
    setSavingExecUser(true);
    setExecUserNotice(null);
    try {
      const res = await fetch("/api/executive/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nama: newExecNama, pin: newExecPin }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setExecUserNotice(json.error?.reason || "Gagal menambah akun Petinggi.");
        return;
      }
      setNewExecNama("");
      setNewExecPin("");
      setExecUserNotice(`Akun Petinggi ${json.user.nama} berhasil dibuat.`);
      void fetchExecUsers();
    } finally {
      setSavingExecUser(false);
    }
  }

  async function handleUpdateExecUser(
    id: string,
    payload: { is_active?: boolean; newPin?: string },
    msg: string
  ) {
    setSavingExecUser(true);
    setExecUserNotice(null);
    try {
      const res = await fetch("/api/executive/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, ...payload }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setExecUserNotice(json.error?.reason || "Gagal memperbarui akun.");
        return;
      }
      setResetExecId(null);
      setResetExecPin("");
      setExecUserNotice(msg);
      void fetchExecUsers();
    } finally {
      setSavingExecUser(false);
    }
  }

  const tempadNasionalUrl = useMemo(() => {
    const base = (data?.tempadPublicUrl || "").replace(/\/+$/, "");
    if (typeof window !== "undefined" && window.location.hostname === "localhost") {
      return "http://localhost:3001/nasional/";
    }
    return base ? `${base}/nasional/` : "/nasional/";
  }, [data?.tempadPublicUrl]);

  const summary = data?.summary;
  const scopeLabel = useMemo(() => {
    const parts: string[] = [];
    if (cabangFilter !== "ALL") parts.push(cabangFilter);
    else if (regionFilter !== "ALL") parts.push(regionFilter);
    else parts.push("Nasional");
    if (tipeFilter !== "ALL") parts.push(tipeFilter);
    return parts.join(" • ");
  }, [regionFilter, cabangFilter, tipeFilter]);

  async function handleCopyFullExecutiveText() {
    if (!data || !summary) return;
    const report = buildFullExecutiveTextReport({
      tanggal: data.tanggal,
      scopeLabel,
      summary,
      regions: data.regions,
      branches: data.branches,
      picPerformance: data.picPerformance,
      groupingPareto: data.groupingPareto ?? [],
      neverOpenedCount: data.acActivity.neverOpenedList.length,
      unresponsiveWaCount: data.waAudit.unresponsiveAfterWa.length,
    });
    try {
      await navigator.clipboard.writeText(report);
      setCopiedFullReport(true);
      window.setTimeout(() => setCopiedFullReport(false), 2400);
    } catch {
      // ignore
    }
  }

  return (
    <main className="w-full space-y-5 px-3 py-4 sm:px-5 lg:px-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-zinc-900 bg-gradient-to-r from-[#00529B] via-[#0B5FA5] to-[#107C41] p-4 text-white shadow-[4px_4px_0px_#18181B]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2.5 py-0.5 text-[11px] font-black uppercase text-zinc-900">
              <Crown className="h-3.5 w-3.5" />
              Command Center Petinggi
            </span>
            <span className="rounded-lg bg-white/15 px-2 py-0.5 text-[11px] font-bold">
              Akun: {currentUserName}
            </span>
            {data?.isFallbackDate && (
              <span className="rounded-lg bg-amber-300 px-2 py-0.5 text-[11px] font-black text-zinc-900">
                Data Terakhir: {data.tanggal}
              </span>
            )}
          </div>
          <h1 className="text-lg font-black tracking-tight sm:text-2xl">
            Pemantauan Nasional, Kinerja PIC &amp; Kedisiplinan AC/AM
          </h1>
          <p className="text-xs font-medium text-blue-100">
            Pantau pendingan Nasional (DS vs Reguler), Day SLA, aktivitas &amp; durasi buka TemPad-SAPA, serta audit kontak WA tim magang secara langsung.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!data}
            onClick={() => void handleCopyFullExecutiveText()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-white px-3 py-2 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#FFF8D6] disabled:opacity-50"
          >
            {copiedFullReport ? (
              <Check className="h-3.5 w-3.5 text-emerald-700" />
            ) : (
              <FileText className="h-3.5 w-3.5 text-[#00529B]" />
            )}
            <span>
              {copiedFullReport ? "Laporan Teks Disalin!" : "Salin Laporan WA"}
            </span>
          </button>

          <a
            href={tempadNasionalUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-3 py-2 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-amber-300"
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>TemPad /nasional (@sat.co.id)</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>

          <Link
            href="/analytics/"
            prefetch={false}
            className="inline-flex items-center gap-1.5 rounded-xl border-2 border-white/40 bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span>Analytics BI</span>
          </Link>

          <button
            type="button"
            onClick={() => setShowExecUsers((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 border-white/40 bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Akun Petinggi</span>
          </button>
        </div>
      </div>

      {/* Collapsible Executive Account Management */}
      {showExecUsers && (
        <Card className="border-amber-500 bg-[#FFFDF5]">
          <CardHeader className="flex flex-row items-center justify-between py-3">
            <CardTitle className="flex items-center gap-2 text-sm uppercase">
              <Crown className="h-4 w-4 text-amber-600" />
              Manajemen Akun Petinggi (Executive Only — Tidak Bisa Diakses Super Admin)
            </CardTitle>
            <button
              type="button"
              onClick={() => setShowExecUsers(false)}
              className="rounded-lg border border-zinc-300 p-1 hover:bg-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          </CardHeader>
          <CardContent className="space-y-3 pt-0">
            {execUserNotice && (
              <AlertBanner variant="info" title={execUserNotice} />
            )}
            <form
              onSubmit={handleCreateExecUser}
              className="grid gap-2 sm:grid-cols-3"
            >
              <input
                type="text"
                required
                placeholder="Nama Akun Petinggi Baru (mis. PAK DANANG)"
                value={newExecNama}
                onChange={(e) => setNewExecNama(e.target.value)}
                className="h-9 rounded-lg border-2 border-zinc-900 bg-white px-3 text-xs font-bold uppercase focus:outline-none"
              />
              <input
                type="text"
                inputMode="numeric"
                required
                placeholder="PIN 4–6 angka"
                value={newExecPin}
                onChange={(e) =>
                  setNewExecPin(e.target.value.replace(/\D/g, "").slice(0, 6))
                }
                className="h-9 rounded-lg border-2 border-zinc-900 bg-white px-3 font-mono text-xs font-bold focus:outline-none"
              />
              <Button
                type="submit"
                size="sm"
                disabled={savingExecUser || newExecNama.trim().length < 2 || newExecPin.length < 4}
                className="h-9"
              >
                <UserPlus className="h-3.5 w-3.5" />
                Tambah Akun Petinggi
              </Button>
            </form>

            <div className="overflow-x-auto rounded-xl border-2 border-zinc-900 bg-white">
              <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                <thead className="bg-zinc-900 font-black uppercase text-white">
                  <tr>
                    <th className="px-3 py-2">Nama</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200">
                  {execUsers.map((eu) => {
                    const isSelf = eu.id === currentUserId;
                    return (
                      <tr key={eu.id}>
                        <td className="px-3 py-2 font-extrabold text-zinc-900">
                          {eu.nama} {isSelf && <Badge variant="warning">Anda</Badge>}
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={eu.is_active ? "success" : "danger"}>
                            {eu.is_active ? "Aktif" : "Nonaktif"}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-1.5">
                            {resetExecId === eu.id ? (
                              <>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="PIN baru"
                                  value={resetExecPin}
                                  onChange={(e) =>
                                    setResetExecPin(
                                      e.target.value.replace(/\D/g, "").slice(0, 6)
                                    )
                                  }
                                  className="h-7 w-24 rounded border border-zinc-400 px-2 font-mono text-xs"
                                />
                                <Button
                                  size="sm"
                                  disabled={savingExecUser || resetExecPin.length < 4}
                                  onClick={() =>
                                    void handleUpdateExecUser(
                                      eu.id,
                                      { newPin: resetExecPin },
                                      `PIN ${eu.nama} diperbarui.`
                                    )
                                  }
                                >
                                  Simpan
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setResetExecId(null)}
                                >
                                  Batal
                                </Button>
                              </>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setResetExecId(eu.id);
                                  setResetExecPin("");
                                }}
                              >
                                <KeyRound className="h-3 w-3" />
                                Reset PIN
                              </Button>
                            )}
                            {!isSelf && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={savingExecUser}
                                onClick={() =>
                                  void handleUpdateExecUser(
                                    eu.id,
                                    { is_active: !eu.is_active },
                                    `Status akun ${eu.nama} diperbarui.`
                                  )
                                }
                              >
                                {eu.is_active ? (
                                  <>
                                    <UserX className="h-3 w-3 text-red-600" />
                                    Nonaktifkan
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="h-3 w-3 text-emerald-700" />
                                    Aktifkan
                                  </>
                                )}
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border-2 border-zinc-900 bg-white p-3 shadow-[3px_3px_0px_#18181B]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-zinc-50 px-2.5 py-1.5">
            <Calendar className="h-3.5 w-3.5 text-[#00529B]" />
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              className="bg-transparent text-xs font-bold text-zinc-900 focus:outline-none"
            />
          </div>

          <select
            value={regionFilter}
            onChange={(e) => {
              setRegionFilter(e.target.value);
              setCabangFilter("ALL");
            }}
            className="h-9 rounded-xl border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold text-zinc-900"
          >
            <option value="ALL">Semua Region (Nasional)</option>
            {(data?.filterOptions.regions ?? []).map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            value={cabangFilter}
            onChange={(e) => setCabangFilter(e.target.value)}
            className="h-9 rounded-xl border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold text-zinc-900"
          >
            <option value="ALL">Semua Cabang</option>
            {(data?.filterOptions.branches ?? []).map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <div className="inline-flex overflow-hidden rounded-xl border-2 border-zinc-900 bg-zinc-100 p-0.5 text-xs font-black">
            {(["ALL", "DS", "REG"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTipeFilter(t)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 transition ${
                  tipeFilter === t
                    ? "bg-[#00529B] text-white"
                    : "text-zinc-700 hover:bg-white"
                }`}
              >
                {t === "ALL" ? "DS + REG" : t === "DS" ? "Digital Store" : "Reguler"}
              </button>
            ))}
          </div>
        </div>

        <Button
          size="sm"
          variant="outline"
          disabled={loading}
          onClick={() => void fetchOverview()}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Segarkan Data
        </Button>
      </div>

      {errorMsg && (
        <AlertBanner
          variant="error"
          title="Gagal Memuat Panel Eksekutif"
          description={errorMsg}
        />
      )}

      {/* KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          <Card className="bg-white">
            <CardContent className="p-3.5">
              <p className="text-[11px] font-black uppercase text-zinc-500">
                Pending Aktif
              </p>
              <p className="mt-1 text-2xl font-black text-[#E31E24]">
                {summary.pending.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] font-bold text-zinc-600">
                dari {summary.total.toLocaleString("id-ID")} order ({summary.completionPct}% selesai)
              </p>
            </CardContent>
          </Card>

          <Card className="bg-white">
            <CardContent className="p-3.5">
              <p className="text-[11px] font-black uppercase text-zinc-500">
                DS vs Reguler
              </p>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-xl font-black text-[#00529B]">
                  {summary.dsPending.toLocaleString("id-ID")}
                </span>
                <span className="text-xs font-bold text-zinc-400">DS</span>
                <span className="text-zinc-300">|</span>
                <span className="text-xl font-black text-emerald-700">
                  {summary.regPending.toLocaleString("id-ID")}
                </span>
                <span className="text-xs font-bold text-zinc-400">REG</span>
              </div>
              <p className="text-[11px] font-bold text-zinc-600">
                Total: {summary.dsTotal} DS • {summary.regTotal} REG
              </p>
            </CardContent>
          </Card>

          <Card className="border-red-600 bg-red-50/70">
            <CardContent className="p-3.5">
              <p className="text-[11px] font-black uppercase text-red-700">
                ⚠️ Day SLA (≥ 1 Hari)
              </p>
              <p className="mt-1 text-2xl font-black text-red-700">
                {summary.daySlaPending.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] font-bold text-red-900/80">
                &gt; 12 Jam hari ini: {summary.over12hPending.toLocaleString("id-ID")}
              </p>
            </CardContent>
          </Card>

          <Card className="bg-emerald-50/60">
            <CardContent className="p-3.5">
              <p className="text-[11px] font-black uppercase text-emerald-800">
                AC/AM Buka TemPad
              </p>
              <p className="mt-1 text-2xl font-black text-emerald-700">
                {summary.activeAcCount.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] font-bold text-emerald-900/80">
                Aktif masuk hari ini
              </p>
            </CardContent>
          </Card>

          <Card className="border-amber-600 bg-amber-50/80">
            <CardContent className="p-3.5">
              <p className="text-[11px] font-black uppercase text-amber-900">
                AC Belum Buka TemPad
              </p>
              <p className="mt-1 text-2xl font-black text-amber-800">
                {summary.neverOpenedAcCount.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] font-bold text-amber-900/80">
                Punya pending tapi 0 sesi
              </p>
            </CardContent>
          </Card>

          <Card className="bg-blue-50/70">
            <CardContent className="p-3.5">
              <p className="text-[11px] font-black uppercase text-[#00529B]">
                Audit WA Terverifikasi
              </p>
              <p className="mt-1 text-2xl font-black text-[#00529B]">
                {summary.waConfirmedCount.toLocaleString("id-ID")}
              </p>
              <p className="text-[11px] font-bold text-zinc-700">
                AC belum proses: <span className="text-red-700">{summary.unresponsiveAfterWaCount}</span>
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* 5 Main Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b-2 border-zinc-900 pb-2">
        {[
          {
            key: "nasional" as const,
            label: "Nasional & DS/REG",
            icon: Building2,
            badge: data?.regions.length ?? 0,
          },
          {
            key: "pic" as const,
            label: "Kinerja PIC / Magang",
            icon: Users,
            badge: data?.picPerformance.length ?? 0,
          },
          {
            key: "aktivitas_ac" as const,
            label: "Aktivitas & Durasi AC/AM",
            icon: Clock,
            badge: summary?.neverOpenedAcCount ?? 0,
            dangerBadge: (summary?.neverOpenedAcCount ?? 0) > 0,
          },
          {
            key: "audit_wa" as const,
            label: "Audit WA & Teguran AC",
            icon: MessageSquareWarning,
            badge: summary?.unresponsiveAfterWaCount ?? 0,
            dangerBadge: (summary?.unresponsiveAfterWaCount ?? 0) > 0,
          },
          {
            key: "direktori" as const,
            label: "Direktori AM/AC",
            icon: Phone,
            badge: null,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-2 px-3.5 py-2 text-xs font-black transition ${
                active
                  ? "border-zinc-900 bg-[#FFD100] text-zinc-900 shadow-[2px_2px_0px_#18181B]"
                  : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
              {tab.badge !== null && (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-black ${
                    tab.dangerBadge
                      ? "bg-[#E31E24] text-white"
                      : active
                        ? "bg-zinc-900 text-white"
                        : "bg-zinc-200 text-zinc-800"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading && !data ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border-2 border-zinc-900 bg-white p-10 text-sm font-bold text-zinc-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#00529B]" />
          Memuat data komando eksekutif...
        </div>
      ) : null}

      {/* TAB 1: NASIONAL & DS/REG */}
      {data && activeTab === "nasional" && (
        <div className="space-y-5">
          <ExecutiveNationalCharts
            tanggal={data.tanggal}
            scopeLabel={scopeLabel}
            summary={data.summary}
            regions={data.regions}
            branches={data.branches}
            slaBreakdown={data.slaBreakdown ?? []}
            groupingPareto={data.groupingPareto ?? []}
            hourlyTrend={data.hourlyTrend ?? []}
            onSelectRegion={(reg) => {
              setRegionFilter(reg);
              setCabangFilter("ALL");
            }}
            onSelectBranch={(cab) => {
              setCabangFilter(cab);
            }}
          />

          <div className="grid gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader className="py-3">
              <CardTitle className="text-xs uppercase">
                Ringkasan Per Region ({data.regions.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="overflow-x-auto rounded-xl border-2 border-zinc-900">
                <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                  <thead className="bg-zinc-900 font-black uppercase text-white">
                    <tr>
                      <th className="px-3 py-2.5">Region</th>
                      <th className="px-2 py-2.5 text-right">Pending</th>
                      <th className="px-2 py-2.5 text-right">DS / REG</th>
                      <th className="px-2 py-2.5 text-right">⚠️ Day SLA</th>
                      <th className="px-2 py-2.5 text-right">Selesai</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 bg-white">
                    {data.regions.map((r) => (
                      <tr
                        key={r.region}
                        onClick={() => {
                          setRegionFilter(r.region);
                          setCabangFilter("ALL");
                        }}
                        className="cursor-pointer hover:bg-[#FFF8D6]"
                      >
                        <td className="px-3 py-2.5">
                          <p className="font-black text-[#00529B]">{r.region}</p>
                          <p className="text-[10.5px] font-semibold text-zinc-500">
                            {r.branchCount} Cabang • {r.activeAcCount} AC aktif
                          </p>
                        </td>
                        <td className="px-2 py-2.5 text-right font-black text-[#E31E24]">
                          {r.pending.toLocaleString("id-ID")}
                        </td>
                        <td className="px-2 py-2.5 text-right font-bold text-zinc-700">
                          <span className="text-[#00529B]">{r.dsPending}</span>
                          {" / "}
                          <span className="text-emerald-700">{r.regPending}</span>
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          {r.daySlaPending > 0 ? (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 font-black text-red-700">
                              {r.daySlaPending}
                            </span>
                          ) : (
                            <span className="text-zinc-400">0</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right font-black text-emerald-700">
                          {r.completionPct}%
                        </td>
                      </tr>
                    ))}
                    {data.regions.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center font-bold text-zinc-500">
                          Tidak ada data pesanan untuk filter ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="py-3">
              <CardTitle className="text-xs uppercase">
                Peringkat Pendingan Per Cabang ({data.branches.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="max-h-[460px] overflow-auto rounded-xl border-2 border-zinc-900">
                <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                  <thead className="sticky top-0 bg-zinc-900 font-black uppercase text-white">
                    <tr>
                      <th className="px-3 py-2.5">Cabang / Region</th>
                      <th className="px-2 py-2.5">PIC HO</th>
                      <th className="px-2 py-2.5 text-right">Pending</th>
                      <th className="px-2 py-2.5 text-right">DS / REG</th>
                      <th className="px-2 py-2.5 text-right">⚠️ Day SLA</th>
                      <th className="px-2 py-2.5 text-right">% Selesai</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 bg-white">
                    {data.branches.map((b) => (
                      <tr key={`${b.region}-${b.cabang}`} className="hover:bg-zinc-50">
                        <td className="px-3 py-2">
                          <p className="font-black text-zinc-900">{b.cabang}</p>
                          <p className="text-[10.5px] font-semibold text-zinc-500">
                            {b.region}
                          </p>
                        </td>
                        <td className="px-2 py-2 font-bold text-zinc-700">
                          {b.pic}
                        </td>
                        <td className="px-2 py-2 text-right font-black text-[#E31E24]">
                          {b.pending.toLocaleString("id-ID")}
                        </td>
                        <td className="px-2 py-2 text-right font-bold">
                          <span className="text-[#00529B]">{b.dsPending}</span>
                          {" / "}
                          <span className="text-emerald-700">{b.regPending}</span>
                        </td>
                        <td className="px-2 py-2 text-right">
                          {b.daySlaPending > 0 ? (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 font-black text-red-700">
                              {b.daySlaPending}
                            </span>
                          ) : (
                            <span className="text-zinc-400">0</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right font-black text-emerald-700">
                          {b.completionPct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
          </div>
        </div>
      )}

      {/* TAB 2: KINERJA PIC / MAGANG */}
      {data && activeTab === "pic" && (
        <div className="space-y-4">
          <ExecutivePicCharts
            tanggal={data.tanggal}
            picPerformance={data.picPerformance}
          />
          <Card>
          <CardHeader className="py-3">
            <CardTitle className="text-xs uppercase">
              Pantauan Kinerja Tim PIC / Anak Magang ({data.picPerformance.length} Personil)
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="overflow-x-auto rounded-xl border-2 border-zinc-900">
              <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                <thead className="bg-zinc-900 font-black uppercase text-white">
                  <tr>
                    <th className="px-3 py-2.5">Nama PIC / Magang</th>
                    <th className="px-3 py-2.5 text-right">Cabang</th>
                    <th className="px-3 py-2.5 text-right">Total Order</th>
                    <th className="px-3 py-2.5 text-right">Pending</th>
                    <th className="px-3 py-2.5 text-right">⚠️ Day SLA</th>
                    <th className="px-3 py-2.5 text-right">Selesai</th>
                    <th className="px-3 py-2.5 text-right">WA Terverifikasi</th>
                    <th className="px-3 py-2.5 text-right">WA Belum Konfirmasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 bg-white">
                  {data.picPerformance.map((p) => (
                    <tr key={p.pic} className="hover:bg-zinc-50">
                      <td className="px-3 py-2.5">
                        <span className="font-black text-zinc-900">{p.pic}</span>
                        {p.role === "super_admin" && (
                          <Badge variant="warning" className="ml-1.5 text-[10px]">
                            Admin
                          </Badge>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-zinc-600">
                        {p.branchesCount}
                      </td>
                      <td className="px-3 py-2.5 text-right font-black text-zinc-900">
                        {p.totalTickets.toLocaleString("id-ID")}
                      </td>
                      <td className="px-3 py-2.5 text-right font-black text-[#E31E24]">
                        {p.pendingTickets.toLocaleString("id-ID")}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {p.daySlaPending > 0 ? (
                          <span className="rounded bg-red-100 px-1.5 py-0.5 font-black text-red-700">
                            {p.daySlaPending}
                          </span>
                        ) : (
                          <span className="text-zinc-400">0</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span className="font-black text-emerald-700">
                          {p.doneTickets.toLocaleString("id-ID")} ({p.completionPct}%)
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 font-black text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          {p.waConfirmedCount}x ({p.waUniqueTargets} AC)
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold text-amber-700">
                        {p.waOpenedCount > 0 ? `${p.waOpenedCount}x dibuka` : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: AKTIVITAS & DURASI AC/AM */}
      {data && activeTab === "aktivitas_ac" && (
        <div className="space-y-4">
          <ExecutiveAcActivityCharts
            tanggal={data.tanggal}
            activeList={data.acActivity.activeList}
            neverOpenedCount={data.acActivity.neverOpenedList.length}
          />
          {/* Daftar Merah: AC Belum Buka TemPad Hari Ini */}
          <Card className="border-red-600">
            <CardHeader className="bg-red-50/70 py-3">
              <CardTitle className="flex items-center gap-2 text-xs uppercase text-red-800">
                <EyeOff className="h-4 w-4" />
                Daftar Merah: AC Punya Pendingan Tapi BELUM BUKA TemPad-SAPA Hari Ini (
                {data.acActivity.neverOpenedList.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              <div className="max-h-[380px] overflow-auto rounded-xl border-2 border-zinc-900">
                <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                  <thead className="sticky top-0 bg-zinc-900 font-black uppercase text-white">
                    <tr>
                      <th className="px-3 py-2.5">Nama AC / Cabang</th>
                      <th className="px-2 py-2.5 text-right">Pending</th>
                      <th className="px-2 py-2.5 text-right">⚠️ Day SLA</th>
                      <th className="px-2 py-2.5 text-right">Dihubungi PIC</th>
                      <th className="px-3 py-2.5 text-right">Tindakan Petinggi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 bg-white">
                    {data.acActivity.neverOpenedList.map((ac) => (
                      <tr key={`${ac.cabang}-${ac.namaAc}`} className="hover:bg-red-50/40">
                        <td className="px-3 py-2">
                          <p className="font-black text-zinc-900">{ac.namaAc}</p>
                          <p className="text-[10.5px] font-semibold text-zinc-500">
                            {ac.cabang} • {ac.region} • {ac.storeCount} Toko
                          </p>
                        </td>
                        <td className="px-2 py-2 text-right font-black text-[#E31E24]">
                          {ac.pendingCount}
                        </td>
                        <td className="px-2 py-2 text-right">
                          {ac.daySlaPending > 0 ? (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 font-black text-red-700">
                              {ac.daySlaPending} (Max {ac.maxDaySla} Hr)
                            </span>
                          ) : (
                            <span className="text-zinc-400">0</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right font-bold text-zinc-700">
                          {ac.waConfirmedCount > 0 ? `${ac.waConfirmedCount}x WA` : "Belum"}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              openReprimandModal({
                                role: "AC",
                                name: ac.namaAc,
                                cabang: ac.cabang,
                                phone: ac.phone,
                                pendingCount: ac.pendingCount,
                                daySlaPending: ac.daySlaPending,
                                waConfirmedCount: ac.waConfirmedCount,
                                tempadOpened: false,
                                reasonContext:
                                  "Belum membuka TemPad-SAPA sama sekali hari ini padahal ada pendingan aktif.",
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#E31E24] px-2.5 py-1 text-[11px] font-black text-white hover:bg-red-700"
                          >
                            <Send className="h-3 w-3" />
                            <span>Tegur AC</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                    {data.acActivity.neverOpenedList.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center font-bold text-emerald-700">
                          Semua AC dengan pendingan sudah membuka TemPad-SAPA hari ini!
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Riwayat AC/AM Aktif + Durasi */}
          <Card>
            <CardHeader className="py-3">
              <CardTitle className="flex items-center gap-2 text-xs uppercase">
                <Activity className="h-4 w-4 text-emerald-700" />
                Riwayat Kunjungan &amp; Durasi Aktif AC/AM di TemPad-SAPA (
                {data.acActivity.activeList.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="max-h-[400px] overflow-auto rounded-xl border-2 border-zinc-900">
                <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                  <thead className="sticky top-0 bg-zinc-900 font-black uppercase text-white">
                    <tr>
                      <th className="px-3 py-2.5">Nama AC/AM</th>
                      <th className="px-2 py-2.5 text-right">Sesi Buka</th>
                      <th className="px-2 py-2.5 text-right">Durasi Aktif</th>
                      <th className="px-2 py-2.5 text-right">Masuk / Terakhir</th>
                      <th className="px-2 py-2.5 text-right">Sisa Pending</th>
                      <th className="px-3 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 bg-white">
                    {data.acActivity.activeList.map((a) => (
                      <tr key={`${a.actorRole}-${a.actorName}`} className="hover:bg-zinc-50">
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            <Badge variant="info" className="text-[10px]">
                              {a.actorRole}
                            </Badge>
                            <span className="font-black text-zinc-900">
                              {a.actorName}
                            </span>
                          </div>
                          <p className="text-[10.5px] font-semibold text-zinc-500">
                            {a.cabang} • {a.region} • {a.deviceType}
                          </p>
                        </td>
                        <td className="px-2 py-2 text-right font-bold text-zinc-800">
                          {a.sessionCount}x
                        </td>
                        <td className="px-2 py-2 text-right">
                          <span className="rounded-lg bg-emerald-100 px-2 py-0.5 font-black text-emerald-800">
                            {a.durationLabel}
                          </span>
                        </td>
                        <td className="px-2 py-2 text-right font-mono text-[11px] text-zinc-600">
                          {formatWibTime(a.firstSeenAt)} – {formatWibTime(a.lastSeenAt)} WIB
                        </td>
                        <td className="px-2 py-2 text-right font-black text-[#E31E24]">
                          {a.pendingCount}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              openReprimandModal({
                                role: a.actorRole === "AM" ? "AM" : "AC",
                                name: a.actorName,
                                cabang: a.cabang,
                                phone: a.phone,
                                pendingCount: a.pendingCount,
                                daySlaPending: a.daySlaPending,
                                waConfirmedCount: a.waConfirmedCount,
                                tempadOpened: true,
                                reasonContext: `Terpantau aktif di TemPad (${a.durationLabel}), mohon percepat penyelesaian sisa pendingan.`,
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-[11px] font-black text-zinc-900 hover:bg-[#FFF8D6]"
                          >
                            <Phone className="h-3 w-3 text-[#107C41]" />
                            <span>WA</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                    {data.acActivity.activeList.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center font-bold text-zinc-500">
                          Belum ada rekaman sesi aktif AC/AM di TemPad-SAPA untuk tanggal ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: AUDIT WA & TEGURAN AC */}
      {data && activeTab === "audit_wa" && (
        <div className="space-y-4">
          <Card className="border-amber-600">
            <CardHeader className="bg-amber-50/70 py-3">
              <CardTitle className="flex items-center gap-2 text-xs uppercase text-amber-950">
                <AlertTriangle className="h-4 w-4 text-[#E31E24]" />
                AC Sudah Dihubungi PIC (WA Terverifikasi) Tapi Belum Selesai Diproses (
                {data.waAudit.unresponsiveAfterWa.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3">
              <div className="overflow-x-auto rounded-xl border-2 border-zinc-900">
                <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                  <thead className="bg-zinc-900 font-black uppercase text-white">
                    <tr>
                      <th className="px-3 py-2.5">AC / Cabang</th>
                      <th className="px-2 py-2.5">Dihubungi Oleh PIC</th>
                      <th className="px-2 py-2.5 text-right">Buka TemPad?</th>
                      <th className="px-2 py-2.5 text-right">Sisa Pending</th>
                      <th className="px-3 py-2.5 text-right">Teguran Langsung</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 bg-white">
                    {data.waAudit.unresponsiveAfterWa.map((row) => (
                      <tr key={`${row.cabang}-${row.targetName}`} className="hover:bg-amber-50/40">
                        <td className="px-3 py-2">
                          <p className="font-black text-zinc-900">{row.targetName}</p>
                          <p className="text-[10.5px] font-semibold text-zinc-500">
                            {row.cabang} • {row.region}
                          </p>
                        </td>
                        <td className="px-2 py-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 font-black text-[#00529B]">
                            {row.confirmedCount}x Terkirim
                          </span>
                          <p className="mt-0.5 text-[10.5px] font-semibold text-zinc-600">
                            PIC: {row.picNames.join(", ")} • {formatWibTime(row.lastContactedAt)} WIB
                          </p>
                        </td>
                        <td className="px-2 py-2 text-right">
                          {row.tempadOpenedToday ? (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-bold text-emerald-800">
                              {row.tempadDurationLabel}
                            </span>
                          ) : (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 font-black text-red-700">
                              Belum Buka
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right font-black text-[#E31E24]">
                          {row.pendingCount}
                          {row.daySlaPending > 0 && (
                            <span className="ml-1 text-[10px]">
                              (⚠️ {row.daySlaPending})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                openReprimandModal({
                                  role: "AC",
                                  name: row.targetName,
                                  cabang: row.cabang,
                                  phone: row.phone,
                                  pendingCount: row.pendingCount,
                                  daySlaPending: row.daySlaPending,
                                  waConfirmedCount: row.confirmedCount,
                                  tempadOpened: row.tempadOpenedToday,
                                  reasonContext: `Sudah di-follow up tim PIC HO (${row.picNames.join(", ")}) sebanyak ${row.confirmedCount}x namun masih ada ${row.pendingCount} order pending.`,
                                })
                              }
                              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#E31E24] px-2.5 py-1 text-[11px] font-black text-white hover:bg-red-700"
                            >
                              <Send className="h-3 w-3" />
                              <span>Tegur AC</span>
                            </button>
                            {row.namaAm && (
                              <button
                                type="button"
                                onClick={() =>
                                  openReprimandModal({
                                    role: "AM",
                                    name: row.namaAm,
                                    cabang: row.cabang,
                                    phone: row.noAm,
                                    pendingCount: row.pendingCount,
                                    daySlaPending: row.daySlaPending,
                                    waConfirmedCount: row.confirmedCount,
                                    tempadOpened: row.tempadOpenedToday,
                                    reasonContext: `Eskalasi AC ${row.targetName}: sudah dihubungi tim HO ${row.confirmedCount}x namun ${row.pendingCount} order masih belum selesai diproses.`,
                                  })
                                }
                                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2 py-1 text-[11px] font-black text-zinc-900 hover:bg-amber-300"
                              >
                                <span>Eskalasi AM</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {data.waAudit.unresponsiveAfterWa.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center font-bold text-zinc-500">
                          Belum ada AC yang mengabaikan kontak WA terverifikasi pada tanggal ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-xs uppercase">
                Log Riwayat Kontak WhatsApp Terbaru ({data.waAudit.recentLogs.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="max-h-[340px] overflow-auto rounded-xl border-2 border-zinc-900">
                <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                  <thead className="sticky top-0 bg-zinc-900 font-black uppercase text-white">
                    <tr>
                      <th className="px-3 py-2">Waktu</th>
                      <th className="px-3 py-2">PIC Pengirim</th>
                      <th className="px-3 py-2">Target</th>
                      <th className="px-3 py-2">Menu</th>
                      <th className="px-3 py-2">Status Verifikasi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 bg-white">
                    {data.waAudit.recentLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-3 py-2 font-mono text-[11px] text-zinc-600">
                          {formatWibTime(l.confirmedAt || l.openedAt)} WIB
                        </td>
                        <td className="px-3 py-2 font-extrabold text-zinc-900">
                          {l.picNama}
                        </td>
                        <td className="px-3 py-2">
                          <span className="font-bold text-zinc-900">
                            {l.targetRole} {l.targetName}
                          </span>
                          {l.cabang && (
                            <span className="ml-1 text-[10.5px] text-zinc-500">
                              ({l.cabang})
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-[11px] font-semibold text-zinc-600">
                          {l.sourceMenu}
                        </td>
                        <td className="px-3 py-2">
                          {l.status === "CONFIRMED_SENT" ? (
                            <Badge variant="success">✅ Terkirim</Badge>
                          ) : l.status === "CANCELLED" ? (
                            <Badge variant="danger">Batal</Badge>
                          ) : (
                            <Badge variant="warning">Baru Dibuka</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                    {data.waAudit.recentLogs.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center font-bold text-zinc-500">
                          Belum ada riwayat kontak WhatsApp tercatat hari ini.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: DIREKTORI AM/AC */}
      {activeTab === "direktori" && (
        <Card>
          <CardHeader className="flex flex-wrap items-center justify-between gap-2 py-3">
            <CardTitle className="text-xs uppercase">
              Direktori Nasional AM &amp; AC ({dirTotal.toLocaleString("id-ID")} Terdaftar)
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  placeholder="Cari nama AC/AM atau cabang..."
                  value={dirSearch}
                  onChange={(e) => setDirSearch(e.target.value)}
                  className="h-8 w-56 rounded-lg border-2 border-zinc-900 bg-white pl-8 pr-2.5 text-xs font-bold focus:outline-none"
                />
              </div>
              <select
                value={dirRole}
                onChange={(e) => setDirRole(e.target.value as "ALL" | "AC" | "AM")}
                className="h-8 rounded-lg border-2 border-zinc-900 bg-white px-2 text-xs font-bold"
              >
                <option value="ALL">Semua (AC &amp; AM)</option>
                <option value="AC">Hanya AC</option>
                <option value="AM">Hanya AM</option>
              </select>
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            {dirLoading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs font-bold text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin" />
                Memuat direktori AM/AC...
              </div>
            ) : (
              <div className="max-h-[520px] overflow-auto rounded-xl border-2 border-zinc-900">
                <table className="min-w-full divide-y divide-zinc-200 text-left text-xs">
                  <thead className="sticky top-0 bg-zinc-900 font-black uppercase text-white">
                    <tr>
                      <th className="px-3 py-2.5">Nama</th>
                      <th className="px-2 py-2.5">Cabang / Region</th>
                      <th className="px-2 py-2.5">No. WhatsApp</th>
                      <th className="px-2 py-2.5 text-right">Pending</th>
                      <th className="px-2 py-2.5 text-right">TemPad</th>
                      <th className="px-3 py-2.5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 bg-white">
                    {dirItems.map((it) => (
                      <tr key={`${it.role}-${it.cabang}-${it.nama}`} className="hover:bg-zinc-50">
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-1.5">
                            <Badge variant={it.role === "AM" ? "warning" : "info"}>
                              {it.role}
                            </Badge>
                            <span className="font-black text-zinc-900">{it.nama}</span>
                          </div>
                          <p className="text-[10.5px] font-semibold text-zinc-500">
                            {it.storeCount} Toko Binaan
                          </p>
                        </td>
                        <td className="px-2 py-2">
                          <p className="font-bold text-zinc-900">{it.cabang}</p>
                          <p className="text-[10.5px] text-zinc-500">{it.region}</p>
                        </td>
                        <td className="px-2 py-2 font-mono text-[11px] font-bold text-zinc-800">
                          {it.phone ? formatReadableWaPhone(it.phone) : (
                            <span className="text-zinc-400">Belum ada</span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right font-black text-[#E31E24]">
                          {it.pendingTickets}
                          {it.daySlaPending > 0 && (
                            <span className="ml-1 text-[10px]">
                              (⚠️ {it.daySlaPending})
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2 text-right">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10.5px] font-bold ${
                              it.tempadSessionCount > 0
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-zinc-100 text-zinc-500"
                            }`}
                          >
                            {it.tempadDurationLabel}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              openReprimandModal({
                                role: it.role,
                                name: it.nama,
                                cabang: it.cabang,
                                phone: it.phone,
                                pendingCount: it.pendingTickets,
                                daySlaPending: it.daySlaPending,
                                waConfirmedCount: it.waConfirmedCount,
                                tempadOpened: it.tempadSessionCount > 0,
                                reasonContext: "",
                              })
                            }
                            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#107C41] px-2.5 py-1 text-[11px] font-black text-white hover:bg-[#0B5A30]"
                          >
                            <Send className="h-3 w-3" />
                            <span>Hubungi WA</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal Teguran / Hubungi WA Langsung oleh Petinggi */}
      {waModalTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/60 p-3 backdrop-blur-[2px]"
          onClick={() => setWaModalTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="w-full max-w-xl space-y-3 rounded-2xl border-2 border-zinc-900 bg-white p-4 shadow-[6px_6px_0px_#18181B]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b-2 border-zinc-900 pb-2.5">
              <div>
                <h2 className="text-sm font-black uppercase text-zinc-900">
                  Kirim Pesan / Teguran ke {waModalTarget.role} {waModalTarget.name}
                </h2>
                <p className="text-[11px] font-semibold text-zinc-600">
                  {waModalTarget.cabang} • {waModalTarget.pendingCount} Pending
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaModalTarget(null)}
                className="rounded-lg border-2 border-zinc-900 p-1 hover:bg-red-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black uppercase text-zinc-600">
                Nomor WhatsApp Tujuan
              </label>
              <input
                type="text"
                value={waPhoneInput}
                onChange={(e) => setWaPhoneInput(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="h-9 w-full rounded-xl border-2 border-zinc-900 px-3 font-mono text-xs font-bold focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-black uppercase text-zinc-600">
                Pesan WhatsApp (Bisa Diedit)
              </label>
              <textarea
                rows={8}
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                className="w-full rounded-xl border-2 border-zinc-900 p-3 text-xs leading-relaxed focus:outline-none"
              />
            </div>

            <WaConfirmBanner
              pending={pendingWaConfirm}
              onConfirmed={() => {
                setPendingWaConfirm(null);
                setWaSuccessNotice(
                  `Kontak WA ke ${waModalTarget.name} tercatat TERVERIFIKASI di sistem.`
                );
                void fetchOverview({ silent: true });
              }}
              onCancelled={() => {
                setPendingWaConfirm(null);
                setWaSuccessNotice("Kontak dibatalkan (tidak dihitung terkirim).");
              }}
            />

            {waSuccessNotice && (
              <p className="rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">
                {waSuccessNotice}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" size="sm" onClick={() => setWaModalTarget(null)}>
                Tutup
              </Button>
              <Button size="sm" onClick={() => void handleOpenReprimandWa()}>
                <Send className="h-3.5 w-3.5" />
                Buka WhatsApp
              </Button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
