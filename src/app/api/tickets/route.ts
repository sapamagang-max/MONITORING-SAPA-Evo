import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getTodayDateWIB } from "@/lib/utils";
import type { MonitoringTicket, PicRecapItem } from "@/types/database";

const ALLOWED_PAGE_SIZES = new Set([25, 50]);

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

    const rawPage = Number(searchParams.get("page") ?? "1");
    const page = Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

    const rawPageSize = Number(searchParams.get("pageSize") ?? "25");
    const pageSize = ALLOWED_PAGE_SIZES.has(rawPageSize) ? rawPageSize : 25;

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("monitoring_tickets")
      .select(
        "id, tanggal, jam, tipe, shipment, kode_toko, nama_toko, cabang, region, nama_konsumen, payment, status_order_pusat, order_type, ship_date, ship_hour, sla, nama_ac, no_ac, nama_am, no_am, pod_ac, apv_am, pic, status, kondisi_motor, jumlah_personil, nama_pejabat, kendala, grouping, status_konfirmasi_toko, input_pusat_bantuan, kategori_pusat_bantuan, input_admin_tools, gli, updated_by, updated_at",
        { count: "exact" }
      )
      .eq("tanggal", tanggal);

    if (tipe === "DS" || tipe === "REG") {
      query = query.eq("tipe", tipe);
    }

    if (jam && jam !== "ALL") {
      query = query.eq("jam", jam);
    }

    if (sla && sla !== "ALL") {
      query = query.eq("sla", sla);
    }

    if (status && status !== "ALL") {
      query = query.eq("status", status);
    }

    if (pic && pic !== "ALL") {
      if (pic === "Belum Dipetakan") {
        query = query.or("pic.is.null,pic.eq.");
      } else {
        query = query.eq("pic", pic);
      }
    }

    if (q) {
      const sanitized = q.replace(/[,%()]/g, " ").trim();
      if (sanitized) {
        query = query.or(
          `shipment.ilike.%${sanitized}%,kode_toko.ilike.%${sanitized}%,nama_toko.ilike.%${sanitized}%`
        );
      }
    }

    query = query
      .order("id", { ascending: true })
      .range(from, to);

    const [ticketsRes, recapRes] = await Promise.all([
      query,
      supabase.rpc("get_pic_recap", {
        p_tanggal: tanggal,
        p_tipe: tipe === "ALL" ? null : tipe,
        p_jam: jam === "ALL" ? null : jam,
      }),
    ]);

    if (ticketsRes.error) {
      throw new Error(ticketsRes.error.message);
    }
    if (recapRes.error) {
      throw new Error(recapRes.error.message);
    }

    const totalCount = ticketsRes.count ?? 0;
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

    return NextResponse.json({
      ok: true,
      tickets: (ticketsRes.data ?? []) as MonitoringTicket[],
      totalCount,
      page,
      pageSize,
      totalPages,
      recap,
      latestAvailableDate,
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
