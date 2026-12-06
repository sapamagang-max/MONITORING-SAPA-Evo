import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import {
  enrichTicketsWithTimeline,
  getLatestPullJamOnDate,
} from "@/lib/dashboard/shipment-timeline";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getTodayDateWIB, normalizeJamSortKey } from "@/lib/utils";
import type { MonitoringTicket, PicRecapItem } from "@/types/database";

const ALLOWED_PAGE_SIZES = new Set([25, 50]);

function isMissingSignatureError(msg: string | undefined): boolean {
  if (!msg) return false;
  const lower = msg.toLowerCase();
  return (
    lower.includes("could not find the function") ||
    lower.includes("does not exist")
  );
}

function sortTicketsNeat(rows: MonitoringTicket[]): MonitoringTicket[] {
  return [...rows].sort((a, b) => {
    const lastCmp = normalizeJamSortKey(b.last_jam ?? b.jam).localeCompare(
      normalizeJamSortKey(a.last_jam ?? a.jam)
    );
    if (lastCmp !== 0) return lastCmp;

    const firstCmp = normalizeJamSortKey(b.first_jam ?? b.jam).localeCompare(
      normalizeJamSortKey(a.first_jam ?? a.jam)
    );
    if (firstCmp !== 0) return firstCmp;

    const acA = (a.nama_ac ?? "").trim().toLowerCase();
    const acB = (b.nama_ac ?? "").trim().toLowerCase();
    if (acA !== acB) {
      if (!acA) return 1;
      if (!acB) return -1;
      return acA.localeCompare(acB);
    }

    const tokoA = (a.kode_toko ?? "").trim().toLowerCase();
    const tokoB = (b.kode_toko ?? "").trim().toLowerCase();
    if (tokoA !== tokoB) {
      if (!tokoA) return 1;
      if (!tokoB) return -1;
      return tokoA.localeCompare(tokoB);
    }

    const shipCmp = a.shipment.localeCompare(b.shipment);
    if (shipCmp !== 0) return shipCmp;
    return a.id - b.id;
  });
}

