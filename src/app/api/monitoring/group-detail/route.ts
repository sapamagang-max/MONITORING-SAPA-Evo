import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { enrichTicketsWithTimeline } from "@/lib/dashboard/shipment-timeline";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { getTodayDateWIB, normalizeJamSortKey } from "@/lib/utils";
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
  first_jam: string | null;
  last_jam: string | null;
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
    const hideSampaiTujuan = searchParams.get("hideSampaiTujuan") !== "0";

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

    // Jika Jam = ALL, ambil lebih banyak lalu deduplikasi per (tipe, shipment)
    // memakai jam terbaru agar jumlah shipment tidak membengkak antar jam
    const RAW_FETCH_LIMIT = 1500;
    const { data: ticketRows, error } = await query
      .order("id", { ascending: false })
      .limit(RAW_FETCH_LIMIT);

    if (error) throw new Error(error.message);

    const rawTickets = (ticketRows ?? []) as MonitoringTicket[];

    // Deduplikasi per (tipe, shipment) dengan prioritas jam terbaru lalu id terbaru
    const latestPerShipment = new Map<string, MonitoringTicket>();
    for (const row of rawTickets) {
      const key = `${row.tipe}::${row.shipment}`;
      const prev = latestPerShipment.get(key);
      if (!prev) {
        latestPerShipment.set(key, row);
        continue;
      }
      const cmp = normalizeJamSortKey(row.jam).localeCompare(
        normalizeJamSortKey(prev.jam)
      );
      if (cmp > 0 || (cmp === 0 && row.id > prev.id)) {
        latestPerShipment.set(key, row);
      }
    }

    // Terapkan filter sla / status / pic / Sampai Tujuan setelah mengambil snapshot jam terbaru
    const filteredDeduped = Array.from(latestPerShipment.values()).filter(
      (t) => {
        if (
          hideSampaiTujuan &&
          (t.status_order_pusat ?? "").trim().toLowerCase() === "sampai tujuan"
        ) {
          return false;
        }
        if (sla && sla !== "ALL" && t.sla !== sla) return false;
        if (status && status !== "ALL" && t.status !== status) return false;
        if (pic && pic !== "ALL") {
          if (pic === "Belum Dipetakan") {
            if (t.pic && t.pic.trim() !== "") return false;
          } else if (t.pic !== pic) {
            return false;
          }
        }
        return true;
      }
    );

    filteredDeduped.sort((a, b) => {
      const jamCmp = normalizeJamSortKey(b.jam).localeCompare(
        normalizeJamSortKey(a.jam)
      );
      if (jamCmp !== 0) return jamCmp;
      const slaCmp = (b.sla ?? "").localeCompare(a.sla ?? "");
      if (slaCmp !== 0) return slaCmp;
      return a.shipment.localeCompare(b.shipment);
    });

    const MAX_DETAIL_ROWS = 400;
    const truncated = filteredDeduped.length > MAX_DETAIL_ROWS;
    const selectedTickets = truncated
      ? filteredDeduped.slice(0, MAX_DETAIL_ROWS)
      : filteredDeduped;

    // Lengkapi riwayat jam kemunculan tiap shipment & ambil nomor telepon dari master_toko
    const storeCodes = Array.from(
      new Set(
        selectedTickets
          .map((t) => t.kode_toko?.trim().toUpperCase())
          .filter((v): v is string => Boolean(v))
      )
    );

    const [timelineResult, tokoResult] = await Promise.all([
      enrichTicketsWithTimeline(supabase, tanggal, selectedTickets),
      storeCodes.length > 0
        ? supabase
            .from("master_toko")
            .select("kode_toko, no_toko, nama_ac, no_ac, nama_am, no_am")
            .in("kode_toko", storeCodes)
        : Promise.resolve({ data: [], error: null }),
    ]);

    const tickets = timelineResult.tickets;
    const latestPullJam = timelineResult.latestPullJam;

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

    for (const td of tokoResult.data ?? []) {
      storeContactMap.set(td.kode_toko.trim().toUpperCase(), {
        no_toko: td.no_toko ?? null,
        nama_ac: td.nama_ac ?? null,
        no_ac: td.no_ac ?? null,
        nama_am: td.nama_am ?? null,
        no_am: td.no_am ?? null,
      });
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
          first_jam: null,
          last_jam: null,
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

      const fJam = t.first_jam ?? t.jam;
      const lJam = t.last_jam ?? t.jam;
      if (
        fJam &&
        (!group.first_jam ||
          normalizeJamSortKey(fJam) < normalizeJamSortKey(group.first_jam))
      ) {
        group.first_jam = fJam;
      }
      if (
        lJam &&
        (!group.last_jam ||
          normalizeJamSortKey(lJam) > normalizeJamSortKey(group.last_jam))
      ) {
        group.last_jam = lJam;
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
      latestPullJam,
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
