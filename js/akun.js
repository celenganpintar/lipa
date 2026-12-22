/* Lipa — akun.js
 * Login pembaca dengan akun Google (Google Identity Services): layar Masuk, kartu Akun di Pengaturan, dan Keluar.
 * Hanya email yang didaftarkan Admin yang bisa masuk. Server memverifikasi ID token Google lalu memberi token sesi 30 hari
 * yang diperpanjang otomatis selama pembaca aktif, jadi pembaca jarang perlu masuk ulang. */
(function () {
  'use strict';
  var L = window.Lipa, S = L.S, $ = L.$, esc = L.esc, ikon = L.ikon, T = L.tampilan;
  var AK = L.akun = {};
  var GSI_URL = 'https://accounts.google.com/gsi/client';
  var _gsi = null;          // Promise pemuatan skrip Google
  var _clientAktif = '';    // client_id yang sudah di-initialize (initialize cukup sekali)
  var _promptSudah = false; // One Tap hanya ditawarkan sekali per buka aplikasi

  /* ================= skrip Google (dimuat hanya di layar Masuk) ================= */
  function muatGsi() {
    if (window.google && google.accounts && google.accounts.id) return Promise.resolve(google.accounts.id);
    if (_gsi) return _gsi;
    _gsi = new Promise(function (ok, gagal) {
      var s = document.createElement('script'), batas;
      function selesai(berhasil) {
        clearTimeout(batas);
        if (berhasil && window.google && google.accounts && google.accounts.id) { ok(google.accounts.id); return; }
        _gsi = null; s.remove(); gagal(new Error('gsi'));
      }
      s.src = GSI_URL; s.async = true;
      s.onload = function () { selesai(true); };
      s.onerror = function () { selesai(false); };
      batas = setTimeout(function () { selesai(false); }, 15000);
      document.head.appendChild(s);
    });
    return _gsi;
  }
  function gsiSiap() { return !!(window.google && google.accounts && google.accounts.id); }
  function matikanOtomatis() { try { if (gsiSiap()) google.accounts.id.disableAutoSelect(); } catch (e) { } }

  function namaDepan(p) {
    var n = String((p && (p.nama || p.email)) || '').trim();
    return n.indexOf('@') > 0 ? n.split('@')[0] : n.split(/\s+/)[0];
  }

  /* ================= layar Masuk ================= */
  AK.layar = function (o) {
    o = o || {};
    var info = L.simpan.get('lipa:infoMasuk', null) || {};
    var h = '<div class="halaman tanpa-nav layar-masuk">' +
      '<div class="masuk-merek" data-muncul><button type="button" class="logo-masuk" data-logo aria-label="Logo Lipa">LIPA</button>' +
      '<div class="pita">Rak Buku Digital</div></div>' +
      '<div class="kartu masuk-kartu" data-kartu>' +
      '<img class="lilo" src="img/lilo-baca.webp" alt="" width="132" height="132">' +
      '<h1 class="judul-layar">Masuk untuk Membaca</h1>' +
      '<p class="teks-redup">Gunakan akun Google yang sudah didaftarkan Admin.</p>' +
      '<div id="statusMasuk" class="tumpuk"></div>' +
      '<div class="wadah-google" id="tombolGoogle"><div class="skel tombol-skel"></div></div>' +
      '<div class="pesan-salah" id="pesanMasuk" role="alert" hidden></div>' +
      '</div>' +
      '<p class="teks-kecil masuk-catatan">Belum terdaftar? Kirim alamat Gmail kamu ke Admin, lalu masuk di sini.</p>' +
      '</div>';
    T.render(h, { nav: null, judul: 'Masuk', gulir: 0, diam: o.diam });
    pasangPintuAdmin();

    var al = S.alasanKeluar;
    if (al && al.alasan === 'dicabut') status('merah', 'triangle-alert', 'Akses ' + (al.email ? 'akun ' + al.email : 'akun ini') + ' sudah dicabut Admin. Buku yang tersimpan di perangkat ini sudah dihapus.');
    else if (al && al.alasan === 'sesi') status('', 'info', 'Sesi berakhir. Silakan masuk lagi.');

    if (!L.konfigSiap()) { status('merah', 'triangle-alert', 'Konfigurasi belum lengkap: isi alamat server di js/config.js.'); tanpaTombol(); return; }
    if (!S.online) { status('', 'wifi-off', 'Kamu sedang offline. Sambungkan internet untuk masuk.'); tanpaTombol(); return; }

    var cidLama = info.clientId || '';
    if (cidLama) tampilTombol(cidLama);
    L.api('infoMasuk').then(function (baru) {
      L.simpan.set('lipa:infoMasuk', baru);
      if (!$('#tombolGoogle')) return;
      if (!baru.clientId) { tanpaTombol(); status('kuning', 'key-round', 'Login Google belum diaktifkan Admin. Coba lagi nanti.'); return; }
      if (baru.clientId !== cidLama) tampilTombol(baru.clientId);
    }).catch(function (e) {
      if (!$('#tombolGoogle') || cidLama) return;
      tanpaTombol();
      pesan(e.pesan || 'Tidak bisa terhubung ke server.', true);
    });
  };

  function status(jenis, ik, teks) {
    var w = $('#statusMasuk'); if (!w) return;
    var b = L.el('<div class="banner ' + jenis + '">' + ikon(ik) + '<span></span></div>');
    $('span', b).textContent = teks;
    w.appendChild(b);
  }
  function pesan(teks, ulang) {
    var p = $('#pesanMasuk'); if (!p) return;
    p.textContent = teks || '';
    p.hidden = !teks;
    if (teks && ulang) {
      var b = L.el('<button type="button" class="tombol garis sedang" style="margin-top:10px">' + ikon('refresh-cw', 'kecil') + 'Coba lagi</button>');
      b.onclick = function () { L.tampilkan({ diam: true }); };
      p.appendChild(document.createElement('br'));
      p.appendChild(b);
    }
  }
  function tanpaTombol() { var w = $('#tombolGoogle'); if (w) w.hidden = true; }

  function pasangPintuAdmin() {
    var ketuk = 0, waktu, logo = $('[data-logo]');
    if (!logo) return;
    logo.addEventListener('click', function () {
      ketuk++; clearTimeout(waktu); waktu = setTimeout(function () { ketuk = 0; }, 1500);
      if (ketuk >= 5) { ketuk = 0; L.ke('/admin'); }
      else if (ketuk >= 3) L.toast((5 - ketuk) + ' ketukan lagi…', 'info', { durasi: 900 });
    });
  }

  function tampilTombol(clientId) {
    var wadah = $('#tombolGoogle');
    if (!wadah) return;
    wadah.hidden = false;
    var manual = !!L.simpan.get('lipa:keluarManual', 0);
    muatGsi().then(function (gid) {
      if (!wadah.isConnected) return;
      if (_clientAktif !== clientId) {
        gid.initialize({
          client_id: clientId,
          callback: function (r) { kirimKredensial(r && r.credential); },
          auto_select: !manual,
          cancel_on_tap_outside: true,
          ux_mode: 'popup',
          itp_support: true,
          use_fedcm_for_prompt: true,
          context: 'signin'
        });
        _clientAktif = clientId;
        if (manual) matikanOtomatis();
      }
      wadah.innerHTML = '';
      var gelap = document.documentElement.dataset.tema === 'gelap';
      gid.renderButton(wadah, {
        type: 'standard', theme: gelap ? 'outline' : 'filled_black', size: 'large', shape: 'pill',
        text: 'signin_with', logo_alignment: 'left', locale: 'id',
        width: Math.max(220, Math.min(360, Math.floor(wadah.clientWidth || 320)))
      });
      // One Tap: pembaca yang pernah masuk cukup satu ketukan (atau otomatis). Tidak ditawarkan setelah Keluar/ditolak.
      if (!_promptSudah && !manual && !S.alasanKeluar) { _promptSudah = true; try { gid.prompt(); } catch (e) { } }
    }).catch(function () {
      if (!wadah.isConnected) return;
      wadah.innerHTML = '';
      pesan('Tombol Google tidak bisa dimuat. Periksa internet lalu coba lagi.', true);
    });
  }

  function sibuk(ya) {
    var w = $('#tombolGoogle');
    if (!w) return;
    var ada = $('.masuk-sibuk', w);
    if (ya && !ada) w.appendChild(L.el('<div class="masuk-sibuk" role="status"><span class="pemutar" aria-hidden="true"></span>Memeriksa akun…</div>'));
    if (!ya && ada) ada.remove();
  }

  function kirimKredensial(cred) {
    if (!cred) return;
    pesan('');
    sibuk(true);
    L.api('masukPembaca', { credential: cred }, { timeout: 30000 }).then(function (d) {
      L.aturPembaca(d);
      S.alasanKeluar = null;
      L.simpan.del('lipa:keluarManual');
      L.toast('Selamat datang, ' + namaDepan(d) + '!', 'sukses');
      L.kirim('pembaca-masuk', d);
    }).catch(function (e) {
      sibuk(false);
      if (e.kode === 'DITOLAK') {
        matikanOtomatis();
        L.simpan.set('lipa:keluarManual', 1);
        pesan(e.pesan || 'Akun ini belum terdaftar.');
        var p = $('#pesanMasuk');
        if (p) p.appendChild(L.el('<span class="petunjuk" style="display:block;margin-top:6px">Punya akun Google lain yang terdaftar? Ketuk tombol di atas lalu pilih akun itu.</span>'));
      } else pesan(e.pesan || 'Gagal masuk. Coba lagi.');
    });
  }

  /* ================= kartu Akun di Pengaturan ================= */
  function foto(p) {
    var huruf = esc(String(p.nama || p.email || '?').trim().charAt(0).toUpperCase() || '?');
    return '<span class="foto-akun" aria-hidden="true"><b>' + huruf + '</b>' +
      (p.foto ? '<img src="' + esc(p.foto) + '" alt="" referrerpolicy="no-referrer" loading="lazy" onerror="this.remove()">' : '') + '</span>';
  }
  AK.kartu = function () {
    var p = S.pembaca, isi;
    if (p) {
      isi = '<div class="baris-set"><div class="baris isi">' + foto(p) +
        '<div class="isi tumpuk" style="gap:2px"><span class="label potong">' + esc(p.nama || namaDepan(p)) + '</span><span class="teks-kecil potong">' + esc(p.email) + '</span></div></div>' +
        '<button type="button" class="tombol garis kecil" data-keluar-akun>' + ikon('log-out', 'kecil') + 'Keluar</button></div>';
    } else if (L.adminAktif()) {
      isi = '<div class="baris-set"><div class="baris isi"><span class="foto-akun" aria-hidden="true">' + ikon('key-round', 'kecil') + '</span>' +
        '<div class="isi tumpuk" style="gap:2px"><span class="label">Membaca sebagai Admin</span><span class="teks-kecil">Keluar lewat panel Admin.</span></div></div></div>';
    } else return '';
    return '<section class="seksi"><h2 class="judul-seksi" data-judul>Akun</h2><div class="kartu grup" data-muncul>' + isi + '</div></section>';
  };
  AK.pasangKartu = function () {
    var b = $('[data-keluar-akun]');
    if (!b) return;
    b.onclick = function () {
      L.konfirmasi({ judul: 'Keluar dari akun?', teks: 'Buku yang tersimpan offline tetap ada di perangkat ini. Masuk lagi kapan saja dengan akun Google yang sama.', tombol: 'Keluar' })
        .then(function (ya) { if (ya) AK.keluar(); });
    };
  };
  AK.keluar = function () {
    L.aturPembaca(null);
    S.alasanKeluar = null;
    L.simpan.set('lipa:keluarManual', 1);
    matikanOtomatis();
    L.toast('Kamu sudah keluar dari akun.', 'info');
    L.ke('/', { ganti: true });
  };
})();
