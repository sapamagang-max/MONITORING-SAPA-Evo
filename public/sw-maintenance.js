// Service Worker khusus fallback navigasi saat server Railway sedang restart / update.
// TIDAK menyimpan cache API, aset JS/CSS, atau data sensitif agar selalu fresh & aman.

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function buildMaintenanceHtml() {
  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Website Sedang Dalam Pembaruan | HO SAPA</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: #FFFDF5;
      color: #18181B;
      font-family: "Segoe UI", system-ui, -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
    }
    .card {
      width: 100%;
      max-width: 480px;
      background: #FFFFFF;
      border: 2.5px solid #18181B;
      border-radius: 20px;
      box-shadow: 5px 5px 0 #18181B;
      overflow: hidden;
    }
    .stripe { display: flex; height: 6px; }
    .stripe-red { width: 66.66%; background: #E31E24; }
    .stripe-yellow { width: 33.34%; background: #FFD100; }
    .head {
      background: #00529B;
      color: #FFFFFF;
      padding: 18px 20px;
      border-bottom: 2px solid #18181B;
    }
    .badge {
      display: inline-block;
      background: #FFD100;
      color: #18181B;
      font-size: 11px;
      font-weight: 900;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 3px 9px;
      border-radius: 8px;
      border: 1.5px solid #18181B;
    }
    h1 {
      margin: 10px 0 0;
      font-size: 20px;
      font-weight: 900;
      line-height: 1.25;
    }
    .body { padding: 18px 20px 20px; font-size: 14px; line-height: 1.55; }
    .status-box {
      background: #FFFBEB;
      border: 1.5px solid #F59E0B;
      border-radius: 12px;
      padding: 12px 14px;
      margin-bottom: 14px;
      font-weight: 700;
      color: #78350F;
    }
    .status-meta {
      margin-top: 6px;
      font-size: 12px;
      font-weight: 800;
      color: #00529B;
    }
    .contact-box {
      background: #ECFDF5;
      border: 1.5px solid #10B981;
      border-radius: 12px;
      padding: 12px 14px;
      margin-bottom: 16px;
      font-size: 13px;
      color: #064E3B;
    }
    .contact-num {
      display: inline-block;
      margin-top: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-weight: 900;
      font-size: 14px;
      color: #047857;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .btn {
      flex: 1 1 180px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 11px 14px;
      border-radius: 12px;
      border: 2px solid #18181B;
      font-size: 13px;
      font-weight: 900;
      text-decoration: none;
      cursor: pointer;
    }
    .btn-primary { background: #FFD100; color: #18181B; }
    .btn-wa { background: #128C7E; color: #FFFFFF; }
  </style>
</head>
<body>
  <main class="card">
    <div class="stripe"><div class="stripe-red"></div><div class="stripe-yellow"></div></div>
    <header class="head">
      <span class="badge">Pembaruan Sistem Berjalan</span>
      <h1>Website Sedang Dalam Pembaruan</h1>
    </header>
    <div class="body">
      <div class="status-box">
        <div>Server sedang diperbarui untuk peningkatan performa &amp; fitur terbaru. <strong>Mohon tunggu sekitar 1 menit.</strong></div>
        <div class="status-meta" id="poll-status">Menghubungkan ulang otomatis dalam <span id="countdown">60</span> detik...</div>
      </div>

      <div class="contact-box">
        <div>Jika ada kendala mendesak atau saran perbaikan website, silakan chat tim HO:</div>
        <div class="contact-num">+62 821-3021-9577</div>
      </div>

      <div class="actions">
        <button type="button" class="btn btn-primary" onclick="checkNow()">Muat Ulang Sekarang</button>
        <a
          class="btn btn-wa"
          href="https://wa.me/6282130219577?text=Halo%20Tim%20HO%20SAPA%2C%20saya%20ingin%20memberikan%20saran%2Fkendala%20perbaikan%20website%20HO%20SAPA%3A%20"
          target="_blank"
          rel="noopener noreferrer"
        >Chat HO (+62 821-3021-9577)</a>
      </div>
    </div>
  </main>
  <script>
    var secs = 60;
    var statusEl = document.getElementById("poll-status");
    function checkNow() {
      if (statusEl) statusEl.textContent = "Memeriksa status server...";
      fetch("/api/health?_t=" + Date.now(), { cache: "no-store" })
        .then(function (r) {
          if (r && r.ok) {
            if (statusEl) statusEl.textContent = "Server aktif kembali! Membuka halaman...";
            window.location.reload();
          } else if (statusEl) {
            statusEl.innerHTML = 'Server masih dalam pembaruan. Coba lagi otomatis (<span id="countdown">' + secs + '</span>s)...';
          }
        })
        .catch(function () {
          if (statusEl) {
            statusEl.innerHTML = 'Server masih memuat ulang. Tunggu ±1 menit (<span id="countdown">' + secs + '</span>s)...';
          }
        });
    }
    setInterval(function () {
      secs = secs > 1 ? secs - 1 : 60;
      var el = document.getElementById("countdown");
      if (el) el.textContent = String(secs);
    }, 1000);
    setInterval(checkNow, 4000);
  </script>
</body>
</html>`;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.mode !== "navigate") {
    return;
  }

  event.respondWith(
    (async () => {
      try {
        const res = await fetch(req);
        if (
          res &&
          res.type !== "opaqueredirect" &&
          (res.status === 502 || res.status === 503 || res.status === 504)
        ) {
          return new Response(buildMaintenanceHtml(), {
            status: 503,
            statusText: "Service Updating",
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
              "Retry-After": "15",
            },
          });
        }
        return res;
      } catch {
        return new Response(buildMaintenanceHtml(), {
          status: 503,
          statusText: "Service Updating",
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "Retry-After": "15",
          },
        });
      }
    })()
  );
});
