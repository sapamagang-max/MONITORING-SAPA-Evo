import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type BannerVariant = "info" | "success" | "warning" | "error";

interface AlertBannerProps {
  variant?: BannerVariant;
  title: string;
  description?: string;
  actionHint?: string;
  className?: string;
}

const VARIANT_STYLES: Record<
  BannerVariant,
  { container: string; iconColor: string; Icon: typeof Info }
> = {
  info: {
    container: "border-zinc-900 bg-[#DBEAFE] text-zinc-900",
    iconColor: "text-[#00529B]",
    Icon: Info,
  },
  success: {
    container: "border-zinc-900 bg-[#D1FAE5] text-zinc-900",
    iconColor: "text-emerald-800",
    Icon: CheckCircle2,
  },
  warning: {
    container: "border-zinc-900 bg-[#FFD100] text-zinc-900",
    iconColor: "text-zinc-900",
    Icon: AlertTriangle,
  },
  error: {
    container: "border-zinc-900 bg-[#FFE4E6] text-zinc-900",
    iconColor: "text-[#E31E24]",
    Icon: XCircle,
  },
};

export function AlertBanner({
  variant = "info",
  title,
  description,
  actionHint,
  className,
}: AlertBannerProps) {
  const { container, iconColor, Icon } = VARIANT_STYLES[variant];

  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2.5 rounded-xl border-2 px-3.5 py-2.5 text-xs shadow-[2px_2px_0px_#18181B]",
        container,
        className
      )}
    >
      <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", iconColor)} />
      <div className="space-y-0.5">
        <p className="font-extrabold leading-snug">{title}</p>
        {description ? (
          <p className="leading-snug text-zinc-800">{description}</p>
        ) : null}
        {actionHint ? (
          <p className="pt-0.5 text-[11px] font-bold text-zinc-900">
            Solusi: {actionHint}
          </p>
        ) : null}
      </div>
    </div>
  );
}
