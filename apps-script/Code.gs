/**
 * Code.gs — pintu masuk Web App Google Apps Script.
 * Setiap permintaan wajib membawa API_SECRET dari proxy Vercel.
 */

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({
    ok: true,
    data: { layanan: 'Buku Servis', pesan: 'Gunakan POST /api/rpc dari aplikasi.' }
  })).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    var mentah = String(e && e.postData && e.postData.contents || '');
    if (!mentah.trim()) {
      console.warn('doPost menerima body kosong. type=' +
        String(e && e.postData && e.postData.type || '') +
        ' length=' + String(e && e.postData && e.postData.length || 0));
      return jawaban_(false, 'VALIDATION', 'Permintaan kosong. Muat ulang halaman lalu coba lagi.');
    }
    var body = JSON.parse(mentah);
    var rahasia = PropertiesService.getScriptProperties().getProperty('API_SECRET');
    if (!rahasia || !body || body.apiSecret !== rahasia) {
      return jawaban_(false, 'UNAUTHORIZED', 'Akses ditolak.');
    }
    var action = String(body.action || '');
    var payload = body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
      ? body.payload : {};
    var ctx = { sessionToken: body.sessionToken || '' };
    var data = jalankanAksi_(action, payload, ctx);
    return jawaban_(true, null, data);
  } catch (err) {
    if (err && err.__apiError) {
      return jawaban_(false, err.code, err.message);
    }
    console.error('Buku Servis error [' + action + ']: ' + (err && err.stack ? err.stack : err));
    var debug = PropertiesService.getScriptProperties().getProperty('DEBUG_API') === '1';
    return jawaban_(false, 'SERVER', debug
      ? 'DEBUG [' + action + ']: ' + (err && err.message ? err.message : err)
      : PESAN_SERVER_);
  }
}

function jawaban_(ok, code, isi) {
  var keluar = ok
    ? { ok: true, data: isi === undefined ? {} : isi }
    : { ok: false, error: { code: code || 'SERVER', message: isi || PESAN_SERVER_ } };
  return ContentService.createTextOutput(JSON.stringify(keluar))
    .setMimeType(ContentService.MimeType.JSON);
}

function jalankanAksi_(action, payload, ctx) {
  switch (action) {
    case 'auth.config': return { appName: getSetting_('nama_aplikasi') || 'Buku Servis' };
    case 'auth.login': return authLogin_(payload);
    case 'auth.logout': return authLogout_(ctx);
    case 'auth.me': return authMe_(ctx);
    case 'users.list': return usersList_(ctx);
    case 'users.save': return usersSave_(ctx, payload);
    case 'users.delete': return usersDelete_(ctx, payload);

    case 'vehicles.list': return vehiclesList_(ctx, payload);
    case 'vehicles.save': return vehiclesSave_(ctx, payload);
    case 'vehicles.setStatus': return vehiclesSetStatus_(ctx, payload);

    case 'transactions.list': return transactionsList_(ctx, payload);
    case 'transactions.get': return transactionsGet_(ctx, payload);
    case 'transactions.save': return transactionsSave_(ctx, payload);
    case 'transactions.cancel': return transactionsCancel_(ctx, payload);

    case 'receipts.upload': return receiptsUpload_(ctx, payload);
    case 'receipts.getImage': return receiptsGetImage_(ctx, payload);
    case 'receipts.discard': return receiptsDiscard_(ctx, payload);

    case 'categories.list': authRequireSession_(ctx); return categoriesList_();
    case 'categories.save': return categoriesSave_(ctx, payload);

    case 'fuel.configList': authRequireSession_(ctx); return fuelConfigList_();
    case 'fuel.configSave': return fuelConfigSave_(ctx, payload);
    case 'fuel.list': return fuelList_(ctx, payload);
    case 'fuel.get': return fuelGet_(ctx, payload);
    case 'fuel.lastOdometer': return fuelLastOdometer_(ctx, payload);
    case 'fuel.save': return fuelSave_(ctx, payload);
    case 'fuel.cancel': return fuelCancel_(ctx, payload);

    case 'reports.summary': return reportsSummary_(ctx, payload);

    default:
      apiFail_('VALIDATION', 'Aksi tidak dikenal: ' + action);
  }
}
