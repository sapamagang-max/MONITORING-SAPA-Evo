export const SAPA_TAB_PATTERNS = [
  'https://*.up.railway.app/*',
  'https://*.railway.app/*',
  'https://monitoring-sapa-evo.vercel.app/*',
  'https://timsapa.vercel.app/*',
  'http://localhost/*',
  'http://127.0.0.1/*',
];

async function hasBridge(chromeApi, tabId) {
  try {
    const reply = await chromeApi.tabs.sendMessage(tabId, { type: 'SAPA_WA_HEALTH' });
    return reply?.source === 'sapa-wa-extension' && reply.ok === true;
  } catch {
    return false;
  }
}

function summarizeHosts(tabs) {
  const seen = new Set();
  for (const tab of tabs) {
    try {
      if (tab.url) {
        const u = new URL(tab.url);
        seen.add(u.host);
      }
    } catch {
      // Abaikan URL yang tidak terbaca
    }
  }
  return Array.from(seen);
}

export async function checkConnection(chromeApi, { repair = true } = {}) {
  const [waTabs, sapaTabs, activeTabs, storageData] = await Promise.all([
    chromeApi.tabs.query({ url: 'https://web.whatsapp.com/*' }),
    chromeApi.tabs.query({ url: SAPA_TAB_PATTERNS }),
    chromeApi.tabs.query({ active: true, currentWindow: true }),
    chromeApi.storage?.local ? chromeApi.storage.local.get(['lastSentAt', 'lastOrigin']) : Promise.resolve({}),
  ]);

  let sapaCount = 0;
  let repaired = 0;
  let repairFailed = 0;

  for (const tab of sapaTabs.filter((t) => Number.isInteger(t.id))) {
    if (await hasBridge(chromeApi, tab.id)) {
      sapaCount += 1;
      continue;
    }
    if (!repair) continue;
    try {
      await chromeApi.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['content.js'],
      });
      if (await hasBridge(chromeApi, tab.id)) {
        sapaCount += 1;
        repaired += 1;
      } else {
        repairFailed += 1;
      }
    } catch {
      repairFailed += 1;
    }
  }

  const sapaHosts = summarizeHosts(sapaTabs);
  const waDiscardedCount = waTabs.filter((t) => Boolean(t.discarded)).length;
  const activeTab = activeTabs[0];
  let activeHost = null;
  try {
    if (activeTab?.url) activeHost = new URL(activeTab.url).host;
  } catch {
    activeHost = null;
  }

  const ready = sapaCount > 0 && waTabs.length > 0;

  // Perbarui badge ekstensi secara sinkron
  try {
    if (ready) {
      await chromeApi.action.setBadgeText({ text: 'ON' });
      await chromeApi.action.setBadgeBackgroundColor({ color: '#15803D' });
    } else if (sapaTabs.length > 0 || waTabs.length > 0) {
      await chromeApi.action.setBadgeText({ text: '!' });
      await chromeApi.action.setBadgeBackgroundColor({ color: '#D97706' });
    } else {
      await chromeApi.action.setBadgeText({ text: '' });
    }
  } catch {
    // Abaikan jika API action badge tidak tersedia di context test
  }

  return {
    sapaCount,
    sapaTabCount: sapaTabs.length,
    sapaHosts,
    waCount: waTabs.length,
    waDiscardedCount,
    activeHost,
    ready,
    repaired,
    repairFailed,
    lastSentAt: storageData?.lastSentAt || null,
    lastOrigin: storageData?.lastOrigin || null,
  };
}
