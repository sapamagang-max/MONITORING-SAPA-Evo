const ALLOWED_ORIGINS = new Set([
  'https://monitoring-sapa-evo.vercel.app',
  'https://timsapa.vercel.app',
])
const ALLOWED_LOCAL_PORTS = new Set(['3000', '3001', '5173', '4173', '8080', '8081'])
const SAPA_TAB_PATTERNS = [
  'https://*.up.railway.app/*',
  'https://monitoring-sapa-evo.vercel.app/*',
  'https://timsapa.vercel.app/*',
  'http://localhost:3000/*',
  'http://localhost:3001/*',
  'http://localhost:8080/*',
  'http://localhost:8081/*',
  'http://localhost:5173/*',
  'http://localhost:4173/*',
  'http://127.0.0.1:3000/*',
  'http://127.0.0.1:3001/*',
  'http://127.0.0.1:8080/*',
  'http://127.0.0.1:8081/*',
  'http://127.0.0.1:5173/*',
  'http://127.0.0.1:4173/*',
]

const allowedSender = (raw) => {
  try {
    const url = new URL(raw)
    if (ALLOWED_ORIGINS.has(url.origin)) return true
    if (url.protocol === 'https:' && url.hostname.endsWith('.up.railway.app')) return true
    return (
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1'].includes(url.hostname) &&
      ALLOWED_LOCAL_PORTS.has(url.port)
    )
  } catch {
    return false
  }
}

// Restore the bridge in tabs that were open before installation or update.
async function reconnectOpenSapaTabs() {
  const tabs = await chrome.tabs.query({ url: SAPA_TAB_PATTERNS })
  await Promise.allSettled(
    tabs
      .filter((tab) => Number.isInteger(tab.id))
      .map((tab) =>
        chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] })
      )
  )
}
chrome.runtime.onInstalled.addListener(() => {
  reconnectOpenSapaTabs().catch(() => {})
})
chrome.runtime.onStartup.addListener(() => {
  reconnectOpenSapaTabs().catch(() => {})
})

// Serialize requests so two quick clicks cannot race to select different tabs.
let pending = Promise.resolve()
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!allowedSender(sender.url) || sender.frameId !== 0) return false

  if (message?.type === 'SAPA_WA_PING') {
    chrome.tabs
      .query({ url: 'https://web.whatsapp.com/*' })
      .then((tabs) => reply({ ok: true, waTabOpen: tabs.length > 0, version: chrome.runtime.getManifest().version }))
      .catch(() => reply({ ok: true, waTabOpen: false }))
    return true
  }

  if (message?.type !== 'SAPA_WA_OPEN') return false
  pending = pending
    .catch(() => {})
    .then(async () => {
      try {
        const url = new URL(message.url)
        if (url.origin !== 'https://web.whatsapp.com' || !['/', '/send'].includes(url.pathname)) {
          throw new Error('Alamat WhatsApp tidak valid.')
        }
        if (url.pathname === '/send' && !/^62\d{8,14}$/.test(url.searchParams.get('phone') || '')) {
          throw new Error('Nomor WhatsApp tidak valid (gunakan awalan 62 / 08).')
        }
        const tabs = await chrome.tabs.query({ url: 'https://web.whatsapp.com/*' })
        tabs.sort(
          (a, b) =>
            Number(b.windowId === sender.tab?.windowId) - Number(a.windowId === sender.tab?.windowId) ||
            Number(b.active) - Number(a.active) ||
            (b.lastAccessed || 0) - (a.lastAccessed || 0)
        )
        const target = tabs[0]
        if (!target) {
          throw new Error('Buka dan login WhatsApp Web terlebih dahulu di browser ini, lalu coba lagi.')
        }
        await chrome.tabs.update(target.id, {
          ...(url.pathname === '/send' ? { url: url.href } : {}),
          active: true,
        })
        await chrome.windows.update(target.windowId, { focused: true })
        reply({ ok: true })
      } catch (error) {
        reply({ ok: false, error: error.message })
      }
    })
  return true
})
