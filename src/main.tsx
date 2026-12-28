import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/barlow-semi-condensed/600.css';
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import './styles/tokens.css';
import './styles/global.css';
import { App } from './app/App';
import { Providers } from './app/providers';

// Di mode pengembangan, bersihkan service worker lama agar HMR/POST /api/rpc tidak terganggu.
// Di produksi, hapus worker asing lalu daftarkan /sw.js milik PWA ini.
async function kelolaServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const daftar = await navigator.serviceWorker.getRegistrations();
    if (!import.meta.env.PROD) {
      const kunci = 'buku_servis_sw_bersih';
      const percobaan = Number(sessionStorage.getItem(kunci) || '0');
      if (percobaan >= 3) return;
      const namaCache = 'caches' in window ? await caches.keys() : [];
      if (!daftar.length && !namaCache.length && !navigator.serviceWorker.controller) return;
      await Promise.all(daftar.map((reg) => reg.unregister()));
      await Promise.all(namaCache.map((nama) => caches.delete(nama)));
      sessionStorage.setItem(kunci, String(percobaan + 1));
      if (navigator.serviceWorker.controller) window.location.reload();
      return;
    }

    const asing = daftar.filter((reg) => !reg.active?.scriptURL.endsWith('/sw.js'));
    await Promise.all(asing.map((reg) => reg.unregister()));
    await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  } catch {
    // Abaikan bila storage atau API service worker tidak tersedia.
  }
}

void kelolaServiceWorker();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers>
      <App />
    </Providers>
  </StrictMode>
);
