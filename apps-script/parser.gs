/**
 * parser.gs — pembaca teks hasil OCR nota bengkel.
 * Modul murni tanpa layanan Google agar mudah diganti atau diuji terpisah.
 */

var BULAN_ID = {
  jan: 1, januari: 1,
  feb: 2, februari: 2,
  mar: 3, maret: 3,
  apr: 4, april: 4,
  mei: 5,
  jun: 6, juni: 6,
  jul: 7, juli: 7,
  agu: 8, agustus: 8,
  sep: 9, september: 9,
  okt: 10, oktober: 10,
  nov: 11, november: 11,
  des: 12, desember: 12
};

var KATA_KUNCI_KATEGORI = [
  { kata: ['OLI MESIN', 'OLI 10W', 'OLI 20W', 'OLI 5W', 'GANTI OLI'], nama: 'Ganti oli mesin' },
  { kata: ['OLI GARDAN', 'OLI TRANSMISI', 'OLI MATIC', 'OLI DIFFERENTIAL'], nama: 'Oli transmisi / gardan' },
  { kata: ['FILTER OLI', 'FILTER UDARA', 'FILTER KABIN', 'FILTER BENSIN', 'FILTER'], nama: 'Filter' },
  { kata: ['TUNE UP', 'SERVIS BERKALA', 'SERVIS RUTIN', 'SETEL'], nama: 'Tune up' },
  { kata: ['SPOORING', 'BALANCING'], nama: 'Spooring dan balancing' },
  { kata: ['BAN DALAM', 'BAN LUAR', 'BAN DEPAN', 'BAN BELAKANG', 'TAMBAL', 'PASANG BAN', 'BAN '], nama: 'Ban' },
  { kata: ['KAMPAS', 'MINYAK REM', 'REMP', 'REM DEPAN', 'REM BELAKANG', 'BLAK REM', 'SEPATU REM', 'FIRODO', 'FERODO', 'CAKRAM', 'KALIPER', 'MASTER REM'], nama: 'Rem' },
  { kata: ['JASA', 'UPAH', 'TENAGA KERJA', 'PASANG', 'PEMASANGAN', 'PSG ', 'PSE '], nama: 'Jasa' },
  { kata: ['KAKI-KAKI', 'KAKI KAKI', 'SHOCK', 'SHOK', 'BALL JOINT', 'BREKET', 'TIANG', 'LONGKAR', 'LAHER', 'BEARING', 'KOMSTIR', 'BOSH'], nama: 'Kaki-kaki' },
  { kata: ['AKI', 'BATERAI', 'ALTERNATOR', 'DYNAMO', 'KELISTRIKAN', 'LAMPU', 'SEKRING', 'KIPROK', 'SPUL', 'RELAY', 'KLAKSON'], nama: 'Aki dan kelistrikan' },
  { kata: ['BUSI'], nama: 'Busi' },
  { kata: ['RANTAI', 'GEAR', 'KARET GIR', 'KARET TROMOL', ' GIR', 'V-BELT', 'V BELT', 'SPROCKET'], nama: 'Rantai' },
  { kata: ['CVT', 'BELT CVT', 'ROLLER', 'RUMAH ROLLER', 'MANGKOK GANDA'], nama: 'CVT' },
  { kata: ['FREON', 'KOMPRESOR AC', 'AC MOBIL', 'SERVIS AC', 'ISI AC'], nama: 'AC' },
  { kata: ['RADIATOR', 'PENDINGIN', 'COOLANT', 'AIR RADIATOR'], nama: 'Radiator' },
  { kata: ['AKSESORIS', 'SPION', 'HANDGRIP', 'KARET STEP', 'FOOTSTEP'], nama: 'Aksesoris' },
  { kata: ['CAT ', 'PENGECATAN', 'BODY ', 'LEMPUNG', 'SPAKBOR'], nama: 'Body' }
];

