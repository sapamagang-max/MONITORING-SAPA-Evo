import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import { detectTipeFromStoreName } from "@/lib/upload/csv-excel-parser";
import { getCurrentHourWIB, getTodayDateWIB } from "@/lib/utils";

const ticketRowSchema = z.object({
  shipment: z.string().trim().min(1),
  tipe: z.enum(["DS", "REG"]).optional(),
  kode_toko: z.string().nullable().optional(),
  nama_toko: z.string().nullable().optional(),
  cabang: z.string().nullable().optional(),
  region: z.string().nullable().optional(),
  nama_konsumen: z.string().nullable().optional(),
  payment: z.string().nullable().optional(),
  status_order_pusat: z.string().nullable().optional(),
  order_type: z.string().nullable().optional(),
  ship_date: z.string().nullable().optional(),
  ship_hour: z.string().nullable().optional(),
  sla: z.string().nullable().optional(),
  nama_ac: z.string().nullable().optional(),
  no_ac: z.string().nullable().optional(),
  nama_am: z.string().nullable().optional(),
  no_am: z.string().nullable().optional(),
  pod_ac: z.string().nullable().optional(),
  apv_am: z.string().nullable().optional(),
});

const uploadTicketsPayloadSchema = z.object({
  jam: z.string().trim().optional(),
  isLastBatch: z.boolean().optional(),
  rows: z.array(ticketRowSchema).min(1).max(1500),
});

interface ExistingTicketCompare {
  tipe: string;
  shipment: string;
  kode_toko: string | null;
  nama_toko: string | null;
  cabang: string | null;
  region: string | null;
  nama_konsumen: string | null;
  payment: string | null;
  status_order_pusat: string | null;
  order_type: string | null;
  ship_date: string | null;
  ship_hour: string | null;
  sla: string | null;
  nama_ac: string | null;
  no_ac: string | null;
  nama_am: string | null;
  no_am: string | null;
  pod_ac: string | null;
  apv_am: string | null;
  pic: string | null;
}

function normStr(val: string | null | undefined): string {
  return val?.trim() ?? "";
}

function hasTicketChanges(
  existing: ExistingTicketCompare,
  incoming: {
    kode_toko: string | null;
    nama_toko: string | null;
    cabang: string | null;
    region: string | null;
    nama_konsumen: string | null;
    payment: string | null;
    status_order_pusat: string | null;
    order_type: string | null;
    ship_date: string | null;
    ship_hour: string | null;
    sla: string | null;
    nama_ac: string | null;
    no_ac: string | null;
    nama_am: string | null;
    no_am: string | null;
    pod_ac: string | null;
    apv_am: string | null;
    pic: string | null;
  }
): boolean {
  // Kolom pusat yang menimpa jika file baru punya nilai
  const alwaysUpdatePairs: Array<[string | null, string | null]> = [
    [existing.sla, incoming.sla],
    [existing.status_order_pusat, incoming.status_order_pusat],
    [existing.pod_ac, incoming.pod_ac],
    [existing.apv_am, incoming.apv_am],
  ];
  for (const [oldVal, newVal] of alwaysUpdatePairs) {
    const n = normStr(newVal);
    if (n && n !== normStr(oldVal)) {
      return true;
    }
  }

  // Kolom pelengkap yang hanya diisi jika sebelumnya kosong
  const fillIfEmptyPairs: Array<[string | null, string | null]> = [
    [existing.kode_toko, incoming.kode_toko],
    [existing.nama_toko, incoming.nama_toko],
    [existing.cabang, incoming.cabang],
    [existing.region, incoming.region],
    [existing.nama_konsumen, incoming.nama_konsumen],
    [existing.payment, incoming.payment],
    [existing.order_type, incoming.order_type],
    [existing.ship_date, incoming.ship_date],
    [existing.ship_hour, incoming.ship_hour],
    [existing.nama_ac, incoming.nama_ac],
    [existing.no_ac, incoming.no_ac],
    [existing.nama_am, incoming.nama_am],
    [existing.no_am, incoming.no_am],
    [existing.pic, incoming.pic],
  ];
  for (const [oldVal, newVal] of fillIfEmptyPairs) {
    if (!normStr(oldVal) && normStr(newVal)) {
      return true;
    }
  }

  return false;
}

