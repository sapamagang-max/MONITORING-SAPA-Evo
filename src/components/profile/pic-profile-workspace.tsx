"use client";

import { useMemo, useState } from "react";
import {
  Building2,
  Check,
  Clock,
  Copy,
  Edit3,
  Globe,
  Loader2,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Save,
  Search,
  Settings,
  Sliders,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { useHoAuth } from "@/components/layout/ho-app-shell";
import { clearDeviceCacheByPrefix } from "@/lib/device-cache";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InfoPopup } from "@/components/ui/info-popup";
import type { FriendlyError } from "@/lib/error-messages";
import { HELP_CONTENT } from "@/lib/help-content";
import type {
  PicCustomSetting,
  PicPreferences,
  PicProfileDetail,
  UserRole,
} from "@/types/database";

interface PicProfileWorkspaceProps {
  currentUserId: string;
  currentUserRole: UserRole;
  initialDirectory: PicProfileDetail[];
  initialProfileColumnsMissing: boolean;
}

const SHIFT_PRESETS = [
  "Shift Pagi (06:00 - 15:00)",
  "Normal HO (08:00 - 17:00)",
  "Shift Siang (13:00 - 22:00)",
  "Anak Magang HO",
];

function digitOnly(val: string | null | undefined): string {
  return (val ?? "").replace(/\D/g, "");
}

function CopyPhoneMini({ value }: { value: string | null | undefined }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;

  async function doCopy() {
    try {
      await navigator.clipboard.writeText(value!);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Abaikan jika diblokir
    }
  }

  return (
    <button
      type="button"
      onClick={() => void doCopy()}
      className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-white px-2.5 py-1 text-xs font-bold text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#FFD100] cursor-pointer"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5 text-emerald-700" />
          <span className="text-emerald-800">Tersalin</span>
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5 text-[#00529B]" />
          <span className="font-mono">{value}</span>
        </>
      )}
    </button>
  );
}

export function PicProfileWorkspace({
  currentUserId,
  currentUserRole,
  initialDirectory,
  initialProfileColumnsMissing,
}: PicProfileWorkspaceProps) {
  const [directory, setDirectory] = useState<PicProfileDetail[]>(initialDirectory);
  const [columnsMissing, setColumnsMissing] = useState(
    initialProfileColumnsMissing
  );
  const [activeTab, setActiveTab] = useState<"directory" | "my-profile">(
    "directory"
  );

  // Filter Direktori & Lacak Nomor Kantor
  const [searchQuery, setSearchQuery] = useState("");
  const [regionFilter, setRegionFilter] = useState("ALL");

  // Target profil yang sedang diedit (default diri sendiri; Super Admin bisa edit PIC lain)
  const [editingUserId, setEditingUserId] = useState<string>(currentUserId);

  const editingProfile = useMemo(
    () =>
      directory.find((p) => p.id === editingUserId) ??
      directory.find((p) => p.id === currentUserId) ??
      directory[0] ??
      null,
    [directory, editingUserId, currentUserId]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-black uppercase tracking-tight text-zinc-900 sm:text-2xl">
            Profil &amp; Direktori PIC
          </h1>
          <Badge variant="info">
            {directory.filter((d) => d.is_active).length} PIC Aktif
          </Badge>
        </div>

        <InfoPopup
          content={HELP_CONTENT.picProfile}
          buttonLabel="Cara Pakai"
        />
      </div>

      {columnsMissing ? (
        <AlertBanner
          variant="warning"
          title="SQL Migrasi Profil PIC (010_pic_profiles.sql) Belum Dijalankan"
          description="Wilayah Region & Cabang setiap PIC sudah tampil otomatis, tetapi kolom Nomor Kantor, Nama Panggilan, dan Settingan Pribadi baru bisa disimpan setelah migrasi dijalankan."
          actionHint="Buka Supabase SQL Editor lalu jalankan isi file supabase/010_pic_profiles.sql."
        />
      ) : null}

      {/* Switcher Tab */}
      <div className="flex flex-wrap gap-2 rounded-2xl border-2 border-zinc-900 bg-white p-1.5 shadow-[3px_3px_0px_#18181B]">
        <button
          type="button"
          onClick={() => setActiveTab("directory")}
          className={`flex flex-1 min-w-[180px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-all cursor-pointer sm:text-sm ${
            activeTab === "directory"
              ? "bg-[#00529B] text-white shadow-[2px_2px_0px_#18181B]"
              : "text-zinc-700 hover:bg-[#FFF8D6]"
          }`}
        >
          <Search className="h-4 w-4" />
          <span>Lacak Nomor Kantor &amp; Direktori PIC</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setEditingUserId(currentUserId);
            setActiveTab("my-profile");
          }}
          className={`flex flex-1 min-w-[180px] items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-extrabold transition-all cursor-pointer sm:text-sm ${
            activeTab === "my-profile"
              ? "bg-[#FFD100] text-zinc-900 shadow-[2px_2px_0px_#18181B]"
              : "text-zinc-700 hover:bg-[#FFF8D6]"
          }`}
        >
          <Settings className="h-4 w-4" />
          <span>Profil &amp; Settingan Pribadi Saya</span>
        </button>
      </div>

      {activeTab === "directory" ? (
        <DirectorySection
          directory={directory}
          currentUserId={currentUserId}
          currentUserRole={currentUserRole}
          searchQuery={searchQuery}
          regionFilter={regionFilter}
          onSearchChange={setSearchQuery}
          onRegionFilterChange={setRegionFilter}
          onEditProfile={(userId) => {
            setEditingUserId(userId);
            setActiveTab("my-profile");
          }}
        />
      ) : editingProfile ? (
        <ProfileEditorForm
          key={`${editingProfile.id}-${editingProfile.updated_at ?? ""}`}
          profile={editingProfile}
          isSelf={editingProfile.id === currentUserId}
          currentUserRole={currentUserRole}
          allProfiles={directory}
          onSwitchTarget={(userId) => setEditingUserId(userId)}
          onSaved={(updatedDirectory, missingFlag) => {
            setDirectory(updatedDirectory);
            setColumnsMissing(missingFlag);
          }}
        />
      ) : null}
    </div>
  );
}

