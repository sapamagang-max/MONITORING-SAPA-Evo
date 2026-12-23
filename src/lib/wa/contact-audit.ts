export type WaContactLogStatus = "OPENED" | "CONFIRMED_SENT" | "CANCELLED";

export interface CreateWaContactLogInput {
  tanggal?: string;
  targetRole: "AC" | "AM" | "TOKO";
  targetName: string;
  cabang?: string | null;
  kodeToko?: string | null;
  phone?: string | null;
  shipments?: string[];
  shipmentCount?: number;
  sourceMenu?: string;
  initialStatus?: "OPENED" | "CONFIRMED_SENT";
}

export interface PendingWaConfirmation {
  logId: number | null;
  targetRole: "AC" | "AM" | "TOKO";
  targetName: string;
  cabang: string | null;
  shipmentCount: number;
  openedAt: string;
}

export interface WaContactSummaryEntry {
  count: number;
  lastConfirmedAt: string | null;
  pics: string[];
}

export async function logWaContactOpened(
  input: CreateWaContactLogInput
): Promise<{ id: number | null; status: WaContactLogStatus }> {
  try {
    const res = await fetch("/api/wa/contact-log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        tanggal: input.tanggal,
        targetRole: input.targetRole,
        targetName: input.targetName,
        cabang: input.cabang ?? null,
        kodeToko: input.kodeToko ?? null,
        phone: input.phone ?? null,
        shipments: input.shipments ?? [],
        shipmentCount: input.shipmentCount ?? input.shipments?.length ?? 0,
        sourceMenu: input.sourceMenu ?? "monitoring",
        initialStatus: input.initialStatus ?? "OPENED",
      }),
    });
    if (!res.ok) return { id: null, status: "OPENED" };
    const data = await res.json();
    if (!data?.ok) return { id: null, status: "OPENED" };
    return {
      id: typeof data.id === "number" ? data.id : null,
      status: (data.status as WaContactLogStatus) ?? "OPENED",
    };
  } catch {
    return { id: null, status: "OPENED" };
  }
}

export async function confirmWaContactStatus(
  logId: number | null,
  status: "CONFIRMED_SENT" | "CANCELLED"
): Promise<boolean> {
  if (!logId) return true;
  try {
    const res = await fetch(`/api/wa/contact-log/${logId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function fetchWaContactSummary(
  tanggal?: string
): Promise<Record<string, WaContactSummaryEntry>> {
  try {
    const qs = tanggal ? `?tanggal=${encodeURIComponent(tanggal)}` : "";
    const res = await fetch(`/api/wa/contact-summary${qs}`, {
      cache: "no-store",
    });
    if (!res.ok) return {};
    const data = await res.json();
    if (!data?.ok || !data.byTarget) return {};
    return data.byTarget as Record<string, WaContactSummaryEntry>;
  } catch {
    return {};
  }
}
