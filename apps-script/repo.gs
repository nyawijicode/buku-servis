/**
 * repo.gs — akses sheet berdasarkan nama header, aturan tulis, dan logika bisnis.
 * Semua penulisan memakai LockService. Baris transaksi ditulis terakhir setelah
 * detail_transaksi agar pembacaan tidak pernah menemukan induk tanpa anak.
 */

var PESAN_SERVER_ = 'Terjadi kesalahan pada server. Coba lagi.';
var DB_ = null;

function apiFail_(code, message) {
  throw { __apiError: true, code: code, message: message };
}

function getDb_() {
  if (!DB_) {
    var id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
    if (!id) throw new Error('SPREADSHEET_ID belum diatur di Script Properties');
    DB_ = SpreadsheetApp.openById(id);
  }
  return DB_;
}

function getSetting_(kunci) {
  var t = readTable_('pengaturan');
  for (var i = 0; i < t.rows.length; i++) {
    if (t.rows[i].kunci === kunci) return String(t.rows[i].nilai || '').trim();
  }
  return '';
}

function setSetting_(kunci, nilai) {
  var t = readTable_('pengaturan');
  for (var i = 0; i < t.rows.length; i++) {
    if (t.rows[i].kunci === kunci) {
      writeRowByHeader_('pengaturan', t.rowNumbers[i], { nilai: nilai });
      return;
    }
  }
  insertRowByHeader_('pengaturan', { kunci: kunci, nilai: nilai, keterangan: 'Diisi sistem' });
}

function zonaWaktu_() {
  return getSetting_('zona_waktu') || 'Asia/Jakarta';
}

function isoWaktu_(tanggal) {
  return Utilities.formatDate(tanggal || new Date(), zonaWaktu_(), "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function hariIniIso_() {
  return Utilities.formatDate(new Date(), zonaWaktu_(), 'yyyy-MM-dd');
}

function denganLock_(fn) {
  return withWriteLock_(fn);
}

function withWriteLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(45000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function headerSheet_(sheetName) {
  var sheet = getDb_().getSheetByName(sheetName);
  if (!sheet) throw new Error('Sheet tidak ditemukan: ' + sheetName);
  var jumlahKolom = sheet.getLastColumn();
  if (jumlahKolom < 1) throw new Error('Header sheet kosong: ' + sheetName);
  var header = sheet.getRange(1, 1, 1, jumlahKolom).getValues()[0]
    .map(function (h) { return String(h || '').trim(); });
  // Kolom berformat kosong di ujung sheet tidak dianggap sebagai kolom data.
  while (header.length && !header[header.length - 1]) header.pop();
  if (!header.length) throw new Error('Header sheet kosong: ' + sheetName);
  return { sheet: sheet, header: header };
}

function readTable_(sheetName) {
  var info = headerSheet_(sheetName);
  var terakhir = Math.max(info.sheet.getLastRow(), 1);
  var values = terakhir > 1 ? info.sheet.getRange(2, 1, terakhir - 1, info.header.length).getValues() : [];
  var rows = [];
  var rowNumbers = [];
  for (var i = 0; i < values.length; i++) {
    var barisKosong = true;
    var obj = {};
    for (var j = 0; j < info.header.length; j++) {
      var val = values[i][j];
      if (val !== '' && val !== null && val !== undefined) barisKosong = false;
      obj[info.header[j]] = val;
    }
    if (!barisKosong) {
      rows.push(obj);
      rowNumbers.push(i + 2);
    }
  }
  return { header: info.header, rows: rows, rowNumbers: rowNumbers };
}

function amankanTeks_(val) {
  if (typeof val === 'string' && /^[=+\-@]/.test(val)) return "'" + val;
  return val;
}

function susunBaris_(header, obj) {
  return header.map(function (kolom) {
    if (!kolom || !Object.prototype.hasOwnProperty.call(obj, kolom)) return '';
    var nilai = amankanTeks_(obj[kolom]);
    return nilai === null || nilai === undefined ? '' : nilai;
  });
}

function cariBarisKosong_(info, batas) {
  var mulai = 2;
  var jumlah = Math.max(batas - mulai + 1, 1);
  var kolomA = info.sheet.getRange(mulai, 1, jumlah, 1).getValues();
  for (var i = 0; i < kolomA.length; i++) {
    if (kolomA[i][0] === '' || kolomA[i][0] === null) return mulai + i;
  }
  return mulai + jumlah;
}

function writeRowByHeader_(sheetName, rowNumber, obj) {
  var info = headerSheet_(sheetName);
  var saatIni = info.sheet.getRange(rowNumber, 1, 1, info.header.length).getValues()[0];
  var gabung = {};
  for (var i = 0; i < info.header.length; i++) {
    if (Object.prototype.hasOwnProperty.call(obj, info.header[i])) {
      gabung[info.header[i]] = obj[info.header[i]];
    } else {
      gabung[info.header[i]] = saatIni[i];
    }
  }
  info.sheet.getRange(rowNumber, 1, 1, info.header.length).setValues([susunBaris_(info.header, gabung)]);
}

function insertRowByHeader_(sheetName, obj) {
  var info = headerSheet_(sheetName);
  var baris = cariBarisKosong_(info, Math.max(info.sheet.getLastRow() + 1, 501));
  info.sheet.getRange(baris, 1, 1, info.header.length).setValues([susunBaris_(info.header, obj)]);
  return baris;
}

function clearRow_(sheetName, rowNumber) {
  var info = headerSheet_(sheetName);
  info.sheet.getRange(rowNumber, 1, 1, info.header.length).clearContent();
}

function nextId_(sheetName, kolomId, awalan, panjangUrut) {
  var t = readTable_(sheetName);
  var maks = 0;
  var re = new RegExp('^' + awalan.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\d+)$');
  for (var i = 0; i < t.rows.length; i++) {
    var m = String(t.rows[i][kolomId] || '').match(re);
    if (m) maks = Math.max(maks, Number(m[1]));
  }
  var digit = panjangUrut || 4;
  return awalan + ('0' + (maks + 1)).slice(-digit);
}

function logAktivitas_(sesi, aksi, entitas, entitasId, detail) {
  insertRowByHeader_('log_aktivitas', {
    log_id: nextId_('log_aktivitas', 'log_id', 'LOG-', 5),
    waktu: isoWaktu_(new Date()),
    user_id: sesi && sesi.user ? sesi.user.user_id : '',
    aksi: aksi,
    entitas: entitas,
    entitas_id: entitasId || '',
    detail: String(detail || '').slice(0, 400)
  });
}

function validasiTeks_(nilai, nama, maks, wajib) {
  var s = nilai === null || nilai === undefined ? '' : String(nilai).trim();
  if (wajib && !s) apiFail_('VALIDATION', nama + ' wajib diisi.');
  if (s.length > maks) apiFail_('VALIDATION', nama + ' maksimal ' + maks + ' karakter.');
  return s;
}

function angkaBulat_(nilai, nama, min, maks, opsional) {
  if (nilai === '' || nilai === null || nilai === undefined) {
    if (opsional) return 0;
    apiFail_('VALIDATION', nama + ' wajib diisi.');
  }
  var n = Number(nilai);
  if (!isFinite(n) || Math.floor(n) !== n) apiFail_('VALIDATION', nama + ' harus berupa angka bulat.');
  if (n < min || n > maks) apiFail_('VALIDATION', nama + ' harus antara ' + min + ' dan ' + maks + '.');
  return n;
}

function tanggalValidIso_(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var p = s.split('-').map(Number);
  var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
  return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
}

function normalisasiPlat_(s) {
  return String(s || '').replace(/[\s.\-]/g, '').toUpperCase();
}

/* ------------------------------ UNIT KENDARAAN ------------------------------ */

function kendaraanRow_(r) {
  return {
    kendaraan_id: String(r.kendaraan_id || ''),
    jenis: String(r.jenis || ''),
    nama_unit: String(r.nama_unit || ''),
    merek: String(r.merek || ''),
    model: String(r.model || ''),
    tahun: String(r.tahun || ''),
    plat_nomor: String(r.plat_nomor || ''),
    jenis_bbm: String(r.jenis_bbm || (r.jenis === 'Mobil' ? 'Pertamax' : 'Pertalite')),
    odometer_terakhir: Number(r.odometer_terakhir) || 0,
    status: String(r.status || 'Aktif'),
    catatan: String(r.catatan || ''),
    created_by: String(r.created_by || ''),
    created_at: String(r.created_at || ''),
    updated_at: String(r.updated_at || '')
  };
}

function pastikanKolomHeader_(sheetName, kolomBaru) {
  var info = headerSheet_(sheetName);
  if (info.header.indexOf(kolomBaru) !== -1) return;
  info.sheet.getRange(1, info.header.length + 1, 1, 1).setValues([[kolomBaru]]);
}

function vehiclesList_(ctx, p) {
  var sesi = ctx ? authRequireSession_(ctx) : null;
  var t = readTable_('kendaraan');
  var rows = t.rows.map(kendaraanRow_);
  if (sesi) {
    if (sesi.user.role !== 'admin') {
      rows = rows.filter(function (v) { return v.created_by === sesi.user.user_id; });
    } else if (p && p.created_by) {
      rows = rows.filter(function (v) { return v.created_by === String(p.created_by); });
    }
  }
  return rows.sort(function (a, b) {
    if (a.status !== b.status) return a.status === 'Aktif' ? -1 : 1;
    return a.plat_nomor.localeCompare(b.plat_nomor);
  });
}

function cariKendaraan_(id, daftar) {
  var list = daftar || readTable_('kendaraan').rows.map(kendaraanRow_);
  for (var i = 0; i < list.length; i++) {
    if (list[i].kendaraan_id === id) return list[i];
  }
  return null;
}

function vehiclesSave_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  return withWriteLock_(function () {
    var t = readTable_('kendaraan');
    var id = String(p.kendaraan_id || '').trim();
    var indeks = -1;
    if (id) {
      for (var i = 0; i < t.rows.length; i++) {
        if (t.rows[i].kendaraan_id === id) indeks = i;
      }
    }
    var baru = indeks === -1;
    if (p.kendaraan_id && baru) apiFail_('NOT_FOUND', 'Unit kendaraan tidak ditemukan.');
    if (!baru && sesi.user.role !== 'admin' && String(t.rows[indeks].created_by || '') !== sesi.user.user_id) {
      apiFail_('FORBIDDEN', 'Anda tidak memiliki akses ke unit ini.');
    }

    var jenis = validasiTeks_(p.jenis, 'Jenis', 20, true);
    if (jenis !== 'Motor' && jenis !== 'Mobil') apiFail_('VALIDATION', 'Jenis harus Motor atau Mobil.');
    var namaUnit = validasiTeks_(p.nama_unit, 'Nama unit', 80, true);
    var plat = validasiTeks_(p.plat_nomor, 'Plat nomor', 20, true).toUpperCase();
    var tahunSekarang = Number(isoWaktu_(new Date()).slice(0, 4));
    var tahun = String(angkaBulat_(p.tahun, 'Tahun', 1950, tahunSekarang + 1, false));
    var odometer = angkaBulat_(p.odometer_terakhir, 'Odometer terakhir', 0, 9999999, true);

    var kunciPlat = normalisasiPlat_(plat);
    for (var j = 0; j < t.rows.length; j++) {
      var baris = t.rows[j];
      if (baris.kendaraan_id === id) continue;
      if (normalisasiPlat_(baris.plat_nomor) === kunciPlat) {
        apiFail_('DUPLICATE', 'Plat nomor ' + plat + ' sudah terdaftar.');
      }
    }

    var jenisBbm = validasiTeks_(p.jenis_bbm, 'Jenis BBM', 40, false) || (jenis === 'Mobil' ? 'Pertamax' : 'Pertalite');
    pastikanKolomHeader_('kendaraan', 'jenis_bbm');
    pastikanKolomHeader_('kendaraan', 'created_by');

    var data = {
      jenis: jenis,
      nama_unit: namaUnit,
      merek: validasiTeks_(p.merek, 'Merek', 60, false),
      model: validasiTeks_(p.model, 'Model', 60, false),
      tahun: tahun,
      plat_nomor: plat,
      jenis_bbm: jenisBbm,
      odometer_terakhir: odometer,
      catatan: validasiTeks_(p.catatan, 'Catatan', 500, false),
      updated_at: isoWaktu_(new Date())
    };

    if (baru) {
      data.kendaraan_id = nextId_('kendaraan', 'kendaraan_id', 'KND-', 3);
      data.status = 'Aktif';
      data.created_by = sesi.user.user_id;
      data.created_at = data.updated_at;
      insertRowByHeader_('kendaraan', data);
    } else {
      writeRowByHeader_('kendaraan', t.rowNumbers[indeks], data);
      data.kendaraan_id = id;
      data.status = String(t.rows[indeks].status || 'Aktif');
      data.created_by = String(t.rows[indeks].created_by || '');
      data.created_at = String(t.rows[indeks].created_at || '');
    }
    logAktivitas_(sesi, baru ? 'tambah_unit' : 'ubah_unit', 'kendaraan', data.kendaraan_id, plat);
    return kendaraanRow_(data);
  });
}

function vehiclesSetStatus_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var id = validasiTeks_(p.kendaraan_id, 'Unit kendaraan', 40, true);
  var status = validasiTeks_(p.status, 'Status', 20, true);
  if (status !== 'Aktif' && status !== 'Tidak Aktif') {
    apiFail_('VALIDATION', 'Status harus Aktif atau Tidak Aktif.');
  }
  return withWriteLock_(function () {
    var t = readTable_('kendaraan');
    for (var i = 0; i < t.rows.length; i++) {
      if (t.rows[i].kendaraan_id === id) {
        if (sesi.user.role !== 'admin' && String(t.rows[i].created_by || '') !== sesi.user.user_id) {
          apiFail_('FORBIDDEN', 'Anda tidak memiliki akses ke unit ini.');
        }
        writeRowByHeader_('kendaraan', t.rowNumbers[i], {
          status: status,
          updated_at: isoWaktu_(new Date())
        });
        logAktivitas_(sesi, status === 'Aktif' ? 'aktifkan_unit' : 'nonaktifkan_unit', 'kendaraan', id, '');
        return kendaraanRow_({
          kendaraan_id: id, jenis: t.rows[i].jenis, nama_unit: t.rows[i].nama_unit,
          merek: t.rows[i].merek, model: t.rows[i].model, tahun: t.rows[i].tahun,
          plat_nomor: t.rows[i].plat_nomor, jenis_bbm: t.rows[i].jenis_bbm,
          odometer_terakhir: t.rows[i].odometer_terakhir,
          status: status, catatan: t.rows[i].catatan, created_by: t.rows[i].created_by,
          created_at: t.rows[i].created_at, updated_at: isoWaktu_(new Date())
        });
      }
    }
    apiFail_('NOT_FOUND', 'Unit kendaraan tidak ditemukan.');
  });
}

