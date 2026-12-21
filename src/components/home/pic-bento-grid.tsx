import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Ban,
  BarChart3,
  CheckCircle2,
  Clock,
  Flame,
  GitBranch,
  Inbox,
  Layers,
  MapPin,
  PackageCheck,
  Phone,
  PlusSquare,
  Upload,
  UserCheck,
} from "lucide-react";
import { AlertBanner } from "@/components/ui/alert-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { InfoPopup } from "@/components/ui/info-popup";
import { HELP_CONTENT } from "@/lib/help-content";
import { formatTanggalIndo } from "@/lib/utils";
import type {
  PicBentoSummary,
  PicProfileDetail,
  UserRole,
} from "@/types/database";

interface PicBentoGridProps {
  summary: PicBentoSummary;
  profile?: PicProfileDetail | null;
  userRole: UserRole;
  forbiddenNotice?: boolean;
}

function BentoTag({
  number,
  title,
  tagBg = "bg-[#FFD100] text-zinc-900",
  titleColor = "text-zinc-800",
}: {
  number: string;
  title: string;
  tagBg?: string;
  titleColor?: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`inline-flex items-center rounded-md border-[1.5px] border-zinc-900 px-2 py-0.5 font-mono text-[11px] font-black leading-none ${tagBg}`}
      >
        #{number}
      </span>
      <span className={`truncate text-xs font-extrabold ${titleColor}`}>
        {title}
      </span>
    </div>
  );
}

