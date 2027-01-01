/**
 * auth.gs — login, hash password, sesi, dan pemeriksaan peran.
 * Token sesi acak hanya dikirim ke proxy sebagai cookie HttpOnly;
 * spreadsheet hanya menyimpan hash-nya.
 */

var PASSWORD_ITERASI = 1200;
var LOGIN_GAGAL_MAKS = 5;
var LOGIN_GAGAL_DETIK = 900;

function sha256Hex_(teks) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(teks), Utilities.Charset.UTF_8);
  return digest.map(function (b) {
    return ('0' + ((b < 0 ? b + 256 : b)).toString(16)).slice(-2);
  }).join('');
}

function hashPassword_(password, salt) {
  var h = sha256Hex_(salt + '|' + password);
  for (var i = 1; i < PASSWORD_ITERASI; i++) {
    h = sha256Hex_(h + '|' + salt + '|' + password);
  }
  return h;
}

function acakHex_(jumlahUuid) {
  var gabung = '';
  for (var i = 0; i < jumlahUuid; i++) gabung += Utilities.getUuid().replace(/-/g, '');
  return sha256Hex_(gabung);
}

function tokenAcak_() {
  return acakHex_(4) + '-' + Utilities.getUuid();
}

function kunciLockout_(username) {
  return 'lockout_' + sha256Hex_(username.toLowerCase());
}

function authRequireSession_(ctx) {
  var token = ctx.sessionToken;
  if (!token || typeof token !== 'string') apiFail_('UNAUTHORIZED', 'Sesi berakhir. Silakan masuk lagi.');
  var tokenHash = sha256Hex_(token);
  var sesi = readTable_('sessions');
  var sekarang = new Date();
  var barisSesi = null;
  for (var i = 0; i < sesi.rows.length; i++) {
    if (sesi.rows[i].token_hash === tokenHash) {
      var exp = new Date(sesi.rows[i].expires_at);
      if (isNaN(exp.getTime()) || exp.getTime() <= sekarang.getTime()) {
        withWriteLock_(function () { clearRow_('sessions', sesi.rowNumbers[i]); });
        apiFail_('UNAUTHORIZED', 'Sesi berakhir. Silakan masuk lagi.');
      }
      barisSesi = sesi.rows[i];
      break;
    }
  }
  if (!barisSesi) apiFail_('UNAUTHORIZED', 'Sesi berakhir. Silakan masuk lagi.');

  var users = readTable_('users');
  for (var j = 0; j < users.rows.length; j++) {
    if (users.rows[j].user_id === barisSesi.user_id && users.rows[j].status === 'Aktif') {
      return {
        user: {
          user_id: users.rows[j].user_id,
          username: users.rows[j].username,
          nama: users.rows[j].nama,
          role: users.rows[j].role
        },
        tokenHash: tokenHash
      };
    }
  }
  apiFail_('UNAUTHORIZED', 'Sesi berakhir. Silakan masuk lagi.');
}

function authRequireAdmin_(ctx) {
  var sesi = authRequireSession_(ctx);
  if (sesi.user.role !== 'admin') apiFail_('FORBIDDEN', 'Aksi ini hanya untuk admin.');
  return sesi;
}

function authLogin_(payload) {
  var username = String(payload.username || '').trim();
  var password = String(payload.password || '');
  if (!username || !password) apiFail_('UNAUTHORIZED', PESAN_LOGIN_GAGAL_);

  var cache = CacheService.getScriptCache();
  var kunci = kunciLockout_(username);
  if (cache.get(kunci)) apiFail_('UNAUTHORIZED', PESAN_LOGIN_GAGAL_);

  return withWriteLock_(function () {
    if (cache.get(kunci)) apiFail_('UNAUTHORIZED', PESAN_LOGIN_GAGAL_);

    var users = readTable_('users');
    var indeks = -1;
    for (var i = 0; i < users.rows.length; i++) {
      if (String(users.rows[i].username).toLowerCase() === username.toLowerCase() &&
          users.rows[i].status === 'Aktif') {
        indeks = i;
        break;
      }
    }
    if (indeks === -1) {
      catatGagalLogin_(cache, kunci, username);
      apiFail_('UNAUTHORIZED', PESAN_LOGIN_GAGAL_);
    }

    var baris = users.rows[indeks];
    var nomorBaris = users.rowNumbers[indeks];
    var cocok = false;

    if (String(baris.password_awal || '').length > 0) {
      // Login pertama: cocokkan password_awal, lalu buat salt + hash dan kosongkan password_awal.
      cocok = baris.password_awal === password;
      if (cocok) {
        var saltBaru = acakHex_(2);
        var hashBaru = hashPassword_(password, saltBaru);
        writeRowByHeader_('users', nomorBaris, {
          salt: saltBaru,
          password_hash: hashBaru,
          password_awal: ''
        });
        logAktivitas_({ user_id: baris.user_id }, 'aktifkan_akun', 'users', baris.user_id, 'Login pertama');
      }
    } else {
      var salt = String(baris.salt || '');
      var hash = String(baris.password_hash || '');
      if (salt && hash) cocok = hashPassword_(password, salt) === hash;
    }

    if (!cocok) {
      catatGagalLogin_(cache, kunci, username);
      apiFail_('UNAUTHORIZED', PESAN_LOGIN_GAGAL_);
    }

    cache.remove(kunci);
    var token = tokenAcak_();
    var jam = Number(getSetting_('sesi_berlaku_jam')) || 12;
    var dibuat = new Date();
    var kedaluwarsa = new Date(dibuat.getTime() + jam * 3600 * 1000);
    insertRowByHeader_('sessions', {
      token_hash: sha256Hex_(token),
      user_id: baris.user_id,
      created_at: isoWaktu_(dibuat),
      expires_at: isoWaktu_(kedaluwarsa)
    });
    writeRowByHeader_('users', nomorBaris, { terakhir_login: isoWaktu_(dibuat) });
    logAktivitas_({ user_id: baris.user_id }, 'login', 'users', baris.user_id, '');

    return {
      sessionToken: token,
      expiresInSeconds: jam * 3600,
      user: {
        user_id: baris.user_id,
        username: baris.username,
        nama: baris.nama,
        role: baris.role
      },
      appName: getSetting_('nama_aplikasi')
    };
  });
}