/* ------------------------------- KATEGORI ----------------------------------- */

function kategoriRow_(r) {
  return {
    kategori_id: String(r.kategori_id || ''),
    nama: String(r.nama || ''),
    berlaku_untuk: String(r.berlaku_untuk || 'Keduanya'),
    status: String(r.status || 'Aktif')
  };
}

function categoriesList_() {
  return readTable_('kategori').rows.map(kategoriRow_).sort(function (a, b) {
    return a.nama.localeCompare(b.nama);
  });
}

function categoriesSave_(ctx, p) {
  authRequireAdmin_(ctx);
  return withWriteLock_(function () {
    var t = readTable_('kategori');
    var id = String(p.kategori_id || '').trim();
    var indeks = -1;
    if (id) {
      for (var i = 0; i < t.rows.length; i++) {
        if (t.rows[i].kategori_id === id) indeks = i;
      }
    }
    var baru = indeks === -1;
    if (p.kategori_id && baru) apiFail_('NOT_FOUND', 'Kategori tidak ditemukan.');

    var nama = validasiTeks_(p.nama, 'Nama kategori', 80, true);
    var berlaku = validasiTeks_(p.berlaku_untuk, 'Berlaku untuk', 20, true);
    if (['Motor', 'Mobil', 'Keduanya'].indexOf(berlaku) === -1) {
      apiFail_('VALIDATION', 'Berlaku untuk harus Motor, Mobil, atau Keduanya.');
    }
    var status = p.status === 'Tidak Aktif' ? 'Tidak Aktif' : 'Aktif';
    for (var j = 0; j < t.rows.length; j++) {
      if (t.rows[j].kategori_id === id) continue;
      if (String(t.rows[j].nama).toLowerCase() === nama.toLowerCase()) {
        apiFail_('DUPLICATE', 'Kategori dengan nama ini sudah ada.');
      }
    }
    var data = { nama: nama, berlaku_untuk: berlaku, status: status };
    if (baru) {
      data.kategori_id = nextId_('kategori', 'kategori_id', 'KTG-', 2);
      insertRowByHeader_('kategori', data);
    } else {
      writeRowByHeader_('kategori', t.rowNumbers[indeks], data);
    }
    logAktivitas_(ctx, baru ? 'tambah_kategori' : 'ubah_kategori', 'kategori', data.kategori_id, nama);
    return kategoriRow_(data);
  });
}

/* ------------------------------- TRANSAKSI ---------------------------------- */

