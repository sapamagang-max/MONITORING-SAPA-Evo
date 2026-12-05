async function refreshStatus() {
  const box = document.getElementById("status-box");
  if (!box) return;

  chrome.runtime.sendMessage({ type: "GET_WA_STATUS" }, (res) => {
    if (!res || !res.ok) {
      box.className = "status warn";
      box.textContent = "Extension aktif. Gagal memeriksa tab WA Web.";
      return;
    }

    if (!res.waTabOpen) {
      box.className = "status warn";
      box.textContent = "Tab web.whatsapp.com belum dibuka.";
      return;
    }

    if (!res.waLoggedIn) {
      box.className = "status warn";
      box.textContent = "Tab WA Web terbuka, silakan scan QR login dulu.";
      return;
    }

    box.className = "status ok";
    box.textContent = "Siap! Tab WhatsApp Web terbuka & sudah login.";
  });
}

document.getElementById("open-wa-btn")?.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "OPEN_OR_FOCUS_WA" }, () => {
    window.close();
  });
});

refreshStatus();
