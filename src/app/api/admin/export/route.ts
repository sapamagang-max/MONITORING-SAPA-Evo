import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSuperAdmin } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { formatJamColon } from "@/lib/utils";
import type { MonitoringTicket } from "@/types/database";

const exportRequestSchema = z.object({
  dateFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  dateTo: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("")),
  mode: z.enum(["raw", "unique"]).default("unique"),
  cabang: z.string().trim().optional().default("ALL"),
  pic: z.string().trim().optional().default("ALL"),
  tipe: z.enum(["ALL", "DS", "REG"]).optional().default("ALL"),
  status: z.string().trim().optional().default("ALL"),
  sampaiTujuanMode: z
    .enum(["all", "only", "exclude"])
    .optional()
    .default("all"),
  search: z.string().trim().max(120).optional().default(""),
  limit: z.number().int().min(100).max(50000).optional().default(25000),
});

function handleAdminError(error: unknown, context: string) {
  const msg = error instanceof Error ? error.message.toLowerCase() : "";
  const status = msg.includes("super admin")
    ? 403
    : msg.includes("sesi")
      ? 401
      : 500;
  return NextResponse.json(
    { ok: false, error: translateErrorToFriendly(error, context) },
    { status }
  );
}

function parseJamToMinutes(jam: string | null | undefined): number {
  if (!jam) return -1;
  const match = jam.trim().match(/^(\d{1,2})[.:](\d{2})/);
  if (!match) return -1;
  return Number(match[1]) * 60 + Number(match[2]);
}

function isSampaiTujuan(statusPusat: string | null | undefined): boolean {
  return (statusPusat ?? "").trim().toLowerCase() === "sampai tujuan";
}

function isFinishedStatus(status: string | null | undefined): boolean {
  const s = (status ?? "").trim().toLowerCase();
  return s === "selesai" || s === "done" || s === "closed";
}

export async function GET() {
  try {
    await requireSuperAdmin();
    const supabase = getSupabaseAdmin();

    const [branchesRes, usersRes, dateMinRes, dateMaxRes] = await Promise.all([
      supabase
        .from("master_cabang_pic")
        .select("cabang")
        .order("cabang", { ascending: true }),
      supabase
        .from("users_pic")
        .select("nama")
        .eq("is_active", true)
        .order("nama", { ascending: true }),
      supabase
        .from("monitoring_tickets")
        .select("tanggal")
        .order("tanggal", { ascending: true })
        .limit(1),
      supabase
        .from("monitoring_tickets")
        .select("tanggal")
        .order("tanggal", { ascending: false })
        .limit(1),
    ]);

    const branches = Array.from(
      new Set(
        (branchesRes.data ?? [])
          .map((b) => String(b.cabang ?? "").trim())
          .filter(Boolean)
      )
    );
    const pics = Array.from(
      new Set(
        (usersRes.data ?? [])
          .map((u) => String(u.nama ?? "").trim())
          .filter(Boolean)
      )
    );

    return NextResponse.json({
      ok: true,
      branches,
      pics,
      minDate: dateMinRes.data?.[0]?.tanggal ?? null,
      maxDate: dateMaxRes.data?.[0]?.tanggal ?? null,
    });
  } catch (error) {
    return handleAdminError(error, "memuat opsi filter export");
  }
}