export async function POST(request: Request) {
  try {
    await requireSession();
    const body = await request.json();
    const parsed = uploadTicketsPayloadSchema.safeParse(body);

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Format data upload tidak valid.";
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Data Batch Upload Tidak Valid",
            reason: msg,
            action: "Pastikan file pesanan tidak kosong dan format kolomnya sesuai.",
          },
        },
        { status: 400 }
      );
    }

    // Tanggal selalu otomatis hari ini (WIB) saat upload
    const tanggal = getTodayDateWIB();
    const jam = parsed.data.jam?.trim() || getCurrentHourWIB();
    const { isLastBatch, rows } = parsed.data;
    const supabase = getSupabaseAdmin();

    // 1. Ambil pemetaan Cabang -> PIC Default
    const { data: cabangRows, error: cabangError } = await supabase
      .from("master_cabang_pic")
      .select("cabang, pic_default");

    if (cabangError) {
      throw new Error(cabangError.message);
    }

    const cabangPicMap = new Map<string, string>();
    for (const c of cabangRows ?? []) {
      if (c.cabang && c.pic_default) {
        cabangPicMap.set(c.cabang.trim().toUpperCase(), c.pic_default.trim());
      }
    }

    // 2. Deteksi tipe DS vs REG per baris berdasarkan store_name lalu deduplikasi per (tipe, shipment)
    const dedupBatchMap = new Map<
      string,
      z.infer<typeof ticketRowSchema> & { resolvedTipe: "DS" | "REG" }
    >();

    for (const row of rows) {
      const resolvedTipe =
        row.tipe ?? detectTipeFromStoreName(row.nama_toko ?? null);
      const key = `${resolvedTipe}::${row.shipment.trim()}`;
      dedupBatchMap.set(key, { ...row, resolvedTipe });
    }
    const dedupedRows = Array.from(dedupBatchMap.values());
    const batchDuplicateCount = rows.length - dedupedRows.length;

    // 3. Lookup Kontak AC & AM dari master_toko hanya untuk kode_toko di batch ini
    const uniqueStoreCodes = Array.from(
      new Set(
        dedupedRows
          .map((r) => r.kode_toko?.trim().toUpperCase())
          .filter((v): v is string => Boolean(v))
      )
    );

    const tokoContactMap = new Map<
      string,
      {
        nama_ac: string | null;
        no_ac: string | null;
        nama_am: string | null;
        no_am: string | null;
      }
    >();

    if (uniqueStoreCodes.length > 0) {
      const STORE_CHUNK = 200;
      const storeQueries = await Promise.all(
        Array.from(
          { length: Math.ceil(uniqueStoreCodes.length / STORE_CHUNK) },
          (_, idx) =>
            supabase
              .from("master_toko")
              .select("kode_toko, nama_ac, no_ac, nama_am, no_am")
              .in(
                "kode_toko",
                uniqueStoreCodes.slice(idx * STORE_CHUNK, (idx + 1) * STORE_CHUNK)
              )
        )
      );

      for (const storeRes of storeQueries) {
        if (storeRes.error) {
          throw new Error(storeRes.error.message);
        }
        for (const t of storeRes.data ?? []) {
          tokoContactMap.set(t.kode_toko.trim().toUpperCase(), {
            nama_ac: t.nama_ac ?? null,
            no_ac: t.no_ac ?? null,
            nama_am: t.nama_am ?? null,
            no_am: t.no_am ?? null,
          });
        }
      }
    }

    let mappedPicCount = 0;
    let enrichedContactsCount = 0;
    let dsCount = 0;
    let regCount = 0;

    const payloadRows = dedupedRows.map((r) => {
      const cabangKey = r.cabang?.trim().toUpperCase() ?? "";
      const storeKey = r.kode_toko?.trim().toUpperCase() ?? "";
      const matchedPic = cabangKey ? cabangPicMap.get(cabangKey) ?? null : null;
      const matchedToko = storeKey ? tokoContactMap.get(storeKey) : undefined;

      if (r.resolvedTipe === "DS") dsCount += 1;
      else regCount += 1;

      if (matchedPic) mappedPicCount += 1;
      if (matchedToko && (matchedToko.no_ac || matchedToko.no_am)) {
        enrichedContactsCount += 1;
      }

      return {
        tanggal,
        jam,
        tipe: r.resolvedTipe,
        shipment: r.shipment.trim(),
        kode_toko: storeKey || null,
        nama_toko: r.nama_toko?.trim() || null,
        cabang: cabangKey || null,
        region: r.region?.trim() || null,
        nama_konsumen: r.nama_konsumen?.trim() || null,
        payment: r.payment?.trim() || null,
        status_order_pusat: r.status_order_pusat?.trim() || null,
        order_type: r.order_type?.trim() || null,
        ship_date: r.ship_date?.trim() || null,
        ship_hour: r.ship_hour?.trim() || null,
        sla: r.sla?.trim() || null,
        nama_ac: matchedToko?.nama_ac || r.nama_ac?.trim() || null,
        no_ac: r.no_ac?.trim() || matchedToko?.no_ac || null,
        nama_am: matchedToko?.nama_am || r.nama_am?.trim() || null,
        no_am: r.no_am?.trim() || matchedToko?.no_am || null,
        pod_ac: r.pod_ac?.trim() || null,
        apv_am: r.apv_am?.trim() || null,
        pic: matchedPic,
      };
    });

    // 4. Bandingkan dengan data yang sudah ada di tanggal & jam ini agar
    //    data identik tidak dihitung sebagai "Update" palsu dan tidak menulis ulang ke DB
    const uniqueShipments = Array.from(new Set(payloadRows.map((r) => r.shipment)));
    const SHIPMENT_CHUNK = 120;
    const existingQueries = await Promise.all(
      Array.from(
        { length: Math.ceil(uniqueShipments.length / SHIPMENT_CHUNK) },
        (_, idx) =>
          supabase
            .from("monitoring_tickets")
            .select(
              "tipe, shipment, kode_toko, nama_toko, cabang, region, nama_konsumen, payment, status_order_pusat, order_type, ship_date, ship_hour, sla, nama_ac, no_ac, nama_am, no_am, pod_ac, apv_am, pic"
            )
            .eq("tanggal", tanggal)
            .eq("jam", jam)
            .in(
              "shipment",
              uniqueShipments.slice(
                idx * SHIPMENT_CHUNK,
                (idx + 1) * SHIPMENT_CHUNK
              )
            )
      )
    );

    const existingMap = new Map<string, ExistingTicketCompare>();
    for (const eqRes of existingQueries) {
      if (eqRes.error) {
        throw new Error(eqRes.error.message);
      }
      for (const row of (eqRes.data ?? []) as ExistingTicketCompare[]) {
        existingMap.set(`${row.tipe}::${row.shipment}`, row);
      }
    }

    const toUpsert: typeof payloadRows = [];
    let unchangedCount = 0;

    for (const row of payloadRows) {
      const existing = existingMap.get(`${row.tipe}::${row.shipment}`);
      if (!existing || hasTicketChanges(existing, row)) {
        toUpsert.push(row);
      } else {
        unchangedCount += 1;
      }
    }

    let insertedCount = 0;
    let updatedCount = 0;

    if (toUpsert.length > 0) {
      const { data: rpcData, error: rpcError } = await supabase.rpc(
        "bulk_smart_upsert_tickets",
        { p_rows: toUpsert }
      );

      if (rpcError) {
        throw new Error(rpcError.message);
      }

      const stats = Array.isArray(rpcData) ? rpcData[0] : rpcData;
      insertedCount = Number(stats?.inserted_count ?? 0);
      updatedCount = Number(stats?.updated_count ?? 0);
    }

    if (isLastBatch && (insertedCount > 0 || updatedCount > 0)) {
      revalidatePath("/");
      revalidatePath("/monitoring");
    }

    return NextResponse.json({
      ok: true,
      insertedCount,
      updatedCount,
      unchangedCount,
      batchDuplicateCount,
      mappedPicCount,
      enrichedContactsCount,
      dsCount,
      regCount,
      tanggal,
      jam,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "menyimpan data pesanan"),
      },
      { status: 500 }
    );
  }
}