function detailMap_(transaksiIds) {
  var valid = {};
  for (var i = 0; i < transaksiIds.length; i++) valid[transaksiIds[i]] = true;
  var t = readTable_('detail_transaksi');
  var map = {};
  for (var j = 0; j < t.rows.length; j++) {
    var r = t.rows[j];
    var tid = String(r.transaksi_id || '');
    if (!valid[tid]) continue; // detail tanpa induk diabaikan
    if (!map[tid]) map[tid] = [];
    map[tid].push({
      detail_id: String(r.detail_id || ''),
      transaksi_id: tid,
      kategori_id: String(r.kategori_id || ''),
      nama_item: String(r.nama_item || ''),
      qty: Number(r.qty) || 0,
      satuan: String(r.satuan || ''),
      harga_satuan: Number(r.harga_satuan) || 0,
      subtotal: Number(r.subtotal) || 0
    });
  }
  return map;
}

function filterTransaksi_(p, sesi) {
  var filter = p || {};
  var kendaraanIds = Array.isArray(filter.kendaraan_ids) ? filter.kendaraan_ids : [];
  var daftarKendaraan = readTable_('kendaraan').rows.map(kendaraanRow_);
  var petaKendaraan = {};
  for (var i = 0; i < daftarKendaraan.length; i++) {
    petaKendaraan[daftarKendaraan[i].kendaraan_id] = daftarKendaraan[i];
  }
  var t = readTable_('transaksi');
  var ids = t.rows.map(function (r) { return String(r.transaksi_id || ''); });
  var details = detailMap_(ids);
  var filterUser = '';
  if (sesi && sesi.user.role !== 'admin') {
    filterUser = sesi.user.user_id;
  } else if (filter.created_by) {
    filterUser = String(filter.created_by);
  }

  var cocok = [];
  for (var j = 0; j < t.rows.length; j++) {
    var r = t.rows[j];
    var tid = String(r.transaksi_id || '');
    var kend = petaKendaraan[String(r.kendaraan_id || '')];
    if (!kend) continue;
    var status = String(r.status || 'Tersimpan');
    if (status !== 'Tersimpan') continue; // dibatalkan tidak dihitung di laporan/riwayat
    if (filterUser && String(r.created_by || '') !== filterUser) continue;
    if (kendaraanIds.length && kendaraanIds.indexOf(kend.kendaraan_id) === -1) continue;
    if (filter.dari && String(r.tanggal || '') < filter.dari) continue;
    if (filter.sampai && String(r.tanggal || '') > filter.sampai) continue;
    if (filter.jenis && kend.jenis !== filter.jenis) continue;
    if (filter.kategori_id) {
      var items = details[tid] || [];
      var ada = false;
      for (var k = 0; k < items.length; k++) {
        if (items[k].kategori_id === filter.kategori_id) { ada = true; break; }
      }
      if (!ada) continue;
    }
    cocok.push({ row: r, kendaraan: kend, items: details[tid] || [] });
  }
  cocok.sort(function (a, b) {
    if (a.row.tanggal !== b.row.tanggal) return a.row.tanggal > b.row.tanggal ? -1 : 1;
    return String(b.row.created_at || '') > String(a.row.created_at || '') ? 1 : -1;
  });
  return cocok;
}

function transaksiRingkas_(entri) {
  var r = entri.row;
  var k = entri.kendaraan;
  var namaItem = [];
  for (var i = 0; i < entri.items.length; i++) {
    var n = entri.items[i].nama_item;
    if (n && namaItem.indexOf(n) === -1) namaItem.push(n);
  }
  return {
    transaksi_id: String(r.transaksi_id || ''),
    kendaraan_id: k.kendaraan_id,
    plat_nomor: k.plat_nomor,
    nama_unit: k.nama_unit,
    jenis: k.jenis,
    tanggal: String(r.tanggal || ''),
    odometer: Number(r.odometer) || 0,
    bengkel: String(r.bengkel || ''),
    no_nota: String(r.no_nota || ''),
    subtotal: Number(r.subtotal) || 0,
    diskon: Number(r.diskon) || 0,
    biaya_lain: Number(r.biaya_lain) || 0,
    total: Number(r.total) || 0,
    catatan: String(r.catatan || ''),
    sumber: String(r.sumber || 'Manual'),
    nota_id: String(r.nota_id || ''),
    status: String(r.status || 'Tersimpan'),
    request_id: String(r.request_id || ''),
    created_by: String(r.created_by || ''),
    created_at: String(r.created_at || ''),
    updated_at: String(r.updated_at || ''),
    item_count: entri.items.length,
    pekerjaan: namaItem.join(', ')
  };
}

function transactionsList_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var cocok = filterTransaksi_(p, sesi);
  var semua = p && p.all === true;
  var pageSize = semua ? cocok.length : Math.min(Math.max(Number(p && p.pageSize) || 25, 1), 50);
  var page = semua ? 1 : Math.max(Number(p && p.page) || 1, 1);
  var mulai = (page - 1) * pageSize;
  return {
    items: cocok.slice(mulai, mulai + pageSize).map(transaksiRingkas_),
    total: cocok.length,
    page: page,
    pageSize: pageSize
  };
}

function cariNota_(notaId, tabel) {
  var t = tabel || readTable_('nota');
  for (var i = 0; i < t.rows.length; i++) {
    if (t.rows[i].nota_id === notaId) return { row: t.rows[i], rowNumber: t.rowNumbers[i] };
  }
  return null;
}

function peringatanOdometer_(kendaraanId, tanggal, odometer, excludeTrxId) {
  var kend = cariKendaraan_(kendaraanId);
  if (!kend) return false;
  var terakhir = 0;
  var t = readTable_('transaksi');
  for (var i = 0; i < t.rows.length; i++) {
    var r = t.rows[i];
    if (r.kendaraan_id !== kendaraanId) continue;
    if (r.transaksi_id === excludeTrxId) continue;
    if (String(r.status || 'Tersimpan') !== 'Tersimpan') continue;
    if (String(r.tanggal || '') > tanggal) continue;
    var km = Number(r.odometer) || 0;
    if (km > terakhir) terakhir = km;
  }
  if (kend.odometer_terakhir &&
      String(kend.updated_at || '').slice(0, 10) <= tanggal &&
      kend.odometer_terakhir > terakhir) {
    terakhir = kend.odometer_terakhir;
  }
  return terakhir > 0 && odometer > 0 && odometer < terakhir;
}

function transaksiLengkap_(transaksiId) {
  var t = readTable_('transaksi');
  var ditemukan = null;
  for (var i = 0; i < t.rows.length; i++) {
    if (t.rows[i].transaksi_id === transaksiId) { ditemukan = { row: t.rows[i], rowNumber: t.rowNumbers[i] }; break; }
  }
  if (!ditemukan) apiFail_('NOT_FOUND', 'Transaksi tidak ditemukan.');
  var kend = cariKendaraan_(String(ditemukan.row.kendaraan_id || ''));
  var details = detailMap_([transaksiId])[transaksiId] || [];
  var nota = cariNota_(String(ditemukan.row.nota_id || ''));
  return {
    transaksi: transaksiRingkas_({ row: ditemukan.row, kendaraan: kend, items: details }),
    items: details,
    kendaraan: kend,
    nota: nota ? {
      nota_id: String(nota.row.nota_id || ''),
      nama_file: String(nota.row.nama_file || ''),
      ocr_status: String(nota.row.ocr_status || '')
    } : null,
    odometer_warning: peringatanOdometer_(
      kend.kendaraan_id, String(ditemukan.row.tanggal || ''),
      Number(ditemukan.row.odometer) || 0, transaksiId
    )
  };
}

function transactionsGet_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var id = validasiTeks_(p.transaksi_id, 'Transaksi', 40, true);
  var hasil = transaksiLengkap_(id);
  if (sesi.user.role !== 'admin' && hasil.transaksi.created_by !== sesi.user.user_id) {
    apiFail_('FORBIDDEN', 'Anda tidak memiliki akses ke transaksi ini.');
  }
  return hasil;
}

function validasiItems_(items, kategoriAktif) {
  if (!Array.isArray(items) || items.length < 1) {
    apiFail_('VALIDATION', 'Minimal 1 item perawatan.');
  }
  if (items.length > 50) apiFail_('VALIDATION', 'Maksimal 50 item per transaksi.');
  var petaKategori = {};
  for (var i = 0; i < kategoriAktif.length; i++) petaKategori[kategoriAktif[i].kategori_id] = kategoriAktif[i];
  var bersih = [];
  var subtotal = 0;
  for (var j = 0; j < items.length; j++) {
    var it = items[j] || {};
    var katId = validasiTeks_(it.kategori_id, 'Kategori item ' + (j + 1), 20, true);
    if (!petaKategori[katId]) apiFail_('VALIDATION', 'Kategori pada item ' + (j + 1) + ' tidak valid.');
    var nama = validasiTeks_(it.nama_item, 'Nama item ' + (j + 1), 120, true);
    var qty = angkaBulat_(it.qty, 'Jumlah item ' + (j + 1), 1, 9999, false);
    var satuan = validasiTeks_(it.satuan, 'Satuan item ' + (j + 1), 20, true);
    var harga = Number(it.harga_satuan);
    if (!isFinite(harga) || harga < 0 || harga > 999999999) {
      apiFail_('VALIDATION', 'Harga satuan item ' + (j + 1) + ' tidak valid.');
    }
    harga = Math.round(harga * 100) / 100;
    var sub = Math.round(qty * harga * 100) / 100;
    subtotal += sub;
    bersih.push({
      kategori_id: katId,
      nama_item: nama,
      qty: qty,
      satuan: satuan,
      harga_satuan: harga,
      subtotal: sub
    });
  }
  return { items: bersih, subtotal: Math.round(subtotal * 100) / 100 };
}