export async function POST(request: Request) {
  try {
    await requireSuperAdmin();
    const body = await request.json();
    const parsed = exportRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Filter Export Belum Valid",
            reason: parsed.error.issues[0]?.message ?? "Periksa filter yang dipilih.",
            action: "Pastikan rentang tanggal dan filter lainnya sudah sesuai.",
          },
        },
        { status: 400 }
      );
    }

    const {
      dateFrom,
      dateTo,
      mode,
      cabang,
      pic,
      tipe,
      status,
      sampaiTujuanMode,
      search,
      limit,
    } = parsed.data;

    const supabase = getSupabaseAdmin();
    const PAGE_SIZE = 1000;
    const rawRows: MonitoringTicket[] = [];
    let offset = 0;
    let truncated = false;

    while (rawRows.length < limit) {
      let query = supabase
        .from("monitoring_tickets")
        .select("*")
        .order("tanggal", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + PAGE_SIZE - 1);

      if (dateFrom) query = query.gte("tanggal", dateFrom);
      if (dateTo) query = query.lte("tanggal", dateTo);
      if (cabang && cabang !== "ALL") query = query.eq("cabang", cabang);
      if (pic && pic !== "ALL") query = query.eq("pic", pic);
      if (tipe && tipe !== "ALL") query = query.eq("tipe", tipe);

      if (status && status !== "ALL" && status !== "UNFINISHED") {
        query = query.eq("status", status);
      } else if (status === "UNFINISHED") {
        query = query.not("status", "in", "(Selesai,Done,Closed)");
      }

      if (sampaiTujuanMode === "only") {
        query = query.ilike("status_order_pusat", "sampai tujuan");
      } else if (sampaiTujuanMode === "exclude") {
        query = query.or(
          "status_order_pusat.is.null,status_order_pusat.not.ilike.sampai tujuan"
        );
      }

      const { data, error } = await query;
      if (error) throw new Error(error.message);

      const batch = (data ?? []) as MonitoringTicket[];
      rawRows.push(...batch);

      if (batch.length < PAGE_SIZE) break;
      offset += PAGE_SIZE;
      if (rawRows.length >= limit) {
        truncated = true;
        break;
      }
    }

    const searchLower = search.trim().toLowerCase();
    const matchesSearch = (row: MonitoringTicket) => {
      if (!searchLower) return true;
      const hay = [
        row.shipment,
        row.kode_toko,
        row.nama_toko,
        row.cabang,
        row.nama_ac,
        row.nama_am,
        row.nama_konsumen,
        row.pic,
        row.kendala,
        row.grouping,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(searchLower);
    };

    const filterSecondary = (row: MonitoringTicket) => {
      if (status === "UNFINISHED" && isFinishedStatus(row.status)) return false;
      if (sampaiTujuanMode === "only" && !isSampaiTujuan(row.status_order_pusat)) {
        return false;
      }
      if (sampaiTujuanMode === "exclude" && isSampaiTujuan(row.status_order_pusat)) {
        return false;
      }
      return matchesSearch(row);
    };

    let resultRows: MonitoringTicket[];

    if (mode === "unique") {
      const grouped = new Map<string, MonitoringTicket[]>();
      for (const row of rawRows) {
        const key = `${row.tanggal}::${row.tipe}::${row.shipment}`;
        const list = grouped.get(key);
        if (list) list.push(row);
        else grouped.set(key, [row]);
      }

      const uniqueList: MonitoringTicket[] = [];
      for (const list of grouped.values()) {
        list.sort((a, b) => {
          const diff = parseJamToMinutes(a.jam) - parseJamToMinutes(b.jam);
          if (diff !== 0) return diff;
          return a.id - b.id;
        });
        const latest = list[list.length - 1];
        if (!filterSecondary(latest)) continue;

        const jamHistory = Array.from(
          new Set(list.map((r) => formatJamColon(r.jam)).filter(Boolean))
        );
        uniqueList.push({
          ...latest,
          first_jam: jamHistory[0] ?? formatJamColon(latest.jam),
          last_jam: jamHistory[jamHistory.length - 1] ?? formatJamColon(latest.jam),
          jam_count: jamHistory.length,
          jam_history: jamHistory,
        });
      }

      uniqueList.sort((a, b) => {
        const dateCmp = b.tanggal.localeCompare(a.tanggal);
        if (dateCmp !== 0) return dateCmp;
        const cabCmp = (a.cabang ?? "").localeCompare(b.cabang ?? "");
        if (cabCmp !== 0) return cabCmp;
        const tokoCmp = (a.kode_toko ?? "").localeCompare(b.kode_toko ?? "");
        if (tokoCmp !== 0) return tokoCmp;
        return a.shipment.localeCompare(b.shipment);
      });
      resultRows = uniqueList;
    } else {
      resultRows = rawRows.filter(filterSecondary);
    }

    return NextResponse.json({
      ok: true,
      rows: resultRows,
      rawFetched: rawRows.length,
      totalMatched: resultRows.length,
      truncated,
    });
  } catch (error) {
    return handleAdminError(error, "mengekspor data monitoring");
  }
}
