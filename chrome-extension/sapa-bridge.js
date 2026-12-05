// Bridge antara Halaman Web Monitoring SAPA <-> Background Service Worker Extension
(() => {
  const SOURCE_APP = "SAPA_WEB_APP";
  const SOURCE_EXT = "SAPA_WA_EXTENSION";

  function sendToExtension(payload) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(payload, (response) => {
          if (chrome.runtime.lastError) {
            resolve({
              ok: false,
              error: chrome.runtime.lastError.message || "Extension tidak merespons.",
            });
            return;
          }
          resolve(response || { ok: false, error: "Tidak ada respons dari extension." });
        });
      } catch (err) {
        resolve({
          ok: false,
          error: err instanceof Error ? err.message : "Extension gagal dihubungi.",
        });
      }
    });
  }

  window.addEventListener("message", async (event) => {
    if (event.source !== window) return;
    const msg = event.data;
    if (!msg || msg.source !== SOURCE_APP || !msg.requestId) return;

    if (msg.type === "SAPA_WA_STATUS") {
      const result = await sendToExtension({ type: "GET_WA_STATUS" });
      window.postMessage(
        {
          source: SOURCE_EXT,
          requestId: msg.requestId,
          type: "SAPA_WA_STATUS_RESULT",
          payload: result,
        },
        window.location.origin
      );
      return;
    }

    if (msg.type === "SAPA_WA_SEND") {
      const result = await sendToExtension({
        type: "SEND_TO_OPEN_WA",
        phone: msg.phone,
        message: msg.message,
        autoSend: Boolean(msg.autoSend),
        focusTab: msg.focusTab !== false,
      });
      window.postMessage(
        {
          source: SOURCE_EXT,
          requestId: msg.requestId,
          type: "SAPA_WA_SEND_RESULT",
          payload: result,
        },
        window.location.origin
      );
      return;
    }

    if (msg.type === "SAPA_WA_OPEN_TAB") {
      const result = await sendToExtension({ type: "OPEN_OR_FOCUS_WA" });
      window.postMessage(
        {
          source: SOURCE_EXT,
          requestId: msg.requestId,
          type: "SAPA_WA_OPEN_TAB_RESULT",
          payload: result,
        },
        window.location.origin
      );
    }
  });

  // Beri tahu web app bahwa extension bridge sudah siap
  window.postMessage(
    {
      source: SOURCE_EXT,
      type: "SAPA_WA_BRIDGE_READY",
      version: chrome.runtime.getManifest().version,
    },
    window.location.origin
  );
})();
