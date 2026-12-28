# Buku Servis

Pencatatan perawatan dan konsumsi BBM motor/mobil: React + Vite (PWA) di Vercel, database Google Spreadsheet, foto nota di Google Drive, dan OCR lewat Google Apps Script.

## Fitur Utama

- **Servis & Scan Nota OCR**: catat servis manual atau unggah foto nota untuk dibaca otomatis oleh Drive OCR, dengan tombol cepat *Setujui semua* atau cek per kolom.
- **Riwayat & Konsumsi BBM**: catat pengisian BBM dengan odometer sebelumnya otomatis (dari pengisian BBM terakhir atau data servis), hitung liter otomatis dari nominal & harga BBM, perbandingan rasio **`1:X`** (`km/L`) beserta status **Irit / Normal / Boros**, upload nota, filter, konfigurasi harga BBM (`Pertalite`, `Pertamax`, `Solar`, `Dexlite`, dll.), serta cetak PDF.
- **Unit Kendaraan**: kelola motor/mobil lengkap dengan jenis BBM dan status aktif/nonaktif.
- **Jadwal Servis**: pemantauan unit yang mendekati atau melewati interval servis rutin (km / hari).
- **Laporan & Cetak PDF**: ringkasan biaya per unit dan per kategori dengan ekspor PDF sesuai filter.
- **PWA & Responsif**: dapat di-install ke layar utama HP/desktop (`public/manifest.webmanifest` & `public/sw.js`), sidebar desktop yang bisa disembunyikan, serta bottom bar mobile (`Servis · Unit · + Catat · Laporan · BBM`).

## Arsitektur

```
Browser (React) ──POST /api/rpc (cookie HttpOnly)──> Vercel Function (api/rpc.ts)
                                                      │ HTTPS POST + API_SECRET
                                                      v
                                             Google Apps Script Web App
                                             ├── Google Sheets (database)
                                             ├── Google Drive (foto nota privat)
                                             └── Drive OCR (baca teks nota)
```

`APPS_SCRIPT_URL` dan `API_SECRET` **hanya** di environment variables Vercel (tanpa prefix `VITE_`). Browser tidak pernah menerima rahasia tersebut.

## 1. Siapkan Google Spreadsheet dan Apps Script

Panduan lengkap ada di [`apps-script/README.md`](apps-script/README.md). Ringkasnya:

1. Upload `database_perawatan_kendaraan_dummy.xlsx` ke Drive, buka dengan **Save as Google Sheets**, salin `SPREADSHEET_ID` dari URL. Biarkan akses **Restricted**.
2. Buat project baru di https://script.google.com, salin isi `Code.gs`, `auth.gs`, `repo.gs`, `ocr.gs`, `parser.gs` ke file dengan nama sama, dan ganti `appsscript.json`.
3. Aktifkan **Drive API v3** di **Services**.
4. Isi **Script Properties**: `API_SECRET` (acak, minimal 32 karakter) dan `SPREADSHEET_ID`.
5. Jalankan `pasangTriggerHarian` sekali dan izinkan akses (membersihkan draft nota > 24 jam + sesi kedaluwarsa).
6. **Deploy → New deployment → Web app**: *Execute as: Me*, *Who has access: Anyone*. Salin URL `/exec`.

Akun awal dari sheet `users`:

| username | password_awal | role |
|---|---|---|
| admin | `Servis#Rawat-2026` | admin |
| operator | `Servis#Operator-2026` | operator |

Pada login pertama `password_awal` dikosongkan dan diganti `salt` + `password_hash` (SHA-256, 1.200 iterasi). Jika kolom `password_awal` di sheet sudah Anda ubah, gunakan isi kolom tersebut sebagai password. Reset password: isi `password_awal` dengan password baru, kosongkan `password_hash` dan `salt`.

## 2. Deploy ke Vercel

1. Import folder proyek ini ke Vercel (framework otomatis terdeteksi sebagai Vite; build command `npm run build`, output `dist`).
2. Di **Project Settings → Environment Variables**, tambahkan:
   - `APPS_SCRIPT_URL` = URL Web App `/exec` dari langkah 1
   - `API_SECRET` = nilai yang **sama persis** dengan Script Properties `API_SECRET`
3. Deploy. `vercel.json` sudah mengatur rewrite SPA dan `maxDuration: 60` untuk `api/rpc.ts`.

### CI/CD otomatis (GitHub Actions → Vercel)

Workflow [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) menjalankan `npm test`, `npm run typecheck`, dan `npm run build` di setiap push/PR, lalu otomatis deploy ke Vercel setiap ada push ke branch `main` atau `master`.

Tambahkan 3 **Repository Secrets** di GitHub (**Settings → Secrets and variables → Actions**):
1. `VERCEL_TOKEN` — buat di Vercel (**Account Settings → Tokens**).
2. `VERCEL_ORG_ID` & `VERCEL_PROJECT_ID` — jalankan `npx vercel link` sekali di folder proyek lalu salin nilainya dari `.vercel/project.json` (folder `.vercel` otomatis diabaikan `.gitignore`).

*(Jika sudah menghubungkan repo GitHub langsung di dashboard Vercel, cukup aktifkan hanya job `ci` atau biarkan Vercel Git Integration yang deploy otomatis tanpa perlu 3 secret di atas.)*

## Pengembangan lokal

