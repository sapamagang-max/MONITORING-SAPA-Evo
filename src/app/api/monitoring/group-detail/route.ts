import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getTodayDateWIB } from "@/lib/utils";
import type { MonitoringTicket } from "@/types/database";

export interface StoreGroupDetail {
  kode_toko: string;
  nama_toko: string;
  no_toko: string | null;
  nama_ac: string | null;
  no_ac: string | null;
  nama_am: string | null;
  no_am: string | null;
  total_shipment: number;
  pending_shipment: number;
  selesai_shipment: number;
  max_sla: string | null;
  tickets: MonitoringTicket[];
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

    const namaAc = searchParams.get("nama_ac")?.trim() || "";
    const cabang = searchParams.get("cabang")?.trim() || "";
    const kodeToko = searchParams.get("kode_toko")?.trim() || "";

    const supabase = getSupabaseAdmin();

    let query = supabase
      .from("monitoring_tickets")
      .select(
        "id, tanggal, jam, tipe, shipment, kode_toko, nama_toko, cabang, region, nama_konsumen, payment, status_order_pusat, order_type, ship_date, ship_hour, sla, nama_ac, no_ac, nama_am, no_am, pod_ac, apv_am, pic, status, kondisi_motor, jumlah_personil, nama_pejabat, kendala, grouping, status_konfirmasi_toko, input_pusat_bantuan, kategori_pusat_bantuan, input_admin_tools, gli, updated_by, updated_at"
      )
      .eq("tanggal", tanggal);

    if (tipe === "DS" || tipe === "REG") query = query.eq("tipe", tipe);
    if (jam && jam !== "ALL") query = query.eq("jam", jam);
    if (sla && sla !== "ALL") query = query.eq("sla", sla);
    if (status && status !== "ALL") query = query.eq("status", status);
    if (pic && pic !== "ALL") {
      if (pic === "Belum Dipetakan") query = query.or("pic.is.null,pic.eq.");
      else query = query.eq("pic", pic);
    }

    if (cabang && cabang !== "-") {
      query = query.eq("cabang", cabang);
    } else if (cabang === "-") {
      query = query.or("cabang.is.null,cabang.eq.");
    }

    if (mode === "ac") {
      if (namaAc && namaAc !== "Tanpa Nama AC") {
        query = query.eq("nama_ac", namaAc);
      } else {
        query = query.or("nama_ac.is.null,nama_ac.eq.");
      }
    } else {
      if (kodeToko && kodeToko !== "-") {
        query = query.eq("kode_toko", kodeToko);
      } else {
        query = query.or("kode_toko.is.null,kode_toko.eq.");
      }
    }

    const MAX_DETAIL_ROWS = 400;
    const { data: ticketRows, error } = await query
      .order("sla", { ascending: false })
      .order("id", { ascending: true })
      .limit(MAX_DETAIL_ROWS + 1);

    if (error) throw new Error(error.message);

    const rawTickets = (ticketRows ?? []) as MonitoringTicket[];
    const truncated = rawTickets.length > MAX_DETAIL_ROWS;
    const tickets = truncated
      ? rawTickets.slice(0, MAX_DETAIL_ROWS)
      : rawTickets;

    // Enrich nomor telepon dari master_toko
    const storeCodes = Array.from(
      new Set(
        tickets
          .map((t) => t.kode_toko?.trim().toUpperCase())
          .filter((v): v is string => Boolean(v))
      )
    );

    const storeContactMap = new Map<
      string,
      {
        no_toko: string | null;
        nama_ac: string | null;
        no_ac: string | null;
        nama_am: string | null;
        no_am: string | null;
      }
    >();

    if (storeCodes.length > 0) {
      const { data: tokoData } = await supabase
        .from("master_toko")
        .select("kode_toko, no_toko, nama_ac, no_ac, nama_am, no_am")
        .in("kode_toko", storeCodes);

      for (const td of tokoData ?? []) {
        storeContactMap.set(td.kode_toko.trim().toUpperCase(), {
          no_toko: td.no_toko ?? null,
          nama_ac: td.nama_ac ?? null,
          no_ac: td.no_ac ?? null,
          nama_am: td.nama_am ?? null,
          no_am: td.no_am ?? null,
        });
      }
    }

    const groupedStores = new Map<string, StoreGroupDetail>();

    for (const t of tickets) {
      const code = t.kode_toko?.trim().toUpperCase() || "-";
      const live = storeContactMap.get(code);
      const isDone = ["selesai", "done", "closed"].includes(
        (t.status || "belum").toLowerCase()
      );

      let group = groupedStores.get(code);
      if (!group) {
        group = {
          kode_toko: code,
          nama_toko: t.nama_toko?.trim() || "-",
          no_toko: live?.no_toko ?? null,
          nama_ac: live?.nama_ac || t.nama_ac || null,
          no_ac: t.no_ac || live?.no_ac || null,
          nama_am: live?.nama_am || t.nama_am || null,
          no_am: t.no_am || live?.no_am || null,
          total_shipment: 0,
          pending_shipment: 0,
          selesai_shipment: 0,
          max_sla: null,
          tickets: [],
        };
        groupedStores.set(code, group);
      }

      group.total_shipment += 1;
      if (isDone) group.selesai_shipment += 1;
      else group.pending_shipment += 1;

      if (t.sla && (!group.max_sla || t.sla > group.max_sla)) {
        group.max_sla = t.sla;
      }
      group.tickets.push(t);
    }

    const stores = Array.from(groupedStores.values()).sort(
      (a, b) =>
        b.pending_shipment - a.pending_shipment ||
        b.total_shipment - a.total_shipment ||
        a.kode_toko.localeCompare(b.kode_toko)
    );

    return NextResponse.json({
      ok: true,
      stores,
      totalTickets: tickets.length,
      truncated,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "memuat detail toko dan shipment"),
      },
      { status: 500 }
    );
  }
}