function transactionsSave_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var requestId = validasiTeks_(p.request_id, 'Request ID', 80, true);

  return withWriteLock_(function () {
    // Idempotensi: tombol ditekan dua kali atau jaringan diulang tidak membuat baris ganda.
    var tTrx = readTable_('transaksi');
    for (var c = 0; c < tTrx.rows.length; c++) {
      if (tTrx.rows[c].request_id === requestId) {
        return {
          transaction: transaksiLengkap_(String(tTrx.rows[c].transaksi_id || '')),
          duplicate: true,
          odometer_warning: false
        };
      }
    }

    var idEdit = String(p.transaksi_id || '').trim();
    var indeksEdit = -1;
    if (idEdit) {
      for (var i = 0; i < tTrx.rows.length; i++) {
        if (tTrx.rows[i].transaksi_id === idEdit) indeksEdit = i;
      }
    }
    if ((idEdit && indeksEdit === -1) || (p.transaksi_id && !idEdit)) {
      apiFail_('NOT_FOUND', 'Transaksi tidak ditemukan.');
    }
    if (indeksEdit !== -1 && String(tTrx.rows[indeksEdit].status || '') === 'Dibatalkan') {
      apiFail_('VALIDATION', 'Transaksi yang dibatalkan tidak bisa diedit.');
    }
    if (indeksEdit !== -1 && sesi.user.role !== 'admin' &&
        String(tTrx.rows[indeksEdit].created_by || '') !== sesi.user.user_id) {
      apiFail_('FORBIDDEN', 'Anda tidak memiliki akses untuk mengubah transaksi ini.');
    }

    var kendaraanId = validasiTeks_(p.kendaraan_id, 'Unit kendaraan', 40, true);
    var kend = cariKendaraan_(kendaraanId);
    if (!kend) apiFail_('NOT_FOUND', 'Unit kendaraan tidak ditemukan.');
    if (sesi.user.role !== 'admin' && kend.created_by !== sesi.user.user_id) {
      apiFail_('FORBIDDEN', 'Anda tidak memiliki akses ke unit kendaraan ini.');
    }
    if (indeksEdit === -1 && kend.status !== 'Aktif') {
      apiFail_('VALIDATION', 'Unit tidak aktif tidak bisa dipakai untuk transaksi baru.');
    }

    var tanggal = validasiTeks_(p.tanggal, 'Tanggal', 10, true);
    if (!tanggalValidIso_(tanggal)) apiFail_('VALIDATION', 'Format tanggal tidak valid (YYYY-MM-DD).');
    var odometer = angkaBulat_(p.odometer, 'Odometer', 0, 9999999, true);
    var bengkel = validasiTeks_(p.bengkel, 'Bengkel', 120, false);
    var noNota = validasiTeks_(p.no_nota, 'Nomor nota', 40, false);
    var catatan = validasiTeks_(p.catatan, 'Catatan', 500, false);
    var diskon = Number(p.diskon) || 0;
    var biayaLain = Number(p.biaya_lain) || 0;
    if (diskon < 0 || diskon > 999999999 || biayaLain < 0 || biayaLain > 999999999) {
      apiFail_('VALIDATION', 'Diskon atau biaya lain tidak valid.');
    }
    diskon = Math.round(diskon * 100) / 100;
    biayaLain = Math.round(biayaLain * 100) / 100;

    var kategoriAktif = categoriesList_().filter(function (k) { return k.status === 'Aktif'; });
    var validItems = validasiItems_(p.items, kategoriAktif);
    var total = Math.round((validItems.subtotal - diskon + biayaLain) * 100) / 100;
    if (total < 0) apiFail_('VALIDATION', 'Total tidak boleh negatif.');

    var sumber = p.sumber === 'OCR' ? 'OCR' : 'Manual';
    var notaId = String(p.nota_id || '').trim();
    var tNota = readTable_('nota');
    var notaDitemukan = null;
    if (notaId) {
      notaDitemukan = cariNota_(notaId, tNota);
      if (!notaDitemukan) apiFail_('NOT_FOUND', 'Foto nota tidak ditemukan.');
      var pemilikNota = String(notaDitemukan.row.transaksi_id || '');
      var transaksiSekarang = indeksEdit !== -1 ? String(tTrx.rows[indeksEdit].transaksi_id || '') : '';
      if (pemilikNota && pemilikNota !== transaksiSekarang) {
        apiFail_('VALIDATION', 'Foto nota sudah dipakai transaksi lain.');
      }
    }
    if (sumber === 'OCR') {
      if (!notaDitemukan) apiFail_('VALIDATION', 'Transaksi dari foto nota wajib memiliki nota.');
      if (p.ocr_reviewed !== true) apiFail_('VALIDATION', 'Periksa semua kolom hasil OCR sebelum menyimpan.');
      var totalNota = Number(p.ocr_receipt_total);
      if (isFinite(totalNota) && totalNota > 0 && total !== totalNota && p.ocr_total_checked !== true) {
        apiFail_('VALIDATION', 'Jumlah item belum cocok dengan total di nota.');
      }
    }

    var transaksiId = indeksEdit !== -1
      ? String(tTrx.rows[indeksEdit].transaksi_id || '')
      : nextId_('transaksi', 'transaksi_id', 'TRX-' + hariIniIso_().replace(/-/g, '') + '-', 4);
    var waktu = isoWaktu_(new Date());

    // Urutan tulis: hapus detail lama, tulis detail baru, lalu baris transaksi terakhir.
    if (indeksEdit !== -1) {
      var tDetail = readTable_('detail_transaksi');
      for (var d = 0; d < tDetail.rows.length; d++) {
        if (String(tDetail.rows[d].transaksi_id || '') === transaksiId) {
          clearRow_('detail_transaksi', tDetail.rowNumbers[d]);
        }
      }
    }
    for (var m = 0; m < validItems.items.length; m++) {
      var it = validItems.items[m];
      insertRowByHeader_('detail_transaksi', {
        detail_id: nextId_('detail_transaksi', 'detail_id', 'DTL-', 5),
        transaksi_id: transaksiId,
        kategori_id: it.kategori_id,
        nama_item: it.nama_item,
        qty: it.qty,
        satuan: it.satuan,
        harga_satuan: it.harga_satuan,
        subtotal: it.subtotal
      });
    }

    var notaLamaId = indeksEdit !== -1 ? String(tTrx.rows[indeksEdit].nota_id || '') : '';
    var barisTrx = {
      kendaraan_id: kendaraanId,
      tanggal: tanggal,
      odometer: odometer,
      bengkel: bengkel,
      no_nota: noNota,
      subtotal: validItems.subtotal,
      diskon: diskon,
      biaya_lain: biayaLain,
      total: total,
      catatan: catatan,
      sumber: sumber,
      nota_id: notaId,
      status: 'Tersimpan',
      request_id: requestId,
      created_by: indeksEdit !== -1 ? String(tTrx.rows[indeksEdit].created_by || sesi.user.user_id) : sesi.user.user_id,
      updated_at: waktu
    };
    if (indeksEdit !== -1) {
      writeRowByHeader_('transaksi', tTrx.rowNumbers[indeksEdit], barisTrx);
    } else {
      barisTrx.transaksi_id = transaksiId;
      barisTrx.created_at = waktu;
      insertRowByHeader_('transaksi', barisTrx);
    }

    if (notaDitemukan) {
      writeRowByHeader_('nota', notaDitemukan.rowNumber, { transaksi_id: transaksiId });
    }
    if (notaLamaId && notaLamaId !== notaId) {
      var lama = cariNota_(notaLamaId);
      if (lama) {
        ocrHapusFoto_(String(lama.row.drive_file_id || ''));
        clearRow_('nota', lama.rowNumber);
      }
    }

    // Perbarui odometer terakhir unit hanya jika odometer baru lebih besar.
    if (odometer > kend.odometer_terakhir) {
      writeRowByHeader_('kendaraan', cariBarisKendaraan_(kendaraanId), { odometer_terakhir: odometer, updated_at: waktu });
    }

    logAktivitas_(sesi, indeksEdit !== -1 ? 'ubah_transaksi' : 'simpan_transaksi', 'transaksi', transaksiId, 'Total ' + total);
    return {
      transaction: transaksiLengkap_(transaksiId),
      duplicate: false,
      odometer_warning: peringatanOdometer_(kendaraanId, tanggal, odometer, transaksiId)
    };
  });
}

