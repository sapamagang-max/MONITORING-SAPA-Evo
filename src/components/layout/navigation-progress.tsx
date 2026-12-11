"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

const ROUTE_LABELS: Record<string, string> = {
  "/": "Membuka Menu Utama...",
  "/monitoring": "Membuka Monitoring SAPA...",
  "/upload": "Membuka Halaman Upload...",
  "/profil": "Membuka Profil & Direktori PIC...",
  "/admin": "Membuka Panel Super Admin...",
  "/login": "Membuka Halaman Login...",
};

function normalizePathname(raw: string): string {
  const trimmed = raw.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

export function NavigationProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [navigatingLabel, setNavigatingLabel] = useState<string | null>(null);
  const timeoutRef = useRef<number | null>(null);

  const currentKey = `${normalizePathname(pathname)}?${searchParams.toString()}`;
  const prevKeyRef = useRef(currentKey);

  // Matikan indikator begitu route/searchParams selesai berubah
  useEffect(() => {
    if (prevKeyRef.current !== currentKey) {
      prevKeyRef.current = currentKey;
      const timer = window.setTimeout(() => {
        setNavigatingLabel(null);
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [currentKey]);

  useEffect(() => {
    function handleDocumentClick(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest("a");
      if (!anchor) return;

      const hrefAttr = anchor.getAttribute("href");
      if (!hrefAttr || hrefAttr.startsWith("#")) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      try {
        const destUrl = new URL(anchor.href, window.location.href);
        if (destUrl.origin !== window.location.origin) return;

        const destPath = normalizePathname(destUrl.pathname);
        const curPath = normalizePathname(window.location.pathname);
        const destKey = `${destPath}?${destUrl.searchParams.toString()}`;
        const curKey = `${curPath}?${window.location.search.replace(/^\?/, "")}`;
        if (destKey === curKey) {
          return;
        }

        const label = ROUTE_LABELS[destPath] || "Memuat halaman...";
        setNavigatingLabel(label);

        if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
        timeoutRef.current = window.setTimeout(() => {
          setNavigatingLabel(null);
        }, 9000);
      } catch {
        // Abaikan URL tidak valid
      }
    }

    document.addEventListener("click", handleDocumentClick, true);
    return () => {
      document.removeEventListener("click", handleDocumentClick, true);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  if (!navigatingLabel) return null;

  return (
    <>
      {/* Bar Progress Tri-Warna di Paling Atas Layar */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-0 right-0 left-0 z-[100] h-1.5 overflow-hidden bg-zinc-900/15"
      >
        <div className="animate-sapa-sweep flex h-full w-2/5 overflow-hidden">
          <div className="h-full w-1/2 bg-[#00529B]" />
          <div className="h-full w-1/4 bg-[#E31E24]" />
          <div className="h-full w-1/4 bg-[#FFD100]" />
        </div>
      </div>

      {/* Pill Feedback Ringan Neo-Brutalism */}
      <div className="pointer-events-none fixed right-4 bottom-4 z-[100] flex items-center gap-2.5 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-3.5 py-2 text-xs font-black text-zinc-950 shadow-[3px_3px_0px_#18181B]">
        <Loader2 className="h-4 w-4 animate-spin text-[#00529B]" />
        <span>{navigatingLabel}</span>
      </div>
    </>
  );
}