function parseIndonesianNumber(text) {
  if (text === null || text === undefined) return null;
  var s = String(text).trim();
  if (!s) return null;
  s = s.replace(/Rp\.?\s*/gi, '').replace(/\s+/g, '');
  s = s.replace(/[,\-]+$/, '');
  if (/^\d{1,3}(?:-\d{3})+$/.test(s)) {
    s = s.replace(/-/g, '');
  }
  if (!/^\d[\d.,]*$/.test(s)) return null;

  var punyaTitik = s.indexOf('.') !== -1;
  var punyaKoma = s.indexOf(',') !== -1;
  if (punyaTitik && punyaKoma) {
    s = s.replace(/\./g, '').replace(/,/g, '.');
  } else if (punyaTitik) {
    var bagianTitik = s.split('.');
    if (bagianTitik.length > 2) {
      for (var bt = 1; bt < bagianTitik.length; bt++) {
        if (bagianTitik[bt].length !== 3) return null;
      }
      s = bagianTitik.join('');
    } else if (bagianTitik[bagianTitik.length - 1].length === 3) {
      s = bagianTitik.join('');
    }
  } else if (punyaKoma) {
    var bagianKoma = s.split(',');
    if (bagianKoma.length > 2 || bagianKoma[bagianKoma.length - 1].length === 3) {
      s = bagianKoma.join('');
    } else {
      s = bagianKoma.join('.');
    }
  }
  var angka = Number(s);
  return isFinite(angka) ? Math.round(angka * 100) / 100 : null;
}

function tanggalValid_(tahun, bulan, hari) {
  if (tahun < 1990 || tahun > 2100 || bulan < 1 || bulan > 12 || hari < 1 || hari > 31) return false;
  var d = new Date(Date.UTC(tahun, bulan - 1, hari));
  return d.getUTCFullYear() === tahun && d.getUTCMonth() === bulan - 1 && d.getUTCDate() === hari;
}

function formatTanggalIso_(tahun, bulan, hari) {
  return tahun + '-' + ('0' + bulan).slice(-2) + '-' + ('0' + hari).slice(-2);
}

function parseOcrDate(text) {
  if (!text) return null;
  var s = String(text).replace(/\u00a0/g, ' ').trim();

  var m = s.match(/\b(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{2,4})\b/);
  if (m) {
    var tahun = Number(m[3]);
    if (tahun < 100) tahun += tahun <= 40 ? 2000 : 1900;
    var bulan = Number(m[2]);
    var hari = Number(m[1]);
    // Format Asia/Jakarta kadang ditulis MM/DD/YYYY; bulan pertama > 12 menandakan DD/MM
    if (bulan > 12 && hari <= 12) {
      var tukar = bulan; bulan = hari; hari = tukar;
    }
    if (tanggalValid_(tahun, bulan, hari)) return formatTanggalIso_(tahun, bulan, hari);
  }

  m = s.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})\b/);
  if (m) {
    var bln = BULAN_ID[m[2].toLowerCase()];
    var hr = Number(m[1]);
    var th = Number(m[3]);
    if (bln && tanggalValid_(th, bln, hr)) return formatTanggalIso_(th, bln, hr);
  }

  m = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (m) {
    var th2 = Number(m[1]);
    var bln2 = Number(m[2]);
    var hr2 = Number(m[3]);
    if (tanggalValid_(th2, bln2, hr2)) return formatTanggalIso_(th2, bln2, hr2);
  }
  return null;
}

function sarankanKategori_(namaItem, kategoriList) {
  var upper = String(namaItem || '').toUpperCase();
  for (var i = 0; i < KATA_KUNCI_KATEGORI.length; i++) {
    var aturan = KATA_KUNCI_KATEGORI[i];
    var cocok = false;
    for (var j = 0; j < aturan.kata.length; j++) {
      if (upper.indexOf(aturan.kata[j]) !== -1) { cocok = true; break; }
    }
    if (!cocok) continue;
    for (var k = 0; k < kategoriList.length; k++) {
      var kat = kategoriList[k];
      if (kat.status !== 'Aktif') continue;
      if (String(kat.nama).toLowerCase().indexOf(aturan.nama.toLowerCase()) !== -1) {
        return { kategori_id: kat.kategori_id, kategori_nama: kat.nama };
      }
    }
  }
  for (var m = 0; m < kategoriList.length; m++) {
    var cadangan = kategoriList[m];
    if (cadangan.status === 'Aktif' && String(cadangan.nama || '').trim().toLowerCase() === 'lainnya') {
      return { kategori_id: cadangan.kategori_id, kategori_nama: cadangan.nama };
    }
  }
  return { kategori_id: '', kategori_nama: '' };
}