1. Isi `APPS_SCRIPT_URL` dan `API_SECRET` di `.env.local` (atau `.env`) dengan nilai yang sama seperti Script Properties; contoh ada di `.env.example`.
2. Jalankan `npm run dev`. Skrip ini menyalakan **proxy lokal** di `http://127.0.0.1:3000` (`scripts/dev-proxy.mjs`, logika sama dengan `api/rpc.ts`) **dan** Vite di `http://localhost:5173`. Proxy lokal membaca cookie `HttpOnly` yang sama, jadi login dan seluruh `/api/rpc` berfungsi tanpa Vercel.
3. Alternatif: jalankan `npm run dev:api` dan `npx vite` di terminal terpisah. Port proxy bisa diubah lewat `DEV_PROXY_PORT` (Vite mengikuti otomatis), atau arahkan Vite ke proxy lain dengan `DEV_PROXY_TARGET`.

> Di mode pengembangan (`npm run dev`), service worker otomatis dibersihkan agar HMR dan `POST /api/rpc` tidak terganggu. Service worker PWA (`public/sw.js`) hanya aktif pada build produksi (`npm run build` / Vercel) dan tidak pernah men-cache `/api/*`. Bila di `localhost:5173` masih muncul error `sw.js` dari aplikasi lama, hapus manual lewat DevTools → **Application → Service Workers → Unregister** (atau *Clear site data*), lalu muat ulang.

### Login gagal meski username/password benar

1. Periksa tab `users` di Google Spreadsheet: baris `admin`/`operator` harus ber-`status` `Aktif`, dan `password_awal` harus terisi (`Servis#Rawat-2026` / `Servis#Operator-2026`).
2. Bila `password_awal` sudah kosong dan `password_hash` + `salt` terisi, akun sudah pernah aktivasi. Untuk reset: isi `password_awal` dengan password baru, lalu **kosongkan** `password_hash` dan `salt`.
3. Setelah 5 kali gagal, akun dikunci 15 menit di CacheService. Untuk membuka lebih cepat, jalankan fungsi `bersihkanLockoutLogin()` sekali di editor Apps Script (**Run**), lalu coba login lagi.
4. Setiap kali mengubah file `.gs`, salin ke project Apps Script lalu **Deploy → Manage deployments → Edit → Version: New version → Deploy** agar URL `/exec` memakai kode terbaru.
5. Bila muncul `Terjadi kesalahan pada server. Coba lagi.`, buka editor Apps Script → **Executions** → klik `doPost` yang gagal dan lihat baris `Buku Servis error ...`:
   - `SyntaxError: Unexpected end of JSON input` / `doPost menerima body kosong`: request datang tanpa isi (service worker lama, atau proxy yang belum diperbarui). Bersihkan service worker + *Clear site data*, pastikan menjalankan `npm run dev` versi terbaru atau deploy ulang `api/rpc.ts` di Vercel.
   - Error lain pada `writeRowByHeader_` / `insertRowByHeader_`: periksa izin tulis dan header sheet `users`, `sessions`, `log_aktivitas`.
   - Untuk melihat pesan error asli langsung di balasan API (saat debug saja), jalankan `diagnosaLogin()` di editor Apps Script dan/atau tambahkan Script Property `DEBUG_API = 1`, deploy versi baru, lalu hapus property tersebut setelah selesai.
6. Uji koneksi langsung tanpa browser:
   ```bash
   curl -X POST http://127.0.0.1:3000/api/rpc -H "Content-Type: application/json" \
     -d '{"action":"auth.login","payload":{"username":"admin","password":"Servis#Rawat-2026"}}'
   ```
   Balasan `{"ok":true,"data":{...}}` berarti backend dan kredensial cocok; bila masih `UNAUTHORIZED`, masalah ada pada isi baris `users` atau lockout.

## 3. Verifikasi sebelum dipakai

```bash
npm ci
npm test
npm run typecheck
npm run build
```

Setelah deploy, uji di HP dan desktop:

- Login pertama (`admin`) mengosongkan `password_awal` di sheet `users`.
- Catat transaksi manual, tekan Simpan dua kali cepat → hanya satu baris `transaksi` (`request_id` idempoten).
- Pilih foto dari galeri HP → kamera tidak otomatis terbuka; Periksa nota wajib diperiksa sebelum Simpan.
- Tutup layar Periksa nota tanpa menyimpan → tidak ada baris `transaksi` baru (draft dibersihkan).
- Nota buram → OCR gagal, foto tetap tersimpan, form kosong bisa diisi manual.
- Lampirkan foto ke transaksi manual → isian form tidak berubah.
- Unit `Tidak Aktif` tidak muncul di form baru, tetapi tetap muncul di filter riwayat/laporan.
- Total PDF sama dengan total di layar untuk filter yang sama.
- Login `operator`, coba `transactions.cancel` → ditolak `FORBIDDEN`.
- Aktifkan `prefers-reduced-motion` → seluruh fitur tetap berfungsi tanpa gerak.

## Struktur

```
.github/workflows/        CI/CD GitHub Actions (test, typecheck, build, deploy Vercel)
api/rpc.ts                proxy Vercel (cookie + API_SECRET)
apps-script/              backend Apps Script (Code, auth, repo, ocr, parser, appsscript.json)
public/                   ikon PWA, manifest.webmanifest, sw.js
src/app/                  router, layout, providers
src/features/             auth, vehicles, transactions, fuel, schedule, receipts, reports, categories
src/components/           komponen UI bersama
src/lib/                  api, format, filter, image, pdf, schemas, types, motion
src/styles/               tokens.css, global.css
tests/                    pengujian unit & kontrak backend (Vitest)
```
