"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BellRing, Briefcase, Store, X } from "lucide-react";
import type { TempadActivityEvent } from "@/types/database";

interface NotifEntry {
  event: TempadActivityEvent;
  receivedAt: number;
}

export function buildFocusUrl(ev: TempadActivityEvent): string {
  const isAc = ev.actorRole === "AC" || ev.actorRole === "AM";
  const params = new URLSearchParams();
  params.set("mode", isAc && ev.namaAc ? "AC" : "TOKO");
  if (ev.kodeToko) params.set("kodeToko", ev.kodeToko);
  if (ev.namaAc || (isAc && ev.actorName)) {
    params.set("namaAc", ev.namaAc || ev.actorName);
  }
  if (ev.cabang) params.set("cabang", ev.cabang);
  if (ev.tanggal) params.set("tanggal", ev.tanggal);
  return `/fokus/?${params.toString()}`;
}

export function TempadLiveNotifier() {
  const router = useRouter();
  const [items, setItems] = useState<NotifEntry[]>([]);
  const timersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    const timers = timersRef.current;

    function handleSse(e: Event) {
      const custom = e as CustomEvent<Record<string, unknown> | undefined>;
      const data = custom.detail;
      if (!data || data.type !== "tempad_activity") return;
      const ev = data as unknown as TempadActivityEvent;

      setItems((prev) => {
        if (prev.some((p) => p.event.id === ev.id)) return prev;
        return [{ event: ev, receivedAt: Date.now() }, ...prev].slice(0, 3);
      });

      if (timers[ev.id]) {
        window.clearTimeout(timers[ev.id]);
      }
      timers[ev.id] = window.setTimeout(() => {
        setItems((prev) => prev.filter((p) => p.event.id !== ev.id));
        delete timers[ev.id];
      }, 18_000);
    }

    window.addEventListener("sapa:sse-update", handleSse);
    return () => {
      window.removeEventListener("sapa:sse-update", handleSse);
      Object.values(timers).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  if (items.length === 0) return null;

  function dismiss(id: string) {
    if (timersRef.current[id]) {
      window.clearTimeout(timersRef.current[id]);
      delete timersRef.current[id];
    }
    setItems((prev) => prev.filter((p) => p.event.id !== id));
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed bottom-4 right-4 z-[85] flex w-[340px] max-w-[calc(100vw-24px)] flex-col gap-2"
    >
      {items.map(({ event: ev }) => {
        const isToko = ev.actorRole === "TOKO";
        const isReqBatal = ev.requestKind === "REQ_BATAL";
        const isPod = ev.requestKind === "TIDAK_BISA_POD";

        const badgeLabel = isToko
          ? `TOKO ${ev.kodeToko || ""}`.trim()
          : `${ev.actorRole} ${ev.namaAc || ev.actorName}`.trim();

        const titleText = isToko
          ? `Toko ${ev.kodeToko || "-"} melakukan pembaruan data`
          : `${ev.actorRole} ${ev.namaAc || ev.actorName} memperbarui data`;

        const subtitleParts: string[] = [];
        if (ev.namaToko) subtitleParts.push(ev.namaToko);
        if (ev.updatedCount > 0) subtitleParts.push(`${ev.updatedCount} shipment`);
        if (isReqBatal) subtitleParts.push("REQ BATAL");
        else if (isPod) subtitleParts.push("TIDAK BISA POD");
        else if (ev.grouping) subtitleParts.push(ev.grouping);

        const targetUrl = buildFocusUrl(ev);

        return (
          <div
            key={ev.id}
            role="button"
            tabIndex={0}
            onClick={() => {
              dismiss(ev.id);
              router.push(targetUrl);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                dismiss(ev.id);
                router.push(targetUrl);
              }
            }}
            className={`pointer-events-auto group cursor-pointer rounded-2xl border-2 border-zinc-900 p-3 text-left shadow-[4px_4px_0px_#18181B] transition hover:-translate-y-0.5 ${
              isReqBatal
                ? "bg-[#FFF5F5]"
                : isPod
                  ? "bg-amber-50"
                  : isToko
                    ? "bg-emerald-50"
                    : "bg-blue-50"
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded-md border border-zinc-900 px-1.5 py-0.5 text-[10px] font-black text-white ${
                    isReqBatal
                      ? "bg-[#E31E24]"
                      : isPod
                        ? "bg-amber-600"
                        : isToko
                          ? "bg-[#107C41]"
                          : "bg-[#00529B]"
                  }`}
                >
                  {isToko ? (
                    <Store className="h-3 w-3" />
                  ) : (
                    <Briefcase className="h-3 w-3" />
                  )}
                  <span>{badgeLabel}</span>
                </span>

                <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-800">
                  <BellRing className="h-3 w-3 animate-bounce" />
                  BARU
                </span>
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  dismiss(ev.id);
                }}
                aria-label="Tutup notifikasi"
                className="rounded-md p-0.5 text-zinc-500 hover:bg-black/10 hover:text-zinc-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-1.5 text-xs font-black text-zinc-900">
              {titleText}
            </p>
            <p className="mt-0.5 truncate text-[11px] font-semibold text-zinc-700">
              {subtitleParts.join(" • ") || ev.shipments.join(", ")}
            </p>

            <div className="mt-2 flex items-center justify-between text-[11px] font-black text-[#00529B]">
              <span>Klik untuk buka menu data {isToko ? "Toko" : "AC/AM"} ini</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
