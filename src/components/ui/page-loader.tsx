import {
  Activity,
  LayoutGrid,
  PackageCheck,
  ShieldCheck,
  Upload,
  UserCheck,
} from "lucide-react";

export type PageLoaderVariant =
  | "home"
  | "monitoring"
  | "upload"
  | "profil"
  | "admin"
  | "login";

interface PageLoaderProps {
  variant?: PageLoaderVariant;
  title?: string;
  subtitle?: string;
  withHeaderSkeleton?: boolean;
}

const LOADER_COPY: Record<
  PageLoaderVariant,
  { title: string; subtitle: string; badge: string }
> = {
  home: {
    title: "Menyiapkan Menu Utama PIC",
    subtitle: "Menghitung antrean, cabang, dan prioritas SLA > 12 Jam Anda...",
    badge: "MENU UTAMA",
  },
  monitoring: {
    title: "Menyiapkan Dashboard Monitoring SAPA",
    subtitle: "Mengelompokkan pesanan Per AC, Per Toko & riwayat jam tarikan...",
    badge: "MONITORING",
  },
  upload: {
    title: "Membuka Halaman Upload Data",
    subtitle: "Menyiapkan pemetaan cabang PIC dan master kontak toko...",
    badge: "UPLOAD DATA",
  },
  profil: {
    title: "Memuat Profil & Direktori PIC",
    subtitle: "Mengambil data nomor kantor, region, dan settingan pribadi...",
    badge: "PROFIL PIC",
  },
  admin: {
    title: "Membuka Panel Super Admin",
    subtitle: "Memuat daftar akun, pembagian 28 cabang & master toko...",
    badge: "PANEL ADMIN",
  },
  login: {
    title: "Memuat Daftar Petugas PIC",
    subtitle: "Menghubungkan ke database autentikasi Sistem SAPA...",
    badge: "LOGIN",
  },
};

function VariantIcon({ variant }: { variant: PageLoaderVariant }) {
  switch (variant) {
    case "home":
      return <LayoutGrid className="h-6 w-6 text-[#00529B]" />;
    case "monitoring":
      return <Activity className="h-6 w-6 text-[#00529B]" />;
    case "upload":
      return <Upload className="h-6 w-6 text-[#00529B]" />;
    case "profil":
      return <UserCheck className="h-6 w-6 text-[#00529B]" />;
    case "admin":
      return <ShieldCheck className="h-6 w-6 text-[#00529B]" />;
    default:
      return <PackageCheck className="h-6 w-6 text-[#00529B]" />;
  }
}