function cariBarisKendaraan_(id) {
  var t = readTable_('kendaraan');
  for (var i = 0; i < t.rows.length; i++) {
    if (t.rows[i].kendaraan_id === id) return t.rowNumbers[i];
  }
  return -1;
}

function transactionsCancel_(ctx, p) {
  var sesi = authRequireAdmin_(ctx);
  var id = validasiTeks_(p.transaksi_id, 'Transaksi', 40, true);
  return withWriteLock_(function () {
    var t = readTable_('transaksi');
    for (var i = 0; i < t.rows.length; i++) {
      if (t.rows[i].transaksi_id === id) {
        if (String(t.rows[i].status || '') !== 'Dibatalkan') {
          writeRowByHeader_('transaksi', t.rowNumbers[i], {
            status: 'Dibatalkan',
            updated_at: isoWaktu_(new Date())
          });
          logAktivitas_(sesi, 'batalkan_transaksi', 'transaksi', id, validasiTeks_(p.alasan, 'Alasan', 200, false));
        }
        return transaksiLengkap_(id);
      }
    }
    apiFail_('NOT_FOUND', 'Transaksi tidak ditemukan.');
  });
}

/* --------------------------------- NOTA ------------------------------------ */

var MIME_NOTA = ['image/jpeg', 'image/png', 'image/webp'];

function receiptsUpload_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var mime = validasiTeks_(p.mime_type, 'Jenis file', 40, true).toLowerCase();
  if (MIME_NOTA.indexOf(mime) === -1) apiFail_('VALIDATION', 'Foto nota harus JPG, PNG, atau WEBP.');
  var data = String(p.data_base64 || '').replace(/^data:[^;]+;base64,/, '');
  if (!data || !/^[A-Za-z0-9+/=\s]+$/.test(data)) apiFail_('VALIDATION', 'Isi foto nota tidak valid.');
  var bytes;
  try {
    bytes = Utilities.base64Decode(data.replace(/\s+/g, ''));
  } catch (err) {
    apiFail_('VALIDATION', 'Isi foto nota tidak valid.');
  }
  var batas = Number(getSetting_('maks_ukuran_nota_byte')) || 1500000;
  if (bytes.length > batas) apiFail_('VALIDATION', 'Ukuran foto melebihi batas 1,5 MB.');
  var namaFile = validasiTeks_(p.nama_file, 'Nama file', 120, true).replace(/[\\\/:*?"<>|]/g, '_');
  var blob = Utilities.newBlob(bytes, mime, namaFile);
  var lewatiOcr = p.skip_ocr === true;

  return withWriteLock_(function () {
    var driveFileId = ocrSimpanFoto_(blob, namaFile);
    var notaId = nextId_('nota', 'nota_id', 'NTA-', 4);
    var ocrStatus = lewatiOcr ? 'Dilewati' : 'Gagal';
    var teksMentah = '';
    var parsed = parseReceiptText('', categoriesList_());

    var ocrError = '';
    if (!lewatiOcr) {
      try {
        teksMentah = ocrBacaTeks_(blob, namaFile);
        if (teksMentah.length > 0) {
          ocrStatus = 'Berhasil';
          parsed = parseReceiptText(teksMentah.slice(0, 45000), categoriesList_());
        } else {
          ocrError = 'OCR mengembalikan teks kosong.';
        }
      } catch (err) {
        ocrError = err && err.message ? err.message : String(err);
        console.warn('OCR gagal: ' + ocrError);
        ocrStatus = 'Gagal';
      }
    }

    insertRowByHeader_('nota', {
      nota_id: notaId,
      transaksi_id: '',
      drive_file_id: driveFileId,
      nama_file: namaFile,
      mime_type: mime,
      ukuran_byte: bytes.length,
      ocr_status: ocrStatus,
      ocr_teks_mentah: teksMentah.slice(0, 45000),
      uploaded_by: sesi.user.user_id,
      uploaded_at: isoWaktu_(new Date())
    });
    logAktivitas_(sesi, 'unggah_nota', 'nota', notaId, ocrStatus);
    var debug = PropertiesService.getScriptProperties().getProperty('DEBUG_API') === '1';
    var notaKeluar = {
      nota_id: notaId,
      nama_file: namaFile,
      mime_type: mime,
      ukuran_byte: bytes.length,
      ocr_status: ocrStatus
    };
    if (debug && ocrError) notaKeluar.ocr_error = ocrError;
    return {
      nota: notaKeluar,
      parsed: parsed
    };
  });
}

function receiptsGetImage_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var id = validasiTeks_(p.nota_id, 'Nota', 40, true);
  var nota = cariNota_(id);
  if (!nota) apiFail_('NOT_FOUND', 'Foto nota tidak ditemukan.');
  if (sesi.user.role !== 'admin' && String(nota.row.uploaded_by || '') !== sesi.user.user_id) {
    apiFail_('FORBIDDEN', 'Anda tidak memiliki akses ke foto nota ini.');
  }
  var fileId = String(nota.row.drive_file_id || '');
  if (!fileId) apiFail_('NOT_FOUND', 'Foto nota tidak ditemukan.');
  var gambar = ocrAmbilFoto_(fileId);
  var status = String(nota.row.ocr_status || '');
  var parsed = status === 'Berhasil'
    ? parseReceiptText(String(nota.row.ocr_teks_mentah || ''), categoriesList_())
    : parseReceiptText('', categoriesList_());
  return {
    base64: gambar.base64,
    mime_type: gambar.mime_type,
    nama_file: gambar.nama_file,
    nota: {
      nota_id: String(nota.row.nota_id || ''),
      transaksi_id: String(nota.row.transaksi_id || ''),
      ocr_status: status,
      uploaded_at: String(nota.row.uploaded_at || '')
    },
    parsed: parsed
  };
}

function receiptsDiscard_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var id = validasiTeks_(p.nota_id, 'Nota', 40, true);
  return withWriteLock_(function () {
    var nota = cariNota_(id);
    if (!nota) return { dibuang: true };
    if (sesi.user.role !== 'admin' && String(nota.row.uploaded_by || '') !== sesi.user.user_id) {
      apiFail_('FORBIDDEN', 'Anda tidak memiliki akses untuk membuang nota ini.');
    }
    if (String(nota.row.transaksi_id || '')) {
      apiFail_('FORBIDDEN', 'Foto nota yang sudah terikat transaksi tidak bisa dibuang.');
    }
    ocrHapusFoto_(String(nota.row.drive_file_id || ''));
    clearRow_('nota', nota.rowNumber);
    logAktivitas_(sesi, 'buang_draft_nota', 'nota', id, '');
    return { dibuang: true };
  });
}

/* ----------------------------------- BBM ------------------------------------ */

var HEADER_KONFIGURASI_BBM = ['bbm_id', 'jenis_bbm', 'harga_per_liter', 'status', 'updated_at'];
var HEADER_RIWAYAT_BBM = [
  'bbm_log_id', 'kendaraan_id', 'tanggal', 'jenis_bbm', 'odometer_sebelum',
  'odometer_baru', 'jarak', 'nominal', 'harga_per_liter', 'liter',
  'konsumsi_km_per_liter', 'spbu', 'no_nota', 'nota_id', 'catatan',
  'status', 'request_id', 'created_by', 'created_at', 'updated_at'
];

var DEFAULT_HARGA_BBM = [
  { bbm_id: 'BBM-01', jenis_bbm: 'Pertalite', harga_per_liter: 10000, status: 'Aktif' },
  { bbm_id: 'BBM-02', jenis_bbm: 'Pertamax', harga_per_liter: 12100, status: 'Aktif' },
  { bbm_id: 'BBM-03', jenis_bbm: 'Pertamax Green 95', harga_per_liter: 13000, status: 'Aktif' },
  { bbm_id: 'BBM-04', jenis_bbm: 'Pertamax Turbo', harga_per_liter: 13500, status: 'Aktif' },
  { bbm_id: 'BBM-05', jenis_bbm: 'Solar', harga_per_liter: 6800, status: 'Aktif' },
  { bbm_id: 'BBM-06', jenis_bbm: 'Dexlite', harga_per_liter: 13400, status: 'Aktif' },
  { bbm_id: 'BBM-07', jenis_bbm: 'Pertamina Dex', harga_per_liter: 13800, status: 'Aktif' }
];

function pastikanSheetAda_(sheetName, headerList) {
  var db = getDb_();
  var sheet = db.getSheetByName(sheetName);
  if (!sheet && typeof db.insertSheet === 'function') {
    sheet = db.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, headerList.length).setValues([headerList]);
  }
  return sheet;
}

