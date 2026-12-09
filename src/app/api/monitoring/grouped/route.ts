import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { getLatestPullJamOnDate } from "@/lib/dashboard/shipment-timeline";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getTodayDateWIB } from "@/lib/utils";
import type { PicRecapItem } from "@/types/database";

const ALLOWED_PAGE_SIZES = new Set([25, 50]);

export interface AcRecapRow {
  nama_ac: string;
  no_ac: string | null;
  cabang: string;
  pic: string;
  total_toko: number;
  total_shipment: number;
  pending_shipment: number;
  selesai_shipment: number;
  ds_shipment: number;
  reg_shipment: number;
  max_sla: string | null;
  first_jam?: string | null;
  last_jam?: string | null;
}

export interface StoreRecapRow {
  kode_toko: string;
  nama_toko: string;
  cabang: string;
  nama_ac: string;
  no_ac: string | null;
  nama_am: string;
  no_am: string | null;
  pic: string;
  total_shipment: number;
  pending_shipment: number;
  selesai_shipment: number;
  ds_shipment: number;
  reg_shipment: number;
  max_sla: string | null;
  first_jam?: string | null;
  last_jam?: string | null;
}

export async function GET(request: Request) {
  try {
    await requireSession();
    const { searchParams } = new URL(request.url);

    const mode = searchParams.get("mode") === "store" ? "store" : "ac";
    const tanggal = searchParams.get("tanggal")?.trim() || getTodayDateWIB();
    const tipe = searchParams.get("tipe")?.trim() || "ALL";
    const jam = searchParams.get("jam")?.trim() || "ALL";
    const sla = searchParams.get("sla")?.trim() || "ALL";
    const status = searchParams.get("status")?.trim() || "ALL";
    const pic = searchParams.get("pic")?.trim() || "ALL";
    const q = searchParams.get("q")?.trim() || "";
    const hideSampaiTujuan = searchParams.get("hideSampaiTujuan") === "1";

    const rawPage = Number(searchParams.get("page") ?? "1");
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

    const rawPageSize = Number(searchParams.get("pageSize") ?? "25");
    const pageSize = ALLOWED_PAGE_SIZES.has(rawPageSize) ? rawPageSize : 25;
    const offset = (page - 1) * pageSize;

    const supabase = getSupabaseAdmin();

    const rpcName =
      mode === "store"
        ? "get_monitoring_store_recap"
        : "get_monitoring_ac_recap";

    const [initialGroupedRes, initialRecapRes, latestPullJam] = await Promise.all([
      supabase.rpc(rpcName, {
        p_tanggal: tanggal,
        p_tipe: tipe === "ALL" ? null : tipe,
        p_jam: jam === "ALL" ? null : jam,
        p_sla: sla === "ALL" ? null : sla,
        p_status: status === "ALL" ? null : status,
        p_pic: pic === "ALL" ? null : pic,
        p_q: q || null,
        p_limit: pageSize,
        p_offset: offset,
        p_hide_sampai_tujuan: hideSampaiTujuan,
      }),
      supabase.rpc("get_pic_recap", {
        p_tanggal: tanggal,
        p_tipe: tipe === "ALL" ? null : tipe,
        p_jam: jam === "ALL" ? null : jam,
        p_hide_sampai_tujuan: hideSampaiTujuan,
      }),
      getLatestPullJamOnDate(supabase, tanggal),
    ]);

    let groupedRes = initialGroupedRes;
    let recapRes = initialRecapRes;

    // Fallback bila SQL 011 belum dijalankan (masih pakai signature lama)
    if (
      groupedRes.error &&
      (groupedRes.error.message.toLowerCase().includes("could not find the function") ||
        groupedRes.error.message.toLowerCase().includes("does not exist"))
    ) {
      groupedRes = await supabase.rpc(rpcName, {
        p_tanggal: tanggal,
        p_tipe: tipe === "ALL" ? null : tipe,
        p_jam: jam === "ALL" ? null : jam,
        p_sla: sla === "ALL" ? null : sla,
        p_status: status === "ALL" ? null : status,
        p_pic: pic === "ALL" ? null : pic,
        p_q: q || null,
        p_limit: pageSize,
        p_offset: offset,
      });
    }

    if (
      recapRes.error &&
      (recapRes.error.message.toLowerCase().includes("could not find the function") ||
        recapRes.error.message.toLowerCase().includes("does not exist"))
    ) {
      recapRes = await supabase.rpc("get_pic_recap", {
        p_tanggal: tanggal,
        p_tipe: tipe === "ALL" ? null : tipe,
        p_jam: jam === "ALL" ? null : jam,
      });
    }

    if (groupedRes.error) {
      const msg = groupedRes.error.message.toLowerCase();
      if (
        msg.includes("could not find the function") ||
        msg.includes("does not exist")
      ) {
        return NextResponse.json(
          {
            ok: false,
            rpcMissing: true,
            error: {
              title: "SQL Tampilan Rekap AC & Toko Belum Dijalankan",
              reason:
                "Database membutuhkan fungsi rekap AC/Toko dari file supabase/007_ac_store_monitoring_views.sql.",
              action:
                "Buka Supabase SQL Editor lalu jalankan isi file supabase/007_ac_store_monitoring_views.sql. Sementara Anda juga bisa memakai tab 'Per Shipment'.",
            },
          },
          { status: 400 }
        );
      }
      throw new Error(groupedRes.error.message);
    }

    if (recapRes.error) {
      throw new Error(recapRes.error.message);
    }

    const rawRows = (groupedRes.data ?? []) as Array<
      Record<string, unknown> & { total_groups?: number | string }
    >;

    const totalCount =
      rawRows.length > 0 ? Number(rawRows[0].total_groups ?? rawRows.length) : 0;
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

    const rows = rawRows.map((r) => ({
      ...r,
      total_toko: r.total_toko !== undefined ? Number(r.total_toko) : undefined,
      total_shipment: Number(r.total_shipment ?? 0),
      pending_shipment: Number(r.pending_shipment ?? 0),
      selesai_shipment: Number(r.selesai_shipment ?? 0),
      ds_shipment: Number(r.ds_shipment ?? 0),
      reg_shipment: Number(r.reg_shipment ?? 0),
    }));

    return NextResponse.json({
      ok: true,
      mode,
      rows,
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
        error: translateErrorToFriendly(
          error,
          "memuat rekap monitoring per AC/Toko"
        ),
      },
      { status: 500 }
    );
  }
}