var PESAN_LOGIN_GAGAL_ = 'Username atau password salah';

function catatGagalLogin_(cache, kunci, username) {
  var mentah = cache.get('gagal_' + kunci);
  var jumlah = mentah ? Number(mentah) : 0;
  jumlah += 1;
  if (jumlah >= LOGIN_GAGAL_MAKS) {
    cache.put(kunci, '1', LOGIN_GAGAL_DETIK);
    cache.remove('gagal_' + kunci);
  } else {
    cache.put('gagal_' + kunci, String(jumlah), LOGIN_GAGAL_DETIK);
  }
  console.warn('Login gagal untuk ' + username + ' (' + jumlah + '/' + LOGIN_GAGAL_MAKS + ')');
}

function authLogout_(ctx) {
  var sesi = authRequireSession_(ctx);
  return withWriteLock_(function () {
    var tabel = readTable_('sessions');
    for (var i = 0; i < tabel.rows.length; i++) {
      if (tabel.rows[i].token_hash === sesi.tokenHash) {
        clearRow_('sessions', tabel.rowNumbers[i]);
      }
    }
    logAktivitas_(sesi, 'logout', 'sessions', '', '');
    return { keluar: true };
  });
}

function authMe_(ctx) {
  var sesi = authRequireSession_(ctx);
  return {
    user: sesi.user,
    appName: getSetting_('nama_aplikasi')
  };
}

function usersList_(ctx) {
  authRequireAdmin_(ctx);
  var t = readTable_('users');
  return t.rows.map(function (r) {
    return {
      user_id: String(r.user_id || ''),
      username: String(r.username || ''),
      nama: String(r.nama || ''),
      role: String(r.role || 'operator'),
      status: String(r.status || 'Aktif'),
      terakhir_login: String(r.terakhir_login || ''),
      created_at: String(r.created_at || ''),
      butuh_aktivasi: String(r.password_awal || '').length > 0
    };
  });
}

function hapusSesiUser_(userId) {
  var sesi = readTable_('sessions');
  for (var i = 0; i < sesi.rows.length; i++) {
    if (String(sesi.rows[i].user_id || '') === userId) {
      clearRow_('sessions', sesi.rowNumbers[i]);
    }
  }
}