function pastikanKonfigurasiBbm_() {
  pastikanSheetAda_('konfigurasi_bbm', HEADER_KONFIGURASI_BBM);
  var t = readTable_('konfigurasi_bbm');
  if (t.rows.length > 0) return;
  var waktu = isoWaktu_(new Date());
  for (var i = 0; i < DEFAULT_HARGA_BBM.length; i++) {
    var d = DEFAULT_HARGA_BBM[i];
    insertRowByHeader_('konfigurasi_bbm', {
      bbm_id: d.bbm_id,
      jenis_bbm: d.jenis_bbm,
      harga_per_liter: d.harga_per_liter,
      status: d.status,
      updated_at: waktu
    });
  }
}

function fuelConfigRow_(r) {
  return {
    bbm_id: String(r.bbm_id || ''),
    jenis_bbm: String(r.jenis_bbm || ''),
    harga_per_liter: Number(r.harga_per_liter) || 0,
    status: String(r.status || 'Aktif'),
    updated_at: String(r.updated_at || '')
  };
}

function fuelConfigList_() {
  pastikanKonfigurasiBbm_();
  return readTable_('konfigurasi_bbm').rows.map(fuelConfigRow_);
}

function fuelConfigSave_(ctx, p) {
  var sesi = authRequireAdmin_(ctx);
  return withWriteLock_(function () {
    pastikanKonfigurasiBbm_();
    var t = readTable_('konfigurasi_bbm');
    var id = String(p.bbm_id || '').trim();
    var indeks = -1;
    for (var i = 0; i < t.rows.length; i++) {
      if (t.rows[i].bbm_id === id) indeks = i;
    }
    var baru = indeks === -1;
    if (p.bbm_id && baru) apiFail_('NOT_FOUND', 'Konfigurasi BBM tidak ditemukan.');

    var jenisBbm = validasiTeks_(p.jenis_bbm, 'Jenis BBM', 40, true);
    var harga = angkaBulat_(p.harga_per_liter, 'Harga per liter', 100, 999999, false);
    var status = p.status === 'Tidak Aktif' ? 'Tidak Aktif' : 'Aktif';

    for (var j = 0; j < t.rows.length; j++) {
      if (t.rows[j].bbm_id === id) continue;
      if (String(t.rows[j].jenis_bbm || '').toLowerCase() === jenisBbm.toLowerCase()) {
        apiFail_('DUPLICATE', 'Jenis BBM ini sudah ada.');
      }
    }

    var waktu = isoWaktu_(new Date());
    var data = {
      jenis_bbm: jenisBbm,
      harga_per_liter: harga,
      status: status,
      updated_at: waktu
    };
    if (baru) {
      data.bbm_id = nextId_('konfigurasi_bbm', 'bbm_id', 'BBM-', 2);
      insertRowByHeader_('konfigurasi_bbm', data);
    } else {
      writeRowByHeader_('konfigurasi_bbm', t.rowNumbers[indeks], data);
      data.bbm_id = id;
    }
    logAktivitas_(sesi, baru ? 'tambah_bbm' : 'ubah_harga_bbm', 'konfigurasi_bbm', data.bbm_id, jenisBbm + ' ' + harga);
    return fuelConfigRow_(data);
  });
}

function fuelLogRow_(r, kend) {
  return {
    bbm_log_id: String(r.bbm_log_id || ''),
    kendaraan_id: String(r.kendaraan_id || ''),
    plat_nomor: kend ? kend.plat_nomor : '',
    nama_unit: kend ? kend.nama_unit : '',
    jenis: kend ? kend.jenis : 'Motor',
    tanggal: String(r.tanggal || ''),
    jenis_bbm: String(r.jenis_bbm || ''),
    odometer_sebelum: Number(r.odometer_sebelum) || 0,
    odometer_baru: Number(r.odometer_baru) || 0,
    jarak: Number(r.jarak) || 0,
    nominal: Number(r.nominal) || 0,
    harga_per_liter: Number(r.harga_per_liter) || 0,
    liter: Number(r.liter) || 0,
    konsumsi_km_per_liter: Number(r.konsumsi_km_per_liter) || 0,
    spbu: String(r.spbu || ''),
    no_nota: String(r.no_nota || ''),
    nota_id: String(r.nota_id || ''),
    catatan: String(r.catatan || ''),
    status: String(r.status || 'Tersimpan'),
    request_id: String(r.request_id || ''),
    created_by: String(r.created_by || ''),
    created_at: String(r.created_at || ''),
    updated_at: String(r.updated_at || '')
  };
}

function filterFuelLogs_(p, sesi) {
  pastikanSheetAda_('riwayat_bbm', HEADER_RIWAYAT_BBM);
  var filter = p || {};
  var kendaraanIds = Array.isArray(filter.kendaraan_ids) ? filter.kendaraan_ids : [];
  var daftarKendaraan = readTable_('kendaraan').rows.map(kendaraanRow_);
  var petaKendaraan = {};
  for (var i = 0; i < daftarKendaraan.length; i++) {
    petaKendaraan[daftarKendaraan[i].kendaraan_id] = daftarKendaraan[i];
  }
  var filterUser = '';
  if (sesi && sesi.user.role !== 'admin') {
    filterUser = sesi.user.user_id;
  } else if (filter.created_by) {
    filterUser = String(filter.created_by);
  }
  var t = readTable_('riwayat_bbm');
  var cocok = [];
  for (var j = 0; j < t.rows.length; j++) {
    var r = t.rows[j];
    var kend = petaKendaraan[String(r.kendaraan_id || '')];
    if (!kend) continue;
    if (String(r.status || 'Tersimpan') !== 'Tersimpan') continue;
    if (filterUser && String(r.created_by || '') !== filterUser) continue;
    if (kendaraanIds.length && kendaraanIds.indexOf(kend.kendaraan_id) === -1) continue;
    if (filter.dari && String(r.tanggal || '') < filter.dari) continue;
    if (filter.sampai && String(r.tanggal || '') > filter.sampai) continue;
    if (filter.jenis && kend.jenis !== filter.jenis) continue;
    if (filter.jenis_bbm && String(r.jenis_bbm || '') !== filter.jenis_bbm) continue;
    cocok.push(fuelLogRow_(r, kend));
  }
  cocok.sort(function (a, b) {
    if (a.tanggal !== b.tanggal) return a.tanggal > b.tanggal ? -1 : 1;
    if (a.odometer_baru !== b.odometer_baru) return b.odometer_baru - a.odometer_baru;
    return String(b.created_at || '') > String(a.created_at || '') ? 1 : -1;
  });
  return cocok;
}

function fuelList_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var cocok = filterFuelLogs_(p, sesi);
  var semua = p && p.all === true;
  var pageSize = semua ? cocok.length : Math.min(Math.max(Number(p && p.pageSize) || 25, 1), 50);
  var page = semua ? 1 : Math.max(Number(p && p.page) || 1, 1);
  var mulai = (page - 1) * pageSize;

  var totalNominal = 0;
  var totalLiter = 0;
  var totalJarak = 0;
  for (var i = 0; i < cocok.length; i++) {
    totalNominal += cocok[i].nominal;
    totalLiter += cocok[i].liter;
    totalJarak += cocok[i].jarak;
  }
  var rataRata = totalLiter > 0 ? Math.round((totalJarak / totalLiter) * 100) / 100 : 0;

  return {
    items: cocok.slice(mulai, mulai + pageSize),
    total: cocok.length,
    page: page,
    pageSize: pageSize,
    summary: {
      total_nominal: Math.round(totalNominal),
      total_liter: Math.round(totalLiter * 100) / 100,
      total_jarak: Math.round(totalJarak),
      rata_rata_km_per_liter: rataRata,
      jumlah_pengisian: cocok.length
    }
  };
}

function fuelLogLengkap_(bbmLogId) {
  pastikanSheetAda_('riwayat_bbm', HEADER_RIWAYAT_BBM);
  var t = readTable_('riwayat_bbm');
  var ditemukan = null;
  for (var i = 0; i < t.rows.length; i++) {
    if (t.rows[i].bbm_log_id === bbmLogId) {
      ditemukan = { row: t.rows[i], rowNumber: t.rowNumbers[i] };
      break;
    }
  }
  if (!ditemukan) apiFail_('NOT_FOUND', 'Riwayat BBM tidak ditemukan.');
  var kend = cariKendaraan_(String(ditemukan.row.kendaraan_id || ''));
  var nota = cariNota_(String(ditemukan.row.nota_id || ''));
  return {
    log: fuelLogRow_(ditemukan.row, kend),
    kendaraan: kend,
    nota: nota ? {
      nota_id: String(nota.row.nota_id || ''),
      nama_file: String(nota.row.nama_file || ''),
      ocr_status: String(nota.row.ocr_status || '')
    } : null
  };
}

function fuelGet_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var id = validasiTeks_(p.bbm_log_id, 'Riwayat BBM', 40, true);
  var hasil = fuelLogLengkap_(id);
  if (sesi.user.role !== 'admin' && hasil.log.created_by !== sesi.user.user_id) {
    apiFail_('FORBIDDEN', 'Anda tidak memiliki akses ke catatan BBM ini.');
  }
  return hasil;
}