function parseReceiptText(rawText, kategoriList) {
  var kategori = kategoriList || [];
  var hasil = {
    fields: {
      tanggal: '',
      bengkel: '',
      no_nota: '',
      odometer: '',
      total_nota: null,
      harga_per_liter: null,
      liter: null,
      jenis_bbm: ''
    },
    items: [],
    subtotal_item: 0,
    total_cocok: false
  };
  if (!rawText || !String(rawText).trim()) return hasil;

  var trimmedRaw = String(rawText).trim();
  if (trimmedRaw.charAt(0) === '{') {
    try {
      var g = JSON.parse(trimmedRaw);
      if (g && g.__gemini) {
        hasil.fields.tanggal = parseOcrDate(String(g.tanggal || '')) || '';
        hasil.fields.bengkel = String(g.bengkel || '').trim().slice(0, 80);
        hasil.fields.no_nota = String(g.no_nota || '').trim().slice(0, 24);
        hasil.fields.odometer = g.odometer ? String(g.odometer).replace(/[^\d]/g, '') : '';
        hasil.fields.total_nota = isFinite(Number(g.total_nota)) && Number(g.total_nota) > 0
          ? Math.round(Number(g.total_nota)) : null;
        hasil.fields.jenis_bbm = String(g.jenis_bbm || '').trim();
        hasil.fields.harga_per_liter = isFinite(Number(g.harga_per_liter)) && Number(g.harga_per_liter) >= 100
          ? Math.round(Number(g.harga_per_liter)) : null;
        hasil.fields.liter = isFinite(Number(g.liter)) && Number(g.liter) > 0
          ? Number(g.liter) : null;

        var gItems = Array.isArray(g.items) ? g.items : [];
        for (var gi = 0; gi < gItems.length && hasil.items.length < 30; gi++) {
          var git = gItems[gi] || {};
          var gNama = String(git.nama_item || '').trim();
          var gHarga = Number(git.harga_satuan);
          var gQty = Math.max(1, Math.min(99, Math.round(Number(git.qty) || 1)));
          if (!gNama || !isFinite(gHarga) || gHarga < 0) continue;
          var gSaran = sarankanKategori_(gNama, kategori);
          hasil.items.push({
            nama_item: gNama.slice(0, 120),
            qty: gQty,
            satuan: String(git.satuan || 'pcs').trim().slice(0, 20) || 'pcs',
            harga_satuan: Math.round(gHarga),
            kategori_id: gSaran.kategori_id,
            kategori_nama: gSaran.kategori_nama
          });
        }
        for (var gf = 0; gf < hasil.items.length; gf++) {
          hasil.subtotal_item += hasil.items[gf].qty * hasil.items[gf].harga_satuan;
        }
        hasil.subtotal_item = Math.round(hasil.subtotal_item);
        // Jika model terlanjur mengisi qty > 1 padahal harga_satuan sudah merupakan total baris,
        // cek apakah jumlah dengan qty = 1 persis sama dengan total_nota.
        if (hasil.fields.total_nota !== null && hasil.subtotal_item !== hasil.fields.total_nota) {
          var jumlahTanpaKali = 0;
          for (var g1 = 0; g1 < hasil.items.length; g1++) {
            jumlahTanpaKali += hasil.items[g1].harga_satuan;
          }
          jumlahTanpaKali = Math.round(jumlahTanpaKali);
          if (jumlahTanpaKali === hasil.fields.total_nota) {
            for (var g2 = 0; g2 < hasil.items.length; g2++) {
              hasil.items[g2].qty = 1;
            }
            hasil.subtotal_item = jumlahTanpaKali;
          }
        }
        hasil.total_cocok = hasil.fields.total_nota !== null && hasil.subtotal_item > 0 &&
          hasil.fields.total_nota === hasil.subtotal_item;
        return hasil;
      }
    } catch (err) {
      // Bukan JSON Gemini yang valid; lanjut ke parser teks biasa.
    }
  }

  var baris = String(rawText)
    .replace(/\u00a0/g, ' ')
    .split(/\r?\n/)
    .map(function (b) { return b.replace(/\s+/g, ' ').trim(); })
    .filter(function (b) { return b.length > 0; });

  if (!baris.length) return hasil;

  var isiTanggal = baris.slice(0, 40);
  for (var a = 0; a < isiTanggal.length; a++) {
    if (/\b(TGL|TANGGAL|DATE)\b/i.test(isiTanggal[a])) {
      var tglLabel = parseOcrDate(isiTanggal[a]);
      if (tglLabel) { hasil.fields.tanggal = tglLabel; break; }
    }
  }
  if (!hasil.fields.tanggal) {
    for (var b = 0; b < isiTanggal.length; b++) {
      var tgl = parseOcrDate(isiTanggal[b]);
      if (tgl) { hasil.fields.tanggal = tgl; break; }
    }
  }

  var penandaBengkel = /BENGKEL|SERVIS|SERVICE\s+STATION|WARUNG|AHASS|HONDA|YAMAHA|SUZUKI|TOYOTA|DAIHATSU|Kawasaki|MOTOR|MOBIL|AUTO|GARAGE|SPBU|PERTAMINA|PERTASHOP|SHELL|VIVO/i;
  for (var c = 0; c < baris.length; c++) {
    var kandidat = baris[c];
    if (kandidat.length < 3 || kandidat.length > 80) continue;
    if (/TOTAL|JUMLAH|SUBTOTAL|NO\.?\s*NOTA|HORMAT\s+KAMI|TANDA\s+TERIMA/i.test(kandidat)) continue;
    if (/\b(JL\.?|JALAN|HP\/?WA|TELP|NO\.?\s*\d)\b/i.test(kandidat)) continue;
    if (!/\b(SPBU|PERTASHOP)\b/i.test(kandidat) && /\d{1,3}[.,\-]\d{3}/.test(kandidat)) continue;
    if (parseOcrDate(kandidat)) continue;
    if (penandaBengkel.test(kandidat) && /[A-Za-z]/.test(kandidat)) {
      hasil.fields.bengkel = kandidat.replace(/^[^A-Za-z0-9]+/, '').slice(0, 80);
      break;
    }
  }

  var teksGabung = baris.join('\n');
  var nota = teksGabung.match(/(?:NO(?:MOR)?\.?\s*(?:NOTA|INVOICE|KWITANSI|STRUK|TRANSAKSI)|NOTA\s*NO\.?|NOTA|INVOICE)\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-\/]{1,20})/i);
  if (nota) {
    var kandidatNota = nota[1].replace(/[^A-Za-z0-9\-\/]/g, '').slice(0, 24);
    if (/\d/.test(kandidatNota) && !/^(BANYAKNYA|NAMA|BARANG|HARGA|JUMLAH|TUAN|TOKO)$/i.test(kandidatNota)) {
      hasil.fields.no_nota = kandidatNota;
    }
  }

  var km = teksGabung.match(/(?:ODOMETER|KILOMETER|KM\s*(?:TERAKHIR|SAAT INI)?|JARAK\s*TEMPUH)\s*[:.]?\s*([\d.,]{3,12})/i);
  if (km) {
    var angkaKm = parseIndonesianNumber(km[1]);
    if (angkaKm !== null && angkaKm > 0) hasil.fields.odometer = String(Math.round(angkaKm));
  }

  var jenisBbmMatch = teksGabung.match(/(?:JENIS\s+BBM|PRODUK)\s*[:.]?\s*([A-Za-z0-9 ]{3,30})/i);
  if (jenisBbmMatch) {
    hasil.fields.jenis_bbm = jenisBbmMatch[1].trim();
  }

  var hargaLiterMatch = teksGabung.match(/(?:HARGA\s*\/\s*LITER|HARGA\s+PER\s+LITER)\s*[:.]?\s*(?:Rp\.?\s*)?([\d.,]{3,12})/i);
  if (hargaLiterMatch) {
    var hpl = parseIndonesianNumber(hargaLiterMatch[1]);
    if (hpl !== null && hpl >= 100) hasil.fields.harga_per_liter = Math.round(hpl);
  }

  var literMatch = teksGabung.match(/(?:^|\n)\s*(?:LITER|VOLUME)\s*[:.]?\s*([\d.,]{1,10})/i);
  if (literMatch) {
    var ltr = parseIndonesianNumber(literMatch[1]);
    if (ltr !== null && ltr > 0 && ltr < 10000) hasil.fields.liter = ltr;
  }

  var angkaTotal = [];
  for (var d = 0; d < baris.length; d++) {
    if (/^(?:GRAND\s+TOTAL|TOTAL|JUMLAH)\b/i.test(baris[d])) {
      var gabungTotal = baris[d];
      if (!/\d/.test(gabungTotal) && d + 1 < baris.length) gabungTotal += ' ' + baris[d + 1];
      if (!/\d/.test(gabungTotal) && d + 2 < baris.length) gabungTotal += ' ' + baris[d + 2];
      var temuan = (gabungTotal.match(/[\d.,]+/g) || [])
        .map(parseIndonesianNumber)
        .filter(function (n) { return n !== null && n > 0; });
      if (temuan.length) angkaTotal = temuan;
    }
  }
  if (angkaTotal.length) {
    hasil.fields.total_nota = Math.max.apply(null, angkaTotal);
  }

  var isiHeader = /^(NO\.?|NAMA|ITEM|BARANG|JASA|QTY|JUMLAH|HARGA|SUBTOTAL|KETERANGAN|TOTAL|GRAND|\-+=+|_+$)/i;
  var barisBukanItem = /^(NOTA\b|NOMOR\b|BANYAKNYA|TUAN|TOKO|HORMAT|TANDA\s*TERIMA|TGL|TANGGAL|JAM\b|NO\.?\s*NOTA|BENGKEL|SPBU\b|PERTAMINA\b|PERTASHOP\b|RUAS\b|ALAMAT|JL\.?|J\.?\s+[A-Z]|JALAN|TELP|HP|WA|KARYAWAN|KASIR|JENIS\s+BBM|HARGA\s*\/|LITER\b|TERIMA\s+KASIH|SELAMAT\s+JALAN)/i;
  var barisHargaSaja = /^(?:Rp\.?\s*)?(\d{1,3}(?:[.,\-]\d{3})+[,\-]*)$/i;
  for (var e = 0; e < baris.length && hasil.items.length < 30; e++) {
    var l = baris[e];
    if (l.length < 4 || isiHeader.test(l) || /^(?:GRAND\s+TOTAL|TOTAL|SUBTOTAL|JUMLAH)\b/i.test(l)) continue;
    if (parseOcrDate(l) && !/\d{1,3}\s+[A-Za-z]/.test(l)) continue;

    var qty = 1;
    var namaItem = '';
    var harga = null;

    var polaQty = l.match(/^(\d{1,3})\s*(?:x|pcs|botol|set|kali)?\s+(.{3,}?)\s+([\d.,\-]{3,})\s*$/i);
    if (polaQty) {
      qty = Number(polaQty[1]);
      namaItem = polaQty[2].trim();
      harga = parseIndonesianNumber(polaQty[3]);
    } else {
      var polaNama = l.match(/^(.{3,}?)\s+([\d.,\-]{4,})\s*$/);
      if (polaNama) {
        namaItem = polaNama[1].trim();
        harga = parseIndonesianNumber(polaNama[2]);
      } else if (e + 1 < baris.length && barisHargaSaja.test(baris[e + 1])) {
        // Google Drive OCR sering memisahkan nama barang dan kolom harga ke 2 baris berturut-turut.
        if (!barisBukanItem.test(l) && !/^[\d\s.,\-\/]+$/.test(l) && /[A-Za-z]/.test(l)) {
          namaItem = l.replace(/[.\s]+$/, '').trim();
          harga = parseIndonesianNumber(baris[e + 1]);
          e += 1;
        }
      }
    }

    if (harga === null || harga < 1000 || qty < 1 || qty > 99 || namaItem.length < 2) continue;
    if (!/[A-Za-z]/.test(namaItem)) continue;
    if (barisBukanItem.test(namaItem)) continue;
    if (hasil.fields.bengkel && namaItem.toUpperCase() === hasil.fields.bengkel.toUpperCase()) continue;

    var saran = sarankanKategori_(namaItem, kategori);
    hasil.items.push({
      nama_item: namaItem.slice(0, 120),
      qty: qty,
      satuan: /botol/i.test(namaItem) ? 'botol' : /set/i.test(namaItem) ? 'set' : 'pcs',
      harga_satuan: harga,
      kategori_id: saran.kategori_id,
      kategori_nama: saran.kategori_nama
    });
  }

  for (var f = 0; f < hasil.items.length; f++) {
    hasil.subtotal_item += hasil.items[f].qty * hasil.items[f].harga_satuan;
  }
  hasil.subtotal_item = Math.round(hasil.subtotal_item);
  hasil.total_cocok = hasil.fields.total_nota !== null && hasil.subtotal_item > 0 &&
    hasil.fields.total_nota === hasil.subtotal_item;
  return hasil;
}
