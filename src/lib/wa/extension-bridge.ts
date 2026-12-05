"use client";

export interface ExtensionWaStatus {
  extensionInstalled: boolean;
  version?: string;
  waTabOpen: boolean;
  waLoggedIn: boolean;
  waTabId?: number;
}

export interface ExtensionSendResult {
  ok: boolean;
  method?: "fast-in-page" | "same-tab-url";
  autoSent?: boolean;
  code?: string;
  error?: string;
  warning?: string;
}

const SOURCE_APP = "SAPA_WEB_APP";
const SOURCE_EXT = "SAPA_WA_EXTENSION";

function makeRequestId(): string {
  return `sapa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function requestExtension<T>(
  type: "SAPA_WA_STATUS" | "SAPA_WA_SEND" | "SAPA_WA_OPEN_TAB",
  expectedResultType: string,
  extra: Record<string, unknown> = {},
  timeoutMs = 2000
): Promise<T | null> {
  if (typeof window === "undefined") return Promise.resolve(null);

  return new Promise((resolve) => {
    const requestId = makeRequestId();
    let settled = false;

    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        window.removeEventListener("message", onMessage);
        resolve(null);
      }
    }, timeoutMs);

    function onMessage(event: MessageEvent) {
      if (event.source !== window) return;
      const data = event.data;
      if (
        !data ||
        data.source !== SOURCE_EXT ||
        data.requestId !== requestId ||
        data.type !== expectedResultType
      ) {
        return;
      }

      if (!settled) {
        settled = true;
        window.clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        resolve((data.payload ?? null) as T | null);
      }
    }

    window.addEventListener("message", onMessage);
    window.postMessage(
      {
        source: SOURCE_APP,
        requestId,
        type,
        ...extra,
      },
      window.location.origin
    );
  });
}

export async function checkExtensionWaStatus(): Promise<ExtensionWaStatus> {
  const res = await requestExtension<{
    ok?: boolean;
    extensionInstalled?: boolean;
    version?: string;
    waTabOpen?: boolean;
    waLoggedIn?: boolean;
    waTabId?: number;
  }>("SAPA_WA_STATUS", "SAPA_WA_STATUS_RESULT", {}, 1500);

  if (!res || !res.extensionInstalled) {
    return {
      extensionInstalled: false,
      waTabOpen: false,
      waLoggedIn: false,
    };
  }

  return {
    extensionInstalled: true,
    version: res.version,
    waTabOpen: Boolean(res.waTabOpen),
    waLoggedIn: Boolean(res.waLoggedIn),
    waTabId: res.waTabId,
  };
}

export async function openOrFocusWaTab(): Promise<{ ok: boolean }> {
  const res = await requestExtension<{ ok?: boolean }>(
    "SAPA_WA_OPEN_TAB",
    "SAPA_WA_OPEN_TAB_RESULT",
    {},
    3000
  );
  return { ok: Boolean(res?.ok) };
}

export async function sendToOpenWaTab(params: {
  phone: string;
  message: string;
  autoSend: boolean;
  focusTab?: boolean;
}): Promise<ExtensionSendResult> {
  const res = await requestExtension<ExtensionSendResult>(
    "SAPA_WA_SEND",
    "SAPA_WA_SEND_RESULT",
    {
      phone: params.phone,
      message: params.message,
      autoSend: params.autoSend,
      focusTab: params.focusTab !== false,
    },
    28000
  );

  if (!res) {
    return {
      ok: false,
      code: "NO_RESPONSE",
      error:
        "Extension Chrome SAPA WA Web belum merespons. Pastikan extension sudah terpasang & aktif di chrome://extensions lalu refresh halaman ini.",
    };
  }

  return res;
}
