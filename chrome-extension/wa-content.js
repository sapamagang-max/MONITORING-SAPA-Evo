// Content Script untuk https://web.whatsapp.com/*
// Mengotomatiskan pembukaan chat nomor AC, pengisian template pesan multiline, dan opsional klik Kirim.
(() => {
  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function isWaLoggedIn() {
    return Boolean(
      document.querySelector("#pane-side") ||
        document.querySelector('[data-testid="chat-list-search"]') ||
        document.querySelector('[aria-label="Chat list"]')
    );
  }

  async function waitForSelector(selectors, timeoutMs = 6000) {
    const start = Date.now();
    const list = Array.isArray(selectors) ? selectors : [selectors];
    while (Date.now() - start < timeoutMs) {
      for (const sel of list) {
        const el = document.querySelector(sel);
        if (el) return el;
      }
      await sleep(150);
    }
    return null;
  }

  function getComposeBox() {
    return (
      document.querySelector('footer div[contenteditable="true"][data-tab]') ||
      document.querySelector('#main footer div[contenteditable="true"]') ||
      document.querySelector('[data-testid="conversation-compose-box-input"]')
    );
  }

  function getSendButton() {
    return (
      document.querySelector('#main footer button[aria-label="Send"]') ||
      document.querySelector('#main footer button[aria-label="Kirim"]') ||
      document.querySelector('[data-testid="compose-btn-send"]') ||
      document.querySelector('#main footer span[data-icon="send"]')?.closest("button") ||
      document.querySelector('#main footer span[data-icon="wds-ic-send-filled"]')?.closest("button")
    );
  }

  async function pasteTextIntoEditable(el, text) {
    el.focus();

    // Bersihkan teks lama di kotak input jika ada
    try {
      const sel = window.getSelection();
      const range = document.createRange();
      range.selectNodeContents(el);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand("delete", false);
    } catch {
      // Abaikan
    }

    // Metode 1: ClipboardEvent paste agar WhatsApp Lexical/React mempertahankan baris baru (\n)
    try {
      const dt = new DataTransfer();
      dt.setData("text/plain", text);
      const pasteEvent = new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: dt,
      });
      el.dispatchEvent(pasteEvent);
      await sleep(180);
      if ((el.innerText || "").trim().length > 0) {
        return true;
      }
    } catch {
      // Lanjut ke Metode 2
    }

    // Metode 2: Fallback insertText per baris
    try {
      document.execCommand("insertText", false, text);
      el.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: text }));
      await sleep(150);
      return (el.innerText || "").trim().length > 0;
    } catch {
      return false;
    }
  }

  async function openChatViaNewChatSearch(phone) {
    // Cari tombol New Chat di header panel kiri
    const newChatBtn =
      document.querySelector('button[aria-label*="New chat" i]') ||
      document.querySelector('button[aria-label*="Chat baru" i]') ||
      document.querySelector('[data-icon="new-chat-outline"]')?.closest("button") ||
      document.querySelector('[data-testid="chat-list-header-new-chat"]');

    if (!newChatBtn) return false;

    newChatBtn.click();
    await sleep(300);

    // Cari input pencarian di drawer New Chat atau chat list search
    const searchInput = await waitForSelector(
      [
        'div[contenteditable="true"][data-tab="3"]',
        '[data-testid="chat-list-search"]',
        'div[role="textbox"][aria-label*="Search" i]',
        'div[role="textbox"][aria-label*="Cari" i]',
      ],
      2500
    );

    if (!searchInput) return false;

    await pasteTextIntoEditable(searchInput, phone);

    // Tunggu hasil kontak / nomor tidak tersimpan muncul (hingga 2.5 detik)
    const start = Date.now();
    while (Date.now() - start < 2600) {
      // Jangan klik tombol close/back — cari baris hasil kontak di dalam drawer New Chat
      const candidate =
        document.querySelector('[data-testid="cell-frame-container"]') ||
        document.querySelector('div[role="listitem"] [role="button"]') ||
        document.querySelector('div[aria-label*="Search results" i] div[role="button"]');

      // Pastikan bukan row "New group" / "New contact" (cek teks angka atau nama)
      if (candidate) {
        const txt = (candidate.innerText || "").toLowerCase();
        if (
          !txt.includes("new group") &&
          !txt.includes("grup baru") &&
          !txt.includes("new community") &&
          !txt.includes("komunitas baru") &&
          !txt.includes("new contact") &&
          !txt.includes("kontak baru")
        ) {
          candidate.click();
          await sleep(350);
          const compose = getComposeBox();
          if (compose) return true;
        }
      }
      await sleep(200);
    }

    // Tutup drawer search jika tidak ketemu supaya state WA Web bersih sebelum fallback URL
    const backBtn =
      document.querySelector('button[aria-label="Back"]') ||
      document.querySelector('button[aria-label="Kembali"]') ||
      document.querySelector('span[data-icon="back"]')?.closest("button");
    if (backBtn) backBtn.click();

    return false;
  }

  async function tryOpenChatFast(phone, message, autoSend) {
    if (!isWaLoggedIn()) {
      return { ok: false, code: "WA_NOT_LOGGED_IN" };
    }

    // Jika chat yang sedang terbuka di kanan sudah untuk nomor yang sama? Tidak mudah pasti tanpa baca header,
    // jadi coba buka via New Chat Search untuk memastikan target chat 100% sesuai nomor AC.
    const opened = await openChatViaNewChatSearch(phone);
    if (!opened) {
      return { ok: false, code: "FAST_SEARCH_MISS" };
    }

    const compose = await waitForSelector(
      [
        'footer div[contenteditable="true"][data-tab]',
        '#main footer div[contenteditable="true"]',
        '[data-testid="conversation-compose-box-input"]',
      ],
      4000
    );

    if (!compose) {
      return { ok: false, code: "COMPOSE_NOT_FOUND" };
    }

    await pasteTextIntoEditable(compose, message);
    await sleep(250);

    let autoSent = false;
    if (autoSend) {
      const sendBtn = getSendButton();
      if (sendBtn) {
        sendBtn.click();
        autoSent = true;
      }
    }

    return { ok: true, autoSent };
  }

  async function waitAndFinishAfterUrlNav(message, autoSend) {
    const start = Date.now();
    // Tunggu sampai kotak ketik pesan atau popup "Phone number shared via url is invalid" muncul
    while (Date.now() - start < 18000) {
      const invalidPopup = document.querySelector('[data-testid="popup-controls-ok"]');
      if (invalidPopup) {
        const bodyTxt = document.body.innerText || "";
        if (
          bodyTxt.toLowerCase().includes("invalid") ||
          bodyTxt.toLowerCase().includes("tidak valid") ||
          bodyTxt.toLowerCase().includes("not on whatsapp")
        ) {
          return {
            ok: false,
            error: "Nomor WA AC tersebut tidak terdaftar / tidak valid di WhatsApp.",
          };
        }
      }

      const compose = getComposeBox();
      if (compose) {
        await sleep(300);
        // Pastikan teks sudah masuk (jika URL text terpotong atau belum terisi, isi ulang)
        if (!(compose.innerText || "").trim() && message) {
          await pasteTextIntoEditable(compose, message);
          await sleep(250);
        }

        let autoSent = false;
        if (autoSend) {
          const sendBtn = getSendButton();
          if (sendBtn) {
            sendBtn.click();
            autoSent = true;
          }
        }
        return { ok: true, autoSent };
      }

      await sleep(250);
    }

    return {
      ok: false,
      error: "WhatsApp Web membutuhkan waktu lebih lama untuk memuat chat.",
    };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    (async () => {
      if (msg?.type === "PING_WA_TAB") {
        sendResponse({ ok: true, loggedIn: isWaLoggedIn() });
        return;
      }

      if (msg?.type === "OPEN_CHAT_FAST") {
        const res = await tryOpenChatFast(msg.phone, msg.message, msg.autoSend);
        sendResponse(res);
        return;
      }

      if (msg?.type === "WAIT_AND_FINISH_SEND") {
        const res = await waitAndFinishAfterUrlNav(msg.message, msg.autoSend);
        sendResponse(res);
        return;
      }

      sendResponse({ ok: false, error: "Aksi tidak dikenali." });
    })();

    return true;
  });
})();