function fuelLastOdometer_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var kendaraanId = validasiTeks_(p.kendaraan_id, 'Unit kendaraan', 40, true);
  var kend = cariKendaraan_(kendaraanId);
  if (!kend) apiFail_('NOT_FOUND', 'Unit kendaraan tidak ditemukan.');
  if (sesi.user.role !== 'admin' && kend.created_by !== sesi.user.user_id) {
    apiFail_('FORBIDDEN', 'Anda tidak memiliki akses ke unit ini.');
  }
  var excludeId = String(p.exclude_bbm_log_id || '').trim();

  pastikanSheetAda_('riwayat_bbm', HEADER_RIWAYAT_BBM);
  var t = readTable_('riwayat_bbm');
  var terakhirBbm = null;
  for (var i = 0; i < t.rows.length; i++) {
    var r = t.rows[i];
    if (r.kendaraan_id !== kendaraanId) continue;
    if (excludeId && r.bbm_log_id === excludeId) continue;
    if (String(r.status || 'Tersimpan') !== 'Tersimpan') continue;
    var odo = Number(r.odometer_baru) || 0;
    if (!terakhirBbm || String(r.tanggal || '') > terakhirBbm.tanggal ||
        (String(r.tanggal || '') === terakhirBbm.tanggal && odo > terakhirBbm.odometer)) {
      terakhirBbm = { odometer: odo, tanggal: String(r.tanggal || '') };
    }
  }

  if (terakhirBbm && terakhirBbm.odometer > 0) {
    return {
      odometer_sebelum: terakhirBbm.odometer,
      sumber: 'bbm',
      tanggal_terakhir: terakhirBbm.tanggal,
      jenis_bbm: kend.jenis_bbm
    };
  }
  return {
    odometer_sebelum: kend.odometer_terakhir || 0,
    sumber: kend.odometer_terakhir > 0 ? 'servis' : 'kosong',
    tanggal_terakhir: '',
    jenis_bbm: kend.jenis_bbm
  };
}

function fuelSave_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var requestId = validasiTeks_(p.request_id, 'Request ID', 80, true);

  return withWriteLock_(function () {
    pastikanSheetAda_('riwayat_bbm', HEADER_RIWAYAT_BBM);
    pastikanKonfigurasiBbm_();
    var t = readTable_('riwayat_bbm');

    for (var c = 0; c < t.rows.length; c++) {
      if (t.rows[c].request_id === requestId) {
        return {
          fuel: fuelLogLengkap_(String(t.rows[c].bbm_log_id || '')),
          duplicate: true
        };
      }
    }

    var idEdit = String(p.bbm_log_id || '').trim();
    var indeksEdit = -1;
    if (idEdit) {
      for (var i = 0; i < t.rows.length; i++) {
        if (t.rows[i].bbm_log_id === idEdit) indeksEdit = i;
      }
    }
    if ((idEdit && indeksEdit === -1) || (p.bbm_log_id && !idEdit)) {
      apiFail_('NOT_FOUND', 'Riwayat BBM tidak ditemukan.');
    }
    if (indeksEdit !== -1 && String(t.rows[indeksEdit].status || '') === 'Dibatalkan') {
      apiFail_('VALIDATION', 'Riwayat BBM yang dibatalkan tidak bisa diedit.');
    }
    if (indeksEdit !== -1 && sesi.user.role !== 'admin' &&
        String(t.rows[indeksEdit].created_by || '') !== sesi.user.user_id) {
      apiFail_('FORBIDDEN', 'Anda tidak memiliki akses untuk mengubah catatan BBM ini.');
    }

    var kendaraanId = validasiTeks_(p.kendaraan_id, 'Unit kendaraan', 40, true);
    var kend = cariKendaraan_(kendaraanId);
    if (!kend) apiFail_('NOT_FOUND', 'Unit kendaraan tidak ditemukan.');
    if (sesi.user.role !== 'admin' && kend.created_by !== sesi.user.user_id) {
      apiFail_('FORBIDDEN', 'Anda tidak memiliki akses ke unit kendaraan ini.');
    }
    if (indeksEdit === -1 && kend.status !== 'Aktif') {
      apiFail_('VALIDATION', 'Unit tidak aktif tidak bisa dipakai untuk pengisian baru.');
    }

    var tanggal = validasiTeks_(p.tanggal, 'Tanggal', 10, true);
    if (!tanggalValidIso_(tanggal)) apiFail_('VALIDATION', 'Format tanggal tidak valid (YYYY-MM-DD).');

    var jenisBbm = validasiTeks_(p.jenis_bbm, 'Jenis BBM', 40, true);
    var odoSebelum = angkaBulat_(p.odometer_sebelum, 'Odometer sebelumnya', 0, 9999999, false);
    var odoBaru = angkaBulat_(p.odometer_baru, 'Odometer baru', 1, 9999999, false);
    if (odoBaru <= odoSebelum) {
      apiFail_('VALIDATION', 'Odometer baru harus lebih besar dari odometer sebelumnya.');
    }
    var jarak = odoBaru - odoSebelum;

    var nominal = Number(p.nominal);
    if (!isFinite(nominal) || nominal <= 0 || nominal > 999999999) {
      apiFail_('VALIDATION', 'Nominal pengisian harus lebih dari 0.');
    }
    nominal = Math.round(nominal);

    var hargaPerLiter = Number(p.harga_per_liter);
    if (!isFinite(hargaPerLiter) || hargaPerLiter <= 0 || hargaPerLiter > 999999) {
      apiFail_('VALIDATION', 'Harga per liter tidak valid.');
    }
    hargaPerLiter = Math.round(hargaPerLiter);

    var liter = Math.round((nominal / hargaPerLiter) * 100) / 100;
    if (liter <= 0) apiFail_('VALIDATION', 'Jumlah liter harus lebih dari 0.');
    var konsumsi = Math.round((jarak / liter) * 100) / 100;

    var spbu = validasiTeks_(p.spbu, 'SPBU', 120, false);
    var noNota = validasiTeks_(p.no_nota, 'Nomor nota', 40, false);
    var catatan = validasiTeks_(p.catatan, 'Catatan', 500, false);

    var notaId = String(p.nota_id || '').trim();
    var tNota = readTable_('nota');
    var notaDitemukan = null;
    if (notaId) {
      notaDitemukan = cariNota_(notaId, tNota);
      if (!notaDitemukan) apiFail_('NOT_FOUND', 'Foto nota tidak ditemukan.');
      var pemilikNota = String(notaDitemukan.row.transaksi_id || '');
      var logSekarang = indeksEdit !== -1 ? String(t.rows[indeksEdit].bbm_log_id || '') : '';
      if (pemilikNota && pemilikNota !== logSekarang) {
        apiFail_('VALIDATION', 'Foto nota sudah dipakai catatan lain.');
      }
    }

    var bbmLogId = indeksEdit !== -1
      ? String(t.rows[indeksEdit].bbm_log_id || '')
      : nextId_('riwayat_bbm', 'bbm_log_id', 'BBM-' + hariIniIso_().replace(/-/g, '') + '-', 4);
    var waktu = isoWaktu_(new Date());
    var notaLamaId = indeksEdit !== -1 ? String(t.rows[indeksEdit].nota_id || '') : '';

    var baris = {
      kendaraan_id: kendaraanId,
      tanggal: tanggal,
      jenis_bbm: jenisBbm,
      odometer_sebelum: odoSebelum,
      odometer_baru: odoBaru,
      jarak: jarak,
      nominal: nominal,
      harga_per_liter: hargaPerLiter,
      liter: liter,
      konsumsi_km_per_liter: konsumsi,
      spbu: spbu,
      no_nota: noNota,
      nota_id: notaId,
      catatan: catatan,
      status: 'Tersimpan',
      request_id: requestId,
      created_by: indeksEdit !== -1 ? String(t.rows[indeksEdit].created_by || sesi.user.user_id) : sesi.user.user_id,
      updated_at: waktu
    };

    if (indeksEdit !== -1) {
      writeRowByHeader_('riwayat_bbm', t.rowNumbers[indeksEdit], baris);
    } else {
      baris.bbm_log_id = bbmLogId;
      baris.created_at = waktu;
      insertRowByHeader_('riwayat_bbm', baris);
    }

    if (notaDitemukan) {
      writeRowByHeader_('nota', notaDitemukan.rowNumber, { transaksi_id: bbmLogId });
    }
    if (notaLamaId && notaLamaId !== notaId) {
      var lama = cariNota_(notaLamaId);
      if (lama) {
        ocrHapusFoto_(String(lama.row.drive_file_id || ''));
        clearRow_('nota', lama.rowNumber);
      }
    }

    if (odoBaru > kend.odometer_terakhir) {
      writeRowByHeader_('kendaraan', cariBarisKendaraan_(kendaraanId), { odometer_terakhir: odoBaru, updated_at: waktu });
    }

    logAktivitas_(sesi, indeksEdit !== -1 ? 'ubah_bbm' : 'simpan_bbm', 'riwayat_bbm', bbmLogId, jenisBbm + ' ' + liter + 'L');
    return {
      fuel: fuelLogLengkap_(bbmLogId),
      duplicate: false
    };
  });
}