export function PageLoader({
  variant = "monitoring",
  title,
  subtitle,
  withHeaderSkeleton = true,
}: PageLoaderProps) {
  const copy = LOADER_COPY[variant];
  const resolvedTitle = title || copy.title;
  const resolvedSubtitle = subtitle || copy.subtitle;

  if (variant === "login") {
    return (
      <div className="space-y-4 py-4">
        <div className="flex items-center gap-3">
          <div className="animate-sapa-bob flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-zinc-900 bg-[#FFD100] shadow-[2px_2px_0px_#18181B]">
            <VariantIcon variant="login" />
          </div>
          <div>
            <p className="text-sm font-black text-zinc-900">{resolvedTitle}</p>
            <p className="text-xs font-semibold text-zinc-500">
              {resolvedSubtitle}
            </p>
          </div>
        </div>
        <div className="relative h-2.5 w-full overflow-hidden rounded-full border-2 border-zinc-900 bg-zinc-100">
          <div className="animate-sapa-sweep flex h-full w-2/5 overflow-hidden rounded-full">
            <div className="h-full w-1/2 bg-[#00529B]" />
            <div className="h-full w-1/4 bg-[#E31E24]" />
            <div className="h-full w-1/4 bg-[#FFD100]" />
          </div>
        </div>
        <div className="space-y-2.5 pt-1">
          <div className="h-10 animate-pulse rounded-xl border-2 border-zinc-200 bg-zinc-100" />
          <div className="h-10 animate-pulse rounded-xl border-2 border-zinc-200 bg-zinc-100" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FFFDF5]">
      {/* Header Skeleton yang langsung matching AppHeader */}
      {withHeaderSkeleton ? (
        <div className="border-b-2 border-zinc-900 bg-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/alfamart-logo.png"
                alt="Alfamart"
                className="h-6 w-auto object-contain"
              />
              <span className="text-sm font-black text-zinc-400">&times;</span>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/alfagift-logo.png"
                alt="AlfaGift"
                className="h-7 w-auto object-contain"
              />
              <span className="hidden rounded-lg border-2 border-zinc-900 bg-[#FFD100] px-2 py-0.5 text-[11px] font-black text-zinc-900 sm:inline-block">
                HO SAPA
              </span>
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <div className="h-8 w-24 animate-pulse rounded-xl bg-zinc-200" />
              <div className="h-8 w-24 animate-pulse rounded-xl bg-zinc-200" />
              <div className="h-8 w-24 animate-pulse rounded-xl bg-zinc-200" />
            </div>
          </div>
          <div className="flex h-1.5 w-full">
            <div className="h-full w-2/3 bg-[#E31E24]" />
            <div className="h-full w-1/3 bg-[#FFD100]" />
          </div>
        </div>
      ) : null}

      <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {/* Kartu Animasi Utama Neo-Brutalism */}
        <div className="mx-auto max-w-xl rounded-2xl border-2 border-zinc-900 bg-white p-5 shadow-[5px_5px_0px_#18181B]">
          <div className="flex items-start gap-4">
            <div className="animate-sapa-bob flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border-2 border-zinc-900 bg-[#FFD100] shadow-[3px_3px_0px_#18181B]">
              <VariantIcon variant={variant} />
            </div>

            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md border border-zinc-900 bg-[#00529B] px-2 py-0.5 text-[10px] font-black tracking-wider text-white">
                  {copy.badge}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-zinc-500">
                  <span>Memuat</span>
                  <span className="animate-sapa-dot-1 inline-block h-1.5 w-1.5 rounded-full bg-[#E31E24]" />
                  <span className="animate-sapa-dot-2 inline-block h-1.5 w-1.5 rounded-full bg-[#FFD100]" />
                  <span className="animate-sapa-dot-3 inline-block h-1.5 w-1.5 rounded-full bg-[#00529B]" />
                </span>
              </div>

              <h2 className="text-base font-black text-zinc-900 sm:text-lg">
                {resolvedTitle}
              </h2>
              <p className="text-xs font-semibold text-zinc-600">
                {resolvedSubtitle}
              </p>
            </div>
          </div>

          {/* Tricolor Alfamart Sweep Progress Bar */}
          <div className="mt-4">
            <div className="relative h-3 w-full overflow-hidden rounded-full border-2 border-zinc-900 bg-[#FFFDF5]">
              <div className="animate-sapa-sweep flex h-full w-2/5 overflow-hidden rounded-full">
                <div className="h-full w-1/2 bg-[#00529B]" />
                <div className="h-full w-1/4 bg-[#E31E24]" />
                <div className="h-full w-1/4 bg-[#FFD100]" />
              </div>
            </div>
          </div>
        </div>

        {/* Route-Aware Skeleton Preview */}
        {variant === "home" ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-6 lg:grid-cols-12">
            <div className="h-64 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-[#DBEAFE]/60 md:col-span-6 lg:col-span-5 lg:row-span-2" />
            <div className="h-32 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-white md:col-span-3 lg:col-span-4" />
            <div className="h-32 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-[#DBEAFE]/50 md:col-span-3 lg:col-span-3" />
            <div className="h-44 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-[#FFE4E6]/50 md:col-span-3 lg:col-span-4" />
            <div className="h-44 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-[#FFD100]/40 md:col-span-3 lg:col-span-3" />
          </div>
        ) : variant === "monitoring" ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="h-20 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-white"
                />
              ))}
            </div>
            <div className="h-20 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-white" />
            <div className="overflow-hidden rounded-2xl border-2 border-zinc-900/20 bg-white">
              <div className="h-11 bg-zinc-900/80" />
              <div className="divide-y divide-zinc-200 p-4 space-y-3">
                {[1, 2, 3, 4, 5].map((row) => (
                  <div
                    key={row}
                    className="h-10 animate-pulse rounded-lg bg-zinc-100"
                  />
                ))}
              </div>
            </div>
          </div>
        ) : variant === "profil" ? (
          <div className="space-y-4">
            <div className="h-20 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-white" />
            <div className="grid gap-4 md:grid-cols-2">
              <div className="h-52 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-[#FFF8D6]/70" />
              <div className="h-52 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-white" />
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="h-14 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-white" />
            <div className="h-56 animate-pulse rounded-2xl border-2 border-zinc-900/20 bg-white" />
          </div>
        )}
      </div>
    </div>
  );
}
