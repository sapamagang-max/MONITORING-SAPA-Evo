// Background Service Worker: Menghubungkan SAPA Monitoring ke tab web.whatsapp.com yang terbuka

function normalizePhone(rawPhone) {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) return "62" + digits.slice(1);
  if (digits.startsWith("8")) return "62" + digits;
  return digits;
}

async function findWhatsAppTab() {
  const tabs = await chrome.tabs.query({ url: "https://web.whatsapp.com/*" });
  if (!tabs || tabs.length === 0) return null;
  // Prioritaskan tab yang sedang aktif jika ada lebih dari satu
  return tabs.find((t) => t.active) || tabs[0];
}

function sendTabMessage(tabId, payload) {
  return new Promise((resolve) => {
    chrome.tabs.sendMessage(tabId, payload, (response) => {
      if (chrome.runtime.lastError) {
        resolve({
          ok: false,
          error: chrome.runtime.lastError.message,
        });
        return;
      }
      resolve(response || { ok: false, error: "Tab WA Web tidak merespons." });
    });
  });
}

function waitForTabComplete(tabId, timeoutMs = 20000) {
  return new Promise((resolve) => {
    let done = false;
    const timer = setTimeout(() => {
      if (!done) {
        done = true;
        chrome.tabs.onUpdated.removeListener(listener);
        resolve(false);
      }
    }, timeoutMs);

    function listener(updatedId, info) {
      if (updatedId === tabId && info.status === "complete") {
        if (!done) {
          done = true;
          clearTimeout(timer);
          chrome.tabs.onUpdated.removeListener(listener);
          resolve(true);
        }
      }
    }

    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function focusTabWindow(tab) {
  if (!tab || !tab.id) return;
  try {
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId !== undefined) {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
  } catch {
    // Abaikan jika window tidak bisa difokuskan
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    const version = chrome.runtime.getManifest().version;

    if (message?.type === "GET_WA_STATUS") {
      const waTab = await findWhatsAppTab();
      if (!waTab) {
        sendResponse({
          ok: true,
          extensionInstalled: true,
          version,
          waTabOpen: false,
          waLoggedIn: false,
        });
        return;
      }

      const ping = await sendTabMessage(waTab.id, { type: "PING_WA_TAB" });
      sendResponse({
        ok: true,
        extensionInstalled: true,
        version,
        waTabOpen: true,
        waTabId: waTab.id,
        waLoggedIn: Boolean(ping?.loggedIn),
      });
      return;
    }

    if (message?.type === "OPEN_OR_FOCUS_WA") {
      const existing = await findWhatsAppTab();
      if (existing) {
        await focusTabWindow(existing);
        sendResponse({ ok: true, created: false, waTabId: existing.id });
      } else {
        const created = await chrome.tabs.create({
          url: "https://web.whatsapp.com",
          active: true,
        });
        sendResponse({ ok: true, created: true, waTabId: created.id });
      }
      return;
    }

    if (message?.type === "SEND_TO_OPEN_WA") {
      const phone = normalizePhone(message.phone);
      const text = String(message.message || "");
      const autoSend = Boolean(message.autoSend);
      const focusTab = message.focusTab !== false;

      if (!phone) {
        sendResponse({
          ok: false,
          code: "INVALID_PHONE",
          error: "Nomor WA AC kosong atau tidak valid.",
        });
        return;
      }

      let waTab = await findWhatsAppTab();
      if (!waTab) {
        sendResponse({
          ok: false,
          code: "WA_TAB_NOT_OPEN",
          error:
            "Tab WhatsApp Web (web.whatsapp.com) belum terbuka. Buka & login WhatsApp Web dulu di Chrome.",
        });
        return;
      }

      if (focusTab) {
        await focusTabWindow(waTab);
      }

      // 1. Coba buka chat langsung di dalam tab WA Web yang terbuka tanpa reload (cepat)
      const inPageRes = await sendTabMessage(waTab.id, {
        type: "OPEN_CHAT_FAST",
        phone,
        message: text,
        autoSend,
      });

      if (inPageRes?.ok) {
        sendResponse({
          ok: true,
          method: "fast-in-page",
          autoSent: Boolean(inPageRes.autoSent),
        });
        return;
      }

      if (inPageRes?.code === "WA_NOT_LOGGED_IN") {
        sendResponse({
          ok: false,
          code: "WA_NOT_LOGGED_IN",
          error:
            "WhatsApp Web terbuka tetapi belum login. Silakan scan QR Code terlebih dahulu.",
        });
        return;
      }

      // 2. Fallback: Navigasikan tab WA Web YANG SAMA (tidak buka tab baru) ke URL kirim resmi
      const sendUrl = `https://web.whatsapp.com/send?phone=${encodeURIComponent(
        phone
      )}&text=${encodeURIComponent(text)}`;

      await chrome.tabs.update(waTab.id, { url: sendUrl, active: focusTab });
      await waitForTabComplete(waTab.id, 20000);

      // Tunggu WA Web selesai render compose box, lalu pastikan pesan & autoSend berjalan
      const fallbackRes = await sendTabMessage(waTab.id, {
        type: "WAIT_AND_FINISH_SEND",
        message: text,
        autoSend,
      });

      sendResponse({
        ok: Boolean(fallbackRes?.ok ?? true),
        method: "same-tab-url",
        autoSent: Boolean(fallbackRes?.autoSent),
        warning: fallbackRes?.ok
          ? undefined
          : fallbackRes?.error ||
            "Chat sedang dimuat di tab WhatsApp Web. Cek tab WA Web Anda.",
      });
      return;
    }

    sendResponse({ ok: false, error: "Perintah tidak dikenali." });
  })();

  return true;
});
