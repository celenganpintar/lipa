/* Lipa — app.js
 * Menyalakan aplikasi: tema, service worker (PWA), rute (dengan gerbang Masuk pembaca), tautan langsung (?buku=, ?rak=, ?admin),
 * sinkron katalog, status online/offline, tarik-untuk-segarkan, dan tombol pasang aplikasi. */
(function () {
  'use strict';
  var L = window.Lipa, S = L.S, $ = L.$, T = L.tampilan, A = L.admin, P = L.pembaca, K = L.katalog, AK = L.akun;

  /* ---------- tema ---------- */
  var mqGelap = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  L.terapkanTema = function () {
    var gelap = S.pref.tema === 'gelap' || (S.pref.tema === 'sistem' && mqGelap && mqGelap.matches);
    document.documentElement.dataset.tema = gelap ? 'gelap' : 'terang';
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', gelap ? '#0C0D10' : '#F5F6FA');
  };
  L.terapkanTema();
  if (mqGelap && mqGelap.addEventListener) mqGelap.addEventListener('change', L.terapkanTema);

  /* ---------- tombol pasang (PWA) ---------- */
  var tundaPasang = null;
  var iOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var mandiri = (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  L.pasang = {
    tampil: function () { return !mandiri && (!!tundaPasang || iOS); },
    mulai: function () {
      if (mandiri) { L.toast('Afilio sudah terpasang di perangkat ini.', 'info'); return; }
      if (tundaPasang) {
        tundaPasang.prompt();
        tundaPasang.userChoice.then(function (r) { if (r && r.outcome === 'accepted') L.toast('Afilio sedang dipasang…', 'sukses'); tundaPasang = null; });
        return;
      }
      var teks = iOS
        ? '<p>Buka Afilio di <b>Safari</b>, ketuk tombol <b>Bagikan</b> (kotak dengan panah ke atas), lalu pilih <b>Tambahkan ke Layar Utama</b> → <b>Tambah</b>.</p>'
        : '<p>Di Chrome, ketuk menu <b>⋮</b> di kanan atas, lalu pilih <b>Instal aplikasi</b> atau <b>Tambahkan ke layar utama</b>.</p>';
      L.bukaLembar('<div class="baris"><img src="img/afilio-simbol.webp" alt="" width="64" height="64" style="width:64px"><h3 class="isi">Pasang Afilio di HP</h3></div>' + teks +
        '<p class="teks-redup">Setelah terpasang, Afilio terbuka layar penuh seperti aplikasi biasa dan buku yang pernah dibuka bisa dibaca tanpa internet.</p>' +
        '<button type="button" class="tombol penuh" data-tutup-lembar>Mengerti</button>').el.querySelector('[data-tutup-lembar]').onclick = function () { L.tutupSemuaLembar(); };
    }
  };
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); tundaPasang = e; if (L.urai().jalur === '/') L.tampilkan({ diam: true }); });
  window.addEventListener('appinstalled', function () { tundaPasang = null; mandiri = true; L.toast('Afilio terpasang di layar utama 🎉', 'sukses'); });

  /* ---------- service worker ---------- */
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').then(function (reg) {
        function tawarkan(sw) {
          L.toast('Versi baru Afilio tersedia', 'info', { durasi: 12000, aksi: { label: 'Muat ulang', fn: function () { sw.postMessage('LEWATI'); } } });
        }
        if (reg.waiting && navigator.serviceWorker.controller) tawarkan(reg.waiting);
        reg.addEventListener('updatefound', function () {
          var baru = reg.installing;
          if (!baru) return;
          baru.addEventListener('statechange', function () { if (baru.state === 'installed' && navigator.serviceWorker.controller) tawarkan(baru); });
        });
      }).catch(function () { });
      var sudah = false;
      navigator.serviceWorker.addEventListener('controllerchange', function () { if (sudah) return; sudah = true; location.reload(); });
    });
  }

  /* ---------- rute ---------- */
  function halaman(fn) {
    return function (p, q, o) {
      if (P.terbuka()) P.tutup();
      if (o.diam) o.gulir = window.scrollY;
      fn(p, q, o);
    };
  }
  /** Rute pembaca: wajib masuk dengan akun Google terdaftar (atau sesi Admin). Tujuan tetap diingat lewat #hash. */
  function halamanPembaca(fn) {
    var h = halaman(fn);
    return function (p, q, o) {
      if (!L.bolehBaca()) { if (P.terbuka()) P.tutup(); AK.layar(o); return; }
      h(p, q, o);
    };
  }
  L.rute('/', halamanPembaca(T.beranda));
  L.rute('/rak', halamanPembaca(T.rak));
  L.rute('/rak/:id', halamanPembaca(T.rakIsi));
  L.rute('/cari', halamanPembaca(T.cari));
  L.rute('/favorit', halamanPembaca(T.favorit));
  L.rute('/pengaturan', halamanPembaca(T.pengaturan));
  L.rute('/buku/:id', halamanPembaca(T.detail));
  L.rute('/baca/:id', function (p, q, o) {
    if (!L.bolehBaca()) { if (P.terbuka()) P.tutup(); AK.layar(o); return; }
    if (!$('#tampilan').children.length) T.detail({ id: p.id }, {}, { gulir: 0, diam: true });
    if (!o.diam || !P.terbuka()) P.buka(p.id);
  });
  L.rute('/admin', halaman(A.dashboard));
  L.rute('/admin/buku', halaman(A.buku));
  L.rute('/admin/upload', halaman(A.upload));
  L.rute('/admin/rak', halaman(A.rak));
  L.rute('/admin/pengaturan', halaman(A.pengaturan));
  L.rute('/admin/pembaca', halaman(A.pembaca));

  /* ---------- tautan langsung dari luar (?buku= / ?rak= / ?admin) ---------- */
  (function () {
    var cari = new URLSearchParams(location.search), tujuan = null;
    if (cari.get('buku')) tujuan = '/buku/' + encodeURIComponent(cari.get('buku'));
    else if (cari.get('rak')) tujuan = '/rak/' + encodeURIComponent(cari.get('rak'));
    else if (cari.has('admin')) tujuan = '/admin';
    if (tujuan || location.search) history.replaceState(null, '', location.pathname + (tujuan ? '#' + tujuan : location.hash));
  })();

  L._dariAplikasi = false;
  window.addEventListener('hashchange', function () { L._dariAplikasi = true; L.tampilkan(); });

  /* ---------- klik global ---------- */
  document.addEventListener('click', function (e) {
    var k = e.target.closest('[data-kembali]');
    if (k) { e.preventDefault(); if (L._dariAplikasi && history.length > 1) history.back(); else L.ke('/', { ganti: true }); return; }
    var ps = e.target.closest('[data-pasang]');
    if (ps) { e.preventDefault(); L.pasang.mulai(); return; }
    var nav = e.target.closest('[data-nav]');
    if (nav) {
      if (nav.dataset.nav === 'keluar') { A.keluar(false); return; }
      if (nav.dataset.nav === 'lanjut') {
        var b = L.terakhirDibaca() || K.terbaru();
        if (b) L.ke('/baca/' + encodeURIComponent(b.id));
        else L.toast('Belum ada buku untuk dibaca.', 'info');
      }
    }
  });

  /* ---------- sinkron katalog ---------- */
  var RUTE_TENANG = /^\/(cari|admin\/upload|admin\/pengaturan|admin\/pembaca)/;
  L.dengar('katalog', function () {
    var j = L.urai().jalur;
    if (RUTE_TENANG.test(j) || document.querySelector('.latar')) return;
    if (/^\/baca\//.test(j)) return;
    L.tampilkan({ diam: true });
  });
  function segarkanKatalog(paksa) {
    if (!S.online || !L.konfigSiap() || !L.bolehBaca()) return Promise.resolve(false);
    return K.muat(paksa).catch(function (e) {
      if (!K.ada()) L.toast(e.pesan || 'Gagal memuat daftar buku.', 'galat', { durasi: 5000, aksi: { label: 'Coba lagi', fn: function () { segarkanKatalog(true); } } });
      return false;
    });
  }
  /* ---------- masuk & keluar pembaca ---------- */
  L.dengar('pembaca-masuk', function () {
    L.tampilkan();
    segarkanKatalog(true);
  });
  L.dengar('pembaca-keluar', function () {
    if (L.bolehBaca() || /^\/admin/.test(L.urai().jalur)) return;
    if (P.terbuka()) return;               // jangan memotong orang yang sedang membaca; gerbang berlaku saat buku ditutup
    L.tutupSemuaLembar();
    L.tampilkan();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && Date.now() - S.katalogDiambil > 60000) segarkanKatalog(false);
  });
  window.addEventListener('online', function () {
    S.online = true; L.toast('Kembali online', 'sukses', { durasi: 1800 });
    segarkanKatalog(false).then(function (b) { if (!b && !/^\/(baca|admin\/upload|cari)/.test(L.urai().jalur)) L.tampilkan({ diam: true }); });
  });
  window.addEventListener('offline', function () {
    S.online = false; L.toast('Kamu sedang offline', 'peringatan', { durasi: 2500 });
    if (!/^\/(baca|admin\/upload|cari)/.test(L.urai().jalur)) L.tampilkan({ diam: true });
  });

  /* ---------- tarik untuk menyegarkan (Beranda, Rak, Favorit) ---------- */
  (function () {
    var y0 = null, tarik = 0, ind = null;
    function boleh() { return /^\/(|rak|favorit)$/.test(L.urai().jalur) && L.bolehBaca() && !P.terbuka() && !document.querySelector('.latar, #splash'); }
    window.addEventListener('touchstart', function (e) { y0 = window.scrollY <= 0 && boleh() ? e.touches[0].clientY : null; tarik = 0; }, { passive: true });
    window.addEventListener('touchmove', function (e) {
      if (y0 == null) return;
      tarik = e.touches[0].clientY - y0;
      if (tarik > 20) {
        if (!ind) { ind = L.el('<div class="toast info" style="position:fixed;top:calc(var(--aman-atas) + 12px);left:50%;transform:translateX(-50%);z-index:95">' + L.ikon('refresh-cw') + '<span>Tarik untuk memperbarui</span></div>'); document.body.appendChild(ind); }
        ind.querySelector('span').textContent = tarik > 90 ? 'Lepas untuk memperbarui' : 'Tarik untuk memperbarui';
        ind.style.opacity = Math.min(1, tarik / 90);
      }
    }, { passive: true });
    window.addEventListener('touchend', function () {
      if (ind) {
        var i = ind; ind = null;
        if (tarik > 90) {
          i.querySelector('span').textContent = 'Memperbarui…';
          segarkanKatalog(true).then(function (b) { i.remove(); L.toast(b ? 'Daftar buku diperbarui' : 'Sudah yang terbaru', 'sukses', { durasi: 1500 }); });
        } else i.remove();
      }
      y0 = null; tarik = 0;
    });
  })();

  /* ---------- mulai ---------- */
  function mulai() {
    L.tampilkan();
    L.daftarOffline().then(function (arr) { if (arr.length && !/^\/(baca|admin\/upload|cari)/.test(L.urai().jalur)) L.tampilkan({ diam: true }); });
    segarkanKatalog(!K.ada());
    if (L.adminAktif() && L.urai().jalur.indexOf('/admin') !== 0) { /* biarkan sesi admin tetap tersimpan */ }
  }
  var deepAdmin = /^#\/admin/.test(location.hash);
  if (!L.simpan.get('lipa:splash', 0) && !deepAdmin && !/^#\/(buku|baca)\//.test(location.hash)) {
    mulai();
    T.splash();
  } else mulai();
})();
