import { checkConnection } from './popupStatus.js';

const versionEl = document.getElementById('ext-version');
const statusHero = document.getElementById('connection-status');
const statusBadgeText = document.getElementById('status-badge-text');
const lastActivityEl = document.getElementById('last-activity');
const titleEl = document.getElementById('connection-title');
const descEl = document.getElementById('connection-description');

const sapaCard = document.getElementById('sapa-card');
const sapaHostEl = document.getElementById('sapa-host');
const sapaStatusEl = document.getElementById('sapa-status');
const openSapaBtn = document.getElementById('open-sapa-button');

const waCard = document.getElementById('wa-card');
const waHostEl = document.getElementById('wa-host');
const waStatusEl = document.getElementById('whatsapp-status');
const openWaBtn = document.getElementById('open-wa-button');

const helpBox = document.getElementById('connection-help');
const helpText = document.getElementById('connection-help-text');
const refreshBtn = document.getElementById('refresh-button');

let checking = false;

if (versionEl && chrome.runtime?.getManifest) {
  versionEl.textContent = `v${chrome.runtime.getManifest().version}`;
}

function formatClockWib(ts) {
  if (!ts) return '';
  try {
    return (
      'Terakhir kirim ' +
      new Intl.DateTimeFormat('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Jakarta',
      }).format(new Date(ts)) +
      ' WIB'
    );
  } catch {
    return '';
  }
}

async function refresh() {
  if (checking) return;
  checking = true;
  refreshBtn.disabled = true;
  statusHero.dataset.state = 'checking';
  statusBadgeText.textContent = 'Memeriksa';
  titleEl.textContent = 'Memeriksa koneksi tab…';

  try {
    const result = await checkConnection(chrome, { repair: true });

    sapaCard.dataset.ready = result.sapaCount > 0 ? 'true' : 'false';
    waCard.dataset.ready = result.waCount > 0 ? 'true' : 'false';

    if (result.sapaCount > 0) {
      sapaStatusEl.textContent = `Aktif (${result.sapaCount} tab)`;
      sapaHostEl.textContent = result.sapaHosts.length
        ? result.sapaHosts.join(', ')
        : 'Tab SAPA terhubung';
      openSapaBtn.textContent = 'Fokuskan Monitoring';
    } else if (result.sapaTabCount > 0) {
      sapaStatusEl.textContent = 'Perlu Refresh';
      sapaHostEl.textContent = result.sapaHosts.join(', ') || 'Tab SAPA ditemukan';
      openSapaBtn.textContent = 'Fokuskan Monitoring';
    } else {
      sapaStatusEl.textContent = 'Belum Terbuka';
      sapaHostEl.textContent = 'Monitoring Railway / Vercel / Localhost belum terbuka';
      openSapaBtn.textContent = 'Buka Monitoring';
    }

    if (result.waCount > 0) {
      waStatusEl.textContent =
        result.waDiscardedCount === result.waCount
          ? `${result.waCount} Tab (Tidur)`
          : `Siap (${result.waCount} tab)`;
      waHostEl.textContent =
        result.waDiscardedCount === result.waCount
          ? 'Tab WhatsApp Web sedang idle — akan diaktifkan otomatis saat kirim'
          : 'web.whatsapp.com siap menerima draf pesan';
      openWaBtn.textContent = 'Fokuskan WhatsApp';
    } else {
      waStatusEl.textContent = 'Belum Terbuka';
      waHostEl.textContent = 'web.whatsapp.com belum ditemukan di profil Chrome ini';
      openWaBtn.textContent = 'Buka WhatsApp Web';
    }

    lastActivityEl.textContent = formatClockWib(result.lastSentAt);

    if (result.ready) {
      statusHero.dataset.state = 'ready';
      statusBadgeText.textContent = 'Terhubung';
      titleEl.textContent = 'Siap Kirim Pesan ke WhatsApp Web';
      descEl.textContent = result.repaired
        ? `Jembatan pada ${result.repaired} tab SAPA berhasil dipulihkan otomatis. Silakan klik "Kirim Lewat Ekstensi" di Monitoring.`
        : 'Monitoring SAPA & WhatsApp Web sudah terhubung. Draf chat langsung masuk ke tab WhatsApp tanpa membuka tab baru.';
      helpBox.hidden = true;
    } else {
      statusHero.dataset.state = 'waiting';
      statusBadgeText.textContent = 'Perlu Tindakan';
      if (!result.sapaTabCount) {
        titleEl.textContent = 'Tab Monitoring SAPA Belum Terdeteksi';
        descEl.textContent = result.activeHost
          ? `Tab aktif sekarang: ${result.activeHost}. Pastikan Anda membuka Monitoring SAPA di profil Chrome yang sama.`
          : 'Buka website Monitoring SAPA pada profil Chrome ini, lalu klik tombol periksa ulang.';
        helpText.textContent =
          '1. Klik "Fokus / Buka Monitoring" di atas.\n' +
          '2. Jika memakai domain khusus di luar *.up.railway.app / vercel.app / localhost, hubungi admin untuk didaftarkan ke ekstensi.';
      } else if (!result.sapaCount) {
        titleEl.textContent = 'Penghubung Halaman SAPA Perlu Disegarkan';
        descEl.textContent =
          'Tab Monitoring ditemukan, tetapi skrip jembatan belum merespons (biasanya setelah update ekstensi).';
        helpText.textContent =
          '1. Muat ulang (Ctrl+R / Cmd+R) tab Monitoring SAPA.\n' +
          '2. Klik kanan ikon ekstensi -> "Ini dapat membaca dan mengubah data situs" -> pilih "Di semua situs terdaftar".';
      } else {
        titleEl.textContent = 'Tab WhatsApp Web Belum Terbuka';
        descEl.textContent =
          'Portal SAPA sudah siap, tinggal buka dan login web.whatsapp.com di profil Chrome yang sama.';
        helpText.textContent =
          '1. Klik tombol "Buka WhatsApp Web" di kartu WhatsApp Web.\n' +
          '2. Tunggu chat WhatsApp selesai dimuat, lalu kembali ke Monitoring SAPA.';
      }
      helpBox.hidden = false;
    }
  } catch {
    statusHero.dataset.state = 'error';
    statusBadgeText.textContent = 'Gangguan';
    titleEl.textContent = 'Gagal Memeriksa Status Ekstensi';
    descEl.textContent = 'Coba muat ulang ekstensi atau buka ulang popup ini.';
    helpText.textContent =
      'Buka chrome://extensions lalu tekan tombol Muat Ulang pada ekstensi SAPA • Gunakan Tab WhatsApp.';
    helpBox.hidden = false;
  } finally {
    checking = false;
    refreshBtn.disabled = false;
  }
}

openSapaBtn.addEventListener('click', async () => {
  openSapaBtn.disabled = true;
  try {
    await chrome.runtime.sendMessage({ type: 'SAPA_WA_OPEN_MONITORING' });
    await refresh();
  } finally {
    openSapaBtn.disabled = false;
  }
});

openWaBtn.addEventListener('click', async () => {
  openWaBtn.disabled = true;
  try {
    await chrome.runtime.sendMessage({ type: 'SAPA_WA_FOCUS_OR_OPEN_WA' });
    await refresh();
  } finally {
    openWaBtn.disabled = false;
  }
});

refreshBtn.addEventListener('click', refresh);
refresh();
