import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSession } from "@/lib/auth/session";
import { enrichTicketsWithTimeline } from "@/lib/dashboard/shipment-timeline";
import { translateErrorToFriendly } from "@/lib/error-messages";
import { getSupabaseAdmin } from "@/lib/supabase/server";
import type { MonitoringTicket } from "@/types/database";

const updateTicketSchema = z.object({
  status: z.string().trim().min(1, "Status wajib dipilih."),
  kondisi_motor: z.string().nullable().optional(),
  jumlah_personil: z
    .number()
    .int("Jumlah personil harus angka bulat.")
    .min(0, "Jumlah personil tidak boleh negatif.")
    .max(999, "Jumlah personil terlalu besar.")
    .nullable()
    .optional(),
  nama_pejabat: z.string().max(120).nullable().optional(),
  kendala: z.string().max(2000).nullable().optional(),
  grouping: z.string().nullable().optional(),
  status_konfirmasi_toko: z.string().nullable().optional(),
  input_pusat_bantuan: z.string().nullable().optional(),
  kategori_pusat_bantuan: z.string().nullable().optional(),
  input_admin_tools: z.string().nullable().optional(),
  gli: z.boolean(),
});

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireSession();
    const { id } = await context.params;
    const numericId = Number(id);

    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "ID Tiket Tidak Valid",
            reason: "Nomor ID tiket tidak dikenali.",
            action: "Tutup panel dan klik ulang baris pesanan pada tabel.",
          },
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: ticket, error } = await supabase
      .from("monitoring_tickets")
      .select("*")
      .eq("id", numericId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!ticket) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Pesanan Tidak Ditemukan",
            reason: "Data pesanan ini mungkin sudah dihapus atau diarsipkan.",
            action: "Muat ulang tabel untuk melihat daftar terbaru.",
          },
        },
        { status: 404 }
      );
    }

    const [timelineResult, tokoRes] = await Promise.all([
      enrichTicketsWithTimeline(
        supabase,
        ticket.tanggal,
        [ticket as MonitoringTicket]
      ),
      ticket.kode_toko
        ? supabase
            .from("master_toko")
            .select("no_toko, nama_ac, no_ac, nama_am, no_am")
            .eq("kode_toko", ticket.kode_toko.trim().toUpperCase())
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const enrichedTicket = timelineResult.tickets[0] ?? ticket;
    const tokoData = tokoRes.data;
    const storePhone = tokoData?.no_toko ?? null;
    const liveContact = tokoData
      ? {
          no_toko: tokoData.no_toko ?? null,
          nama_ac: tokoData.nama_ac ?? null,
          no_ac: tokoData.no_ac ?? null,
          nama_am: tokoData.nama_am ?? null,
          no_am: tokoData.no_am ?? null,
        }
      : null;

    return NextResponse.json({
      ok: true,
      ticket: {
        ...enrichedTicket,
        nama_ac: liveContact?.nama_ac || enrichedTicket.nama_ac,
        no_ac: enrichedTicket.no_ac || liveContact?.no_ac || null,
        nama_am: liveContact?.nama_am || enrichedTicket.nama_am,
        no_am: enrichedTicket.no_am || liveContact?.no_am || null,
        no_toko: storePhone,
      },
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "mengambil detail pesanan"),
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    const session = await requireSession();
    const { id } = await context.params;
    const numericId = Number(id);

    if (!Number.isInteger(numericId) || numericId <= 0) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "ID Tiket Tidak Valid",
            reason: "Nomor ID tiket tidak valid untuk disimpan.",
            action: "Muat ulang halaman lalu buka kembali tiket tersebut.",
          },
        },
        { status: 400 }
      );
    }

    const body = await request.json();
    const parsed = updateTicketSchema.safeParse(body);

    if (!parsed.success) {
      const msg = parsed.error.issues[0]?.message ?? "Isian form belum valid.";
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Periksa Kembali Isian Form",
            reason: msg,
            action: "Pastikan Status sudah dipilih dan kolom angka diisi dengan benar.",
          },
        },
        { status: 400 }
      );
    }

    const v = parsed.data;
    const supabase = getSupabaseAdmin();

    const cleanOrNull = (val: string | null | undefined) => {
      const t = val?.trim();
      return t ? t : null;
    };

    const { data: targetTicket, error: targetErr } = await supabase
      .from("monitoring_tickets")
      .select("id, tanggal, tipe, shipment")
      .eq("id", numericId)
      .maybeSingle();

    if (targetErr) {
      throw new Error(targetErr.message);
    }

    if (!targetTicket) {
      return NextResponse.json(
        {
          ok: false,
          error: {
            title: "Tiket Tidak Ditemukan",
            reason: "Data tiket ini sudah tidak ada di database.",
            action: "Muat ulang halaman monitoring untuk melihat daftar terbaru.",
          },
        },
        { status: 404 }
      );
    }

    // Sinkronkan seluruh tarikan jam pada (tanggal, tipe, shipment) yang sama
    // agar selaras 100% dengan TemPad-SAPA di tab Per Jam maupun Per Shipment.
    const { data: syncedRows, error } = await supabase
      .from("monitoring_tickets")
      .update({
        status: v.status,
        kondisi_motor: cleanOrNull(v.kondisi_motor),
        jumlah_personil: v.jumlah_personil ?? null,
        nama_pejabat: cleanOrNull(v.nama_pejabat),
        kendala: cleanOrNull(v.kendala),
        grouping: cleanOrNull(v.grouping),
        status_konfirmasi_toko: cleanOrNull(v.status_konfirmasi_toko),
        input_pusat_bantuan: cleanOrNull(v.input_pusat_bantuan),
        kategori_pusat_bantuan: cleanOrNull(v.kategori_pusat_bantuan),
        input_admin_tools: cleanOrNull(v.input_admin_tools),
        gli: v.gli,
        updated_by: session.nama,
        updated_at: new Date().toISOString(),
      })
      .eq("tanggal", targetTicket.tanggal)
      .eq("tipe", targetTicket.tipe)
      .eq("shipment", targetTicket.shipment)
      .select("*");

    if (error) {
      throw new Error(error.message);
    }

    const updated =
      (syncedRows ?? []).find((r) => r.id === numericId) ??
      (syncedRows ?? [])[0];

    revalidatePath("/");
    revalidatePath("/monitoring");

    return NextResponse.json({
      ok: true,
      ticket: updated,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error: translateErrorToFriendly(error, "menyimpan perubahan tiket"),
      },
      { status: 500 }
    );
  }
}
