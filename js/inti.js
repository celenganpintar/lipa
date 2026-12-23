/* Lipa — inti.js
 * Alat bersama: DOM, format, penyimpanan lokal, klien API (anti-ganda), sesi pembaca & admin, katalog, progres, cache offline, toast, lembar bawah, dan router. */
(function () {
  'use strict';
  var L = window.Lipa = window.Lipa || {};
  L.VERSI = '1.3.0';

  /* ================= DOM & format ================= */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function ikon(nama, kelas) { return '<svg class="ikon ' + (kelas || '') + '" aria-hidden="true"><use href="#i-' + nama + '"/></svg>'; }
  function el(html) { var t = document.createElement('template'); t.innerHTML = String(html).trim(); return t.content.firstElementChild; }
  var angkaID = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });
  function fmtUkuran(b) {
    b = Number(b) || 0;
    if (b >= 1073741824) return angkaID.format(b / 1073741824) + ' GB';
    if (b >= 1048576) return angkaID.format(Math.round(b / 104857.6) / 10) + ' MB';
    if (b >= 1024) return Math.round(b / 1024) + ' KB';
    return b + ' B';
  }
  function fmtRelatif(t) {
    var d = (Date.now() - Number(t)) / 1000;
    if (!isFinite(d) || d < 60) return 'baru saja';
    if (d < 3600) return Math.floor(d / 60) + ' menit lalu';
    if (d < 86400) return Math.floor(d / 3600) + ' jam lalu';
    if (d < 86400 * 30) return Math.floor(d / 86400) + ' hari lalu';
    return new Date(Number(t)).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function salam() {
    var j = new Date().getHours();
    return j >= 4 && j < 11 ? 'Selamat Pagi' : j >= 11 && j < 15 ? 'Selamat Siang' : j >= 15 && j < 18 ? 'Selamat Sore' : 'Selamat Malam';
  }
  function hariIni() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function tunggu(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function normal(s) { return String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

  /* ================= penyimpanan lokal ================= */
  var simpan = {
    get: function (k, bawaan) { try { var v = localStorage.getItem(k); return v == null ? bawaan : JSON.parse(v); } catch (e) { return bawaan; } },
    set: function (k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(k); } catch (e) { } }
  };
  function idPerangkat() {
    var id = simpan.get('lipa:perangkat', '');
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) {
      id = (crypto.randomUUID ? crypto.randomUUID() : 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12));
      simpan.set('lipa:perangkat', id);
    }
    return id;
  }

  var S = L.S = {
    katalog: simpan.get('lipa:katalog', null),
    progres: simpan.get('lipa:progres', {}),
    favorit: simpan.get('lipa:favorit', []),
    pref: Object.assign({ tema: 'sistem', modeBaca: 'terang', efek: 'kertas', cara: 'buku' }, simpan.get('lipa:pref', {})),
    offline: new Set(),
    online: navigator.onLine !== false,
    admin: simpan.get('lipa:admin', null),
    pembaca: simpan.get('lipa:pembaca', null),
    alasanKeluar: null,
    katalogDiambil: 0
  };
  function simpanPref() { simpan.set('lipa:pref', S.pref); }

  /* ================= peristiwa ================= */
  function kirim(nama, detail) { window.dispatchEvent(new CustomEvent('lipa:' + nama, { detail: detail })); }
  function dengar(nama, fn) { window.addEventListener('lipa:' + nama, function (e) { fn(e.detail); }); }

  /* ================= klien API ================= */
  function ApiGalat(pesan, kode, data) { this.message = pesan; this.pesan = pesan; this.kode = kode || 'GAGAL'; this.data = data || null; }
  ApiGalat.prototype = Object.create(Error.prototype);
  ApiGalat.prototype.name = 'ApiGalat';

  var CFG = window.LIPA_CONFIG || {};
  function gasUrl() { return String(CFG.GAS_URL || '').trim(); }
  function konfigSiap() { var u = gasUrl(); return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(u); }
  var AKSI_PUBLIK = { ping: 1, infoMasuk: 1, masukPembaca: 1, login: 1 };
  var AKSI_PEMBACA = { katalog: 1, logBaca: 1 };
  var AKSI_BACA = { ping: 1, infoMasuk: 1, katalog: 1, adminBoot: 1, dashboard: 1, pembacaDaftar: 1 };
  var _jalan = {};
  var _epoch = 0;

  function api(aksi, data, opsi) {
    opsi = opsi || {};
    var badan = Object.assign({ aksi: aksi }, data || {});
    if (AKSI_PEMBACA[aksi]) {
      var tk = tokenBaca();
      if (!tk) return Promise.reject(new ApiGalat('Silakan masuk dengan akun Google untuk membaca.', 'SESI_PEMBACA'));
      badan.token = tk;
    } else if (!AKSI_PUBLIK[aksi]) {
      if (!S.admin || !S.admin.token) return Promise.reject(new ApiGalat('Sesi tidak sah. Silakan masuk lagi.', 'SESI'));
      badan.token = S.admin.token;
    }
    if (!AKSI_BACA[aksi]) { _epoch++; return jalankan(badan, opsi); }
    var k = _epoch + '|' + JSON.stringify(badan);
    if (_jalan[k]) return _jalan[k];
    var p = jalankan(badan, opsi);
    _jalan[k] = p;
    p.then(function () { delete _jalan[k]; }, function () { delete _jalan[k]; });
    return p;
  }

  function jalankan(badan, opsi) {
    if (!konfigSiap()) return Promise.reject(new ApiGalat('Konfigurasi belum lengkap: alamat server (js/config.js) belum diisi.', 'KONFIG'));
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var batas = setTimeout(function () { if (ctrl) ctrl.abort(); }, opsi.timeout || 30000);
    return fetch(gasUrl(), {
      method: 'POST', body: JSON.stringify(badan), redirect: 'follow', cache: 'no-store',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      return res.text().then(function (t) {
        var j;
        try { j = JSON.parse(t); } catch (e) { throw new ApiGalat('Server membalas tidak valid. Pastikan URL /exec benar dan akses "Siapa saja".', 'BALASAN'); }
        if (!j.ok) {
          if (j.kode === 'SESI') { aturAdmin(null); kirim('sesi-habis'); }
          if (j.kode === 'SESI_PEMBACA' && AKSI_PEMBACA[badan.aksi]) sesiPembacaHabis(badan.token);
          if (j.kode === 'AKSES_DICABUT') cabutAkses((j.data && j.data.email) || '');
          throw new ApiGalat(j.pesan || 'Permintaan gagal.', j.kode, j.data);
        }
        return j.data;
      });
    }, function (e) {
      if (e && e.name === 'AbortError') throw new ApiGalat('Server terlalu lama menjawab. Coba lagi.', 'WAKTU');
      throw new ApiGalat('Tidak bisa terhubung ke server. Periksa internet Anda.', 'JARINGAN');
    }).finally(function () { clearTimeout(batas); });
  }

  function aturAdmin(sesi) {
    S.admin = sesi && sesi.token ? { token: sesi.token, kedaluwarsa: sesi.kedaluwarsa } : null;
    if (S.admin) simpan.set('lipa:admin', S.admin); else simpan.del('lipa:admin');
  }
  function adminAktif() { return !!(S.admin && S.admin.token && S.admin.kedaluwarsa > Date.now() + 60000); }

  /* ================= sesi pembaca (akun Google terdaftar) ================= */
  function aturPembaca(sesi) {
    S.pembaca = sesi && sesi.token ? { token: sesi.token, kedaluwarsa: sesi.kedaluwarsa, email: sesi.email || '', nama: sesi.nama || '', foto: sesi.foto || '' } : null;
    if (S.pembaca) simpan.set('lipa:pembaca', S.pembaca); else simpan.del('lipa:pembaca');
  }
  function pembacaMasuk() { return !!(S.pembaca && S.pembaca.token); }
  /** Boleh membuka rak & buku: pembaca sudah masuk, atau Admin sedang masuk di perangkat ini. */
  function bolehBaca() { return pembacaMasuk() || adminAktif(); }
  function tokenBaca() { return pembacaMasuk() ? S.pembaca.token : adminAktif() ? S.admin.token : ''; }
  function sesiPembacaHabis(tokenDipakai) {
    if (S.pembaca && tokenDipakai === S.pembaca.token) aturPembaca(null);
    else if (S.admin && tokenDipakai === S.admin.token) { aturAdmin(null); kirim('sesi-habis'); }
    S.alasanKeluar = { alasan: 'sesi' };
    kirim('pembaca-keluar', S.alasanKeluar);
  }
  /** Email dicabut Admin: keluar, lalu hapus katalog, buku offline, dan sampul dari perangkat ini. */
  function cabutAkses(email) {
    aturPembaca(null);
    S.katalog = null; simpan.del('lipa:katalog'); petakan();
    S.offline = new Set();
    var hapusCache = function () { if ('caches' in window) { caches.delete(CACHE_PDF).catch(function () { }); caches.delete('lipa-sampul-v1').catch(function () { }); } };
    hapusCache();
    // sampul yang sedang diunduh service worker bisa tersimpan lagi sesaat kemudian, jadi hapus ulang
    setTimeout(hapusCache, 1500); setTimeout(hapusCache, 6000);
    S.alasanKeluar = { alasan: 'dicabut', email: email };
    kirim('pembaca-keluar', S.alasanKeluar);
  }

  /* ================= katalog ================= */
  var _peta = { buku: {}, rak: {} };
  function petakan() {
    _peta = { buku: {}, rak: {} };
    var k = S.katalog;
    if (!k) return;
    (k.rak || []).forEach(function (r) { _peta.rak[r.id] = r; });
    (k.buku || []).forEach(function (b) { _peta.buku[b.id] = b; });
  }
  petakan();
  var katalog = {
    ada: function () { return !!(S.katalog && S.katalog.rak); },
    rak: function () { return (S.katalog && S.katalog.rak) || []; },
    buku: function () { return (S.katalog && S.katalog.buku) || []; },
    bukuId: function (id) { return _peta.buku[id] || null; },
    rakId: function (id) { return _peta.rak[id] || null; },
    diRak: function (id) { return katalog.buku().filter(function (b) { return b.rak === id; }); },
    setelan: function () { return (S.katalog && S.katalog.setelan) || { namaApp: 'Afilio', sambutan: 'Baca buku seperti buku sungguhan.', logBaca: true }; },
    terbaru: function () { return katalog.buku().slice().sort(function (a, b) { return String(b.dibuat).localeCompare(String(a.dibuat)); })[0] || null; },
    /** Ambil katalog dari server. Kembali true bila ada perubahan. */
    muat: function (paksa) {
      if (!konfigSiap() || !bolehBaca()) return Promise.resolve(false);
      if (!paksa && Date.now() - S.katalogDiambil < 15000) return Promise.resolve(false);
      var versi = S.katalog && !paksa ? S.katalog.versi : undefined;
      return api('katalog', versi ? { versi: versi } : {}).then(function (d) {
        S.katalogDiambil = Date.now();
        if (d.sesiBaru) {
          if (S.pembaca) { S.pembaca.token = d.sesiBaru.token; S.pembaca.kedaluwarsa = d.sesiBaru.kedaluwarsa; simpan.set('lipa:pembaca', S.pembaca); }
          delete d.sesiBaru;
        }
        if (d.tidakBerubah) return false;
        S.katalog = d;
        simpan.set('lipa:katalog', d);
        petakan();
        kirim('katalog', d);
        return true;
      });
    }
  };
  function urlDrive(idFile) {
    var kunci = S.katalog && S.katalog.kunciDrive;
    if (!idFile || !kunci) return '';
    return 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(idFile) + '?alt=media&key=' + encodeURIComponent(kunci);
  }

  /* ================= progres & favorit ================= */
  function simpanProgres(id, hal, total) {
    S.progres[id] = { hal: hal, total: total, waktu: Date.now() };
    simpan.set('lipa:progres', S.progres);
  }
  function persen(id) {
    var p = S.progres[id];
    if (!p || !p.total) return 0;
    return Math.max(0, Math.min(100, Math.round(p.hal / p.total * 100)));
  }
  function terakhirDibaca() {
    var ids = Object.keys(S.progres).filter(function (id) { return katalog.bukuId(id); });
    ids.sort(function (a, b) { return S.progres[b].waktu - S.progres[a].waktu; });
    return ids.length ? katalog.bukuId(ids[0]) : null;
  }
  function favorit(id) { return S.favorit.indexOf(id) >= 0; }
  function tukarFavorit(id) {
    var i = S.favorit.indexOf(id);
    if (i >= 0) S.favorit.splice(i, 1); else S.favorit.unshift(id);
    simpan.set('lipa:favorit', S.favorit);
    return i < 0;
  }

  /* ================= cache PDF offline ================= */
  var CACHE_PDF = 'lipa-pdf-v1';
  function kunciPdf(idFile) { return new URL('__pdf__/' + encodeURIComponent(idFile), document.baseURI).href; }
  function daftarOffline() {
    if (!('caches' in window)) return Promise.resolve([]);
    return caches.open(CACHE_PDF).then(function (c) {
      return c.keys().then(function (keys) {
        return Promise.all(keys.map(function (req) {
          return c.match(req).then(function (res) {
            var id = decodeURIComponent(req.url.split('__pdf__/')[1] || '');
            return { idFile: id, ukuran: Number(res && res.headers.get('X-Ukuran')) || 0 };
          });
        }));
      });
    }).then(function (arr) { S.offline = new Set(arr.map(function (x) { return x.idFile; })); return arr; })
      .catch(function () { return []; });
  }
  function hapusOffline(idFile) {
    if (!('caches' in window)) return Promise.resolve();
    return caches.open(CACHE_PDF).then(function (c) { return c.delete(kunciPdf(idFile)); }).then(function () { S.offline.delete(idFile); });
  }
  function simpanOffline(idFile, blob) {
    if (!('caches' in window)) return Promise.resolve(false);
    return caches.open(CACHE_PDF).then(function (c) {
      return c.put(kunciPdf(idFile), new Response(blob, { headers: { 'Content-Type': 'application/pdf', 'X-Ukuran': String(blob.size) } }));
    }).then(function () { S.offline.add(idFile); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () { }); return true; })
      .catch(function () { return false; });
  }
  function ambilOffline(idFile) {
    if (!('caches' in window)) return Promise.resolve(null);
    return caches.open(CACHE_PDF).then(function (c) { return c.match(kunciPdf(idFile)); }).then(function (r) { return r ? r.blob() : null; }).catch(function () { return null; });
  }

  /**
   * Unduh PDF dari Drive API (dengan progres, batal, dan coba ulang saat dibatasi), lalu simpan offline.
   * @return Promise<Blob>
   */
  function unduhPdf(buku, saatProgres, sinyal) {
    return ambilOffline(buku.pdf).then(function (ada) {
      if (ada) return ada;
      var url = urlDrive(buku.pdf);
      if (!url) throw new ApiGalat('Admin belum memasang kunci Google Drive, jadi buku belum bisa dibuka.', 'KUNCI');
      if (!S.online) throw new ApiGalat('Buku ini belum tersimpan di perangkat. Sambungkan internet untuk membukanya pertama kali.', 'OFFLINE');
      var coba = 0;
      function sekali() {
        return fetch(url, { signal: sinyal, cache: 'no-store' }).then(function (res) {
          if (res.ok) return bacaAliran(res, buku.ukuran, saatProgres);
          return res.text().then(function (t) {
            var alasan = '';
            try { alasan = (JSON.parse(t).error.errors[0] || {}).reason || ''; } catch (e) { }
            var batasan = res.status === 429 || res.status >= 500 || /rateLimit|userRateLimit|backendError/i.test(alasan);
            if (batasan && coba < 3) { coba++; return tunggu(1000 * Math.pow(2, coba - 1)).then(sekali); }
            if (res.status === 404) throw new ApiGalat('File buku tidak ditemukan di Drive. Hubungi Admin.', 'DRIVE404');
            if (res.status === 403 || res.status === 400) throw new ApiGalat('Google Drive menolak permintaan (' + (alasan || res.status) + '). Periksa API key dan pembatasan domainnya.', 'DRIVE403');
            throw new ApiGalat('Gagal mengunduh buku (' + res.status + '). Coba lagi.', 'DRIVE');
          });
        });
      }
      return sekali().then(function (blob) { return simpanOffline(buku.pdf, blob).then(function () { return blob; }); });
    });
  }
  function bacaAliran(res, total, saatProgres) {
    total = Number(res.headers.get('Content-Length')) || Number(total) || 0;
    if (!res.body || !res.body.getReader) return res.blob();
    var reader = res.body.getReader(), potong = [], diterima = 0;
    function langkah() {
      return reader.read().then(function (h) {
        if (h.done) return new Blob(potong, { type: 'application/pdf' });
        potong.push(h.value); diterima += h.value.length;
        if (saatProgres) saatProgres(diterima, total);
        return langkah();
      });
    }
    return langkah();
  }

  /* ================= toast ================= */
  function toast(pesan, jenis, opsi) {
    opsi = opsi || {};
    var wadah = $('#toast-wadah');
    var ik = { sukses: 'circle-check', galat: 'circle-x', info: 'info', peringatan: 'triangle-alert' }[jenis || 'info'];
    var t = el('<div class="toast ' + (jenis || 'info') + '" role="status">' + ikon(ik) + '<span></span></div>');
    $('span', t).textContent = pesan;
    if (opsi.aksi) {
      var b = el('<button type="button"></button>');
      b.textContent = opsi.aksi.label;
      b.onclick = function () { opsi.aksi.fn(); hapus(); };
      t.appendChild(b);
    }
    while (wadah.children.length >= 2) wadah.firstElementChild.remove();
    wadah.appendChild(t);
    if (window.Motion) Motion.animate(t, { opacity: [0, 1], y: [16, 0] }, { duration: .25 });
    var waktu = setTimeout(hapus, opsi.durasi || 3000);
    function hapus() {
      clearTimeout(waktu);
      if (!t.isConnected) return;
      if (window.Motion) Motion.animate(t, { opacity: 0, y: 10 }, { duration: .2 }).then(function () { t.remove(); });
      else t.remove();
    }
    return hapus;
  }

  /* ================= lembar bawah & dialog ================= */
  var _lembarAktif = [];
  function bukaLembar(isiHtml, opsi) {
    opsi = opsi || {};
    var latar = el('<div class="latar' + (opsi.tengah ? ' tengah' : '') + '" data-lenis-prevent></div>');
    var kotak = el(opsi.tengah ? '<div class="dialog" role="dialog" aria-modal="true"></div>' : '<div class="lembar" role="dialog" aria-modal="true"><div class="pegangan"></div></div>');
    kotak.insertAdjacentHTML('beforeend', isiHtml);
    latar.appendChild(kotak);
    document.body.appendChild(latar);
    document.body.classList.add('terkunci');
    if (L.anim && L.anim.lenis) L.anim.lenis.stop();
    var fokusLama = document.activeElement;
    var tertutup = false;
    function tutup(nilai) {
      if (tertutup) return; tertutup = true;
      _lembarAktif.splice(_lembarAktif.indexOf(api2), 1);
      document.removeEventListener('keydown', esc2);
      var selesai = function () {
        latar.remove();
        if (!_lembarAktif.length) {
          document.body.classList.remove('terkunci');
          if (L.anim && L.anim.lenis && !document.getElementById('pembaca')) L.anim.lenis.start();
        }
        if (fokusLama && fokusLama.focus) try { fokusLama.focus({ preventScroll: true }); } catch (e) { }
        if (opsi.saatTutup) opsi.saatTutup(nilai);
      };
      if (window.Motion && !L.anim.kurangGerak) {
        Motion.animate(latar, { opacity: 0 }, { duration: .18 });
        Motion.animate(kotak, opsi.tengah ? { scale: .96, opacity: 0 } : { y: '100%' }, { duration: .2 }).then(selesai);
      } else selesai();
    }
    function esc2(e) { if (e.key === 'Escape' && _lembarAktif[_lembarAktif.length - 1] === api2) tutup(); }
    document.addEventListener('keydown', esc2);
    latar.addEventListener('click', function (e) { if (e.target === latar) tutup(); });
    if (window.Motion && !L.anim.kurangGerak) {
      Motion.animate(latar, { opacity: [0, 1] }, { duration: .2 });
      Motion.animate(kotak, opsi.tengah ? { scale: [.94, 1], opacity: [0, 1] } : { y: ['100%', '0%'] }, { type: 'spring', bounce: .12, duration: .38 });
    }
    var api2 = { el: kotak, latar: latar, tutup: tutup };
    _lembarAktif.push(api2);
    setTimeout(function () { var f = kotak.querySelector('[autofocus], input, button:not(.pegangan)'); if (f && opsi.fokus !== false) try { f.focus({ preventScroll: true }); } catch (e) { } }, 60);
    return api2;
  }
  function tutupSemuaLembar() { _lembarAktif.slice().forEach(function (l) { l.tutup(); }); }

  /** Dialog konfirmasi. opsi: { judul, teks, tombol, bahaya, ketik } */
  function konfirmasi(opsi) {
    return new Promise(function (selesai) {
      var html = (opsi.bahaya ? '<div class="ikon-peringatan">' + ikon('triangle-alert') + '</div>' : '') +
        '<h3>' + esc(opsi.judul) + '</h3>' + (opsi.teks ? '<p class="teks-redup">' + esc(opsi.teks) + '</p>' : '') +
        (opsi.ketik ? '<div class="bidang"><label for="konfKetik">Ketik judul buku untuk konfirmasi</label><input id="konfKetik" class="masukan" autocomplete="off" spellcheck="false"></div>' : '') +
        '<div class="aksi-baris"><button type="button" class="tombol garis sedang" data-batal>Batal</button><button type="button" class="tombol sedang ' + (opsi.bahaya ? 'bahaya' : 'kuning') + '" data-ya>' + esc(opsi.tombol || 'Ya') + '</button></div>';
      var d = bukaLembar(html, { tengah: true, saatTutup: function (v) { selesai(v === true); } });
      var ya = $('[data-ya]', d.el), inp = $('#konfKetik', d.el);
      if (inp) {
        ya.disabled = true;
        inp.addEventListener('input', function () { ya.disabled = inp.value.trim() !== String(opsi.ketik).trim(); });
      }
      $('[data-batal]', d.el).onclick = function () { d.tutup(false); };
      ya.onclick = function () { d.tutup(true); };
    });
  }

  /* ================= router (hash) ================= */
  var _rute = [];
  var _posisiGulir = {};
  var _ruteKini = null;
  function rute(pola, fn) {
    var kunci = [];
    var re = new RegExp('^' + pola.replace(/:([a-z]+)/g, function (_, k) { kunci.push(k); return '([^/]+)'; }) + '$');
    _rute.push({ re: re, kunci: kunci, fn: fn });
  }
  function urai() {
    var h = location.hash.replace(/^#/, '') || '/';
    var q = {}, i = h.indexOf('?');
    if (i >= 0) { h.slice(i + 1).split('&').forEach(function (p) { if (!p) return; var kv = p.split('='); q[decodeURIComponent(kv[0])] = decodeURIComponent((kv[1] || '').replace(/\+/g, ' ')); }); h = h.slice(0, i); }
    return { jalur: h, q: q };
  }
  function ke(jalur, opsi) {
    opsi = opsi || {};
    var hash = '#' + jalur;
    if (location.hash === hash) { tampilkan(opsi); return; }
    if (opsi.ganti) { history.replaceState(null, '', hash); tampilkan(opsi); }
    else location.hash = hash;
  }
  function tampilkan(opsi) {
    opsi = opsi || {};
    var u = urai();
    if (_ruteKini) _posisiGulir[_ruteKini] = window.scrollY;
    for (var i = 0; i < _rute.length; i++) {
      var m = u.jalur.match(_rute[i].re);
      if (m) {
        var p = {};
        _rute[i].kunci.forEach(function (k, j) { p[k] = decodeURIComponent(m[j + 1]); });
        var kunciRute = u.jalur + '?' + JSON.stringify(u.q);
        var kembali = opsi.kembali || (_posisiGulir[kunciRute] != null && opsi.diam !== true && _ruteKini !== kunciRute && L._navBalik);
        _ruteKini = kunciRute;
        L._navBalik = false;
        _rute[i].fn(p, u.q, { gulir: kembali ? _posisiGulir[kunciRute] : 0, diam: !!opsi.diam });
        return;
      }
    }
    ke('/', { ganti: true });
  }
  window.addEventListener('popstate', function () { L._navBalik = true; });

  Object.assign(L, {
    $: $, $$: $$, esc: esc, ikon: ikon, el: el, fmtUkuran: fmtUkuran, fmtRelatif: fmtRelatif, salam: salam, hariIni: hariIni, tunggu: tunggu, normal: normal,
    simpan: simpan, simpanPref: simpanPref, idPerangkat: idPerangkat, kirim: kirim, dengar: dengar,
    api: api, ApiGalat: ApiGalat, konfigSiap: konfigSiap, gasUrl: gasUrl, aturAdmin: aturAdmin, adminAktif: adminAktif,
    aturPembaca: aturPembaca, pembacaMasuk: pembacaMasuk, bolehBaca: bolehBaca, tokenBaca: tokenBaca,
    katalog: katalog, urlDrive: urlDrive, simpanProgres: simpanProgres, persen: persen, terakhirDibaca: terakhirDibaca,
    favorit: favorit, tukarFavorit: tukarFavorit,
    daftarOffline: daftarOffline, hapusOffline: hapusOffline, unduhPdf: unduhPdf, ambilOffline: ambilOffline, simpanOffline: simpanOffline,
    toast: toast, bukaLembar: bukaLembar, tutupSemuaLembar: tutupSemuaLembar, konfirmasi: konfirmasi,
    rute: rute, ke: ke, tampilkan: tampilkan, urai: urai
  });
})();