function DirectorySection({
  directory,
  currentUserId,
  currentUserRole,
  searchQuery,
  regionFilter,
  onSearchChange,
  onRegionFilterChange,
  onEditProfile,
}: {
  directory: PicProfileDetail[];
  currentUserId: string;
  currentUserRole: UserRole;
  searchQuery: string;
  regionFilter: string;
  onSearchChange: (val: string) => void;
  onRegionFilterChange: (val: string) => void;
  onEditProfile: (userId: string) => void;
}) {
  const availableRegions = useMemo(() => {
    const set = new Set<string>();
    for (const p of directory) {
      for (const r of p.regions) set.add(r);
    }
    return Array.from(set).sort();
  }, [directory]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const qDigits = digitOnly(searchQuery);

    return directory.filter((p) => {
      if (regionFilter !== "ALL" && !p.regions.includes(regionFilter)) {
        return false;
      }
      if (!q) return true;

      const phoneDigits = digitOnly(p.no_kantor);
      const matchPhone =
        (p.no_kantor ?? "").toLowerCase().includes(q) ||
        (qDigits.length >= 3 && phoneDigits.includes(qDigits)) ||
        (qDigits.startsWith("62") &&
          phoneDigits.includes(`0${qDigits.slice(2)}`)) ||
        (qDigits.startsWith("0") &&
          phoneDigits.includes(qDigits.slice(1)));

      const matchName =
        p.nama.toLowerCase().includes(q) ||
        (p.nama_panggilan ?? "").toLowerCase().includes(q);
      const matchRegion = p.regions.some((r) => r.toLowerCase().includes(q));
      const matchBranch = p.branches.some(
        (b) =>
          b.cabang.toLowerCase().includes(q) ||
          (b.koordinator ?? "").toLowerCase().includes(q)
      );

      return matchPhone || matchName || matchRegion || matchBranch;
    });
  }, [directory, searchQuery, regionFilter]);

  return (
    <div className="space-y-4">
      {/* Search & Filter Region */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-12">
          <div className="sm:col-span-8">
            <label
              htmlFor="pic-directory-search"
              className="mb-1 block text-xs font-black uppercase text-zinc-700"
            >
              Cari Nomor Kantor / Nama PIC / Nama Panggilan / Region / Cabang
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-3 left-3 h-4 w-4 text-zinc-400" />
              <input
                id="pic-directory-search"
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Ketik mis. 0812..., SYAIFUL, Mas Ipul, REGION 5, atau DC MEDAN..."
                className="h-10 w-full rounded-xl border-2 border-zinc-900 bg-white pr-3 pl-9 text-sm font-semibold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
              />
            </div>
          </div>

          <div className="sm:col-span-4">
            <label
              htmlFor="pic-region-filter"
              className="mb-1 block text-xs font-black uppercase text-zinc-700"
            >
              Filter Region
            </label>
            <select
              id="pic-region-filter"
              value={regionFilter}
              onChange={(e) => onRegionFilterChange(e.target.value)}
              className="h-10 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 text-sm font-bold text-zinc-900"
            >
              <option value="ALL">Semua Region</option>
              {availableRegions.map((reg) => (
                <option key={reg} value={reg}>
                  {reg}
                </option>
              ))}
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Hasil Kartu PIC */}
      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <Users className="mx-auto h-9 w-9 text-zinc-400" />
            <p className="mt-3 text-sm font-extrabold text-zinc-800">
              Tidak ditemukan PIC yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
            </p>
            <p className="mt-1 text-xs font-semibold text-zinc-500">
              Coba ketik sebagian nomor HP kantor, nama PIC, atau nama cabang.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((pic) => {
            const isMe = pic.id === currentUserId;
            const canEdit = isMe || currentUserRole === "super_admin";
            const waDigits = pic.no_kantor
              ? `62${digitOnly(pic.no_kantor).replace(/^0+/, "")}`
              : "";

            return (
              <div
                key={pic.id}
                className={`flex flex-col justify-between rounded-2xl border-2 border-zinc-900 p-5 shadow-[3px_3px_0px_#18181B] ${
                  isMe ? "bg-[#FFF8D6]" : "bg-white"
                }`}
              >
                <div className="space-y-3">
                  {/* Header Identitas PIC */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-black text-zinc-900">
                          {pic.nama_panggilan ? pic.nama_panggilan : pic.nama}
                        </h3>
                        {pic.nama_panggilan ? (
                          <span className="rounded-md border border-zinc-900 bg-white px-2 py-0.5 font-mono text-xs font-bold text-zinc-700">
                            Akun: {pic.nama}
                          </span>
                        ) : null}
                        {isMe ? <Badge variant="warning">Akun Saya</Badge> : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            pic.role === "super_admin" ? "warning" : "info"
                          }
                        >
                          {pic.role === "super_admin" ? "Super Admin" : "PIC"}
                        </Badge>
                        {!pic.is_active ? (
                          <Badge variant="danger">Nonaktif</Badge>
                        ) : null}
                        {pic.jam_shift ? (
                          <Badge variant="neutral">
                            <Clock className="h-3 w-3" />
                            {pic.jam_shift}
                          </Badge>
                        ) : null}
                      </div>
                    </div>

                    {canEdit ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => onEditProfile(pic.id)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {isMe ? "Ubah Profil Saya" : "Edit PIC"}
                      </Button>
                    ) : null}
                  </div>

                  {/* Nomor Kantor PIC */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] px-3.5 py-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-zinc-800">
                      <Phone className="h-4 w-4 text-[#00529B]" />
                      <span>Nomor Kantor:</span>
                      {!pic.no_kantor ? (
                        <span className="italic text-zinc-400">
                          Belum diisi
                        </span>
                      ) : null}
                    </div>
                    {pic.no_kantor ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CopyPhoneMini value={pic.no_kantor} />
                        <a
                          href={`https://wa.me/${waDigits}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-900 bg-[#25D366] px-2.5 py-1 text-xs font-black text-zinc-950 shadow-[2px_2px_0px_#18181B] hover:bg-[#1EBE5D]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WA
                        </a>
                      </div>
                    ) : null}
                  </div>

                  {/* Region & Cabang yang Dipegang */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 text-xs font-black text-zinc-700">
                        <Globe className="h-3.5 w-3.5 text-[#E31E24]" />
                        Region:
                      </span>
                      {pic.regions.length > 0 ? (
                        pic.regions.map((r) => (
                          <Badge key={r} variant="info">
                            {r}
                          </Badge>
                        ))
                      ) : (
                        <span className="text-xs font-semibold text-zinc-400">
                          Belum ada region
                        </span>
                      )}
                    </div>

                    <div>
                      <p className="mb-1.5 flex items-center gap-1 text-xs font-black text-zinc-700">
                        <MapPin className="h-3.5 w-3.5 text-[#00529B]" />
                        Pegang {pic.branches.length} Cabang:
                      </p>
                      {pic.branches.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {pic.branches.map((b) => (
                            <span
                              key={b.cabang}
                              title={
                                b.koordinator
                                  ? `Koordinator: ${b.koordinator}`
                                  : undefined
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-zinc-900 bg-white px-2 py-0.5 text-xs font-bold text-zinc-900"
                            >
                              <Building2 className="h-3 w-3 text-[#00529B]" />
                              {b.cabang}
                              {b.koordinator ? (
                                <span className="text-[10px] text-zinc-500">
                                  ({b.koordinator})
                                </span>
                              ) : null}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs italic text-zinc-400">
                          Belum ada cabang dipetakan ke PIC ini.
                        </p>
                      )}
                    </div>
                  </div>

                  {pic.catatan_pribadi ? (
                    <div className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-700">
                      <strong className="text-zinc-900">Catatan:</strong>{" "}
                      {pic.catatan_pribadi}
                    </div>
                  ) : null}

                  {pic.preferensi.custom_settings &&
                  pic.preferensi.custom_settings.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {pic.preferensi.custom_settings.map((cs) => (
                        <span
                          key={cs.key}
                          className="rounded-md border border-zinc-300 bg-[#FFFDF5] px-2 py-0.5 text-[11px] font-bold text-zinc-700"
                        >
                          {cs.label}: <span className="text-zinc-900">{cs.value}</span>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ProfileEditorForm({
  profile,
  isSelf,
  currentUserRole,
  allProfiles,
  onSwitchTarget,
  onSaved,
}: {
  profile: PicProfileDetail;
  isSelf: boolean;
  currentUserRole: UserRole;
  allProfiles: PicProfileDetail[];
  onSwitchTarget: (userId: string) => void;
  onSaved: (updatedDirectory: PicProfileDetail[], missingFlag: boolean) => void;
}) {
  const { refreshAuth } = useHoAuth();
  const [namaPanggilan, setNamaPanggilan] = useState(
    profile.nama_panggilan ?? ""
  );
  const [noKantor, setNoKantor] = useState(profile.no_kantor ?? "");
  const [jamShift, setJamShift] = useState(profile.jam_shift ?? "");
  const [catatanPribadi, setCatatanPribadi] = useState(
    profile.catatan_pribadi ?? ""
  );

  // Preferensi fleksibel
  const [waSignature, setWaSignature] = useState(
    profile.preferensi.wa_signature ?? ""
  );
  const [waAutoSend, setWaAutoSend] = useState(
    Boolean(profile.preferensi.wa_auto_send)
  );
  const [defaultView, setDefaultView] = useState<"ac" | "store" | "shipment">(
    profile.preferensi.default_monitoring_view ?? "ac"
  );
  const [defaultPageSize, setDefaultPageSize] = useState<25 | 50>(
    profile.preferensi.default_page_size === 50 ? 50 : 25
  );
  const [autoFilterMyPic, setAutoFilterMyPic] = useState(
    Boolean(profile.preferensi.auto_filter_my_pic)
  );
  const [customSettings, setCustomSettings] = useState<PicCustomSetting[]>(
    profile.preferensi.custom_settings ?? []
  );

  const [newSettingLabel, setNewSettingLabel] = useState("");
  const [newSettingValue, setNewSettingValue] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<FriendlyError | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function addCustomSetting() {
    const label = newSettingLabel.trim();
    const value = newSettingValue.trim();
    if (!label) return;
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_|_$/g, "");
    const uniqueKey = key || `custom_${Date.now()}`;

    setCustomSettings((prev) => {
      const existingIdx = prev.findIndex((item) => item.key === uniqueKey);
      if (existingIdx >= 0) {
        return prev.map((item, idx) =>
          idx === existingIdx ? { key: uniqueKey, label, value } : item
        );
      }
      return [...prev, { key: uniqueKey, label, value }];
    });
    setNewSettingLabel("");
    setNewSettingValue("");
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const prefs: PicPreferences = {
        wa_signature: waSignature.trim(),
        wa_auto_send: waAutoSend,
        default_monitoring_view: defaultView,
        default_page_size: defaultPageSize,
        auto_filter_my_pic: autoFilterMyPic,
        custom_settings: customSettings,
      };

      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: profile.id,
          nama_panggilan: namaPanggilan.trim() || null,
          no_kantor: noKantor.trim() || null,
          jam_shift: jamShift.trim() || null,
          catatan_pribadi: catatanPribadi.trim() || null,
          preferensi: prefs,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(
          data.error ?? {
            title: "Gagal Menyimpan Profil",
            reason: "Server gagal memperbarui data profil.",
            action: "Coba klik Simpan lagi.",
          }
        );
        return;
      }

      onSaved(
        (data.directory ?? []) as PicProfileDetail[],
        Boolean(data.profileColumnsMissing)
      );
      clearDeviceCacheByPrefix("ho:profile:");
      clearDeviceCacheByPrefix("ho:mon_init:");
      clearDeviceCacheByPrefix("ho:bento:");
      void refreshAuth();
      setSuccessMsg(
        `Profil & settingan pribadi untuk ${namaPanggilan.trim() || profile.nama} berhasil disimpan!`
      );
    } catch {
      setError({
        title: "Koneksi Terputus",
        reason: "Gagal menghubungi server saat menyimpan profil.",
        action: "Periksa koneksi internet Anda lalu coba simpan lagi.",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-5">
      {currentUserRole === "super_admin" ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-zinc-900 bg-[#FFF8D6] px-4 py-3">
          <span className="flex items-center gap-2 text-xs font-black text-zinc-900">
            <UserCheck className="h-4 w-4 text-[#00529B]" />
            Mode Super Admin — Pilih Akun PIC yang Ingin Diatur:
          </span>
          <select
            value={profile.id}
            onChange={(e) => onSwitchTarget(e.target.value)}
            className="h-9 rounded-lg border-2 border-zinc-900 bg-white px-3 text-xs font-extrabold text-zinc-900"
          >
            {allProfiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nama}
                {p.nama_panggilan ? ` (${p.nama_panggilan})` : ""}
                {p.no_kantor ? ` — ${p.no_kantor}` : ""}
              </option>
            ))}
          </select>
        </div>
      ) : null}

      {error ? (
        <AlertBanner
          variant="error"
          title={error.title}
          description={error.reason}
          actionHint={error.action}
        />
      ) : null}

      {successMsg ? <AlertBanner variant="success" title={successMsg} /> : null}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* Kolom Kiri: Identitas & Nomor Kantor + Wilayah Tugas */}
        <div className="space-y-5 lg:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#00529B]" />
                {isSelf
                  ? "Identitas & Kontak Kantor Saya"
                  : `Identitas PIC: ${profile.nama}`}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-black text-zinc-600">
                    Nama Akun Login
                  </label>
                  <input
                    type="text"
                    disabled
                    value={profile.nama}
                    className="h-10 w-full rounded-xl border-2 border-zinc-300 bg-zinc-100 px-3 font-mono text-sm font-black text-zinc-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="profile-nickname"
                    className="mb-1 block text-xs font-black text-zinc-800"
                  >
                    Nama Panggilan (Bisa Diubah)
                  </label>
                  <input
                    id="profile-nickname"
                    type="text"
                    value={namaPanggilan}
                    onChange={(e) => setNamaPanggilan(e.target.value)}
                    placeholder="Misal: Mas Ipul / Kak Ela"
                    className="h-10 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 text-sm font-bold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-office-phone"
                  className="mb-1 block text-xs font-black text-zinc-800"
                >
                  Nomor HP / WA Kantor PIC
                </label>
                <input
                  id="profile-office-phone"
                  type="text"
                  value={noKantor}
                  onChange={(e) => setNoKantor(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="h-10 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 font-mono text-sm font-bold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
                />
                <span className="mt-1 block text-[11px] font-semibold text-zinc-500">
                  Digunakan agar tim &amp; AC bisa melacak pemilik nomor HP kantor ini.
                </span>
              </div>

              <div>
                <label
                  htmlFor="profile-shift"
                  className="mb-1 block text-xs font-black text-zinc-800"
                >
                  Jam Shift / Jadwal Kerja
                </label>
                <input
                  id="profile-shift"
                  type="text"
                  value={jamShift}
                  onChange={(e) => setJamShift(e.target.value)}
                  placeholder="Misal: Shift Pagi (06:00 - 15:00)"
                  className="h-10 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 text-sm font-bold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {SHIFT_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setJamShift(preset)}
                      className="rounded-md border border-zinc-900 bg-[#FFFDF5] px-2 py-0.5 text-[11px] font-bold text-zinc-800 hover:bg-[#FFD100] cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="profile-notes"
                  className="mb-1 block text-xs font-black text-zinc-800"
                >
                  Catatan / Bio Singkat PIC
                </label>
                <textarea
                  id="profile-notes"
                  rows={2}
                  value={catatanPribadi}
                  onChange={(e) => setCatatanPribadi(e.target.value)}
                  placeholder="Contoh: PIC Region 5 Sumatera — backup DC Medan & Palembang"
                  className="w-full rounded-xl border-2 border-zinc-900 bg-white p-3 text-xs font-semibold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
                />
              </div>
            </CardContent>
          </Card>

          {/* Wilayah Region & Cabang yang Dipegang */}
          <Card className="bg-[#FFFDF5]">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#E31E24]" />
                Wilayah Region &amp; Cabang yang Dipegang
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-black text-zinc-700">Region:</span>
                {profile.regions.length > 0 ? (
                  profile.regions.map((r) => (
                    <Badge key={r} variant="info">
                      {r}
                    </Badge>
                  ))
                ) : (
                  <span className="text-zinc-500">Belum ada region</span>
                )}
              </div>

              <div>
                <p className="mb-1.5 font-black text-zinc-700">
                  Cabang ({profile.branches.length} DC):
                </p>
                {profile.branches.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.branches.map((b) => (
                      <Badge key={b.cabang} variant="neutral">
                        {b.cabang}
                        {b.koordinator ? ` (${b.koordinator})` : ""}
                      </Badge>
                    ))}
                  </div>
                ) : (
                  <p className="italic text-zinc-500">
                    Belum ada cabang dipetakan untuk PIC ini.
                  </p>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Kolom Kanan: Settingan Pribadi Fleksibel (Bisa Ditambah Banyak) */}
        <div className="space-y-5 lg:col-span-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sliders className="h-4 w-4 text-[#00529B]" />
                Settingan Pribadi &amp; Otomatisasi Kerja
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label
                  htmlFor="pref-wa-signature"
                  className="mb-1 block text-xs font-black text-zinc-800"
                >
                  Signature WhatsApp Pribadi (Dipakai Otomatis di Template Chat AC)
                </label>
                <input
                  id="pref-wa-signature"
                  type="text"
                  value={waSignature}
                  onChange={(e) => setWaSignature(e.target.value)}
                  placeholder={`Misal: — ${namaPanggilan || profile.nama} (HO SAPA ${noKantor || ""})`}
                  className="h-10 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 text-sm font-semibold text-zinc-900 focus:bg-[#FFF8D6] focus:outline-none"
                />
                <span className="mt-1 block text-[11px] font-semibold text-zinc-500">
                  Variabel template: <code>{"{{signature_pic}}"}</code>,{" "}
                  <code>{"{{nama_panggilan}}"}</code>,{" "}
                  <code>{"{{no_kantor_pic}}"}</code>
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="pref-default-view"
                    className="mb-1 block text-xs font-black text-zinc-800"
                  >
                    Tampilan Default Monitoring
                  </label>
                  <select
                    id="pref-default-view"
                    value={defaultView}
                    onChange={(e) =>
                      setDefaultView(
                        e.target.value as "ac" | "store" | "shipment"
                      )
                    }
                    className="h-10 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-bold text-zinc-900"
                  >
                    <option value="ac">Per AC (Ringkas AC &amp; Toko)</option>
                    <option value="store">Per Toko</option>
                    <option value="shipment">Per Shipment</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pref-page-size"
                    className="mb-1 block text-xs font-black text-zinc-800"
                  >
                    Baris Per Halaman Default
                  </label>
                  <select
                    id="pref-page-size"
                    value={defaultPageSize}
                    onChange={(e) =>
                      setDefaultPageSize(Number(e.target.value) === 50 ? 50 : 25)
                    }
                    className="h-10 w-full rounded-xl border-2 border-zinc-900 bg-white px-3 text-xs font-bold text-zinc-900"
                  >
                    <option value={25}>25 baris</option>
                    <option value={50}>50 baris</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] px-3 py-2.5 text-xs font-bold text-zinc-800">
                  <input
                    type="checkbox"
                    checked={autoFilterMyPic}
                    onChange={(e) => setAutoFilterMyPic(e.target.checked)}
                    className="h-4 w-4 accent-[#00529B]"
                  />
                  <span>
                    Saat buka menu Monitoring, otomatis filter ke cabang milik{" "}
                    <strong>{profile.nama}</strong> saja
                  </span>
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border-2 border-zinc-900 bg-[#FFFDF5] px-3 py-2.5 text-xs font-bold text-zinc-800">
                  <input
                    type="checkbox"
                    checked={waAutoSend}
                    onChange={(e) => setWaAutoSend(e.target.checked)}
                    className="h-4 w-4 accent-[#E31E24]"
                  />
                  <span>
                    Default modal Chat WA: langsung centang{" "}
                    <strong>Kirim Otomatis di WhatsApp Web</strong>
                  </span>
                </label>
              </div>

              {/* Settingan Pribadi Kustom Tanpa Batas */}
              <div className="space-y-2.5 border-t-2 border-zinc-200 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-zinc-800">
                    Settingan Pribadi Tambahan (Kustom)
                  </span>
                  <Badge variant="neutral">{customSettings.length} item</Badge>
                </div>

                {customSettings.length > 0 ? (
                  <div className="space-y-2">
                    {customSettings.map((item, idx) => (
                      <div
                        key={item.key}
                        className="flex items-center gap-2 rounded-lg border-2 border-zinc-900 bg-[#FFFDF5] p-2"
                      >
                        <div className="flex-1">
                          <span className="block text-[10px] font-black uppercase text-[#00529B]">
                            {item.label}
                          </span>
                          <input
                            type="text"
                            value={item.value}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              setCustomSettings((prev) =>
                                prev.map((row, i) =>
                                  i === idx ? { ...row, value: nextVal } : row
                                )
                              );
                            }}
                            className="mt-0.5 h-7 w-full rounded border border-zinc-300 bg-white px-2 text-xs font-bold text-zinc-900"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setCustomSettings((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="rounded-lg border border-zinc-900 bg-[#FFE4E6] p-1.5 text-[#E31E24] hover:bg-red-200 cursor-pointer"
                          title="Hapus settingan ini"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs italic text-zinc-500">
                    Belum ada settingan tambahan. Anda bisa menambahkan catatan/settingan
                    pribadi apa saja (mis. Ext Meja, Kode Laptop, Nomor Cadangan, dll.).
                  </p>
                )}

                <div className="grid gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={newSettingLabel}
                    onChange={(e) => setNewSettingLabel(e.target.value)}
                    placeholder="Nama Setting (mis. Ext Meja)"
                    className="h-9 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold sm:col-span-5"
                  />
                  <input
                    type="text"
                    value={newSettingValue}
                    onChange={(e) => setNewSettingValue(e.target.value)}
                    placeholder="Isi / Nilai (mis. Ext 104)"
                    className="h-9 rounded-lg border-2 border-zinc-900 bg-white px-2.5 text-xs font-bold sm:col-span-5"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={addCustomSetting}
                    disabled={!newSettingLabel.trim()}
                    className="sm:col-span-2"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" size="lg" disabled={saving}>
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Simpan Profil &amp; Settingan Pribadi
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