export async function GET(request: Request) {
  try {
    await requireSession();
    const { searchParams } = new URL(request.url);

    const tanggal = searchParams.get("tanggal")?.trim() || getTodayDateWIB();
    const tipe = searchParams.get("tipe")?.trim() || "ALL";
    const jam = searchParams.get("jam")?.trim() || "ALL";
    const sla = searchParams.get("sla")?.trim() || "ALL";
    const status = searchParams.get("status")?.trim() || "ALL";
    const pic = searchParams.get("pic")?.trim() || "ALL";
    const q = searchParams.get("q")?.trim() || "";
    const hideSampaiTujuan = searchParams.get("hideSampaiTujuan") !== "0";

    const rawPage = Number(searchParams.get("page") ?? "1");
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

    const rawPageSize = Number(searchParams.get("pageSize") ?? "25");
    const pageSize = ALLOWED_PAGE_SIZES.has(rawPageSize) ? rawPageSize : 25;

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const supabase = getSupabaseAdmin();

    // Coba RPC terbaru (011_monitoring_sort_and_hide_sampai_tujuan.sql)
    let [rpcTicketsRes, recapRes] = await Promise.all([
      supabase.rpc("get_monitoring_tickets_page", {
        p_tanggal: tanggal,
        p_tipe: tipe === "ALL" ? null : tipe,
        p_jam: jam === "ALL" ? null : jam,
        p_sla: sla === "ALL" ? null : sla,
        p_status: status === "ALL" ? null : status,
        p_pic: pic === "ALL" ? null : pic,
        p_q: q || null,
        p_limit: pageSize,
        p_offset: from,
        p_hide_sampai_tujuan: hideSampaiTujuan,
      }),
      supabase.rpc("get_pic_recap", {
        p_tanggal: tanggal,
        p_tipe: tipe === "ALL" ? null : tipe,
        p_jam: jam === "ALL" ? null : jam,
        p_hide_sampai_tujuan: hideSampaiTujuan,
      }),
    ]);

    // Fallback bila 011 belum dijalankan di Supabase
    if (recapRes.error && isMissingSignatureError(recapRes.error.message)) {
      recapRes = await supabase.rpc("get_pic_recap", {
        p_tanggal: tanggal,
        p_tipe: tipe === "ALL" ? null : tipe,
        p_jam: jam === "ALL" ? null : jam,
      });
    }

    if (
      rpcTicketsRes.error &&
      isMissingSignatureError(rpcTicketsRes.error.message)
    ) {
      rpcTicketsRes = await supabase.rpc("get_monitoring_tickets_page", {
        p_tanggal: tanggal,
        p_tipe: tipe === "ALL" ? null : tipe,
        p_jam: jam === "ALL" ? null : jam,
        p_sla: sla === "ALL" ? null : sla,
        p_status: status === "ALL" ? null : status,
        p_pic: pic === "ALL" ? null : pic,
        p_q: q || null,
        p_limit: pageSize,
        p_offset: from,
      });
    }

    if (recapRes.error) {
      throw new Error(recapRes.error.message);
    }

    const recap = ((recapRes.data ?? []) as Array<{
      pic: string;
      total_tiket: number | string;
      pending_tiket: number | string;
      selesai_tiket: number | string;
    }>).map<PicRecapItem>((r) => ({
      pic: r.pic,
      total_tiket: Number(r.total_tiket ?? 0),
      pending_tiket: Number(r.pending_tiket ?? 0),
      selesai_tiket: Number(r.selesai_tiket ?? 0),
    }));

    let tickets: MonitoringTicket[] = [];
    let totalCount = 0;
    let latestPullJam: string | null = null;

    if (!rpcTicketsRes.error) {
      const rpcRows = (rpcTicketsRes.data ?? []) as Array<
        MonitoringTicket & { total_count?: number | string }
      >;
      totalCount =
        rpcRows.length > 0 ? Number(rpcRows[0].total_count ?? rpcRows.length) : 0;

      if (rpcRows.length > 0) {
        latestPullJam = rpcRows[0].latest_pull_jam ?? null;
      } else {
        latestPullJam = await getLatestPullJamOnDate(supabase, tanggal);
      }

      const latestSortKey = latestPullJam
        ? normalizeJamSortKey(latestPullJam)
        : null;

      let mapped = rpcRows.map((row) => {
        const lastJam = row.last_jam ?? row.jam;
        const history = Array.isArray(row.jam_history)
          ? [...row.jam_history].sort((a, b) =>
              normalizeJamSortKey(a).localeCompare(normalizeJamSortKey(b))
            )
          : [row.jam];
        return {
          ...row,
          jam_history: history,
          jam_count: Number(row.jam_count ?? history.length),
          first_jam: history[0] ?? row.first_jam ?? row.jam,
          last_jam: history[history.length - 1] ?? lastJam,
          is_in_latest_pull: latestSortKey
            ? normalizeJamSortKey(history[history.length - 1] ?? lastJam) ===
              latestSortKey
            : true,
        };
      });

      if (hideSampaiTujuan) {
        mapped = mapped.filter(
          (row) =>
            (row.status_order_pusat ?? "").trim().toLowerCase() !==
            "sampai tujuan"
        );
      }

      tickets = sortTicketsNeat(mapped);
    } else {
      if (!isMissingSignatureError(rpcTicketsRes.error.message)) {
        throw new Error(rpcTicketsRes.error.message);
      }

      // Fallback langsung ke tabel jika 008/011 belum dijalankan di Supabase
      let query = supabase
        .from("monitoring_tickets")
        .select(
          "id, tanggal, jam, tipe, shipment, kode_toko, nama_toko, cabang, region, nama_konsumen, payment, status_order_pusat, order_type, ship_date, ship_hour, sla, nama_ac, no_ac, nama_am, no_am, pod_ac, apv_am, pic, status, kondisi_motor, jumlah_personil, nama_pejabat, kendala, grouping, status_konfirmasi_toko, input_pusat_bantuan, kategori_pusat_bantuan, input_admin_tools, gli, updated_by, updated_at",
          { count: "exact" }
        )
        .eq("tanggal", tanggal);

      if (hideSampaiTujuan) {
        query = query.or(
          "status_order_pusat.is.null,status_order_pusat.not.ilike.sampai tujuan"
        );
      }

      if (tipe === "DS" || tipe === "REG") query = query.eq("tipe", tipe);
      if (jam && jam !== "ALL") query = query.eq("jam", jam);
      if (sla && sla !== "ALL") query = query.eq("sla", sla);
      if (status && status !== "ALL") query = query.eq("status", status);
      if (pic && pic !== "ALL") {
        if (pic === "Belum Dipetakan") query = query.or("pic.is.null,pic.eq.");
        else query = query.eq("pic", pic);
      }

      if (q) {
        const sanitized = q.replace(/[,%()]/g, " ").trim();
        if (sanitized) {
          query = query.or(
            `shipment.ilike.%${sanitized}%,kode_toko.ilike.%${sanitized}%,nama_toko.ilike.%${sanitized}%,nama_ac.ilike.%${sanitized}%`
          );
        }
      }

      const ticketsRes = await query
        .order("jam", { ascending: false })
        .order("nama_ac", { ascending: true })
        .order("kode_toko", { ascending: true })
        .order("shipment", { ascending: true })
        .range(from, to);

      if (ticketsRes.error) {
        throw new Error(ticketsRes.error.message);
      }

      totalCount = ticketsRes.count ?? 0;
      const enriched = await enrichTicketsWithTimeline(
        supabase,
        tanggal,
        (ticketsRes.data ?? []) as MonitoringTicket[]
      );
      tickets = sortTicketsNeat(enriched.tickets);
      latestPullJam = enriched.latestPullJam;
    }

    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    let latestAvailableDate: string | null = null;
    if (totalCount === 0) {
      const latestRes = await supabase
        .from("monitoring_tickets")
        .select("tanggal")
        .order("tanggal", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latestRes.data?.tanggal && latestRes.data.tanggal !== tanggal) {
        latestAvailableDate = latestRes.data.tanggal;
      }
    }

    return NextResponse.json({
      ok: true,
      tickets,
      totalCount,
      page,
      pageSize,
      totalPages,
      recap,
      latestAvailableDate,
      latestPullJam,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "memuat daftar pesanan monitoring"),
      },
      { status: 500 }
    );
  }
}
