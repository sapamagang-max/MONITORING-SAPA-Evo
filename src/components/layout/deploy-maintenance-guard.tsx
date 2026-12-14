"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  Loader2,
  MessageCircle,
  RefreshCw,
  Wrench,
  X,
} from "lucide-react";

const HO_WHATSAPP_DISPLAY = "+62 821-3021-9577";
const HO_WHATSAPP_WA_ME =
  "https://wa.me/6282130219577?text=Halo%20Tim%20HO%20SAPA%2C%20saya%20ingin%20memberikan%20saran%20perbaikan%20website%20HO%20SAPA%3A%20";

function extractUrlString(input: RequestInfo | URL): string {
  if (typeof input === "string") return input;
  if (input instanceof URL) return input.href;
  return input.url;
}

function isSameOriginApiRequest(urlText: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const parsed = new URL(urlText, window.location.origin);
    return (
      parsed.origin === window.location.origin &&
      parsed.pathname.startsWith("/api/") &&
      parsed.pathname !== "/api/health"
    );
  } catch {
    return urlText.startsWith("/api/") && !urlText.startsWith("/api/health");
  }
}

export function DeployMaintenanceGuard() {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const rawFetchRef = useRef<typeof window.fetch | null>(null);
  const probingRef = useRef(false);
  const dismissedUntilRef = useRef(0);
  const wasUpdatingRef = useRef(false);

  const [isUpdating, setIsUpdating] = useState(false);
  const [recoveredBanner, setRecoveredBanner] = useState(false);
  const [attemptCount, setAttemptCount] = useState(0);
  const [countdownSecs, setCountdownSecs] = useState(60);
  const [checkingManual, setCheckingManual] = useState(false);

  const probeHealthOnce = useCallback(async (forceManual = false) => {
    const fetcher = rawFetchRef.current ?? window.fetch.bind(window);
    if (probingRef.current && !forceManual) return;
    if (forceManual) setCheckingManual(true);
    probingRef.current = true;

    try {
      const res = await fetcher(`/api/health?_t=${Date.now()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        if (wasUpdatingRef.current) {
          wasUpdatingRef.current = false;
          setRecoveredBanner(true);
          window.setTimeout(() => setRecoveredBanner(false), 5000);
        }
        setIsUpdating(false);
        setAttemptCount(0);
        setCountdownSecs(60);
        window.dispatchEvent(new CustomEvent("sapa:server-recovered"));
        return true;
      }
    } catch {
      // Server belum merespons
    } finally {
      probingRef.current = false;
      if (forceManual) setCheckingManual(false);
    }

    if (Date.now() >= dismissedUntilRef.current || forceManual) {
      wasUpdatingRef.current = true;
      setIsUpdating(true);
    }
    return false;
  }, []);

  // Daftarkan Service Worker ringan khusus fallback halaman 502 / offline saat deploy ulang
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw-maintenance.js", { scope: "/" })
      .catch(() => {
        // Abaikan jika browser memblokir Service Worker (mis. mode incognito ketat)
      });
  }, []);

  // Pantau kegagalan /api/* (502/503/504 atau connection refused) & event SSE putus
  useEffect(() => {
    if (typeof window === "undefined") return;
    const originalFetch = window.fetch.bind(window);
    rawFetchRef.current = originalFetch;

    const triggerCheck = () => {
      if (document.visibilityState === "hidden") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      window.setTimeout(() => {
        void probeHealthOnce(false);
      }, 250);
    };

    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlText = extractUrlString(input);
      const trackable = isSameOriginApiRequest(urlText);
      try {
        const res = await originalFetch(input, init);
        if (trackable && (res.status === 502 || res.status === 503 || res.status === 504)) {
          triggerCheck();
        }
        return res;
      } catch (err) {
        const isAbort =
          err instanceof DOMException
            ? err.name === "AbortError"
            : typeof err === "object" &&
                err !== null &&
                "name" in err &&
                (err as { name?: string }).name === "AbortError";
        if (trackable && !isAbort) {
          triggerCheck();
        }
        throw err;
      }
    };

    const handleSseStatus = (ev: Event) => {
      const custom = ev as CustomEvent<boolean>;
      if (custom.detail === false) {
        triggerCheck();
      }
    };
    window.addEventListener("sapa:sse-status", handleSseStatus);

    return () => {
      window.fetch = originalFetch;
      window.removeEventListener("sapa:sse-status", handleSseStatus);
    };
  }, [probeHealthOnce]);

  // Polling otomatis saat overlay Pembaruan Sistem sedang aktif
  useEffect(() => {
    if (!isUpdating) return;

    const pollTimer = window.setInterval(() => {
      setAttemptCount((n) => n + 1);
      void probeHealthOnce(false);
    }, 4000);

    const secTimer = window.setInterval(() => {
      setCountdownSecs((prev) => (prev > 1 ? prev - 1 : 60));
    }, 1000);

    return () => {
      window.clearInterval(pollTimer);
      window.clearInterval(secTimer);
    };
  }, [isUpdating, probeHealthOnce]);

  // Sinkronkan native <dialog> top layer via showModal() / close() (Modern Web Guidance)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isUpdating) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isUpdating]);

  function handleDismissTemporarily() {
    dismissedUntilRef.current = Date.now() + 30_000;
    wasUpdatingRef.current = false;
    setIsUpdating(false);
  }

  return (
    <>
      {recoveredBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-50 rounded-xl border-2 border-zinc-900 bg-emerald-700 px-4 py-2 text-xs font-black text-white shadow-[3px_3px_0px_#18181B]"
        >
          Pembaruan server selesai! Koneksi aktif kembali.
        </div>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onCancel={(e) => {
          e.preventDefault();
          handleDismissTemporarily();
        }}
        className="wa-chat-dialog"
        style={{ maxWidth: "32rem" }}
      >
        <div className="overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-[6px_6px_0px_#18181B]">
          <div className="flex h-1.5 w-full">
            <div className="h-full w-2/3 bg-[#E31E24]" />
            <div className="h-full w-1/3 bg-[#FFD100]" />
          </div>

          <div className="flex items-start justify-between gap-3 border-b-2 border-zinc-900 bg-[#00529B] px-5 py-4 text-white">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-900 bg-[#FFD100] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-zinc-950">
                <Wrench className="h-3 w-3" aria-hidden="true" />
                Pembaruan Sistem Berjalan
              </span>
              <h1 id={titleId} className="mt-2 text-lg font-black leading-snug">
                Website Sedang Dalam Pembaruan (±1 Menit)
              </h1>
            </div>
            <button
              type="button"
              onClick={handleDismissTemporarily}
              aria-label="Tutup sementara notifikasi pembaruan"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-zinc-900 bg-white text-zinc-900 hover:bg-zinc-100 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3.5 p-5 text-sm text-zinc-800">
            <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3.5">
              <p className="font-extrabold text-amber-950">
                Mohon tunggu sekitar 1 menit ya. Server sedang memuat versi terbaru website HO SAPA.
              </p>
              <p className="mt-1.5 flex items-center gap-2 text-xs font-bold text-[#00529B]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                <span>
                  Mencoba menghubungkan ulang otomatis ({countdownSecs}s
                  {attemptCount > 0 ? ` • percobaan #${attemptCount}` : ""})
                </span>
              </p>
            </div>

            <div className="rounded-xl border-2 border-emerald-500 bg-emerald-50 p-3.5 text-xs text-emerald-950">
              <p className="font-bold">
                Punya saran perbaikan website atau ada kendala mendesak? Silakan hubungi tim HO lewat WhatsApp:
              </p>
              <p className="mt-1 font-mono text-sm font-black text-emerald-800">
                {HO_WHATSAPP_DISPLAY}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                disabled={checkingManual}
                onClick={() => void probeHealthOnce(true)}
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#FFD100] px-4 py-2.5 text-xs font-black text-zinc-950 shadow-[2px_2px_0px_#18181B] hover:bg-amber-300 disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${checkingManual ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {checkingManual ? "Memeriksa..." : "Coba Hubungkan Ulang"}
                </span>
              </button>

              <a
                href={HO_WHATSAPP_WA_ME}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border-2 border-zinc-900 bg-[#128C7E] px-4 py-2.5 text-xs font-black text-white shadow-[2px_2px_0px_#18181B] hover:bg-[#075E54]"
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Chat HO ({HO_WHATSAPP_DISPLAY})</span>
              </a>
            </div>
          </div>
        </div>
      </dialog>

      <footer className="mt-auto border-t border-zinc-200 bg-white/90 px-4 py-2 text-center text-[11px] font-semibold text-zinc-600">
        <span>
          HO SAPA Monitoring • Punya saran atau masukan perbaikan website?{" "}
        </span>
        <a
          href={HO_WHATSAPP_WA_ME}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-black text-[#00529B] underline decoration-zinc-400 underline-offset-2 hover:text-[#128C7E]"
        >
          <MessageCircle className="h-3 w-3" aria-hidden="true" />
          <span>Chat WhatsApp HO ({HO_WHATSAPP_DISPLAY})</span>
        </a>
      </footer>
    </>
  );
}
