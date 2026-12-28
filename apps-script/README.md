# Backend Google Apps Script — Buku Servis

## 1. Siapkan spreadsheet

1. Upload `database_perawatan_kendaraan_dummy.xlsx` ke Google Drive, lalu buka dengan **Save as Google Sheets**.
2. Salin ID dari URL: `https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/edit`.
3. Biarkan akses spreadsheet **Restricted** (hanya pemilik). Jangan ubah nama sheet atau judul kolom baris 1.
4. Siapkan folder privat di Drive untuk foto nota (opsional: sistem membuat folder `Nota Buku Servis` otomatis pada upload pertama, lalu menyimpan ID-nya di sheet `pengaturan` → `drive_folder_nota_id`).

## 2. Pasang skrip

1. Buka https://script.google.com → **New project**.
2. Salin isi semua file `.gs` ke file-file dengan nama yang sama di editor Apps Script (`Code.gs`, `auth.gs`, `repo.gs`, `ocr.gs`, `parser.gs`).
3. Ganti isi `appsscript.json` (aktifkan **Show appsscript.json** di Project Settings) dengan file `appsscript.json` di folder ini.
4. Di **Services**, tambahkan **Drive API** (v3).
5. Di **Project Settings → Script Properties**, tambahkan:
   - `API_SECRET`: string acak panjang (minimal 32 karakter, bukan nilai yang sama dengan di frontend)
   - `SPREADSHEET_ID`: ID spreadsheet dari langkah 1
6. Jalankan fungsi `pasangTriggerHarian` sekali (untuk menghapus draft nota > 24 jam dan sesi kedaluwarsa), lalu izinkan akses saat diminta.

## 3. Deploy Web App

**Deploy → New deployment → Web app**
- Execute as: **Me**
- Who has access: **Anyone**

Salin URL `/exec` sebagai `APPS_SCRIPT_URL` di environment variables Vercel. Nilai `API_SECRET` juga diisi di Vercel. Keduanya **tidak** boleh memakai prefix `VITE_`.

## 4. Akun awal

Akun sudah ada di sheet `users`:

| username | password_awal | role |
|---|---|---|
| admin | `Servis#Rawat-2026` | admin |
| operator | `Servis#Operator-2026` | operator |

Pada login pertama, `password_awal` dicocokkan, diubah menjadi `salt` + `password_hash` (SHA-256, 1.200 iterasi), lalu kolom `password_awal` dikosongkan otomatis. Untuk reset password: isi `password_awal` dengan password baru dan kosongkan `password_hash` serta `salt`.

## 5. Catatan OCR

`ocr.gs` mengimpor foto ke Google Docs sementara dengan `ocrLanguage` dari `pengaturan` (`ocr_bahasa = id`) memakai Drive API v3, membaca teks via `files.export(..., 'text/plain')`, lalu menghapus dokumen sementara tersebut. Foto asli tetap tersimpan di folder privat. Jika OCR gagal, status `Gagal` dicatat dan form dibuka kosong untuk diisi manual.

Teks hasil OCR diurai oleh `parser.gs` dan **tidak pernah** langsung disimpan sebagai transaksi; pengguna wajib memeriksa dan menekan "Simpan transaksi".
