const ALLOWED_EXACT_ORIGINS = new Set([
  'https://monitoring-sapa-evo.vercel.app',
  'https://timsapa.vercel.app',
]);

const SAPA_TAB_PATTERNS = [
  'https://*.up.railway.app/*',
  'https://*.railway.app/*',
  'https://monitoring-sapa-evo.vercel.app/*',
  'https://timsapa.vercel.app/*',
  'http://localhost/*',
  'http://127.0.0.1/*',
];

function isAllowedSapaUrl(raw) {
  if (!raw || typeof raw !== 'string') return false;
  try {
    const url = new URL(raw);
    if (ALLOWED_EXACT_ORIGINS.has(url.origin)) return true;
    if (
      url.protocol === 'https:' &&
      (url.hostname.endsWith('.up.railway.app') || url.hostname.endsWith('.railway.app'))
    ) {
      return true;
    }
    if (
      url.protocol === 'http:' &&
      (url.hostname === 'localhost' || url.hostname === '127.0.0.1')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function sortWaTabsForSender(tabs, senderWindowId = -1) {
  return [...tabs].sort(
    (a, b) =>
      Number(!b.discarded) - Number(!a.discarded) ||
      Number(b.windowId === senderWindowId) - Number(a.windowId === senderWindowId) ||
      Number(b.active) - Number(a.active) ||
      (b.lastAccessed || 0) - (a.lastAccessed || 0)
  );
}

async function getWaTabs(senderWindowId = -1) {
  const tabs = await chrome.tabs.query({ url: 'https://web.whatsapp.com/*' });
  return sortWaTabsForSender(tabs, senderWindowId);
}

async function updateBadgeState() {
  try {
    const waTabs = await getWaTabs();
    const sapaTabs = await chrome.tabs.query({ url: SAPA_TAB_PATTERNS });
    if (waTabs.length > 0 && sapaTabs.length > 0) {
      await chrome.action.setBadgeText({ text: 'ON' });
      await chrome.action.setBadgeBackgroundColor({ color: '#15803D' });
    } else if (sapaTabs.length > 0 || waTabs.length > 0) {
      await chrome.action.setBadgeText({ text: '!' });
      await chrome.action.setBadgeBackgroundColor({ color: '#D97706' });
    } else {
      await chrome.action.setBadgeText({ text: '' });
    }
  } catch {
    // Abaikan jika browser membatasi badge sementara
  }
}

// Pulihkan jembatan di semua tab SAPA yang sudah terlanjur dibuka sebelum ekstensi dipasang/di-update.
async function reconnectOpenSapaTabs() {
  const tabs = await chrome.tabs.query({ url: SAPA_TAB_PATTERNS });
  await Promise.allSettled(
    tabs
      .filter((tab) => Number.isInteger(tab.id))
      .map((tab) =>
        chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] })
      )
  );
  await updateBadgeState();
}

chrome.runtime.onInstalled.addListener(() => {
  (async () => {
    await reconnectOpenSapaTabs();
  })();
});

chrome.runtime.onStartup.addListener(() => {
  (async () => {
    await reconnectOpenSapaTabs();
  })();
});

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (changeInfo.status !== 'complete' && !changeInfo.url) return;
  const u = tab?.url || '';
  if (u.startsWith('https://web.whatsapp.com') || isAllowedSapaUrl(u)) {
    void updateBadgeState();
  }
});

chrome.tabs.onRemoved.addListener(() => {
  void updateBadgeState();
});

function sortWaTabsForSender(tabs, senderWindowId) {
  return [...tabs].sort(
    (a, b) =>
      Number(!b.discarded) - Number(!a.discarded) ||
      Number(b.windowId === senderWindowId) - Number(a.windowId === senderWindowId) ||
      Number(b.active) - Number(a.active) ||
      (b.lastAccessed || 0) - (a.lastAccessed || 0)
  );
}

