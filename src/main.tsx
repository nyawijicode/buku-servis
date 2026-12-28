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

// Aplikasi ini tidak mendaftarkan service worker. Bila origin yang sama pernah
// dipakai aplikasi lain, worker lama dapat mencegat POST /api/rpc dan menggagalkan login.
async function bersihkanServiceWorkerLama() {
  if (!('serviceWorker' in navigator)) return;
  const kunci = 'buku_servis_sw_bersih';
  try {
    const percobaan = Number(sessionStorage.getItem(kunci) || '0');
    if (percobaan >= 3) return;
    const daftar = await navigator.serviceWorker.getRegistrations();
    const namaCache = 'caches' in window ? await caches.keys() : [];
    if (!daftar.length && !namaCache.length && !navigator.serviceWorker.controller) return;
    await Promise.all(daftar.map((reg) => reg.unregister()));
    await Promise.all(namaCache.map((nama) => caches.delete(nama)));
    sessionStorage.setItem(kunci, String(percobaan + 1));
    if (navigator.serviceWorker.controller) window.location.reload();
  } catch {
    // Abaikan bila storage atau API service worker tidak tersedia.
  }
}

void bersihkanServiceWorkerLama();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Providers>
      <App />
    </Providers>
  </StrictMode>
);