export function PicBentoGrid({
  summary,
  profile = null,
  userRole,
  forbiddenNotice = false,
}: PicBentoGridProps) {
  const completionPct =
    summary.myTotalTickets > 0
      ? Math.round((summary.myDoneTickets / summary.myTotalTickets) * 100)
      : 0;

  return (
    <div className="space-y-5">
      {forbiddenNotice ? (
        <AlertBanner
          variant="warning"
          title="Menu Panel Admin Khusus Super Admin"
          actionHint="Gunakan menu Monitoring untuk memproses tiket Anda."
        />
      ) : null}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-black uppercase tracking-tight text-zinc-900 sm:text-2xl">
            Halo,{" "}
            {profile?.nama_panggilan
              ? `${profile.nama_panggilan} (${summary.picName})`
              : summary.picName}
          </h1>
          <Badge variant="neutral">{formatTanggalIndo(summary.tanggal)}</Badge>
          {profile?.no_kantor ? (
            <Badge variant="info">
              <Phone className="h-3 w-3" />
              {profile.no_kantor}
            </Badge>
          ) : null}
          {profile?.jam_shift ? (
            <Badge variant="warning">
              <Clock className="h-3 w-3" />
              {profile.jam_shift}
            </Badge>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <InfoPopup
            content={HELP_CONTENT.bentoHome}
            buttonLabel="Info Kotak Bento"
          />
          <Link href="/profil/" prefetch={false}>
            <Button size="sm" variant="outline">
              <UserCheck className="h-4 w-4" />
              Profil &amp; Settingan
            </Button>
          </Link>
          <Link href="/monitoring/" prefetch={false}>
            <Button size="sm">
              <Activity className="h-4 w-4" />
              Buka Monitoring
            </Button>
          </Link>
        </div>
      </div>

      {/* BENTO GRID LAYOUT (#01 s/d #09) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* KOLOM KIRI (5/12): #01 Pengajuan AC/AM (Sorotan Utama) + #02 Ringkasan Antrean Saya (Kompak) */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          {/* #01 — Pengajuan AC/AM Real-Time (Prioritas Utama + Efek Sorotan Api saat ada antrean) */}
          {(() => {
            const sr = summary.specialRequests ?? {
              reqBatalPending: 0,
              reqBatalDone: 0,
              reqBatalTotal: 0,
              tidakPodPending: 0,
              tidakPodDone: 0,
              tidakPodTotal: 0,
              totalPending: 0,
              totalAll: 0,
              tokoReqBatalCount: 0,
              tokoReqPodCount: 0,
            };
            const tokoReqBatalCount = sr.tokoReqBatalCount ?? 0;
            const tokoReqPodCount = sr.tokoReqPodCount ?? 0;
            const hasPending = sr.totalPending > 0;
            return (
              <div
                className={`relative flex flex-1 flex-col justify-between overflow-hidden rounded-2xl border-2 border-zinc-900 p-5 transition-all ${
                  hasPending
                    ? "bg-gradient-to-br from-[#FFF5F5] via-white to-[#FFFBEB] shadow-[4px_4px_0px_#E31E24] ring-2 ring-orange-400/50"
                    : "bg-white shadow-[3px_3px_0px_#18181B]"
                }`}
              >
                {hasPending ? (
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#E31E24] via-orange-500 to-[#FFD100] animate-pulse" />
                ) : null}

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <BentoTag
                      number="01"
                      title="Pengajuan AC/AM"
                      tagBg={
                        hasPending
                          ? "bg-[#E31E24] text-white"
                          : "bg-[#00529B] text-white"
                      }
                    />
                    <div className="flex items-center gap-1.5">
                      {hasPending ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-orange-500 bg-gradient-to-r from-[#E31E24] to-orange-500 px-2.5 py-0.5 text-[10px] font-black text-white shadow-xs animate-pulse">
                          <Flame className="h-3 w-3 fill-[#FFD100] text-[#FFD100]" />
                          SEGERA PROSES
                        </span>
                      ) : null}
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-700 bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-800">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600" />
                        LIVE
                      </span>
                    </div>
                  </div>

                  {/* Angka Besar Utama: Jumlah Menunggu Proses -> Klik langsung filter Menunggu Proses */}
                  <Link
                    href="/pengajuan/?state=PENDING"
                    prefetch={false}
                    className={`group relative block overflow-hidden rounded-xl border-2 border-zinc-900 p-4 transition-transform hover:-translate-y-0.5 ${
                      hasPending
                        ? "bg-gradient-to-r from-[#FFE4E6] via-[#FFF1F2] to-[#FEF3C7] hover:from-[#FECDD3] hover:to-[#FDE68A]"
                        : "bg-emerald-50/70 hover:bg-emerald-100/70"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wide ${
                          hasPending ? "text-[#B91C1C]" : "text-emerald-900"
                        }`}
                      >
                        {hasPending ? (
                          <Flame className="h-3.5 w-3.5 animate-bounce text-orange-600" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />
                        )}
                        Menunggu Proses PIC
                      </span>
                      <span className="inline-flex items-center gap-1 text-[10px] font-black text-zinc-700 group-hover:text-zinc-950">
                        <span>Proses Sekarang</span>
                        <ArrowRight className="h-3 w-3" />
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-baseline gap-2.5">
                      <p
                        className={`text-4xl font-black leading-none tabular-nums sm:text-5xl ${
                          hasPending
                            ? "text-[#E31E24] drop-shadow-[0_1px_8px_rgba(227,30,36,0.28)]"
                            : "text-emerald-700"
                        }`}
                      >
                        {sr.totalPending.toLocaleString("id-ID")}
                      </p>
                      <p className="text-xs font-bold text-zinc-600">
                        belum diproses{" "}
                        <span className="text-zinc-400">
                          (dari {sr.totalAll.toLocaleString("id-ID")} total)
                        </span>
                      </p>
                    </div>
                  </Link>

                  {/* Rincian Cepat Menunggu Proses per Jenis */}
                  <div className="grid grid-cols-2 gap-2">
                    <Link
                      href="/pengajuan/?kind=REQ_BATAL&state=PENDING"
                      prefetch={false}
                      className="flex items-center justify-between gap-1 rounded-xl border border-red-200 bg-[#FFF5F5] px-3 py-2 text-xs transition hover:border-zinc-900 hover:bg-[#FFE4E6]"
                    >
                      <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-[#B91C1C]">
                        <Ban className="h-3 w-3 shrink-0" />
                        REQ BATAL
                      </span>
                      <span className="font-mono text-xs font-black text-[#E31E24]">
                        {sr.reqBatalPending}
                      </span>
                    </Link>

                    <Link
                      href="/pengajuan/?kind=TIDAK_BISA_POD&state=PENDING"
                      prefetch={false}
                      className="flex items-center justify-between gap-1 rounded-xl border border-amber-200 bg-[#FFFBEB] px-3 py-2 text-xs transition hover:border-zinc-900 hover:bg-[#FEF3C7]"
                    >
                      <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase text-amber-900">
                        <PackageCheck className="h-3 w-3 shrink-0" />
                        Tdk POD
                      </span>
                      <span className="font-mono text-xs font-black text-amber-800">
                        {sr.tidakPodPending}
                      </span>
                    </Link>
                  </div>

                  {/* Info Ringkas Pengajuan Anak Toko (Tidak Masuk "Menunggu Proses PIC") */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-zinc-500">
                        Laporan Anak Toko (Belum Validasi AC/AM)
                      </p>
                      <Link
                        href="/laporan-toko/"
                        prefetch={false}
                        className="inline-flex items-center gap-0.5 text-[10px] font-black text-[#00529B] hover:underline"
                      >
                        <span>Lihat per AC/Toko</span>
                        <ArrowRight className="h-2.5 w-2.5" />
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Link
                        href="/laporan-toko/?kind=BATAL"
                        prefetch={false}
                        title="Lihat order Pembatalan dari Anak Toko per AC/Toko & kirim WA minta validasi AC"
                        className="flex items-center justify-between gap-1 rounded-lg border border-dashed border-rose-300 bg-rose-50/70 px-2.5 py-1.5 text-[11px] transition hover:border-zinc-900 hover:bg-rose-100/80"
                      >
                        <span className="truncate font-extrabold text-rose-900">
                          Toko • Batal
                        </span>
                        <span className="font-mono text-xs font-black tabular-nums text-rose-700">
                          {tokoReqBatalCount}
                        </span>
                      </Link>

                      <Link
                        href="/laporan-toko/?kind=POD"
                        prefetch={false}
                        title="Lihat order Kendala POD dari Anak Toko per AC/Toko & kirim WA minta validasi AC"
                        className="flex items-center justify-between gap-1 rounded-lg border border-dashed border-amber-300 bg-amber-50/70 px-2.5 py-1.5 text-[11px] transition hover:border-zinc-900 hover:bg-amber-100/80"
                      >
                        <span className="truncate font-extrabold text-amber-900">
                          Toko • POD
                        </span>
                        <span className="font-mono text-xs font-black tabular-nums text-amber-800">
                          {tokoReqPodCount}
                        </span>
                      </Link>
                    </div>
                  </div>
                </div>

                <Link
                  href="/pengajuan/?state=PENDING"
                  prefetch={false}
                  className={`mt-4 inline-flex h-10 items-center justify-between rounded-xl border-2 border-zinc-900 px-3.5 text-xs font-black transition-colors ${
                    hasPending
                      ? "bg-[#FFD100] text-zinc-900 shadow-[2px_2px_0px_#18181B] hover:bg-[#F2C600]"
                      : "bg-[#FFF8D6] text-zinc-900 hover:bg-[#FFD100]"
                  }`}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Inbox className="h-3.5 w-3.5 text-[#00529B]" />
                    Lihat Menunggu Proses ({sr.totalPending})
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            );
          })()}

          {/* #02 — Ringkasan Antrean Saya (Versi Ringkas & Sederhana di bawah #01) */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-zinc-900 bg-[#00529B] p-4 text-white shadow-[3px_3px_0px_#18181B]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <BentoTag
                number="02"
                title="Ringkasan Antrean Saya"
                tagBg="bg-[#FFD100] text-zinc-900"
                titleColor="text-white"
              />
              <span className="rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-black text-[#FFD100]">
                {completionPct}% selesai
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase text-blue-100">
                  Pesanan Pending (Belum Selesai)
                </p>
                <div className="mt-0.5 flex items-baseline gap-2">
                  <span className="text-3xl font-black tracking-tight tabular-nums">
                    {summary.myPendingTickets.toLocaleString("id-ID")}
                  </span>
                  <span className="text-xs font-bold text-blue-100">
                    / {summary.myTotalTickets.toLocaleString("id-ID")} total •{" "}
                    <span className="text-[#FFD100]">
                      {summary.myDoneTickets.toLocaleString("id-ID")} selesai
                    </span>
                  </span>
                </div>
              </div>

              <Link
                href={`/monitoring/?pic=${encodeURIComponent(summary.picName)}`}
                prefetch={false}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-3.5 text-xs font-black text-zinc-900 shadow-[2px_2px_0px_#18181B] transition-all hover:bg-[#F2C600] active:translate-x-[1px] active:translate-y-[1px] active:shadow-none"
              >
                <span>Buka Monitoring Saya</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full border border-zinc-900 bg-white/20">
              <div
                className="h-full bg-[#FFD100] transition-all"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* KOLOM KANAN (7/12): #03 Cabang, #04 DS/REG, #05 SLA Pending, #06 Akses Cepat */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:col-span-7 lg:grid-cols-7">
          {/* #03 — Cabang yang Saya Pegang */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-zinc-900 bg-white p-5 shadow-[3px_3px_0px_#18181B] md:col-span-3 lg:col-span-4">
            <div className="space-y-3">
              <BentoTag number="03" title="Cabang yang Saya Pegang" />
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-2xl font-black text-zinc-900">
                    {summary.myBranches.length} Cabang
                  </span>
                  <span className="ml-2 text-xs font-bold text-zinc-500">
                    ({summary.myTotalStores.toLocaleString("id-ID")} toko)
                  </span>
                </div>
                <MapPin className="h-5 w-5 text-[#E31E24]" />
              </div>
              {summary.myBranches.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {summary.myBranches.map((b) => (
                    <Badge key={b.cabang} variant="neutral">
                      {b.cabang}
                      {b.totalToko > 0 ? ` (${b.totalToko})` : ""}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-xs font-semibold text-zinc-500">
                  Belum ada cabang dipetakan.
                </p>
              )}
            </div>
          </div>

          {/* #04 — Pesanan DS vs REG Saya */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-zinc-900 bg-[#DBEAFE] p-5 shadow-[3px_3px_0px_#18181B] md:col-span-3 lg:col-span-3">
            <BentoTag number="04" title="Pesanan DS vs REG Saya" />
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border-2 border-zinc-900 bg-white p-3">
                <span className="text-[11px] font-black uppercase text-[#00529B]">
                  DS
                </span>
                <p className="mt-1 text-2xl font-black text-zinc-900">
                  {summary.myDsTickets.toLocaleString("id-ID")}
                </p>
              </div>
              <div className="rounded-xl border-2 border-zinc-900 bg-white p-3">
                <span className="text-[11px] font-black uppercase text-[#E31E24]">
                  REG
                </span>
                <p className="mt-1 text-2xl font-black text-zinc-900">
                  {summary.myRegTickets.toLocaleString("id-ID")}
                </p>
              </div>
            </div>
          </div>

          {/* #05 — Data SLA Pending (7. > 12 Jam Paling Atas & Merah) */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-zinc-900 bg-white p-5 shadow-[3px_3px_0px_#18181B] md:col-span-3 lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <BentoTag number="05" title="Data SLA Pending" />
              <span className="text-[11px] font-black text-zinc-500">
                {summary.myPendingTickets.toLocaleString("id-ID")} pending
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {summary.mySlaBreakdown.map((item) => {
                const isDaySla =
                  item.sla.startsWith("⚠️") ||
                  item.sla.toLowerCase().includes("hari");
                const isOver12 = item.sla.startsWith("7.");
                const isOver6 = item.sla.startsWith("6.");
                const isMid = item.sla.startsWith("5.") || item.sla.startsWith("4.");
                const targetHref = `/monitoring/?pic=${encodeURIComponent(
                  summary.picName
                )}&sla=${encodeURIComponent(isDaySla ? "DAY_SLA" : item.sla)}`;

                if (isDaySla || isOver12) {
                  return (
                    <Link
                      key={item.sla}
                      href={targetHref}
                      prefetch={false}
                      className={`flex items-center justify-between rounded-xl border-2 border-zinc-900 px-3.5 py-2.5 transition-transform hover:-translate-y-0.5 ${
                        item.pendingCount > 0
                          ? "bg-[#E31E24] text-white shadow-[2px_2px_0px_#18181B]"
                          : "bg-[#FFE4E6] text-[#9F1239]"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <AlertTriangle
                          className={`h-4 w-4 shrink-0 ${
                            item.pendingCount > 0 ? "text-[#FFD100]" : "text-[#E31E24]"
                          }`}
                        />
                        <div>
                          <p className="text-xs font-black leading-tight">
                            {item.sla}
                          </p>
                          <p
                            className={`text-[10px] font-bold ${
                              item.pendingCount > 0 ? "text-red-100" : "text-[#9F1239]/80"
                            }`}
                          >
                            {isDaySla
                              ? "Order mengendap lintas hari — segera proses!"
                              : item.pendingCount > 0
                                ? "Prioritas utama — segera selesaikan!"
                                : "Aman, belum ada lewat 12 jam"}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`rounded-lg border-2 border-zinc-900 px-2.5 py-0.5 font-mono text-base font-black ${
                          item.pendingCount > 0
                            ? "bg-[#FFD100] text-zinc-900"
                            : "bg-white text-[#9F1239]"
                        }`}
                      >
                        {item.pendingCount.toLocaleString("id-ID")}
                      </span>
                    </Link>
                  );
                }

                return (
                  <Link
                    key={item.sla}
                    href={targetHref}
                    prefetch={false}
                    className="flex items-center justify-between rounded-lg border border-zinc-200 bg-[#FFFDF5] px-3 py-1.5 text-xs transition-colors hover:border-zinc-900 hover:bg-[#FFF8D6]"
                  >
                    <span className="font-bold text-zinc-800">{item.sla}</span>
                    <span
                      className={`min-w-[2.25rem] rounded-md border border-zinc-900 px-2 py-0.5 text-center font-mono text-xs font-black ${
                        item.pendingCount === 0
                          ? "bg-white text-zinc-400"
                          : isOver6
                          ? "bg-[#FED7AA] text-[#9A3412]"
                          : isMid
                          ? "bg-[#FEF3C7] text-amber-900"
                          : "bg-[#DBEAFE] text-[#00529B]"
                      }`}
                    >
                      {item.pendingCount.toLocaleString("id-ID")}
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* #06 — Akses Cepat & Skala Nasional */}
          <div className="flex flex-col justify-between rounded-2xl border-2 border-zinc-900 bg-[#FFD100] p-5 shadow-[3px_3px_0px_#18181B] md:col-span-3 lg:col-span-3">
            <BentoTag
              number="06"
              title="Akses Cepat & Nasional"
              tagBg="bg-white text-zinc-900"
            />

            <div className="mt-3 flex items-center justify-between rounded-xl border-2 border-zinc-900 bg-white px-3.5 py-2.5 text-xs font-bold">
              <span className="flex items-center gap-1.5 text-zinc-700">
                <Layers className="h-4 w-4 text-[#00529B]" />
                Total Nasional
              </span>
              <span className="font-black text-zinc-900">
                {summary.nationalPendingTickets.toLocaleString("id-ID")} pending /{" "}
                {summary.nationalTotalTickets.toLocaleString("id-ID")}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/monitoring/?pic=ALL" prefetch={false}>
                <Button variant="outline" size="sm">
                  <Activity className="h-3.5 w-3.5" />
                  Semua Monitoring
                </Button>
              </Link>
              <Link href="/upload/" prefetch={false}>
                <Button variant="outline" size="sm">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Data
                </Button>
              </Link>
              <Link href="/upload/?tab=schedule" prefetch={false}>
                <Button variant="outline" size="sm">
                  <Clock className="h-3.5 w-3.5" />
                  Jadwal Upload PIC
                </Button>
              </Link>
              {userRole === "super_admin" ? (
                <Link href="/admin/?tab=branches" prefetch={false}>
                  <Button variant="outline" size="sm">
                    <GitBranch className="h-3.5 w-3.5" />
                    Pembagian Cabang
                  </Button>
                </Link>
              ) : null}
            </div>
          </div>
        </div>

        {/* BARIS BAWAH: #07 Analytics & Laporan, #08 Slot Kosong C, #09 Slot Kosong D */}
        {/* #07 — Analytics & Laporan (Portal Executive BI) */}
        <div className="flex min-h-[145px] flex-col justify-between rounded-2xl border-2 border-zinc-900 bg-gradient-to-br from-[#09192F] via-[#0D2546] to-[#00478F] p-5 text-white shadow-[4px_4px_0px_#18181B] lg:col-span-5">
          <div className="space-y-2.5">
            <BentoTag
              number="07"
              title="Analytics & Laporan"
              tagBg="bg-[#38BDF8] text-zinc-950"
              titleColor="text-white"
            />
            <p className="text-xs font-medium leading-relaxed text-slate-200">
              Portal grafik eksekutif alasan follow-up (Grouping), perbandingan
              SLA wilayah, rekap kinerja upload PIC, &amp; penarikan Excel.
            </p>
          </div>

          <Link
            href="/analytics/"
            prefetch={false}
            className="mt-3 inline-flex h-9 items-center justify-between rounded-xl border border-white/25 bg-white/15 px-3.5 text-xs font-black text-white backdrop-blur-xs transition-colors hover:bg-white hover:text-[#09192F]"
          >
            <span className="inline-flex items-center gap-1.5">
              <BarChart3 className="h-3.5 w-3.5 text-sky-300" />
              Buka Portal Analytics
            </span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {/* #08 — Slot Kosong C */}
        <div className="flex min-h-[145px] flex-col justify-between rounded-2xl border-2 border-dashed border-zinc-900 bg-white/80 p-5 lg:col-span-3">
          <BentoTag
            number="08"
            title="Slot Kosong C"
            tagBg="bg-zinc-200 text-zinc-900"
          />
          <div className="flex flex-1 flex-col items-center justify-center py-4 text-center text-zinc-400">
            <PlusSquare className="h-6 w-6" />
            <p className="mt-1.5 text-xs font-bold">Kotak #08 kosong</p>
          </div>
        </div>

        {/* #09 — Slot Kosong D */}
        <div className="flex min-h-[145px] flex-col justify-between rounded-2xl border-2 border-dashed border-zinc-900 bg-white/80 p-5 lg:col-span-4">
          <BentoTag
            number="09"
            title="Slot Kosong D"
            tagBg="bg-zinc-200 text-zinc-900"
          />
          <div className="flex flex-1 flex-col items-center justify-center py-4 text-center text-zinc-400">
            <PlusSquare className="h-6 w-6" />
            <p className="mt-1.5 text-xs font-bold">Kotak #09 masih kosong</p>
          </div>
        </div>
      </div>
    </div>
  );
}