// Serialisasi antrean klik agar klik cepat tidak saling menimpa tab WhatsApp Web.
let pendingQueue = Promise.resolve();

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'SAPA_WA_CONTENT_READY') {
    void updateBadgeState();
    sendResponse({ ok: true, version: chrome.runtime.getManifest().version });
    return false;
  }

  const senderUrl = sender.origin || sender.url || sender.tab?.url || '';
  const frameId = sender.frameId ?? 0;

  if (message?.type === 'SAPA_WA_FOCUS_OR_OPEN_WA') {
    (async () => {
      try {
        const waTabs = await getWaTabs();
        if (waTabs.length > 0) {
          const target = waTabs[0];
          await chrome.tabs.update(target.id, { active: true });
          await chrome.windows.update(target.windowId, { focused: true });
          sendResponse({ ok: true, openedNew: false });
        } else {
          const created = await chrome.tabs.create({ url: 'https://web.whatsapp.com/', active: true });
          sendResponse({ ok: true, openedNew: true, tabId: created.id });
        }
        await updateBadgeState();
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Gagal membuka WhatsApp Web.' });
      }
    })();
    return true;
  }

  if (message?.type === 'SAPA_WA_OPEN_MONITORING') {
    (async () => {
      try {
        const sapaTabs = await chrome.tabs.query({ url: SAPA_TAB_PATTERNS });
        const hoTabs = sapaTabs.filter((t) => {
          const u = (t.url || '').toLowerCase();
          return !u.includes('tempad');
        });
        const target = hoTabs[0] || sapaTabs[0];
        if (target && Number.isInteger(target.id)) {
          await chrome.tabs.update(target.id, { active: true });
          await chrome.windows.update(target.windowId, { focused: true });
          sendResponse({ ok: true, openedNew: false });
        } else {
          await chrome.tabs.create({
            url: 'https://monitoring-sapa-evo-production.up.railway.app/',
            active: true,
          });
          sendResponse({ ok: true, openedNew: true });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Gagal membuka Monitoring SAPA.' });
      }
    })();
    return true;
  }

  if (!isAllowedSapaUrl(senderUrl) || frameId !== 0) {
    return false;
  }

  if (message?.type === 'SAPA_WA_PING') {
    (async () => {
      try {
        const tabs = await getWaTabs();
        const manifest = chrome.runtime.getManifest();
        await chrome.storage.local.set({
          lastPingAt: Date.now(),
          lastOrigin: new URL(senderUrl).origin,
        });
        sendResponse({
          ok: true,
          waTabOpen: tabs.length > 0,
          waTabCount: tabs.length,
          version: manifest.version,
        });
        await updateBadgeState();
      } catch {
        sendResponse({
          ok: true,
          waTabOpen: false,
          waTabCount: 0,
          version: chrome.runtime.getManifest().version,
        });
      }
    })();
    return true;
  }

  if (message?.type !== 'SAPA_WA_OPEN') {
    return false;
  }

  pendingQueue = pendingQueue
    .catch(() => {})
    .then(async () => {
      try {
        const url = new URL(message.url);
        if (url.origin !== 'https://web.whatsapp.com' || !['/', '/send'].includes(url.pathname)) {
          throw new Error('Alamat WhatsApp Web tidak valid.');
        }
        if (url.pathname === '/send') {
          const phone = (url.searchParams.get('phone') || '').trim();
          if (!/^\d{8,15}$/.test(phone)) {
            throw new Error('Nomor WhatsApp tidak valid (gunakan format 62 / 08).');
          }
        }

        const rawTabs = await getWaTabs();
        const sorted = sortWaTabsForSender(rawTabs, sender.tab?.windowId);
        const target = sorted[0];

        if (!target || !Number.isInteger(target.id)) {
          throw new Error('Tab WhatsApp Web belum terbuka di browser Chrome ini.');
        }

        await chrome.tabs.update(target.id, {
          ...(url.pathname === '/send' ? { url: url.href } : {}),
          active: true,
        });
        await chrome.windows.update(target.windowId, { focused: true });

        await chrome.storage.local.set({
          lastSentAt: Date.now(),
          lastOrigin: new URL(senderUrl).origin,
        });
        await updateBadgeState();
        sendResponse({ ok: true });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Gagal membuka tab WhatsApp Web.' });
      }
    });

  return true;
});