function fuelCancel_(ctx, p) {
  var sesi = authRequireAdmin_(ctx);
  var id = validasiTeks_(p.bbm_log_id, 'Riwayat BBM', 40, true);
  return withWriteLock_(function () {
    pastikanSheetAda_('riwayat_bbm', HEADER_RIWAYAT_BBM);
    var t = readTable_('riwayat_bbm');
    for (var i = 0; i < t.rows.length; i++) {
      if (t.rows[i].bbm_log_id === id) {
        if (String(t.rows[i].status || '') !== 'Dibatalkan') {
          writeRowByHeader_('riwayat_bbm', t.rowNumbers[i], {
            status: 'Dibatalkan',
            updated_at: isoWaktu_(new Date())
          });
          logAktivitas_(sesi, 'batalkan_bbm', 'riwayat_bbm', id, validasiTeks_(p.alasan, 'Alasan', 200, false));
        }
        return fuelLogLengkap_(id);
      }
    }
    apiFail_('NOT_FOUND', 'Riwayat BBM tidak ditemukan.');
  });
}

/* ------------------------------- LAPORAN ------------------------------------ */

function reportsSummary_(ctx, p) {
  var sesi = authRequireSession_(ctx);
  var cocok = filterTransaksi_(p, sesi);
  var perUnit = {};
  var perKategori = {};
  var totalBiaya = 0;

  var daftarKategori = categoriesList_();
  var namaKategori = {};
  for (var i = 0; i < daftarKategori.length; i++) {
    namaKategori[daftarKategori[i].kategori_id] = daftarKategori[i].nama;
  }

  for (var j = 0; j < cocok.length; j++) {
    var entri = cocok[j];
    var total = Number(entri.row.total) || 0;
    totalBiaya += total;
    var k = entri.kendaraan;
    if (!perUnit[k.kendaraan_id]) {
      perUnit[k.kendaraan_id] = {
        kendaraan_id: k.kendaraan_id,
        plat_nomor: k.plat_nomor,
        nama_unit: k.nama_unit,
        jenis: k.jenis,
        total: 0,
        kunjungan: 0
      };
    }
    perUnit[k.kendaraan_id].total += total;
    perUnit[k.kendaraan_id].kunjungan += 1;

    for (var m = 0; m < entri.items.length; m++) {
      var it = entri.items[m];
      var kid = it.kategori_id || 'LAINNYA';
      if (!perKategori[kid]) {
        perKategori[kid] = {
          kategori_id: kid,
          nama: namaKategori[kid] || 'Tanpa kategori',
          total: 0,
          qty: 0
        };
      }
      perKategori[kid].total += Number(it.subtotal) || 0;
      perKategori[kid].qty += Number(it.qty) || 0;
    }
  }

  var daftarUnit = Object.keys(perUnit).map(function (id) { return perUnit[id]; })
    .sort(function (a, b) { return b.total - a.total; });
  var daftarKat = Object.keys(perKategori).map(function (id) { return perKategori[id]; })
    .sort(function (a, b) { return b.total - a.total; });

  return {
    total_biaya: Math.round(totalBiaya * 100) / 100,
    jumlah_kunjungan: cocok.length,
    per_unit: daftarUnit,
    per_kategori: daftarKat,
    periode: { dari: (p && p.dari) || '', sampai: (p && p.sampai) || '' },
    keterangan_kategori: 'Biaya per kategori dihitung dari subtotal item; diskon dan biaya lain tidak dibagi per kategori.'
  };
}

/* ------------------------------- TRIGGER ----------------------------------- */

function sudahLewatBatas_(waktuTeks, batasMs) {
  if (!waktuTeks) return false;
  var d = new Date(String(waktuTeks));
  return !isNaN(d.getTime()) && d.getTime() <= batasMs;
}

function cleanupDrafts() {
  return withWriteLock_(function () {
    var sekarangMs = Date.now();
    var batasDraftMs = sekarangMs - 24 * 3600 * 1000;
    var batasOperatorMs = sekarangMs - 30 * 24 * 3600 * 1000;

    // Kumpulkan ID user dengan role operator (data operator dihapus otomatis setelah 30 hari;
    // data admin dan owner bersifat permanen).
    var users = readTable_('users');
    var operatorIds = {};
    for (var u = 0; u < users.rows.length; u++) {
      if (String(users.rows[u].role || '').toLowerCase() === 'operator') {
        operatorIds[String(users.rows[u].user_id || '')] = true;
      }
    }

    // 1. Bersihkan transaksi + detail_transaksi milik operator yang lebih dari 30 hari
    var tTrx = readTable_('transaksi');
    var trxTerhapus = {};
    var jmlTrxHapus = 0;
    for (var tx = 0; tx < tTrx.rows.length; tx++) {
      var rTx = tTrx.rows[tx];
      var pembuatTx = String(rTx.created_by || '');
      if (operatorIds[pembuatTx] && sudahLewatBatas_(rTx.created_at || rTx.tanggal, batasOperatorMs)) {
        trxTerhapus[String(rTx.transaksi_id || '')] = true;
        clearRow_('transaksi', tTrx.rowNumbers[tx]);
        jmlTrxHapus += 1;
      }
    }
    if (jmlTrxHapus > 0) {
      var tDtl = readTable_('detail_transaksi');
      for (var d = 0; d < tDtl.rows.length; d++) {
        if (trxTerhapus[String(tDtl.rows[d].transaksi_id || '')]) {
          clearRow_('detail_transaksi', tDtl.rowNumbers[d]);
        }
      }
    }

    // 2. Bersihkan riwayat_bbm milik operator yang lebih dari 30 hari
    var jmlBbmHapus = 0;
    if (getDb_().getSheetByName('riwayat_bbm')) {
      var tBbm = readTable_('riwayat_bbm');
      for (var b = 0; b < tBbm.rows.length; b++) {
        var rBbm = tBbm.rows[b];
        if (operatorIds[String(rBbm.created_by || '')] &&
            sudahLewatBatas_(rBbm.created_at || rBbm.tanggal, batasOperatorMs)) {
          clearRow_('riwayat_bbm', tBbm.rowNumbers[b]);
          jmlBbmHapus += 1;
        }
      }
    }

    // 3. Bersihkan unit kendaraan milik operator yang lebih dari 30 hari
    var tKend = readTable_('kendaraan');
    var jmlUnitHapus = 0;
    for (var k = 0; k < tKend.rows.length; k++) {
      var rK = tKend.rows[k];
      if (operatorIds[String(rK.created_by || '')] && sudahLewatBatas_(rK.created_at, batasOperatorMs)) {
        clearRow_('kendaraan', tKend.rowNumbers[k]);
        jmlUnitHapus += 1;
      }
    }

    // 4. Bersihkan draft nota (> 24 jam) dan nota milik operator (> 30 hari)
    var t = readTable_('nota');
    var dihapus = 0;
    for (var i = 0; i < t.rows.length; i++) {
      var r = t.rows[i];
      var isDraftExpired = !String(r.transaksi_id || '') && sudahLewatBatas_(r.uploaded_at, batasDraftMs);
      var isOperatorExpired = operatorIds[String(r.uploaded_by || '')] && sudahLewatBatas_(r.uploaded_at, batasOperatorMs);
      if (!isDraftExpired && !isOperatorExpired) continue;
      ocrHapusFoto_(String(r.drive_file_id || ''));
      clearRow_('nota', t.rowNumbers[i]);
      dihapus += 1;
    }

    var sesi = readTable_('sessions');
    var sekarang = new Date();
    for (var j = 0; j < sesi.rows.length; j++) {
      var exp = new Date(sesi.rows[j].expires_at);
      if (isNaN(exp.getTime()) || exp.getTime() <= sekarang.getTime()) {
        clearRow_('sessions', sesi.rowNumbers[j]);
      }
    }
    return {
      draft_dihapus: dihapus,
      operator_transaksi_dihapus: jmlTrxHapus,
      operator_bbm_dihapus: jmlBbmHapus,
      operator_unit_dihapus: jmlUnitHapus
    };
  });
}

function pasangTriggerHarian() {
  var semua = ScriptApp.getProjectTriggers();
  for (var i = 0; i < semua.length; i++) {
    if (semua[i].getHandlerFunction() === 'cleanupDrafts') return semua[i].getTriggerId();
  }
  return ScriptApp.newTrigger('cleanupDrafts').timeBased().everyDays(1).create().getTriggerId();
}
