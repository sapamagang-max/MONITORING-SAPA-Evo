"use client";

import { useState } from "react";
import { Download, Expand, GripHorizontal, ShieldCheck } from "lucide-react";
import type { TicketProofMeta } from "@/types/database";

interface ProofPhotoCellProps {
  shipment: string;
  kodeToko?: string | null;
  proof?: TicketProofMeta | null;
  onOpenPreview: () => void;
  compact?: boolean;
}

export function buildProofDownloadFilename(
  shipment: string,
  kodeToko?: string | null,
  originalName?: string | null
): string {
  const cleanOrig = (originalName ?? "").trim();
  if (cleanOrig && /\.(jpe?g|png|webp)$/i.test(cleanOrig)) {
    return cleanOrig.replace(/[^a-zA-Z0-9._-]/g, "_");
  }
  const toko = (kodeToko ?? "TOKO").trim().replace(/[^a-zA-Z0-9_-]/g, "");
  const ship = shipment.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return `${toko}_${ship}.jpg`;
}

export function buildAbsoluteProofUrl(relativeUrl: string): string {
  if (typeof window === "undefined") return relativeUrl;
  if (/^https?:\/\//i.test(relativeUrl)) return relativeUrl;
  return `${window.location.origin}${relativeUrl.startsWith("/") ? "" : "/"}${relativeUrl}`;
}

export function startProofImageDrag(
  e: React.DragEvent,
  imageProxyUrl: string,
  fileName: string
) {
  const downloadProxy = `${imageProxyUrl}${imageProxyUrl.includes("?") ? "&" : "?"}download=1&filename=${encodeURIComponent(fileName)}`;
  const absDownload = buildAbsoluteProofUrl(downloadProxy);
  const absInline = buildAbsoluteProofUrl(imageProxyUrl);

  e.dataTransfer.effectAllowed = "copyMove";
  // DownloadURL memungkinkan drag-and-drop foto langsung ke Desktop / Explorer / Finder di Chrome & Edge
  try {
    e.dataTransfer.setData("DownloadURL", `image/jpeg:${fileName}:${absDownload}`);
  } catch {
    // Beberapa browser tidak mendukung DownloadURL custom MIME
  }
  e.dataTransfer.setData("text/uri-list", absInline);
  e.dataTransfer.setData("text/plain", absInline);
}

export function ProofPhotoCell({
  shipment,
  kodeToko,
  proof,
  onOpenPreview,
  compact = false,
}: ProofPhotoCellProps) {
  const [dragging, setDragging] = useState(false);

  if (!proof || (!proof.hasImage && !proof.approvedWithoutImage)) {
    return (
      <span className="text-[11px] font-semibold text-zinc-400">—</span>
    );
  }

  const fileName = buildProofDownloadFilename(
    shipment,
    kodeToko,
    proof.driveFileName
  );
  const proxyUrl = proof.imageProxyUrl;
  const downloadUrl = proxyUrl
    ? `${proxyUrl}${proxyUrl.includes("?") ? "&" : "?"}download=1&filename=${encodeURIComponent(fileName)}`
    : null;

  if (compact) {
    return (
      <div className="flex items-center gap-1.5">
        {proof.hasImage && proxyUrl && (
          <>
            <div
              draggable
              onDragStart={(e) => {
                setDragging(true);
                startProofImageDrag(e, proxyUrl, fileName);
              }}
              onDragEnd={() => setDragging(false)}
              onClick={(e) => {
                e.stopPropagation();
                onOpenPreview();
              }}
              title="Klik perbesar • Seret foto ke Desktop / WA"
              className={`group relative h-7 w-7 shrink-0 cursor-grab overflow-hidden rounded-md border bg-zinc-100 active:cursor-grabbing ${
                dragging
                  ? "border-[#00529B] opacity-75 ring-2 ring-[#FFD100]"
                  : "border-zinc-800 hover:border-[#00529B]"
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={proxyUrl}
                alt={`Bukti ${shipment}`}
                className="h-full w-full object-cover"
                draggable={false}
              />
            </div>
            {downloadUrl && (
              <a
                href={downloadUrl}
                download={fileName}
                onClick={(e) => e.stopPropagation()}
                title={`Unduh ${fileName}`}
                aria-label={`Unduh bukti ${shipment}`}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-zinc-300 bg-blue-50 text-[#00529B] hover:border-zinc-900 hover:bg-blue-100"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            )}
          </>
        )}
        {proof.approvedWithoutImage && (
          <span
            title={
              proof.approvedBy
                ? `Disetujui digital oleh ${proof.approvedBy}`
                : "Disetujui secara digital"
            }
            className="inline-flex h-6 items-center gap-1 rounded-md border border-emerald-600 bg-emerald-50 px-1.5 text-[10px] font-black text-emerald-800"
          >
            <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>Acc</span>
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-1.5 py-0.5">
      {proof.hasImage && proxyUrl && (
        <div className="flex items-center gap-1.5">
          {/* Thumbnail draggabe langsung ke Desktop / tab lain / WA Web */}
          <div
            draggable
            onDragStart={(e) => {
              setDragging(true);
              startProofImageDrag(e, proxyUrl, fileName);
            }}
            onDragEnd={() => setDragging(false)}
            onClick={(e) => {
              e.stopPropagation();
              onOpenPreview();
            }}
            title="Klik untuk perbesar • Seret (Drag) foto ke Desktop / aplikasi lain"
            className={`group relative h-10 w-10 shrink-0 cursor-grab overflow-hidden rounded-lg border-2 bg-zinc-100 active:cursor-grabbing ${
              dragging
                ? "border-[#00529B] opacity-75 ring-2 ring-[#FFD100]"
                : "border-zinc-900 hover:border-[#00529B]"
            }`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={proxyUrl}
              alt={`Bukti ${shipment}`}
              className="h-full w-full object-cover"
              draggable={false}
            />
            <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center bg-black/55 py-0.25 text-white opacity-0 transition group-hover:opacity-100">
              <Expand className="h-2.5 w-2.5" />
            </span>
          </div>

          <div className="flex flex-col gap-1">
            {downloadUrl && (
              <a
                href={downloadUrl}
                download={fileName}
                onClick={(e) => e.stopPropagation()}
                title={`Unduh cepat ${fileName}`}
                className="inline-flex h-6 items-center gap-1 rounded border border-zinc-900 bg-[#DBEAFE] px-1.5 text-[10px] font-black text-[#00529B] hover:bg-blue-200"
              >
                <Download className="h-2.5 w-2.5" />
                <span>Unduh</span>
              </a>
            )}
            <span
              title="Bisa di-drag langsung ke Desktop atau tab lain"
              className="inline-flex items-center gap-0.5 text-[9px] font-bold text-zinc-500"
            >
              <GripHorizontal className="h-2.5 w-2.5" />
              <span>Drag Foto</span>
            </span>
          </div>
        </div>
      )}

      {proof.approvedWithoutImage && (
        <span
          title={
            proof.approvedBy
              ? `Disetujui oleh ${proof.approvedBy}`
              : "Disetujui secara digital"
          }
          className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-50 px-2 py-0.5 text-[10px] font-black text-emerald-800"
        >
          <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
          <span>Disetujui</span>
        </span>
      )}
    </div>
  );
}
