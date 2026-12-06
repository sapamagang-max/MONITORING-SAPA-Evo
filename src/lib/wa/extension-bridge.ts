"use client";

export const SAPA_EXTENSION_STORE_URL =
  "https://chromewebstore.google.com/detail/sapa-%E2%80%A2-gunakan-tab-whatsa/nclllgicdagekfmiccokobbekjnodbbk";

export interface ExtensionWaStatus {
  extensionInstalled: boolean;
  version?: string;
  waTabOpen: boolean;
}

export interface ExtensionSendResult {
  ok: boolean;
  error?: string;
}

const SOURCE_PAGE = "sapa-wa-page";
const SOURCE_EXT = "sapa-wa-extension";

function makeRequestId(): string {
  return `sapa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sendExtensionCommand<T extends { ok?: boolean; error?: string }>(
  type: "SAPA_WA_PING" | "SAPA_WA_OPEN",
  url?: string,
  timeoutMs = 2500
): Promise<T | null> {
  if (typeof window === "undefined") return Promise.resolve(null);

  return new Promise((resolve) => {
    const id = makeRequestId();
    let settled = false;

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        window.removeEventListener("message", onMessage);
        resolve(null);
      }
    }, timeoutMs);

    function onMessage(event: MessageEvent) {
      if (event.source !== window || event.origin !== window.location.origin) {
        return;
      }
      const data = event.data;
      if (!data || data.source !== SOURCE_EXT || data.id !== id) {
        return;
      }

      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        resolve(data as T);
      }
    }

    window.addEventListener("message", onMessage);
    window.postMessage(
      {
        source: SOURCE_PAGE,
        type,
        id,
        ...(url ? { url } : {}),
      },
      window.location.origin
    );
  });
}

export async function checkExtensionWaStatus(): Promise<ExtensionWaStatus> {
  const res = await sendExtensionCommand<{
    ok?: boolean;
    waTabOpen?: boolean;
    version?: string;
  }>("SAPA_WA_PING", undefined, 1500);

  if (!res || !res.ok) {
    return {
      extensionInstalled: false,
      waTabOpen: false,
    };
  }

  return {
    extensionInstalled: true,
    version: res.version,
    // Pada ekstensi v1.4 yang lama waTabOpen belum dikirim (undefined -> anggap mungkin terbuka)
    waTabOpen: res.waTabOpen !== undefined ? Boolean(res.waTabOpen) : true,
  };
}

export async function openOrFocusWaTab(): Promise<ExtensionSendResult> {
  const res = await sendExtensionCommand<ExtensionSendResult>(
    "SAPA_WA_OPEN",
    "https://web.whatsapp.com/",
    4000
  );
  if (!res) {
    window.open("https://web.whatsapp.com/", "_blank", "noopener,noreferrer");
    return { ok: true };
  }
  return res;
}

export async function sendToOpenWaTab(params: {
  phone: string;
  message: string;
}): Promise<ExtensionSendResult> {
  const cleanPhone = params.phone.replace(/\D/g, "");
  const normalizedPhone = cleanPhone.startsWith("0")
    ? `62${cleanPhone.slice(1)}`
    : cleanPhone.startsWith("8")
    ? `62${cleanPhone}`
    : cleanPhone;

  const targetUrl = `https://web.whatsapp.com/send?phone=${encodeURIComponent(
    normalizedPhone
  )}&text=${encodeURIComponent(params.message)}`;

  const res = await sendExtensionCommand<ExtensionSendResult>(
    "SAPA_WA_OPEN",
    targetUrl,
    6000
  );

  if (!res) {
    return {
      ok: false,
      error:
        "Ekstensi SAPA • Gunakan Tab WhatsApp belum terhubung di halaman ini. Pastikan ekstensi aktif (atau update ke v1.5) lalu refresh halaman.",
    };
  }

  return res;
}
