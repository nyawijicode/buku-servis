/**
 * ocr.gs — penyimpanan foto nota di folder privat Google Drive dan pembacaan teks.
 * Satu-satunya tempat yang berhubungan dengan mesin OCR, agar bisa diganti
 * tanpa mengubah layar atau logika transaksi.
 * Membutuhkan Advanced Service Drive API v3.
 */

function ocrGetFolderId_() {
  var id = getSetting_('drive_folder_nota_id');
  if (id) return id;

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    id = getSetting_('drive_folder_nota_id');
    if (id) return id;
    var folder = Drive.Files.create({
      name: 'Nota Buku Servis',
      mimeType: 'application/vnd.google-apps.folder'
    });
    setSetting_('drive_folder_nota_id', folder.id);
    return folder.id;
  } finally {
    lock.releaseLock();
  }
}

function ocrSimpanFoto_(blob, namaFile) {
  var folderId = ocrGetFolderId_();
  var file = Drive.Files.create(
    { name: namaFile, parents: [folderId] },
    blob
  );
  return file.id;
}

function ekstrakTeksEkspor_(ekspor) {
  if (ekspor === null || ekspor === undefined) return '';
  if (typeof ekspor === 'string') return ekspor.trim();
  if (typeof ekspor.getDataAsString === 'function') {
    return String(ekspor.getDataAsString() || '').trim();
  }
  if (typeof ekspor.getBlob === 'function') {
    return String(ekspor.getBlob().getDataAsString() || '').trim();
  }
  return String(Utilities.newBlob(ekspor, 'text/plain').getDataAsString() || '').trim();
}

function ekstrakDariHttp200_(err) {
  var pesan = err && err.message ? String(err.message) : String(err || '');
  var m = pesan.match(/(?:Kode Respons|Response Code)\s*:\s*200\.\s*(?:Pesan|Message)\s*:\s*([\s\S]*)$/i);
  return m ? m[1].trim() : null;
}

function ocrGeminiVision_(blob) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (!apiKey) return '';
  var model = PropertiesService.getScriptProperties().getProperty('GEMINI_MODEL') || 'gemini-3.5-flash-lite';
  var url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
    encodeURIComponent(model) + ':generateContent?key=' + encodeURIComponent(apiKey);
  var prompt = [
    'Transkripsikan foto nota bengkel atau struk SPBU Indonesia ini (termasuk tulisan tangan sambung/kursif) secara akurat.',
    'ATURAN KETAT:',
    '1. Baca tulisan apa adanya sesuai yang tertulis di nota. JANGAN mengarang atau mengganti dengan kata umum seperti "Filter" atau "Coolant" jika tidak tertulis.',
    '2. Angka di kolom kanan nota bengkel (seperti 240.000, 90.000, 130.000, 45.000) adalah HARGA TOTAL BARIS tersebut, BUKAN harga satuan yang perlu dikali lagi.',
    '3. Jika tulisan item menyebut takaran/volume seperti "1 1/2 liter ...", "2 liter ...", masukkan takaran itu ke dalam "nama_item" dan tetap isi "qty": 1 agar qty * harga_satuan tidak menjadi ganda.',
    '4. Hanya isi "qty" > 1 jika nota secara eksplisit mencantumkan harga satuan x jumlah dan hasil kalinya sama dengan harga di kanan.',
    '5. Pastikan semua nominal rupiah berupa angka penuh tanpa titik/koma (contoh: 240.000 -> 240000, 90.000 -> 90000, 505.000 -> 505000) dan jumlah seluruh item cocok dengan total nota.',
    '',
    'Kembalikan HANYA JSON valid tanpa markdown dengan struktur persis:',
    '{',
    '  "tanggal": "YYYY-MM-DD atau kosong jika tidak jelas",',
    '  "bengkel": "nama bengkel / SPBU lengkap sesuai kop nota",',
    '  "no_nota": "nomor nota jika ada",',
    '  "odometer": "angka kilometer bulat tanpa titik jika ada",',
    '  "total_nota": angka_total_rupiah_atau_null,',
    '  "jenis_bbm": "Pertalite/Pertamax/Solar/Dexlite jika struk SPBU atau kosong",',
    '  "harga_per_liter": angka_atau_null,',
    '  "liter": angka_desimal_atau_null,',
    '  "items": [',
    '    { "nama_item": "teks item sesuai tulisan di nota", "qty": 1, "satuan": "pcs/liter/set", "harga_satuan": 0 }',
    '  ]',
    '}'
  ].join('\n');

  var body = {
    contents: [{
      parts: [
        { text: prompt },
        {
          inline_data: {
            mime_type: blob.getContentType() || 'image/jpeg',
            data: Utilities.base64Encode(blob.getBytes())
          }
        }
      ]
    }],
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json'
    }
  };

  var res = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(body),
    muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200) {
    throw new Error('Gemini API (' + res.getResponseCode() + '): ' + res.getContentText().slice(0, 200));
  }
  var json = JSON.parse(res.getContentText());
  var teks = json && json.candidates && json.candidates[0] &&
    json.candidates[0].content && json.candidates[0].content.parts &&
    json.candidates[0].content.parts[0] && json.candidates[0].content.parts[0].text;
  if (!teks) return '';
  var bersih = String(teks).replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
  var parsed = JSON.parse(bersih);
  parsed.__gemini = true;
  return JSON.stringify(parsed);
}

