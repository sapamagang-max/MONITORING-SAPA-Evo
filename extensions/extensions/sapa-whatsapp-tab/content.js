(() => {
  const allowedOrigins = new Set([
    'https://monitoring-sapa-evo.vercel.app',
    'https://timsapa.vercel.app',
  ])
  const allowedLocalPorts = new Set(['3000', '3001', '5173', '4173', '8080', '8081'])
  const localSapa =
    location.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(location.hostname) &&
    allowedLocalPorts.has(location.port)
  const railwaySapa =
    location.protocol === 'https:' && location.hostname.endsWith('.up.railway.app')

  if (
    window.top === window &&
    (localSapa || railwaySapa || allowedOrigins.has(location.origin)) &&
    !window.__sapaWaBridgeInstalled
  ) {
    window.__sapaWaBridgeInstalled = true
    chrome.runtime.onMessage.addListener((message, _sender, reply) => {
      if (message?.type !== 'SAPA_WA_HEALTH') return false
      reply({ source: 'sapa-wa-extension', ok: true })
      return false
    })
    window.addEventListener('message', async (event) => {
      const data = event.data
      if (
        event.source !== window ||
        event.origin !== location.origin ||
        data?.source !== 'sapa-wa-page' ||
        !['SAPA_WA_PING', 'SAPA_WA_OPEN'].includes(data.type) ||
        typeof data.id !== 'string'
      ) {
        return
      }
      let result
      try {
        result = await chrome.runtime.sendMessage({ type: data.type, url: data.url })
      } catch {
        result = { ok: false, error: 'Koneksi ekstensi terputus. Muat ulang halaman SAPA.' }
      }
      window.postMessage({ source: 'sapa-wa-extension', id: data.id, ...result }, location.origin)
    })
  }
})()
