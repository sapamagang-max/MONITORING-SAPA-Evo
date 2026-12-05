import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeJamSortKey } from "@/lib/utils";
import type { MonitoringTicket } from "@/types/database";

/**
 * Mengambil jam pembaruan/upload paling akhir pada tanggal tertentu.
 */
export async function getLatestPullJamOnDate(
  supabase: SupabaseClient,
  tanggal: string
): Promise<string | null> {
  const { data } = await supabase
    .from("monitoring_tickets")
    .select("jam")
    .eq("tanggal", tanggal)
    .order("jam", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data?.jam ?? null;
}

/**
 * Melengkapi setiap tiket dengan informasi rentang jam kemunculan pada tanggal yang sama:
 * first_jam (awal muncul), last_jam (terakhir muncul), jam_history (daftar jam),
 * latest_pull_jam (tarikan terbaru hari itu), dan is_in_latest_pull.
 */
export async function enrichTicketsWithTimeline(
  supabase: SupabaseClient,
  tanggal: string,
  tickets: MonitoringTicket[],
  preloadedLatestPullJam?: string | null
): Promise<{ tickets: MonitoringTicket[]; latestPullJam: string | null }> {
  if (tickets.length === 0) {
    const latestPullJam =
      preloadedLatestPullJam !== undefined
        ? preloadedLatestPullJam
        : await getLatestPullJamOnDate(supabase, tanggal);
    return { tickets, latestPullJam };
  }

  const uniqueShipments = Array.from(
    new Set(tickets.map((t) => t.shipment).filter(Boolean))
  );

  const CHUNK = 120;
  const [latestPullJam, ...historyResults] = await Promise.all([
    preloadedLatestPullJam !== undefined
      ? Promise.resolve(preloadedLatestPullJam)
      : getLatestPullJamOnDate(supabase, tanggal),
    ...Array.from(
      { length: Math.ceil(uniqueShipments.length / CHUNK) },
      (_, idx) =>
        supabase
          .from("monitoring_tickets")
          .select("tipe, shipment, jam")
          .eq("tanggal", tanggal)
          .in(
            "shipment",
            uniqueShipments.slice(idx * CHUNK, (idx + 1) * CHUNK)
          )
    ),
  ]);

  const jamMap = new Map<string, Set<string>>();
  for (const res of historyResults) {
    if (res.error) {
      throw new Error(res.error.message);
    }
    for (const row of (res.data ?? []) as Array<{
      tipe: string;
      shipment: string;
      jam: string;
    }>) {
      const key = `${row.tipe}::${row.shipment}`;
      let set = jamMap.get(key);
      if (!set) {
        set = new Set<string>();
        jamMap.set(key, set);
      }
      if (row.jam) set.add(row.jam);
    }
  }

  const latestSortKey = latestPullJam
    ? normalizeJamSortKey(latestPullJam)
    : null;

  const enriched = tickets.map((ticket) => {
    const key = `${ticket.tipe}::${ticket.shipment}`;
    const jamSet = jamMap.get(key);
    const history = jamSet
      ? Array.from(jamSet).sort((a, b) =>
          normalizeJamSortKey(a).localeCompare(normalizeJamSortKey(b))
        )
      : [ticket.jam];

    const firstJam = history[0] ?? ticket.jam;
    const lastJam = history[history.length - 1] ?? ticket.jam;
    const isInLatestPull = latestSortKey
      ? normalizeJamSortKey(lastJam) === latestSortKey
      : true;

    return {
      ...ticket,
      first_jam: firstJam,
      last_jam: lastJam,
      jam_count: history.length,
      jam_history: history,
      latest_pull_jam: latestPullJam,
      is_in_latest_pull: isInLatestPull,
    };
  });

  return { tickets: enriched, latestPullJam };
}
