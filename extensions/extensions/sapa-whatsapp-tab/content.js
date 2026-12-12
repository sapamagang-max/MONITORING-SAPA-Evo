(() => {
  const ALLOWED_EXACT_ORIGINS = new Set([
    'https://monitoring-sapa-evo.vercel.app',
    'https://timsapa.vercel.app',
  ]);

  function isSapaOrigin() {
    if (ALLOWED_EXACT_ORIGINS.has(location.origin)) return true;
    if (
      location.protocol === 'https:' &&
      (location.hostname.endsWith('.up.railway.app') || location.hostname.endsWith('.railway.app'))
    ) {
      return true;
    }
    return (
      location.protocol === 'http:' &&
      (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
    );
  }

  if (window.top !== window || !isSapaOrigin()) {
    return;
  }

  const manifestVersion = chrome.runtime?.getManifest?.().version || '1.6.0';
  try {
    document.documentElement.dataset.sapaWaExt = manifestVersion;
  } catch {
    // Abaikan jika DOM root belum siap
  }

  if (!window.__sapaWaRuntimeHealthListener && chrome.runtime?.onMessage) {
    window.__sapaWaRuntimeHealthListener = true;
    chrome.runtime.onMessage.addListener((message, _sender, reply) => {
      if (message?.type !== 'SAPA_WA_HEALTH') return false;
      reply({
        source: 'sapa-wa-extension',
        ok: Boolean(chrome.runtime?.id),
        version: manifestVersion,
      });
      return false;
    });
  }

  if (window.__sapaWaBridgeInstalled) {
    // Pastikan sinyal siap dikirim ulang jika script di-inject ulang setelah update/repair
    window.postMessage(
      { source: 'sapa-wa-extension', type: 'SAPA_WA_READY', version: manifestVersion },
      location.origin
    );
    return;
  }

  window.__sapaWaBridgeInstalled = true;

  async function sendToBackgroundWithRetry(payload) {
    let lastErr = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        if (!chrome.runtime?.id) {
          throw new Error('Context ekstensi telah diperbarui.');
        }
        const res = await chrome.runtime.sendMessage(payload);
        if (res && typeof res === 'object') {
          return res;
        }
        lastErr = new Error('Background service worker tidak merespons.');
      } catch (err) {
        lastErr = err;
        if (String(err?.message || err).includes('Extension context invalidated')) {
          break;
        }
        await new Promise((r) => setTimeout(r, 120));
      }
    }
    return {
      ok: false,
      error:
        lastErr && String(lastErr.message || lastErr).includes('invalidated')
          ? 'Ekstensi baru saja diperbarui. Muat ulang (refresh) tab Monitoring SAPA ini.'
          : 'Koneksi ke service worker ekstensi terputus sementara. Coba klik lagi atau refresh tab.',
    };
  }

  window.addEventListener('message', async (event) => {
    const data = event.data;
    if (
      event.source !== window ||
      event.origin !== location.origin ||
      data?.source !== 'sapa-wa-page' ||
      !['SAPA_WA_PING', 'SAPA_WA_OPEN'].includes(data.type) ||
      typeof data.id !== 'string'
    ) {
      return;
    }

    const result = await sendToBackgroundWithRetry({
      type: data.type,
      url: data.url,
    });

    window.postMessage(
      {
        source: 'sapa-wa-extension',
        id: data.id,
        version: manifestVersion,
        ...result,
      },
      location.origin
    );
  });

  // Beri tahu halaman Monitoring langsung saat content script aktif (baik document_start maupun repair)
  try {
    chrome.runtime.sendMessage({ type: 'SAPA_WA_CONTENT_READY' }).catch(() => {});
  } catch {
    // Abaikan
  }
  window.postMessage(
    { source: 'sapa-wa-extension', type: 'SAPA_WA_READY', version: manifestVersion },
    location.origin
  );
})();
