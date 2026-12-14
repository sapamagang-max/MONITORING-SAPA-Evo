import type {
  SpecialRequestKind,
  WorkflowBadgeTone,
  WorkflowNode,
} from "@/types/database";

export interface WorkflowToneOption {
  value: WorkflowBadgeTone;
  label: string;
  shortLabel: string;
  swatchClass: string;
  solidPillClass: string;
  outlineButtonClass: string;
}

export const WORKFLOW_TONE_OPTIONS: WorkflowToneOption[] = [
  {
    value: "purple",
    label: "Ungu (Batal / Selesai Batal)",
    shortLabel: "Ungu",
    swatchClass: "bg-purple-700",
    solidPillClass: "border-purple-900 bg-purple-700 text-white",
    outlineButtonClass:
      "border-purple-300 bg-white text-purple-900 hover:border-purple-600 hover:bg-purple-50",
  },
  {
    value: "emerald",
    label: "Hijau (Selesai / Terkirim)",
    shortLabel: "Hijau",
    swatchClass: "bg-emerald-700",
    solidPillClass: "border-emerald-900 bg-emerald-700 text-white",
    outlineButtonClass:
      "border-emerald-300 bg-white text-emerald-900 hover:border-emerald-600 hover:bg-emerald-50",
  },
  {
    value: "red",
    label: "Merah (Ditolak / Eskalasi)",
    shortLabel: "Merah",
    swatchClass: "bg-[#E31E24]",
    solidPillClass: "border-red-900 bg-[#E31E24] text-white",
    outlineButtonClass:
      "border-red-300 bg-white text-red-800 hover:border-red-600 hover:bg-red-50",
  },
  {
    value: "blue",
    label: "Biru (Proses / Follow Up)",
    shortLabel: "Biru",
    swatchClass: "bg-[#00529B]",
    solidPillClass: "border-blue-900 bg-[#00529B] text-white",
    outlineButtonClass:
      "border-blue-300 bg-white text-blue-900 hover:border-[#00529B] hover:bg-blue-50",
  },
  {
    value: "amber",
    label: "Kuning (Menunggu / Pending)",
    shortLabel: "Kuning",
    swatchClass: "bg-amber-400",
    solidPillClass: "border-amber-700 bg-amber-300 text-zinc-950",
    outlineButtonClass:
      "border-amber-300 bg-white text-amber-900 hover:border-amber-600 hover:bg-amber-50",
  },
  {
    value: "orange",
    label: "Oranye (Perhatian / Tindak Lanjut)",
    shortLabel: "Oranye",
    swatchClass: "bg-orange-600",
    solidPillClass: "border-orange-900 bg-orange-600 text-white",
    outlineButtonClass:
      "border-orange-300 bg-white text-orange-900 hover:border-orange-600 hover:bg-orange-50",
  },
  {
    value: "teal",
    label: "Toska (Koordinasi / Cek)",
    shortLabel: "Toska",
    swatchClass: "bg-teal-600",
    solidPillClass: "border-teal-900 bg-teal-600 text-white",
    outlineButtonClass:
      "border-teal-300 bg-white text-teal-900 hover:border-teal-600 hover:bg-teal-50",
  },
  {
    value: "pink",
    label: "Pink (Khusus / Catatan)",
    shortLabel: "Pink",
    swatchClass: "bg-pink-600",
    solidPillClass: "border-pink-900 bg-pink-600 text-white",
    outlineButtonClass:
      "border-pink-300 bg-white text-pink-900 hover:border-pink-600 hover:bg-pink-50",
  },
  {
    value: "indigo",
    label: "Indigo (Verifikasi HO)",
    shortLabel: "Indigo",
    swatchClass: "bg-indigo-700",
    solidPillClass: "border-indigo-900 bg-indigo-700 text-white",
    outlineButtonClass:
      "border-indigo-300 bg-white text-indigo-900 hover:border-indigo-600 hover:bg-indigo-50",
  },
  {
    value: "zinc",
    label: "Abu-abu (Netral)",
    shortLabel: "Abu-abu",
    swatchClass: "bg-zinc-700",
    solidPillClass: "border-zinc-900 bg-zinc-700 text-white",
    outlineButtonClass:
      "border-zinc-300 bg-white text-zinc-800 hover:border-zinc-700 hover:bg-zinc-100",
  },
];

export function getWorkflowToneMeta(tone?: string | null): WorkflowToneOption {
  const key = (tone ?? "").trim().toLowerCase();
  return (
    WORKFLOW_TONE_OPTIONS.find((t) => t.value === key) ??
    WORKFLOW_TONE_OPTIONS[1] // emerald fallback
  );
}

/**
 * Mengambil daftar node aksi STATUS MONITORING khusus untuk satu jenis pengajuan (REQ_BATAL / TIDAK_BISA_POD / DC_BELUM / LAINNYA)
 * agar PIC tidak bingung melihat pilihan jenis pengajuan lain yang digabung.
 */
export function getActiveNodesForKind(
  workflowNodes: WorkflowNode[],
  kind: SpecialRequestKind
): WorkflowNode[] {
  const exact = workflowNodes
    .filter((n) => n.isActive && n.triggerKey === kind)
    .sort((a, b) => a.urutan - b.urutan || a.id.localeCompare(b.id));
  if (exact.length > 0) return exact;

  return workflowNodes
    .filter((n) => n.isActive && n.triggerKey === "LAINNYA")
    .sort((a, b) => a.urutan - b.urutan || a.id.localeCompare(b.id));
}

export function findMatchingWorkflowNode(
  status: string,
  kind: SpecialRequestKind,
  workflowNodes: WorkflowNode[]
): WorkflowNode | null {
  const clean = status.trim().toLowerCase();
  if (!clean || clean === "belum") return null;

  const exactList = getActiveNodesForKind(workflowNodes, kind);
  const exactMatch = exactList.find(
    (n) =>
      n.nextStatus.trim().toLowerCase() === clean ||
      n.actionLabel.trim().toLowerCase() === clean
  );
  if (exactMatch) return exactMatch;

  return (
    workflowNodes.find(
      (n) =>
        n.isActive &&
        (n.nextStatus.trim().toLowerCase() === clean ||
          n.actionLabel.trim().toLowerCase() === clean)
    ) ?? null
  );
}

export function getStatusMonitoringPillClasses(
  status: string,
  kind: SpecialRequestKind,
  workflowNodes: WorkflowNode[],
  isProcessed: boolean
): string {
  const s = status.trim().toLowerCase();
  if (!s || s === "belum") {
    return "border-amber-500 bg-amber-100 text-amber-950";
  }

  const matched = findMatchingWorkflowNode(status, kind, workflowNodes);
  if (matched) {
    return getWorkflowToneMeta(matched.badgeTone).solidPillClass;
  }

  if (s === "sudah batal" || s === "pembatalan selesai") {
    return "border-purple-900 bg-purple-700 text-white";
  }
  if (s === "pembatalan ditolak" || s === "pod ditolak") {
    return "border-red-900 bg-[#E31E24] text-white";
  }
  if (
    s === "sudah dikirim" ||
    s === "titik sudah disesuaikan" ||
    s === "status pesanan sudah selesai" ||
    (isProcessed && s === "selesai")
  ) {
    return "border-emerald-900 bg-emerald-700 text-white";
  }
  if (!isProcessed) {
    return "border-amber-500 bg-amber-100 text-amber-950";
  }
  return "border-blue-800 bg-blue-100 text-blue-900";
}
