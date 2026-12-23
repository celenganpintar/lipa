/* Lipa — tampilan.js
 * Layar pembaca: Beranda, Rak, Cari, Favorit, Pengaturan, Detail Buku, plus komponen kartu/sampul/navigasi. */
(function () {
  'use strict';
  var L = window.Lipa, S = L.S, $ = L.$, $$ = L.$$, esc = L.esc, ikon = L.ikon, K = L.katalog;
  var T = L.tampilan = {};

  /* ================= kerangka render ================= */
  T.render = function (html, opsi) {
    opsi = opsi || {};
    L.anim.bersih();
    var v = $('#tampilan');
    v.innerHTML = html;
    T.nav(opsi.nav || null, opsi.navAktif);
    document.title = (opsi.judul ? opsi.judul + ' · ' : '') + (K.setelan().namaApp || 'Afilio');
    L.anim.keAtas(opsi.gulir || 0);
    L.anim.pasang(v, { diam: opsi.diam });
    if (opsi.fokus) { var f = $(opsi.fokus, v); if (f) try { f.focus({ preventScroll: true }); } catch (e) { } }
    return v;
  };

  T.nav = function (jenis, aktif) {
    var n = $('#nav-bawah');
    document.body.dataset.nav = jenis || 'none';
    if (!jenis) { n.hidden = true; return; }
    n.hidden = false;
    var item = jenis === 'admin'
      ? [['admin', '#/admin', 'layout-dashboard', 'Dashboard'], ['admin-buku', '#/admin/buku', 'book-copy', 'Kelola buku'], ['admin-upload', '#/admin/upload', 'plus', 'Upload buku', 'tengah'], ['admin-rak', '#/admin/rak', 'folder-kanban', 'Kelola rak'], ['keluar', '', 'log-out', 'Keluar', 'keluar']]
      : [['beranda', '#/', 'house', 'Beranda'], ['rak', '#/rak', 'library', 'Rak buku'], ['lanjut', '', 'book-open', 'Lanjut baca', 'tengah'], ['favorit', '#/favorit', 'heart', 'Favorit'], ['pengaturan', '#/pengaturan', 'settings', 'Pengaturan']];
    var kunci = jenis + '|' + aktif;
    if (n.dataset.kunci === kunci) return;
    n.dataset.kunci = kunci;
    n.setAttribute('aria-label', jenis === 'admin' ? 'Navigasi admin' : 'Navigasi utama');
    n.innerHTML = item.map(function (it) {
      var kls = (it[4] || '') + (it[0] === aktif ? ' aktif' : '');
      if (!it[1]) return '<button type="button" class="' + kls + '" data-nav="' + it[0] + '" aria-label="' + it[3] + '">' + ikon(it[2]) + '</button>';
      return '<a href="' + it[1] + '" class="' + kls + '" aria-label="' + it[3] + '"' + (it[0] === aktif ? ' aria-current="page"' : '') + '>' + ikon(it[2]) + '</a>';
    }).join('');
  };

  /* ================= komponen ================= */
  function warnaRak(idRak) { var r = K.rakId(idRak); return r ? r.warna : '#F4E9CF'; }
  function judulPendek(j) {
    var kata = String(j || '').replace(/[:\-–—(].*$/, '').trim().split(/\s+/);
    var s = kata.slice(0, 3).join(' ');
    return s.length > 2 ? s : String(j || '').slice(0, 24);
  }
  T.sampul = function (b, kelas, opsi) {
    opsi = opsi || {};
    var url = L.urlDrive(b.sampul), rak = K.rakId(b.rak);
    var warna = opsi.warna || warnaRak(b.rak), sub = b.penulis || opsi.namaRak || (rak ? rak.nama : '');
    return '<div class="sampul ' + (kelas || '') + '" style="--warna:' + esc(warna) + '">' +
      '<div class="buatan"><div class="label"><b>' + esc(judulPendek(b.judul)) + '</b><small>' + esc(sub) + '</small></div></div>' +
      (url ? '<img src="' + esc(url) + '" alt="" loading="lazy" decoding="async" onerror="this.classList.add(\'gagal\')">' : '') +
      (opsi.offline && S.offline.has(b.pdf) ? '<span class="lencana hijau kecil">Offline</span>' : '') +
      '</div>';
  };
  function teksProgres(b) {
    var p = S.progres[b.id];
    if (!p) return 'Belum dibaca';
    var pr = L.persen(b.id);
    return pr >= 100 ? 'Selesai dibaca' : pr + '% dibaca';
  }
  T.kartuBuku = function (b, opsi) {
    opsi = opsi || {};
    var redup = !S.online && !S.offline.has(b.pdf);
    return '<a class="kartu-buku' + (redup ? ' redup' : '') + '" href="#/buku/' + encodeURIComponent(b.id) + '" data-kartu aria-label="' + esc(b.judul) + '">' +
      (opsi.hati ? '<span class="hati" aria-hidden="true">' + ikon('heart') + '</span>' : '') +
      T.sampul(b, '', { offline: true }) +
      '<div class="judul-buku">' + esc(b.judul) + '</div>' +
      '<div class="progres" aria-hidden="true"><i style="width:' + L.persen(b.id) + '%"></i></div>' +
      '<div class="teks-kecil">' + esc(teksProgres(b)) + '</div></a>';
  };
  T.kosong = function (gambar, judul, teks, tombol) {
    return '<div class="kosong" data-muncul><img src="img/' + gambar + '.webp" alt="" width="168" height="168"><h3>' + esc(judul) + '</h3>' +
      (teks ? '<p>' + esc(teks) + '</p>' : '') + (tombol || '') + '</div>';
  };
  function bannerStatus() {
    if (!L.konfigSiap()) return '<div class="banner merah" data-muncul>' + ikon('triangle-alert') + '<span>Konfigurasi belum lengkap: isi alamat server di <b>js/config.js</b>.</span></div>';
    if (!S.online) return '<div class="banner" data-muncul>' + ikon('wifi-off') + '<span>Kamu sedang offline — buku yang tersimpan tetap bisa dibaca.</span></div>';
    return '';
  }
  function kerangkaMuat() {
    return '<div class="skel" style="height:196px;border-radius:20px"></div><div class="baris" style="gap:8px">' +
      [70, 60, 50, 60].map(function (w) { return '<div class="skel" style="height:36px;width:' + w + 'px;border-radius:99px"></div>'; }).join('') +
      '</div><div class="skel" style="height:24px;width:120px"></div><div class="baris">' +
      [1, 2].map(function () { return '<div class="skel" style="height:250px;width:160px;border-radius:20px;flex:none"></div>'; }).join('') + '</div>';
  }
  T.tombolKembali = function (label) { return '<button type="button" class="ikon-btn" data-kembali aria-label="' + esc(label || 'Kembali') + '">' + ikon('chevron-left') + '</button>'; };

  /* ================= Beranda ================= */
  T.beranda = function (p, q, o) {
    var set = K.setelan(), rakAktif = q.rak && K.rakId(q.rak) ? q.rak : '';
    var h = '<div class="halaman">';
    h += '<header class="kepala" data-muncul><div class="avatar"><img src="img/afilio-simbol.webp" alt="" width="46" height="46"></div>' +
      '<div class="isi"><div class="salam">' + L.salam() + '</div><div class="nama-app">Pembaca ' + esc(set.namaApp || 'Afilio') + '</div></div>' +
      (!S.online ? '<span class="pil-offline">' + ikon('wifi-off', 'kecil') + 'Offline</span>' : '') +
      (L.pasang && L.pasang.tampil() ? '<button type="button" class="ikon-btn" data-pasang aria-label="Pasang Afilio di HP">' + ikon('download') + '</button>' : '') +
      '</header>';
    h += '<a class="cari" href="#/cari" data-muncul aria-label="Cari judul buku">' + ikon('search') + '<span class="teks-redup" style="font-weight:600">Cari judul buku</span></a>';
    h += bannerStatus();
    if (!K.ada()) {
      h += L.konfigSiap() ? kerangkaMuat() : T.kosong('afilio-simbol', 'Belum terhubung', 'Aplikasi belum dihubungkan ke server.');
      return T.render(h + '</div>', { nav: 'pembaca', navAktif: 'beranda', gulir: o.gulir, diam: o.diam, judul: 'Beranda' });
    }
    var buku = K.buku();
    // hero
    var akhir = L.terakhirDibaca(), baru = !akhir && K.terbaru();
    if (akhir || baru) {
      var bk = akhir || baru, pr = S.progres[bk.id];
      h += '<section class="hero" data-kartu><div class="isi"><h2>' + (akhir ? 'Lanjutkan Membaca' : 'Mulai Membaca') + '</h2>' +
        '<div class="judul-hero">' + esc(bk.judul) + '</div>' +
        '<div class="hal">' + (akhir ? 'Hal. ' + pr.hal + ' dari ' + pr.total : bk.hal + ' halaman') + '</div>' +
        (akhir ? '<div class="progres"><i style="width:' + L.persen(bk.id) + '%"></i></div>' : '') +
        '<a class="tombol" href="#/baca/' + encodeURIComponent(bk.id) + '">' + (akhir ? 'Lanjut Baca' : 'Mulai Baca') + '</a></div>' +
        '<img class="lilo" src="img/afilio-simbol.webp" alt="" width="140" height="140"></section>';
    } else {
      h += '<section class="hero" data-kartu><div class="isi"><h2>Selamat Datang</h2><div class="judul-hero">' + esc(set.sambutan || '') + '</div></div>' +
        '<img class="lilo" src="img/afilio-simbol.webp" alt="" width="140" height="140"></section>';
    }
    var rak = K.rak().filter(function (r) { return buku.some(function (b) { return b.rak === r.id; }); });
    if (!buku.length) {
      h += T.kosong('afilio-simbol', 'Rak masih kosong', 'Admin belum menambahkan buku. Coba lagi nanti.');
      return T.render(h + '</div>', { nav: 'pembaca', navAktif: 'beranda', gulir: o.gulir, diam: o.diam, judul: 'Beranda' });
    }
    h += '<nav class="chips" aria-label="Filter rak" data-muncul><a class="chip' + (!rakAktif ? ' aktif' : '') + '" href="#/">Semua</a>' +
      rak.map(function (r) { return '<a class="chip' + (rakAktif === r.id ? ' aktif' : '') + '" href="#/?rak=' + encodeURIComponent(r.id) + '"><span>' + esc(r.nama) + '</span></a>'; }).join('') + '</nav>';
    if (rakAktif) {
      var r0 = K.rakId(rakAktif), isi = K.diRak(rakAktif);
      h += '<section class="seksi"><div class="seksi-kepala"><h2 class="judul-seksi" data-judul>Rak ' + esc(r0.nama) + '</h2><span class="teks-kecil">' + isi.length + ' buku</span></div>' +
        '<div class="grid-buku">' + isi.map(function (b) { return T.kartuBuku(b); }).join('') + '</div></section>';
    } else {
      rak.forEach(function (r) {
        var isi = K.diRak(r.id);
        h += '<section class="seksi"><div class="seksi-kepala"><h2 class="judul-seksi" data-judul>Rak ' + esc(r.nama) + '</h2>' +
          '<a class="tautan" href="#/rak/' + encodeURIComponent(r.id) + '">Lihat Semua</a></div>' +
          '<div class="deret">' + isi.slice(0, 12).map(function (b) { return T.kartuBuku(b); }).join('') + '</div></section>';
      });
    }
    T.render(h + '</div>', { nav: 'pembaca', navAktif: 'beranda', gulir: o.gulir, diam: o.diam, judul: 'Beranda' });
  };

  /* ================= Rak ================= */
  T.rak = function (p, q, o) {
    var rak = K.rak(), buku = K.buku();
    var h = '<div class="halaman"><header class="tumpuk" style="gap:4px"><h1 class="judul-layar" data-judul>Rak Buku</h1>' +
      '<div class="teks-kecil" data-muncul>' + rak.length + ' rak · ' + buku.length + ' buku</div></header>' + bannerStatus();
    if (!K.ada()) h += kerangkaMuat();
    else if (!rak.length) h += T.kosong('afilio-simbol', 'Belum ada rak', 'Admin belum membuat rak buku.');
    else {
      h += '<div class="tumpuk daftar-rak" style="gap:14px">' + rak.map(function (r) {
        var isi = K.diRak(r.id);
        var kipas = isi.slice(0, 3).map(function (b) { var u = L.urlDrive(b.sampul); return '<span>' + (u ? '<img src="' + esc(u) + '" alt="" loading="lazy" onerror="this.remove()">' : '') + '</span>'; }).join('');
        while ((kipas.match(/<span>/g) || []).length < 3) kipas += '<span></span>';
        return '<a class="kartu-rak" href="#/rak/' + encodeURIComponent(r.id) + '" style="--warna:' + esc(r.warna) + '" data-kartu>' +
          '<span class="bulat">' + ikon(r.ikon) + '</span><span class="isi"><span class="nama" style="display:block">' + esc(r.nama) + '</span>' +
          '<span class="jumlah">' + isi.length + ' buku</span></span><span class="kipas" aria-hidden="true">' + kipas + '</span></a>';
      }).join('') + '</div>';
    }
    T.render(h + '</div>', { nav: 'pembaca', navAktif: 'rak', gulir: o.gulir, diam: o.diam, judul: 'Rak Buku' });
  };

  T.rakIsi = function (p, q, o) {
    var r = K.rakId(p.id);
    if (!r) { if (K.ada()) { L.toast('Rak tidak ditemukan.', 'peringatan'); L.ke('/rak', { ganti: true }); } else T.rak(p, q, o); return; }
    var urut = q.urut || 'urutan';
    var isi = K.diRak(r.id).slice();
    if (urut === 'terbaru') isi.sort(function (a, b) { return String(b.dibuat).localeCompare(String(a.dibuat)); });
    if (urut === 'az') isi.sort(function (a, b) { return a.judul.localeCompare(b.judul, 'id'); });
    var h = '<div class="halaman"><header class="baris">' + T.tombolKembali() + '<div class="isi"><h1 class="judul-layar" data-judul>Rak ' + esc(r.nama) + '</h1>' +
      '<div class="teks-kecil">' + isi.length + ' buku</div></div></header>' +
      '<div class="chips" data-muncul>' + [['urutan', 'Urutan'], ['terbaru', 'Terbaru'], ['az', 'A–Z']].map(function (x) {
        return '<a class="chip kecil' + (urut === x[0] ? ' aktif' : '') + '" href="#/rak/' + encodeURIComponent(r.id) + (x[0] === 'urutan' ? '' : '?urut=' + x[0]) + '">' + x[1] + '</a>';
      }).join('') + '</div>';
    h += isi.length ? '<div class="grid-buku">' + isi.map(function (b) { return T.kartuBuku(b); }).join('') + '</div>'
      : T.kosong('afilio-simbol', 'Rak ini belum berisi buku', 'Buku baru akan muncul di sini setelah Admin mengunggahnya.');
    T.render(h + '</div>', { nav: 'pembaca', navAktif: 'rak', gulir: o.gulir, diam: o.diam, judul: 'Rak ' + r.nama });
  };

  /* ================= Cari ================= */
  function sorot(teks, kata) {
    var s = String(teks || '');
    if (!kata.length) return esc(s);
    var n = L.normal(s), tanda = new Array(s.length).fill(false);
    kata.forEach(function (k) { var i = 0; while ((i = n.indexOf(k, i)) >= 0) { for (var j = i; j < i + k.length; j++) tanda[j] = true; i += k.length; } });
    var out = '', buka = false;
    for (var i = 0; i < s.length; i++) {
      if (tanda[i] && !buka) { out += '<mark>'; buka = true; }
      if (!tanda[i] && buka) { out += '</mark>'; buka = false; }
      out += esc(s[i]);
    }
    return out + (buka ? '</mark>' : '');
  }
  T.cariBuku = function (q) {
    var kata = L.normal(q).split(/\s+/).filter(Boolean);
    if (!kata.length) return [];
    return K.buku().filter(function (b) {
      var r = K.rakId(b.rak);
      var teks = L.normal(b.judul + ' ' + (b.penulis || '') + ' ' + (r ? r.nama : ''));
      return kata.every(function (k) { return teks.indexOf(k) >= 0; });
    });
  };
  function hasilCari(q) {
    var kata = L.normal(q).split(/\s+/).filter(Boolean);
    if (!kata.length) return T.kosong('afilio-simbol', 'Cari bukumu', 'Ketik judul, nama penulis, atau nama rak.');
    var hasil = T.cariBuku(q);
    if (!hasil.length) return T.kosong('afilio-simbol', 'Buku tidak ditemukan', 'Coba kata kunci lain.', '<a class="tombol garis sedang" href="#/rak">Lihat Semua Rak</a>');
    return '<div class="teks-kecil">' + hasil.length + ' hasil</div><div class="daftar">' + hasil.slice(0, 60).map(function (b) {
      var r = K.rakId(b.rak);
      return '<a class="baris-item" href="#/buku/' + encodeURIComponent(b.id) + '" data-kartu>' + T.sampul(b, 'sedang') +
        '<div class="isi tumpuk" style="gap:6px"><div class="judul-buku">' + sorot(b.judul, kata) + '</div>' +
        '<div class="baris" style="gap:8px">' + (r ? '<span class="lencana rak" style="background:' + esc(r.warna) + '"><span>' + sorot(r.nama, kata) + '</span></span>' : '') +
        '<span class="teks-kecil">' + esc(teksProgres(b)) + '</span></div>' +
        (b.penulis ? '<div class="teks-kecil" style="font-weight:500">' + sorot(b.penulis, kata) + '</div>' : '') + '</div></a>';
    }).join('') + '</div>';
  }
  T.cari = function (p, q, o) {
    var nilai = q.q || '';
    var h = '<div class="halaman"><header class="baris">' + T.tombolKembali() +
      '<label class="cari isi"><span class="sr">Cari judul buku</span>' + ikon('search') +
      '<input id="kolomCari" type="search" enterkeyhint="search" placeholder="Cari judul buku" autocomplete="off" value="' + esc(nilai) + '">' +
      '<button type="button" class="hapus" data-hapus aria-label="Hapus pencarian"' + (nilai ? '' : ' hidden') + '>' + ikon('x', 'kecil') + '</button></label></header>' +
      '<div id="hasilCari" class="tumpuk">' + hasilCari(nilai) + '</div></div>';
    T.render(h, { nav: 'pembaca', navAktif: '', gulir: o.gulir, diam: o.diam, judul: 'Cari', fokus: o.diam ? null : '#kolomCari' });
    var inp = $('#kolomCari'), hapus = $('[data-hapus]'), waktu;
    inp.addEventListener('input', function () {
      clearTimeout(waktu);
      hapus.hidden = !inp.value;
      waktu = setTimeout(function () {
        history.replaceState(null, '', '#/cari' + (inp.value ? '?q=' + encodeURIComponent(inp.value) : ''));
        var wadah = $('#hasilCari');
        wadah.innerHTML = hasilCari(inp.value);
        L.anim.pasang(wadah, { diam: false });
      }, 250);
    });
    hapus.addEventListener('click', function () { inp.value = ''; inp.dispatchEvent(new Event('input')); inp.focus(); });
  };

  /* ================= Favorit ================= */
  T.favorit = function (p, q, o) {
    var daftar = S.favorit.map(K.bukuId).filter(Boolean);
    var h = '<div class="halaman"><header><h1 class="judul-layar" data-judul>Favorit</h1></header>' + bannerStatus();
    h += daftar.length ? '<div class="grid-buku">' + daftar.map(function (b) { return T.kartuBuku(b, { hati: true }); }).join('') + '</div>'
      : T.kosong('afilio-simbol', 'Belum ada favorit', 'Ketuk ikon hati di halaman buku untuk menyimpannya di sini.', '<a class="tombol sedang" href="#/rak">Jelajahi Rak</a>');
    T.render(h + '</div>', { nav: 'pembaca', navAktif: 'favorit', gulir: o.gulir, diam: o.diam, judul: 'Favorit' });
  };

  /* ================= Pengaturan ================= */
  function segmen(nama, pilihan, nilai) {
    return '<div class="segmen" role="radiogroup" data-segmen="' + nama + '">' + pilihan.map(function (x) {
      return '<button type="button" role="radio" aria-checked="' + (x[0] === nilai) + '" class="' + (x[0] === nilai ? 'aktif' : '') + '" data-nilai="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>';
  }
  T.pengaturan = function (p, q, o) {
    var pr = S.pref;
    var h = '<div class="halaman"><header><h1 class="judul-layar" data-judul>Pengaturan</h1></header>' +
      (L.akun ? L.akun.kartu() : '') +
      '<section class="seksi"><h2 class="judul-seksi" data-judul>Tampilan</h2><div class="kartu grup" data-muncul>' +
      '<div class="baris-set kolom"><span class="label">Tema aplikasi</span>' + segmen('tema', [['terang', 'Terang'], ['gelap', 'Gelap'], ['sistem', 'Sistem']], pr.tema) + '</div>' +
      '<div class="baris-set kolom"><span class="label">Mode baca bawaan</span>' + segmen('modeBaca', [['terang', 'Terang'], ['sepia', 'Sepia'], ['malam', 'Malam']], pr.modeBaca) + '</div>' +
      '<div class="baris-set"><span class="label">Cara membaca</span><div style="width:170px">' + segmen('cara', [['buku', 'Buku'], ['gulir', 'Gulir']], pr.cara) + '</div></div>' +
      '<div class="baris-set"><span class="label">Efek balik</span><div style="width:170px">' + segmen('efek', [['kertas', 'Kertas'], ['geser', 'Geser']], pr.efek) + '</div></div>' +
      '</div></section>' +
      '<section class="seksi"><div class="seksi-kepala"><h2 class="judul-seksi" data-judul>Penyimpanan Offline</h2><span class="teks-kecil" id="ringkasOffline"></span></div>' +
      '<div class="kartu grup" id="daftarOffline" data-muncul><div class="baris-set"><span class="teks-redup">Memeriksa…</span></div></div></section>' +
      '<section class="seksi"><h2 class="judul-seksi" data-judul>Aplikasi</h2><div class="kartu grup" data-muncul>' +
      '<div class="baris-set"><span class="label">Pasang Afilio di HP</span><button type="button" class="tombol kuning kecil" data-pasang>Pasang</button></div>' +
      '<div class="baris-set"><span class="label">Perbarui daftar buku</span><button type="button" class="tombol garis kecil" data-segarkan>' + ikon('refresh-cw', 'kecil') + 'Perbarui</button></div>' +
      '<div class="baris-set"><div class="tumpuk" style="gap:2px"><span class="label">Tentang Afilio</span><span class="teks-kecil">Versi ' + L.VERSI + ' · rak buku digital bergaya flipbook</span></div></div>' +
      '</div></section>' +
      '<button type="button" class="tautan" data-logo style="align-self:center;font:700 26px var(--f-display);color:var(--muted);letter-spacing:.1em;padding:8px 20px" aria-label="Logo Afilio"><img src="img/afilio-logo.webp" alt="" width="96" height="86"></button>' +
      '</div>';
    T.render(h, { nav: 'pembaca', navAktif: 'pengaturan', gulir: o.gulir, diam: o.diam, judul: 'Pengaturan' });
    if (L.akun) L.akun.pasangKartu();
    $$('[data-segmen]').forEach(function (sg) {
      sg.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        var nama = sg.dataset.segmen;
        S.pref[nama] = b.dataset.nilai; L.simpanPref();
        $$('button', sg).forEach(function (x) { var a = x === b; x.classList.toggle('aktif', a); x.setAttribute('aria-checked', a); });
        if (nama === 'tema') L.terapkanTema();
      });
    });
    var ketuk = 0, waktuKetuk;
    $('[data-logo]').addEventListener('click', function () {
      ketuk++; clearTimeout(waktuKetuk); waktuKetuk = setTimeout(function () { ketuk = 0; }, 1500);
      if (ketuk >= 5) { ketuk = 0; L.ke('/admin'); }
      else if (ketuk >= 3) L.toast((5 - ketuk) + ' ketukan lagi…', 'info', { durasi: 900 });
    });
    $('[data-segarkan]').addEventListener('click', function () {
      L.katalog.muat(true).then(function (berubah) { L.toast(berubah ? 'Daftar buku diperbarui' : 'Daftar buku sudah terbaru', 'sukses'); })
        .catch(function (e) { L.toast(e.pesan || 'Gagal memperbarui', 'galat'); });
    });
    T.isiOffline();
  };
  T.isiOffline = function () {
    var wadah = $('#daftarOffline');
    if (!wadah) return;
    L.daftarOffline().then(function (arr) {
      if (!wadah.isConnected) return;
      var total = arr.reduce(function (s, x) { return s + x.ukuran; }, 0);
      $('#ringkasOffline').textContent = arr.length + ' buku · ' + L.fmtUkuran(total);
      var peta = {};
      K.buku().forEach(function (b) { peta[b.pdf] = b; });
      if (!arr.length) { wadah.innerHTML = '<div class="baris-set"><span class="teks-redup">Belum ada buku tersimpan. Buku yang pernah dibuka otomatis tersimpan di sini.</span></div>'; return; }
      wadah.innerHTML = arr.map(function (x) {
        var b = peta[x.idFile];
        return '<div class="baris-set"><div class="baris isi">' + (b ? T.sampul(b, 'mini') : '<div class="sampul mini"></div>') +
          '<div class="isi"><div class="judul-kartu" style="font-size:14.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(b ? b.judul : 'Buku lama (sudah tidak di rak)') + '</div>' +
          '<div class="teks-kecil">' + L.fmtUkuran(x.ukuran) + '</div></div></div>' +
          '<button type="button" class="ikon-btn" data-hapus-offline="' + esc(x.idFile) + '" aria-label="Hapus dari perangkat">' + ikon('trash-2', 'kecil') + '</button></div>';
      }).join('') + '<div class="baris-set"><button type="button" class="tautan merah" data-hapus-semua>Hapus semua</button></div>';
      $$('[data-hapus-offline]', wadah).forEach(function (b) {
        b.onclick = function () { L.hapusOffline(b.dataset.hapusOffline).then(function () { L.toast('Dihapus dari perangkat', 'sukses'); T.isiOffline(); }); };
      });
      $('[data-hapus-semua]', wadah).onclick = function () {
        L.konfirmasi({ judul: 'Hapus semua buku offline?', teks: 'Buku tetap ada di rak dan bisa diunduh lagi saat online.', tombol: 'Hapus semua', bahaya: true }).then(function (ya) {
          if (!ya) return;
          Promise.all(arr.map(function (x) { return L.hapusOffline(x.idFile); })).then(function () { L.toast('Penyimpanan offline dikosongkan', 'sukses'); T.isiOffline(); });
        });
      };
    });
  };

  /* ================= Detail buku ================= */
  T.detail = function (p, q, o) {
    var b = K.bukuId(p.id);
    if (!b) {
      if (!K.ada()) return T.render('<div class="halaman tanpa-nav">' + kerangkaMuat() + '</div>', {});
      L.toast('Buku tidak ditemukan. Mungkin sudah dipindahkan.', 'peringatan');
      return L.ke('/', { ganti: true });
    }
    var r = K.rakId(b.rak), pr = S.progres[b.id], fav = L.favorit(b.id), off = S.offline.has(b.pdf);
    var panjang = (b.desk || '').length > 160;
    var h = '<div class="halaman tanpa-nav detail"><div class="detail-atas">' + T.tombolKembali() +
      '<button type="button" class="ikon-btn" data-bagikan aria-label="Bagikan">' + ikon('share-2') + '</button></div>' +
      '<div class="detail-grid"><div class="panggung-sampul" data-kartu>' +
      '<svg class="bintang" style="left:9%;top:20%;color:var(--blue)" viewBox="0 0 24 24"><path fill="currentColor" stroke="#1B1B1B" stroke-width="1" d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z"/></svg>' +
      '<svg class="bintang" style="right:10%;top:18%;color:var(--primary)" viewBox="0 0 24 24"><path fill="currentColor" stroke="#1B1B1B" stroke-width="1" d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z"/></svg>' +
      '<svg class="bintang" style="right:14%;bottom:16%;color:var(--purple)" viewBox="0 0 24 24"><path fill="currentColor" stroke="#1B1B1B" stroke-width="1" d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z"/></svg>' +
      T.sampul(b) + '</div><div class="detail-info tumpuk" style="gap:16px">' +
      '<div class="baris antara" data-muncul><div class="baris" style="gap:6px;flex-wrap:wrap">' +
      '<span class="lencana hitam"><span>' + b.hal + ' halaman</span></span><span class="lencana kuning"><span>' + L.fmtUkuran(b.ukuran) + '</span></span>' +
      (off ? '<span class="lencana hijau"><span>Tersedia offline</span></span>' : '') + '</div>' +
      '<button type="button" class="ikon-btn' + (fav ? ' aktif-merah' : '') + '" data-favorit aria-pressed="' + fav + '" aria-label="Favorit">' + ikon('heart') + '</button></div>' +
      '<div class="tumpuk" style="gap:8px"><h1 class="judul-detail" data-muncul>' + esc(b.judul) + '</h1>' +
      '<div class="meta" data-muncul>' + (b.penulis ? '<span>' + esc(b.penulis) + '</span>' : '') +
      (r ? '<a class="lencana rak" href="#/rak/' + encodeURIComponent(r.id) + '" style="background:' + esc(r.warna) + ';text-decoration:none"><span>' + esc(r.nama) + '</span></a>' : '') + '</div>' +
      (b.desk ? '<p class="desk' + (panjang ? ' terpotong' : '') + '" data-muncul>' + esc(b.desk) + '</p>' + (panjang ? '<button type="button" class="tautan" data-selengkapnya style="align-self:flex-start">Selengkapnya</button>' : '') : '') +
      '</div>' +
      (pr ? '<div class="kartu baris" style="padding:12px" data-muncul>' + T.sampul(b, 'mini') + '<div class="isi tumpuk" style="gap:4px"><div class="judul-kartu" style="font-size:15px">Terakhir dibaca</div>' +
        '<div class="teks-kecil">Hal. ' + pr.hal + ' · ' + L.fmtRelatif(pr.waktu) + '</div><div class="progres"><i style="width:' + L.persen(b.id) + '%"></i></div></div></div>' : '') +
      '</div><div class="baris-cta"><a class="tombol" href="#/baca/' + encodeURIComponent(b.id) + '" data-baca><span>' + (pr ? 'Lanjut Baca · Hal. ' + pr.hal : 'Mulai Baca') + '</span></a>' +
      '<button type="button" class="ikon-btn kuning" data-unduh aria-label="' + (off ? 'Tersimpan di perangkat' : 'Simpan untuk offline') + '">' + ikon(off ? 'circle-check' : 'download') + '</button></div></div></div>';
    T.render(h, { nav: null, gulir: o.gulir, diam: o.diam, judul: b.judul });

    var sl = $('[data-selengkapnya]');
    if (sl) sl.onclick = function () { var d = $('.desk'); var t = d.classList.toggle('terpotong'); sl.textContent = t ? 'Selengkapnya' : 'Ringkas'; };
    $('[data-favorit]').onclick = function () {
      var aktif = L.tukarFavorit(b.id), t = this;
      t.classList.toggle('aktif-merah', aktif); t.setAttribute('aria-pressed', aktif);
      if (window.Motion && !L.anim.kurangGerak) Motion.animate(t, { scale: [1, 1.25, 1] }, { duration: .35 });
      L.toast(aktif ? 'Ditambahkan ke Favorit' : 'Dihapus dari Favorit', 'sukses', { durasi: 1600 });
    };
    $('[data-bagikan]').onclick = function () { T.bagikan(b); };
    $('[data-unduh]').onclick = function () { T.unduhOffline(b, this); };
  };

  T.bagikan = function (b) {
    var url = location.href.split('#')[0].split('?')[0] + '?buku=' + encodeURIComponent(b.id);
    var data = { title: b.judul, text: 'Baca "' + b.judul + '" di Afilio', url: url };
    if (navigator.share) { navigator.share(data).catch(function () { }); return; }
    var salin = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(url) : Promise.reject();
    salin.then(function () { L.toast('Tautan buku tersalin', 'sukses'); }, function () {
      L.bukaLembar('<h3>Bagikan buku</h3><img src="img/afilio-simbol.webp" alt="" style="width:120px;align-self:center"><div class="bidang"><label for="tautanBagi">Salin tautan ini</label><input id="tautanBagi" class="masukan" readonly value="' + esc(url) + '"></div>');
      setTimeout(function () { var i = $('#tautanBagi'); if (i) i.select(); }, 100);
    });
  };

  T.unduhOffline = function (b, tombol) {
    if (S.offline.has(b.pdf)) {
      L.konfirmasi({ judul: 'Hapus dari perangkat?', teks: 'Buku tetap ada di rak dan bisa diunduh lagi saat online.', tombol: 'Hapus', bahaya: true }).then(function (ya) {
        if (!ya) return;
        L.hapusOffline(b.pdf).then(function () { L.toast('Dihapus dari perangkat', 'sukses'); L.tampilkan({ diam: true }); });
      });
      return;
    }
    var cta = $('[data-baca]'), teksAsli = cta.innerHTML;
    var ctrl = new AbortController();
    cta.classList.add('unduh');
    cta.innerHTML = '<i class="isi-progres" style="width:0"></i><span>Mengunduh… 0%</span>';
    tombol.disabled = true;
    var batal = function (e) { e.preventDefault(); ctrl.abort(); };
    cta.addEventListener('click', batal);
    L.unduhPdf(b, function (n, total) {
      var pr = total ? Math.min(99, Math.round(n / total * 100)) : 0;
      $('.isi-progres', cta).style.width = pr + '%';
      $('span', cta).textContent = 'Mengunduh… ' + pr + '% · ketuk untuk batal';
    }, ctrl.signal).then(function () {
      L.toast('Buku tersimpan. Bisa dibaca tanpa internet.', 'sukses');
      L.tampilkan({ diam: true });
    }).catch(function (e) {
      cta.removeEventListener('click', batal);
      cta.classList.remove('unduh'); cta.innerHTML = teksAsli; tombol.disabled = false;
      if (e && e.name === 'AbortError') L.toast('Unduhan dibatalkan', 'info');
      else L.toast(e.pesan || 'Gagal mengunduh buku', 'galat', { durasi: 4500 });
    });
  };

  /* ================= Splash ================= */
  T.splash = function (selesai) {
    var set = K.setelan();
    var s = L.el('<div id="splash" role="dialog" aria-label="Selamat datang di Afilio"><div class="atas"><div class="logo"><img src="img/afilio-logo.webp" alt="Afilio" width="720" height="647"></div>' +
      '<div class="pita">Rak Buku Digital</div><p class="sambutan">' + esc(set.sambutan || 'Baca buku seperti buku sungguhan.') + '</p></div>' +
      '<div class="tengah">' +
      '<svg class="bintang" style="left:10%;top:16%;color:var(--blue)" viewBox="0 0 24 24"><path fill="currentColor" stroke="#1B1B1B" d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z"/></svg>' +
      '<svg class="bintang" style="right:12%;top:10%;color:var(--purple)" viewBox="0 0 24 24"><path fill="currentColor" stroke="#1B1B1B" d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z"/></svg>' +
      '<svg class="bintang" style="right:8%;top:52%;color:var(--red)" viewBox="0 0 24 24"><path fill="currentColor" stroke="#1B1B1B" d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z"/></svg>' +
      '<div class="bukit"></div></div><div class="bawah"><div class="titik3" aria-hidden="true"><i></i><i></i><i></i></div>' +
      '<button type="button" class="tombol">Mulai Membaca</button></div></div>');
    document.body.appendChild(s);
    document.body.classList.add('terkunci');
    if (window.gsap && !L.anim.kurangGerak) {
      gsap.from(s.querySelector('.logo'), { yPercent: 40, opacity: 0, duration: .7, ease: 'back.out(1.6)' });
      gsap.from(s.querySelectorAll('.pita, .sambutan'), { y: 16, opacity: 0, duration: .5, stagger: .12, delay: .25 });
      gsap.from(s.querySelector('.tengah img'), { y: 60, scale: .85, opacity: 0, duration: .8, delay: .35, ease: 'back.out(1.4)' });
      gsap.from(s.querySelectorAll('.bintang'), { scale: 0, rotate: -90, duration: .6, stagger: .1, delay: .6, ease: 'back.out(2)' });
      gsap.to(s.querySelectorAll('.bintang'), { rotate: 20, y: -6, duration: 1.8, repeat: -1, yoyo: true, ease: 'sine.inOut', stagger: .3, delay: 1.2 });
    }
    s.querySelector('.tombol').onclick = function () {
      L.simpan.set('lipa:splash', 1);
      var akhir = function () { s.remove(); document.body.classList.remove('terkunci'); if (selesai) selesai(); };
      if (window.gsap && !L.anim.kurangGerak) gsap.to(s, { yPercent: -100, duration: .55, ease: 'power3.inOut', onComplete: akhir });
      else akhir();
    };
  };
})();