function usersSave_(ctx, p) {
  var sesi = authRequireAdmin_(ctx);
  return withWriteLock_(function () {
    var t = readTable_('users');
    var id = String(p.user_id || '').trim();
    var indeks = -1;
    if (id) {
      for (var i = 0; i < t.rows.length; i++) {
        if (t.rows[i].user_id === id) indeks = i;
      }
    }
    var baru = indeks === -1;
    if (p.user_id && baru) apiFail_('NOT_FOUND', 'User tidak ditemukan.');

    var username = validasiTeks_(p.username, 'Username', 40, true);
    if (!/^[A-Za-z0-9_.-]{3,40}$/.test(username)) {
      apiFail_('VALIDATION', 'Username 3-40 karakter (huruf, angka, titik, garis bawah, atau hubung).');
    }
    var nama = validasiTeks_(p.nama, 'Nama', 80, true);
    var role = validasiTeks_(p.role, 'Role', 20, true);
    if (['admin', 'owner', 'operator'].indexOf(role) === -1) {
      apiFail_('VALIDATION', 'Role harus admin, owner, atau operator.');
    }
    var status = p.status === 'Tidak Aktif' ? 'Tidak Aktif' : 'Aktif';

    if (!baru && id === sesi.user.user_id && (status !== 'Aktif' || role !== 'admin')) {
      apiFail_('VALIDATION', 'Tidak bisa menonaktifkan atau mengubah role akun sendiri.');
    }

    for (var j = 0; j < t.rows.length; j++) {
      if (t.rows[j].user_id === id) continue;
      if (String(t.rows[j].username || '').toLowerCase() === username.toLowerCase()) {
        apiFail_('DUPLICATE', 'Username sudah digunakan.');
      }
    }

    var password = p.password === undefined || p.password === null ? '' : String(p.password);
    if (baru && password.length < 6) {
      apiFail_('VALIDATION', 'Password awal minimal 6 karakter.');
    }
    if (!baru && password.length > 0 && password.length < 6) {
      apiFail_('VALIDATION', 'Password baru minimal 6 karakter.');
    }

    var waktu = isoWaktu_(new Date());
    var data = {
      username: username,
      nama: nama,
      role: role,
      status: status
    };

    if (baru) {
      data.user_id = nextId_('users', 'user_id', 'USR-', 3);
      data.password_awal = password;
      data.password_hash = '';
      data.salt = '';
      data.terakhir_login = '';
      data.created_at = waktu;
      insertRowByHeader_('users', data);
    } else {
      if (password.length >= 6) {
        data.password_awal = password;
        data.password_hash = '';
        data.salt = '';
      }
      writeRowByHeader_('users', t.rowNumbers[indeks], data);
      data.user_id = id;
      data.terakhir_login = String(t.rows[indeks].terakhir_login || '');
      data.created_at = String(t.rows[indeks].created_at || '');
      if (status !== 'Aktif' || password.length >= 6) {
        hapusSesiUser_(id);
      }
    }

    logAktivitas_(sesi, baru ? 'tambah_user' : 'ubah_user', 'users', data.user_id, username + ' (' + role + ')');
    return {
      user_id: data.user_id,
      username: data.username,
      nama: data.nama,
      role: data.role,
      status: data.status,
      terakhir_login: data.terakhir_login,
      created_at: data.created_at,
      butuh_aktivasi: baru ? true : (password.length >= 6 || String(t.rows[indeks].password_awal || '').length > 0)
    };
  });
}

function usersDelete_(ctx, p) {
  var sesi = authRequireAdmin_(ctx);
  var id = validasiTeks_(p.user_id, 'User', 40, true);
  if (id === sesi.user.user_id) {
    apiFail_('VALIDATION', 'Tidak bisa menghapus akun yang sedang dipakai.');
  }
  return withWriteLock_(function () {
    var t = readTable_('users');
    for (var i = 0; i < t.rows.length; i++) {
      if (t.rows[i].user_id === id) {
        var username = String(t.rows[i].username || '');
        hapusSesiUser_(id);
        clearRow_('users', t.rowNumbers[i]);
        logAktivitas_(sesi, 'hapus_user', 'users', id, username);
        return { dihapus: true, user_id: id };
      }
    }
    apiFail_('NOT_FOUND', 'User tidak ditemukan.');
  });
}

// Jalankan manual dari editor Apps Script bila akun terkunci setelah 5 kali gagal login.
function bersihkanLockoutLogin() {
  var cache = CacheService.getScriptCache();
  var users = readTable_('users');
  for (var i = 0; i < users.rows.length; i++) {
    var kunci = kunciLockout_(String(users.rows[i].username || ''));
    cache.remove(kunci);
    cache.remove('gagal_' + kunci);
  }
  Logger.log('Kunci login telah dibersihkan.');
}

// Jalankan manual dari editor Apps Script untuk memeriksa komponen login (tanpa mencetak rahasia).
function diagnosaLogin() {
  var hasil = [];
  function cek(nama, fn) {
    try {
      hasil.push(nama + ': OK — ' + fn());
    } catch (err) {
      hasil.push(nama + ': GAGAL — ' + (err && err.message ? err.message : err));
    }
  }
  cek('pengaturan', function () {
    return 'zona=' + zonaWaktu_() + ', sesi_jam=' + getSetting_('sesi_berlaku_jam');
  });
  cek('isoWaktu_', function () { return isoWaktu_(new Date()); });
  cek('hashPassword_', function () { return 'panjang=' + hashPassword_('uji', 'garam').length; });
  cek('tokenAcak_', function () { return 'panjang=' + tokenAcak_().length; });
  cek('users', function () {
    var t = readTable_('users');
    return 'kolom=' + t.header.length + ', ' + t.rows.map(function (r) {
      return r.username + '(status=' + r.status +
        ', password_awal=' + String(r.password_awal || '').length +
        ', salt=' + String(r.salt || '').length +
        ', hash=' + String(r.password_hash || '').length + ')';
    }).join('; ');
  });
  cek('sessions', function () {
    return 'kolom=' + headerSheet_('sessions').header.length + ', baris=' + readTable_('sessions').rows.length;
  });
  cek('log_aktivitas', function () {
    return 'kolom=' + headerSheet_('log_aktivitas').header.length +
      ', idBerikut=' + nextId_('log_aktivitas', 'log_id', 'LOG-', 5);
  });
  var teks = hasil.join('\n');
  Logger.log(teks);
  return teks;
}