function ocrBacaTeks_(blob, namaFile) {
  var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
  if (apiKey) {
    try {
      var hasilGemini = ocrGeminiVision_(blob);
      if (hasilGemini) return hasilGemini;
    } catch (err) {
      console.warn('Gemini OCR gagal, lanjut ke Drive OCR: ' + (err && err.message ? err.message : err));
    }
  }

  var bahasa = getSetting_('ocr_bahasa') || 'id';
  var doc = null;
  try {
    doc = Drive.Files.create(
      {
        name: 'OCR ' + namaFile,
        mimeType: 'application/vnd.google-apps.document'
      },
      blob,
      { ocrLanguage: bahasa }
    );
    try {
      var ekspor = Drive.Files.export(doc.id, 'text/plain', { alt: 'media' });
      return ekstrakTeksEkspor_(ekspor);
    } catch (exportErr) {
      // Pada Drive API v3 Apps Script, respons HTTP 200 text/plain sering dilempar
      // sebagai HttpResponseException dengan isi teks berada setelah "Pesan:/Message:".
      var teks200 = ekstrakDariHttp200_(exportErr);
      if (teks200 !== null) return teks200;
      throw exportErr;
    }
  } finally {
    if (doc && doc.id) {
      try { Drive.Files.remove(doc.id); } catch (err) { console.warn('Gagal menghapus dokumen OCR sementara: ' + err); }
    }
  }
}

// Jalankan manual dari editor Apps Script untuk menguji OCR pada nota terakhir di sheet nota.
function diagnosaOcr() {
  var t = readTable_('nota');
  if (!t.rows.length) {
    Logger.log('Belum ada nota di sheet nota.');
    return 'Belum ada nota.';
  }
  var r = t.rows[t.rows.length - 1];
  var fileId = String(r.drive_file_id || '');
  var info = [
    'nota_id=' + r.nota_id,
    'ocr_status_lama=' + r.ocr_status,
    'panjang_teks_lama=' + String(r.ocr_teks_mentah || '').length,
    'drive_file_id=' + fileId
  ];
  try {
    var blob = DriveApp.getFileById(fileId).getBlob();
    var teks = ocrBacaTeks_(blob, String(r.nama_file || 'nota.jpg'));
    info.push('ocr_baru=OK');
    info.push('panjang_teks_baru=' + teks.length);
    info.push('teks_mentah:\n' + teks.slice(0, 1000));
    info.push('parsed=' + JSON.stringify(parseReceiptText(teks, categoriesList_())));
  } catch (err) {
    info.push('ocr_baru=GAGAL — ' + (err && err.stack ? err.stack : err));
  }
  var hasil = info.join('\n');
  Logger.log(hasil);
  return hasil;
}

function ocrAmbilFoto_(driveFileId) {
  var blob = DriveApp.getFileById(driveFileId).getBlob();
  return {
    base64: Utilities.base64Encode(blob.getBytes()),
    mime_type: blob.getContentType(),
    nama_file: blob.getName()
  };
}

function ocrHapusFoto_(driveFileId) {
  if (!driveFileId) return;
  try {
    Drive.Files.remove(driveFileId);
  } catch (err) {
    console.warn('Gagal menghapus foto nota di Drive: ' + err);
  }
}
