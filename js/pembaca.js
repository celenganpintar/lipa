/* Lipa — pembaca.js
 * Halaman baca layar penuh: PDF.js + StPageFlip (efek kertas), mode Geser, atau mode Gulir ke bawah; render malas ±3 halaman, mode Terang/Sepia/Malam,
 * lompat halaman, zoom cubit, layar penuh, simpan halaman terakhir, dan catatan baca. */
(function () {
  'use strict';
  var L = window.Lipa, S = L.S, $ = L.$, esc = L.esc, ikon = L.ikon, K = L.katalog;
  var P = L.pembaca = {};
  var pdfjsLib = null;
  var sesi = null;

  function dasarPdfjs() { return new URL('vendor/pdfjs/', document.baseURI).href; }
  P.muatPdfjs = function () {
    if (pdfjsLib) return Promise.resolve(pdfjsLib);
    var base = dasarPdfjs();
    return import(base + 'pdf.min.mjs').then(function (m) {
      m.GlobalWorkerOptions.workerSrc = base + 'pdf.worker.min.mjs';
      pdfjsLib = m;
      return m;
    });
  };
  P.bukaDokumen = function (data) {
    return P.muatPdfjs().then(function (pdfjs) {
      return pdfjs.getDocument({ data: data, isEvalSupported: false, standardFontDataUrl: dasarPdfjs() + 'standard_fonts/', useSystemFonts: true }).promise;
    });
  };

  P.terbuka = function () { return !!sesi; };

  /* ================= buka & tutup ================= */
  P.buka = function (id) {
    var b = K.bukuId(id);
    if (!b) {
      if (!K.ada()) {
        window.addEventListener('lipa:katalog', function () { if (L.urai().jalur === '/baca/' + id) P.buka(id); }, { once: true });
        return;
      }
      L.toast('Buku tidak ditemukan.', 'peringatan');
      return L.ke('/', { ganti: true });
    }
    if (sesi && sesi.buku.id === id) return;
    P.tutup(true);
    L.tutupSemuaLembar();
    var modeAwal = S.pref.modeBaca || 'terang';
    var akar = L.el('<section id="pembaca" data-mode="' + esc(modeAwal) + '" aria-label="Membaca ' + esc(b.judul) + '">' +
      '<div class="panggung" id="panggung"></div>' +
      '<div class="bilah-atas"><button type="button" class="ikon-btn" data-tutup aria-label="Kembali">' + ikon('chevron-left') + '</button>' +
      '<div class="judul">' + esc(b.judul) + '</div>' +
      '<button type="button" class="ikon-btn" data-ganti-cara></button>' +
      '<button type="button" class="ikon-btn" data-buka-mode aria-label="Mode baca">' + ikon('sun-moon') + '</button>' +
      '<button type="button" class="ikon-btn" data-bagikan aria-label="Bagikan">' + ikon('share-2') + '</button>' +
      '<button type="button" class="ikon-btn" data-layar aria-label="Layar penuh"' + (document.fullscreenEnabled ? '' : ' hidden') + '>' + ikon('maximize-2') + '</button></div>' +
      '<div class="bilah-bawah"><label class="sr" for="geserHal">Lompat ke halaman</label><input id="geserHal" class="geser-hal" type="range" min="1" max="1" value="1" disabled>' +
      '<span class="label-hal" id="labelHal">– / –</span><button type="button" class="ikon-btn" data-zoom aria-label="Perbesar halaman" disabled>' + ikon('zoom-in') + '</button></div>' +
      '<div class="muat-pdf" id="muatPdf"><img src="img/afilio-simbol.webp" alt="" width="150" height="150"><h3>Menyiapkan buku…</h3>' +
      '<div class="progres"><i style="width:0"></i></div><div class="teks-kecil" id="teksMuat">Membuka</div>' +
      '<button type="button" class="tombol garis sedang" data-batal>Batal</button></div></section>');
    document.body.appendChild(akar);
    document.body.classList.add('terkunci');
    $('#nav-bawah').hidden = true;
    if (L.anim.lenis) L.anim.lenis.stop();
    if (window.Motion && !L.anim.kurangGerak) Motion.animate(akar, { opacity: [0, 1] }, { duration: .2 });

    sesi = { buku: b, akar: akar, ctrl: new AbortController(), mode: modeAwal, efek: S.pref.efek || 'kertas', cara: S.pref.cara === 'gulir' ? 'gulir' : 'buku', cur: 0, n: 0, generasi: 0, selesaiDitampilkan: false, antre: [], sibuk: false };
    pasangKontrol();
    mulaiMuat();
  };

  function mulaiMuat() {
    var s = sesi, b = s.buku;
    var bar = $('#muatPdf .progres i', s.akar), teks = $('#teksMuat', s.akar);
    $('#muatPdf', s.akar).hidden = false;
    teks.textContent = S.offline.has(b.pdf) ? 'Membuka dari perangkat' : 'Mengunduh 0 dari ' + L.fmtUkuran(b.ukuran);
    L.unduhPdf(b, function (n, total) {
      if (s !== sesi) return;
      bar.style.width = (total ? Math.min(100, n / total * 100) : 30) + '%';
      teks.textContent = 'Mengunduh ' + L.fmtUkuran(n) + (total ? ' dari ' + L.fmtUkuran(total) : '');
    }, s.ctrl.signal).then(function (blob) {
      if (s !== sesi) return;
      bar.style.width = '100%';
      teks.textContent = 'Menata halaman…';
      return blob.arrayBuffer().then(function (buf) { return P.bukaDokumen(new Uint8Array(buf)); });
    }).then(function (doc) {
      if (s !== sesi || !doc) { if (doc) doc.destroy(); return; }
      s.doc = doc;
      s.n = doc.numPages;
      return doc.getPage(1).then(function (p1) {
        var vp = p1.getViewport({ scale: 1 });
        s.rasio = vp.width / vp.height;
        var pr = S.progres[b.id];
        var mulai = pr && pr.hal >= 1 && pr.hal <= s.n ? pr.hal - 1 : 0;
        if (pr && pr.hal > s.n) L.toast('Isi buku diperbarui Admin, membaca dari halaman 1.', 'info');
        $('#muatPdf', s.akar).hidden = true;
        var g = $('#geserHal', s.akar);
        g.max = s.n; g.disabled = false;
        $('[data-zoom]', s.akar).disabled = false;
        bangun(mulai);
        catatBaca(b);
        jadwalSembunyi();
      });
    }).catch(function (e) {
      if (s !== sesi) return;
      if (e && e.name === 'AbortError') return;
      var pesan = (e && e.pesan) || (e && e.name === 'PasswordException' ? 'PDF ini terkunci kata sandi.' : 'Buku tidak bisa dibuka. Coba lagi.');
      var box = $('#muatPdf', s.akar);
      box.innerHTML = '<img src="img/afilio-simbol.webp" alt="" width="150" height="150"><h3>Buku belum bisa dibuka</h3>' +
        '<p class="teks-redup" style="max-width:34ch;font-weight:600">' + esc(pesan) + '</p><div class="aksi-baris" style="width:min(320px,100%)">' +
        '<button type="button" class="tombol garis sedang" data-tutup2>Kembali</button><button type="button" class="tombol sedang" data-ulang>Coba lagi</button></div>';
      $('[data-tutup2]', box).onclick = keluar;
      $('[data-ulang]', box).onclick = function () {
        var id = s.buku.id; P.tutup(true); P.buka(id);
      };
    });
  }

  function keluar() {
    var b = sesi && sesi.buku;
    if (L._dariAplikasi && history.length > 1) history.back();
    else L.ke(b ? '/buku/' + encodeURIComponent(b.id) : '/', { ganti: true });
  }

  /** Tutup pembaca dan lepaskan semua memori. */
  P.tutup = function (diam) {
    if (!sesi) return;
    var s = sesi;
    sesi = null;
    try { s.ctrl.abort(); } catch (e) { }
    hentikanSembunyi(s);
    hancurkanFlip(s);
    (s.halamanEl || []).forEach(lepasKanvas);
    if (s.doc) try { s.doc.destroy(); } catch (e) { }
    window.removeEventListener('resize', s.saatUbahUkuran);
    document.removeEventListener('keydown', s.saatTombol);
    document.removeEventListener('fullscreenchange', s.saatLayar);
    if (document.fullscreenElement) document.exitFullscreen().catch(function () { });
    var akar = s.akar;
    var selesai = function () { akar.remove(); };
    if (!diam && window.Motion && !L.anim.kurangGerak) Motion.animate(akar, { opacity: 0 }, { duration: .18 }).then(selesai); else selesai();
    if (!document.querySelector('.latar')) document.body.classList.remove('terkunci');
    if (L.anim.lenis) L.anim.lenis.start();
  };

  /* ================= penampil: Kertas (StPageFlip) atau Geser ================= */
  function ukuranPanggung() { var pg = $('#panggung', sesi.akar); return { w: pg.clientWidth, h: pg.clientHeight, el: pg }; }
  function inginLanskap(w, h) { return w > h || w >= 768; }

  /** StPageFlip tidak menghentikan putaran gambar & pendengar resize miliknya saat dihancurkan; dibereskan di sini. */
  function hancurkanFlip(s) {
    var f = s.flip; if (!f) return;
    s.flip = null;
    try {
      window.removeEventListener('resize', f.getUI().onResize);
      f.getRender().render = function () { };
      f.destroy();
    } catch (e) { }
  }

  function bangun(mulai) {
    var s = sesi;
    s.generasi++;
    hancurkanFlip(s);
    clearTimeout(s.waktuJaga);
    (s.halamanEl || []).forEach(lepasKanvas);
    var u = ukuranPanggung();
    s.lanskap = inginLanskap(u.w, u.h);
    var pakaiKertas = s.efek === 'kertas' && !L.anim.kurangGerak && window.St && window.St.PageFlip;
    s.jenis = s.cara === 'gulir' ? 'gulir' : pakaiKertas ? 'kertas' : 'geser';
    s.akar.dataset.jenis = s.jenis;
    tandaiCara();
    u.el.innerHTML = '';
    s.halamanEl = [];
    for (var i = 0; i < s.n; i++) {
      var d = document.createElement('div');
      d.className = 'halaman-pdf';
      d.dataset.n = String(i);
      d.innerHTML = '<span class="nomor">' + (i + 1) + '</span>';
      s.halamanEl.push(d);
    }
    if (s.jenis === 'gulir') bangunGulir(u, mulai);
    else if (s.jenis === 'kertas') bangunKertas(u, mulai);
    else bangunGeser(u, mulai);
  }

  function bangunKertas(u, mulai) {
    var s = sesi;
    var wadah = document.createElement('div');
    wadah.className = 'buku-flip';
    u.el.appendChild(wadah);
    s.halamanEl.forEach(function (d) { wadah.appendChild(d); });
    var dasarW = 600, dasarH = Math.round(600 / s.rasio);
    s.flip = new St.PageFlip(wadah, {
      width: dasarW, height: dasarH, size: 'stretch',
      minWidth: s.lanskap ? 100 : Math.ceil(u.w / 2) + 1, maxWidth: 2000, minHeight: 100, maxHeight: 4000,
      showCover: true, usePortrait: true, mobileScrollSupport: false, flippingTime: 600, maxShadowOpacity: 0.4,
      drawShadow: true, startPage: mulai, disableFlipByClick: true, clickEventForward: true, swipeDistance: 30,
      // sentuhan ditangani sendiri di pasangKontrol: penanganan bawaan hanya menerima geseran di area sudut dan macet bila gestur dipotong sistem
      showPageCorners: false, autoSize: true, useMouseEvents: false
    });
    s.flip.loadFromHTML(s.halamanEl);
    s.flip.on('flip', function (e) { saatPindah(Number(e.data)); });
    s.flip.on('changeOrientation', function () { s.ukuranHal = null; renderJendela(); });
    saatPindah(s.flip.getCurrentPageIndex());
  }

  /* --- mode Geser: 1 halaman (tegak) atau 2 halaman berdampingan (miring) --- */
  function spread(i) {
    var s = sesi;
    if (!s.lanskap) return [i];
    if (i <= 0) return [0];
    var kiri = i % 2 === 1 ? i : i - 1;
    return [kiri, kiri + 1].filter(function (x) { return x < s.n; });
  }
  function bangunGeser(u, mulai) {
    var s = sesi;
    var wadah = document.createElement('div');
    wadah.className = 'geser-wadah';
    wadah.innerHTML = '<div class="geser-spread"></div>';
    u.el.appendChild(wadah);
    s.geserIdx = spread(mulai)[0];
    tampilGeser(0);
  }
  function ukuranHalGeser() {
    var s = sesi, u = ukuranPanggung();
    var maksW = s.lanskap ? u.w / 2 : u.w;
    var w = Math.min(maksW, u.h * s.rasio);
    return { w: Math.floor(w), h: Math.floor(w / s.rasio) };
  }
  function tampilGeser(arah) {
    var s = sesi;
    var sp = $('.geser-spread', s.akar);
    var uk = ukuranHalGeser();
    var hal = spread(s.geserIdx);
    var isi = function () {
      sp.innerHTML = '';
      hal.forEach(function (i) {
        var d = s.halamanEl[i];
        d.style.width = uk.w + 'px'; d.style.height = uk.h + 'px';
        sp.appendChild(d);
      });
    };
    if (arah && window.Motion && !L.anim.kurangGerak) {
      Motion.animate(sp, { x: [0, -arah * 40], opacity: [1, 0] }, { duration: .12 }).then(function () {
        isi();
        Motion.animate(sp, { x: [arah * 40, 0], opacity: [0, 1] }, { duration: .18 });
      });
    } else isi();
    saatPindah(hal[0]);
  }

  /* --- mode Gulir: semua halaman berurutan ke bawah seperti PDF biasa --- */
  function ukuranHalGulir() {
    var s = sesi, el = $('.gulir-wadah', s.akar);
    var lebar = el ? el.clientWidth : ukuranPanggung().w;
    var w = Math.floor(Math.min(lebar >= 768 ? lebar - 48 : lebar, 900));
    return { w: w, h: Math.floor(w / s.rasio) };
  }
  function bangunGulir(u, mulai) {
    var s = sesi;
    var wadah = document.createElement('div');
    wadah.className = 'gulir-wadah';
    wadah.tabIndex = 0;
    wadah.setAttribute('aria-label', 'Isi buku, gulir ke bawah');
    wadah.setAttribute('data-lenis-prevent', '');
    u.el.appendChild(wadah);
    s.lebarGulir = u.w;
    var uk = ukuranHalGulir();
    s.halamanEl.forEach(function (d) { d.style.width = uk.w + 'px'; d.style.height = uk.h + 'px'; wadah.appendChild(d); });
    var tertunda = false;
    wadah.addEventListener('scroll', function () {
      if (tertunda) return;
      tertunda = true;
      requestAnimationFrame(function () {
        tertunda = false;
        if (sesi !== s || !wadah.isConnected) return;
        if (s.gulirTuju != null && Math.abs(wadah.scrollTop - s.gulirTuju) < 2) return;   // gulir dari lompat(), bukan dari jari
        s.gulirTuju = null;
        var i = halGulir(wadah);
        if (i !== s.cur) saatPindah(i);
      });
    }, { passive: true });
    gulirKe(mulai);
    try { wadah.focus({ preventScroll: true }); } catch (e) { }
  }
  /** Halaman yang berada di tengah layar; ujung atas/bawah selalu halaman pertama/terakhir. */
  function halGulir(wadah) {
    var s = sesi;
    if (wadah.scrollTop <= 2) return 0;
    if (wadah.scrollTop + wadah.clientHeight >= wadah.scrollHeight - 2) return s.n - 1;
    var tengah = wadah.scrollTop + wadah.clientHeight / 2, a = 0, b = s.n - 1;
    while (a < b) { var m = (a + b + 1) >> 1; if (s.halamanEl[m].offsetTop <= tengah) a = m; else b = m - 1; }
    return a;
  }
  function gulirKe(i) {
    var s = sesi, wadah = $('.gulir-wadah', s.akar), d = s.halamanEl[i];
    var sisa = wadah.clientHeight - d.offsetHeight;
    wadah.scrollTop = i === 0 ? 0 : d.offsetTop - (sisa > 0 ? sisa / 2 : 0);
    s.gulirTuju = wadah.scrollTop;
    saatPindah(i);
  }
  function halTampil() {
    var s = sesi;
    return s.jenis === 'kertas' ? halTerlihat() : s.jenis === 'gulir' ? [s.cur] : spread(s.geserIdx);
  }
  function tandaiCara() {
    var s = sesi, b = $('[data-ganti-cara]', s.akar), gulir = s.cara === 'gulir';
    b.innerHTML = ikon(gulir ? 'book-open' : 'gallery-vertical');
    b.setAttribute('aria-label', gulir ? 'Baca seperti buku' : 'Baca dengan gulir ke bawah');
  }
  function gantiCara(cara) {
    var s = sesi; if (!s || cara === s.cara) return;
    s.cara = cara;
    S.pref.cara = cara; L.simpanPref();
    if (s.n) bangun(halJangkar()); else tandaiCara();
    tahanBilah();
    L.toast(cara === 'gulir' ? 'Mode Gulir: geser ke bawah' : 'Mode Buku: geser ke samping', 'info', { durasi: 1800 });
  }

  /* ================= navigasi halaman ================= */
  /** Balik satu lembar. Titik lipatan dihitung dari posisi buku yang sebenarnya agar sama di semua ukuran layar,
   *  lalu dijaga: bila animasi tidak tuntas, halaman tujuan tetap ditampilkan. */
  function balikKertas(maju) {
    var s = sesi, f = s.flip, r = f.getRender(), set = f.getSettings(), lama = set.disableFlipByClick;
    r.finishAnimation();                       // ketukan beruntun: tuntaskan lembar sebelumnya dulu
    var t = halTerlihat(), tuju = maju ? t[t.length - 1] + 1 : t[0] - 1;
    if (tuju < 0 || tuju >= s.n) return;
    var k = r.getRect(), tegak = f.getOrientation() === 'portrait';
    set.disableFlipByClick = false;
    try {
      f.getFlipController().flip({ x: k.left + (maju ? 2 * k.pageWidth - 10 : (tegak ? k.pageWidth : 0) + 10), y: k.top + k.height - 2 });
    } catch (e) { } finally { set.disableFlipByClick = lama; }
    clearTimeout(s.waktuJaga);
    s.waktuJaga = setTimeout(function () {
      if (sesi !== s || s.flip !== f) return;
      try { r.finishAnimation(); } catch (e) { }
      if (halTerlihat().indexOf(tuju) < 0) { f.turnToPage(tuju); saatPindah(f.getCurrentPageIndex()); }
    }, 1000);
  }
  function berikut() {
    var s = sesi; if (!s || !s.n) return;
    if (s.jenis === 'gulir') { if (s.cur < s.n - 1) gulirKe(s.cur + 1); return; }
    if (s.jenis === 'kertas') {
      var t = halTerlihat();
      if (t[t.length - 1] + 1 >= s.n) { tampilkanSelesai(); return; }
      balikKertas(true); return;
    }
    var hal = spread(s.geserIdx), nxt = hal[hal.length - 1] + 1;
    if (nxt >= s.n) { tampilkanSelesai(); return; }
    s.geserIdx = spread(nxt)[0];
    tampilGeser(1);
  }
  function sebelum() {
    var s = sesi; if (!s || !s.n) return;
    if (s.jenis === 'gulir') { if (s.cur > 0) gulirKe(s.cur - 1); return; }
    if (s.jenis === 'kertas') { if (halTerlihat()[0] > 0) balikKertas(false); return; }
    var prv = spread(s.geserIdx)[0] - 1;
    if (prv < 0) return;
    s.geserIdx = spread(prv)[0];
    tampilGeser(-1);
  }
  function lompat(i) {
    var s = sesi; if (!s || !s.n) return;
    i = Math.max(0, Math.min(s.n - 1, i));
    if (s.jenis === 'gulir') gulirKe(i);
    else if (s.jenis === 'kertas') { s.flip.getRender().finishAnimation(); clearTimeout(s.waktuJaga); s.flip.turnToPage(i); saatPindah(s.flip.getCurrentPageIndex()); }
    else { s.geserIdx = spread(i)[0]; tampilGeser(0); }
  }

  function saatPindah(i) {
    var s = sesi; if (!s) return;
    s.cur = i;
    var tampil = halTampil();
    var akhir = tampil[tampil.length - 1];
    // jangkar = halaman yang sedang dibaca; dipertahankan saat HP diputar (1 ⇄ 2 halaman)
    if (tampil.length === 1 || s.jangkar == null || tampil.indexOf(s.jangkar) < 0) s.jangkar = tampil[0];
    var g = $('#geserHal', s.akar);
    g.value = String(tampil[0] + 1);
    $('#labelHal', s.akar).textContent = (tampil.length > 1 ? (tampil[0] + 1) + '–' + (akhir + 1) : (tampil[0] + 1)) + ' / ' + s.n;
    L.simpanProgres(s.buku.id, akhir + 1 >= s.n ? s.n : s.jangkar + 1, s.n);
    renderJendela();
    if (akhir + 1 >= s.n && s.n > 1) tampilkanSelesai();
  }

  function halJangkar() {
    var s = sesi, t = halTampil();
    return s.jangkar != null && t.indexOf(s.jangkar) >= 0 ? s.jangkar : t[0];
  }
  function halTerlihat() {
    var s = sesi, i = s.flip ? s.flip.getCurrentPageIndex() : s.cur;
    var lanskap = s.flip && s.flip.getOrientation && s.flip.getOrientation() === 'landscape';
    if (!lanskap || i === 0) return [i];
    var kiri = i % 2 === 1 ? i : i - 1;
    return [kiri, kiri + 1].filter(function (x) { return x < s.n; });
  }

  /* ================= render malas ================= */
  function lepasKanvas(d) {
    if (!d) return;
    if (d._tugas) { try { d._tugas.cancel(); } catch (e) { } d._tugas = null; }
    var c = d.querySelector('canvas');
    if (c) { c.width = 0; c.height = 0; c.remove(); }
    d._kunci = null;
  }
  function ukuranHalaman() {
    var s = sesi;
    if (s.jenis === 'geser') return ukuranHalGeser();
    if (s.jenis === 'gulir') return ukuranHalGulir();
    try {
      var r = s.flip.getBoundsRect();
      return { w: Math.floor(r.pageWidth), h: Math.floor(r.height) };
    } catch (e) { return ukuranHalGeser(); }
  }
  function renderJendela() {
    var s = sesi; if (!s || !s.doc) return;
    var tampil = halTampil();
    var pusat = tampil[0], dekat = [];
    tampil.forEach(function (i) { dekat.push(i); });
    for (var k = 1; k <= 3; k++) { dekat.push(pusat + tampil.length - 1 + k, pusat - k); }
    dekat = dekat.filter(function (i, j, a) { return i >= 0 && i < s.n && a.indexOf(i) === j; });
    s.halamanEl.forEach(function (d, i) { if (dekat.indexOf(i) < 0 && (i < pusat - 4 || i > pusat + 5)) lepasKanvas(d); });
    s.antre = dekat;
    jalankanAntre(s.generasi);
  }
  function jalankanAntre(gen) {
    var s = sesi;
    if (!s || s.sibuk || gen !== s.generasi) return;
    var i = s.antre.shift();
    if (i === undefined) return;
    s.sibuk = true;
    renderHal(i).catch(function () { }).then(function () {
      if (sesi === s) { s.sibuk = false; jalankanAntre(s.generasi); }   // generasi terbaru: tampilan bisa berganti saat halaman lama masih digambar
    });
  }
  function renderHal(i) {
    var s = sesi, d = s.halamanEl[i];
    var uk = ukuranHalaman();
    if (!d || !uk.w) return Promise.resolve();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var kunci = uk.w + 'x' + dpr;
    if (d._kunci === kunci) return Promise.resolve();
    var gen = s.generasi;
    return s.doc.getPage(i + 1).then(function (page) {
      if (sesi !== s || gen !== s.generasi) return;
      var vp1 = page.getViewport({ scale: 1 });
      var vp = page.getViewport({ scale: (uk.w * dpr) / vp1.width });
      var c = document.createElement('canvas');
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      var tugas = page.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: vp });
      d._tugas = tugas;
      return tugas.promise.then(function () {
        d._tugas = null;
        if (sesi !== s || gen !== s.generasi) { c.width = 0; return; }
        var lama = d.querySelector('canvas');
        if (lama) { lama.width = 0; lama.remove(); }
        d.appendChild(c);
        d._kunci = kunci;
      });
    });
  }

  /* ================= kontrol & gestur ================= */
  function pasangKontrol() {
    var s = sesi, a = s.akar;
    $('[data-tutup]', a).onclick = keluar;
    $('[data-batal]', a).onclick = keluar;
    $('[data-bagikan]', a).onclick = function () { L.tampilan.bagikan(s.buku); };
    $('[data-buka-mode]', a).onclick = function () { bukaMode(); };
    $('[data-zoom]', a).onclick = function () { bukaZoom(); };
    $('[data-ganti-cara]', a).onclick = function () { gantiCara(s.cara === 'gulir' ? 'buku' : 'gulir'); };
    tandaiCara();
    var tl = $('[data-layar]', a);
    tl.onclick = function () {
      if (document.fullscreenElement) document.exitFullscreen().catch(function () { });
      else document.documentElement.requestFullscreen().catch(function () { L.toast('Layar penuh tidak didukung di perangkat ini.', 'info'); });
    };
    s.saatLayar = function () { tl.innerHTML = ikon(document.fullscreenElement ? 'minimize-2' : 'maximize-2'); };
    document.addEventListener('fullscreenchange', s.saatLayar);
    var g = $('#geserHal', a);
    g.addEventListener('input', function () { $('#labelHal', a).textContent = g.value + ' / ' + s.n; tahanBilah(); });
    g.addEventListener('change', function () { lompat(Number(g.value) - 1); });

    // ketuk: kiri = mundur, kanan = maju, tengah = tampil/sembunyi bilah, ketuk 2x tengah = zoom
    var pg = $('#panggung', a), mulai = null, ketukTerakhir = 0, waktuKetuk = null;
    function balik(dx) { mulai = null; if (dx < 0) berikut(); else sebelum(); }
    function mendatar(dx, dy, min) { return s.jenis !== 'gulir' && s.n && Math.abs(dx) > min && Math.abs(dx) > Math.abs(dy) * 1.2; }
    pg.addEventListener('pointerdown', function (e) {
      if (!e.isPrimary) { mulai = null; return; }                     // jari kedua: bukan geser
      // 24 px di tepi layar milik gestur "kembali" HP: di sana halaman baru dibalik saat jari diangkat
      mulai = { x: e.clientX, y: e.clientY, t: Date.now(), tepi: e.clientX < 24 || e.clientX > window.innerWidth - 24 };
    }, true);
    pg.addEventListener('pointermove', function (e) {
      if (!mulai || mulai.tepi || !e.isPrimary) return;
      var dx = e.clientX - mulai.x;
      if (mendatar(dx, e.clientY - mulai.y, 28)) balik(dx);
    }, true);
    pg.addEventListener('pointercancel', function () { mulai = null; }, true);
    pg.addEventListener('pointerup', function (e) {
      if (!mulai || !s.n) return;
      var m = mulai, dx = e.clientX - m.x, dy = e.clientY - m.y, dt = Date.now() - m.t;
      mulai = null;
      if (mendatar(dx, dy, 28)) { balik(dx); return; }
      if (Math.abs(dx) > 12 || Math.abs(dy) > 12 || dt > 500) return;
      var r = pg.getBoundingClientRect(), rel = (m.x - r.left) / r.width;
      if (s.jenis !== 'gulir') {
        if (rel < 0.28) { sebelum(); return; }
        if (rel > 0.72) { berikut(); return; }
      }
      var kini = Date.now();
      if (kini - ketukTerakhir < 300) {
        clearTimeout(waktuKetuk); ketukTerakhir = 0;
        var hal = s.jenis === 'gulir' && e.target.closest ? e.target.closest('.halaman-pdf') : null;
        bukaZoom(hal ? Number(hal.dataset.n) : null); return;
      }
      ketukTerakhir = kini;
      waktuKetuk = setTimeout(tukarBilah, 300);
    }, true);
    pg.addEventListener('wheel', function (e) {
      if (e.ctrlKey || !s.n || s._roda || s.jenis === 'gulir') return;
      if (Math.abs(e.deltaY) < 30 && Math.abs(e.deltaX) < 30) return;
      s._roda = true; setTimeout(function () { s._roda = false; }, 450);
      if ((e.deltaY || e.deltaX) > 0) berikut(); else sebelum();
    }, { passive: true });

    s.saatTombol = function (e) {
      if (!sesi || document.querySelector('.latar') || $('.zoom-lapis', a)) { if (e.key === 'Escape' && $('.zoom-lapis', a)) tutupZoom(); return; }
      if (s.jenis === 'gulir' && (e.key === 'PageDown' || e.key === 'PageUp')) return;   // gulir bawaan browser
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); berikut(); }
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); sebelum(); }
      else if (e.key === 'Escape') keluar();
    };
    document.addEventListener('keydown', s.saatTombol);

    var tunda;
    s.saatUbahUkuran = function () {
      clearTimeout(tunda);
      tunda = setTimeout(function () {
        if (!sesi || !sesi.n) return;
        var u = ukuranPanggung();
        var halKini = halJangkar();
        if (sesi.jenis === 'gulir') { if (u.w !== sesi.lebarGulir) bangun(halKini); return; }   // tinggi berubah (bilah alamat) = biarkan
        var arahBeda = sesi.flip && (sesi.flip.getOrientation() === 'landscape') !== sesi.lanskap;
        if (inginLanskap(u.w, u.h) !== sesi.lanskap || arahBeda || sesi.jenis === 'geser') bangun(halKini);
        else { sesi.halamanEl.forEach(function (d) { d._kunci = null; }); renderJendela(); }
      }, 250);
    };
    window.addEventListener('resize', s.saatUbahUkuran);
    a.addEventListener('pointermove', function () { if (!a.classList.contains('sembunyi-bilah')) jadwalSembunyi(); }, { passive: true });
  }

  function tukarBilah() {
    var a = sesi && sesi.akar; if (!a) return;
    a.classList.toggle('sembunyi-bilah');
    if (!a.classList.contains('sembunyi-bilah')) jadwalSembunyi();
  }
  function jadwalSembunyi() {
    var s = sesi; if (!s) return;
    clearTimeout(s.waktuBilah);
    s.waktuBilah = setTimeout(function () {
      if (sesi !== s || document.querySelector('.latar') || !s.n) return;
      if (s.akar.contains(document.activeElement) && document.activeElement.id === 'geserHal') return;
      s.akar.classList.add('sembunyi-bilah');
    }, 3000);
  }
  function tahanBilah() { if (sesi) { sesi.akar.classList.remove('sembunyi-bilah'); jadwalSembunyi(); } }
  function hentikanSembunyi(s) { clearTimeout(s.waktuBilah); }

  /* ================= mode baca ================= */
  function bukaMode() {
    var s = sesi;
    tahanBilah();
    var kartu = [['terang', 'Terang', '#FFFFFF', '#1B1B1B'], ['sepia', 'Sepia', '#F4E4C1', '#5B4636'], ['malam', 'Malam', '#121212', '#EDE3CC']].map(function (m) {
      return '<button type="button" class="kartu-mode' + (s.mode === m[0] ? ' aktif' : '') + '" data-pilih-mode="' + m[0] + '" aria-pressed="' + (s.mode === m[0]) + '">' +
        '<span class="contoh" style="background:' + m[2] + ';color:' + m[3] + '"><i></i><i style="width:80%"></i><i></i><i style="width:60%"></i></span>' + m[1] +
        (s.mode === m[0] ? '<span class="cek">' + ikon('check') + '</span>' : '') + '</button>';
    }).join('');
    var lb = L.bukaLembar('<div class="baris"><img src="img/afilio-simbol.webp" alt="" width="56" height="56" style="width:56px"><h3 class="isi">Mode Baca</h3></div>' +
      '<div class="baris" style="gap:10px;align-items:stretch">' + kartu + '</div>' +
      '<div class="baris antara"><span class="label">Cara membaca</span><div class="segmen" style="width:180px" data-cara>' +
      '<button type="button" class="' + (s.cara === 'buku' ? 'aktif' : '') + '" data-nilai="buku" aria-pressed="' + (s.cara === 'buku') + '">Buku</button><button type="button" class="' + (s.cara === 'gulir' ? 'aktif' : '') + '" data-nilai="gulir" aria-pressed="' + (s.cara === 'gulir') + '">Gulir</button></div></div>' +
      '<div class="baris antara"' + (s.cara === 'gulir' ? ' hidden' : '') + '><span class="label">Efek balik</span><div class="segmen" style="width:180px" data-efek>' +
      '<button type="button" class="' + (s.efek === 'kertas' ? 'aktif' : '') + '" data-nilai="kertas">Kertas</button><button type="button" class="' + (s.efek === 'geser' ? 'aktif' : '') + '" data-nilai="geser">Geser</button></div></div>', { fokus: false });
    lb.el.addEventListener('click', function (e) {
      var m = e.target.closest('[data-pilih-mode]');
      if (m) {
        s.mode = m.dataset.pilihMode;
        s.akar.dataset.mode = s.mode;
        S.pref.modeBaca = s.mode; L.simpanPref();
        lb.tutup();
        return;
      }
      var cr = e.target.closest('[data-cara] button');
      if (cr) { lb.tutup(); gantiCara(cr.dataset.nilai); return; }
      var ef = e.target.closest('[data-efek] button');
      if (ef && ef.dataset.nilai !== s.efek) {
        s.efek = ef.dataset.nilai;
        S.pref.efek = s.efek; L.simpanPref();
        lb.tutup();
        if (s.n) bangun(halJangkar());
      }
    });
  }

  /* ================= selesai membaca ================= */
  function tampilkanSelesai() {
    var s = sesi;
    if (!s || s.selesaiDitampilkan) return;
    s.selesaiDitampilkan = true;
    var kartu = L.el('<div class="banner kuning" style="position:absolute;z-index:9;left:50%;top:38%;transform:translateX(-50%);flex-direction:column;gap:6px;padding:16px 22px;pointer-events:none;text-align:center">' +
      '<img src="img/afilio-simbol.webp" alt="" width="96" height="96" style="width:96px"><b style="font:700 20px var(--f-display)">Selesai dibaca!</b><span>Kamu sudah sampai halaman terakhir.</span></div>');
    s.akar.appendChild(kartu);
    if (window.gsap && !L.anim.kurangGerak) {
      gsap.fromTo(kartu, { scale: .6, opacity: 0 }, { scale: 1, opacity: 1, duration: .5, ease: 'back.out(1.8)' });
      gsap.to(kartu, { opacity: 0, y: -20, delay: 2.6, duration: .4, onComplete: function () { kartu.remove(); } });
    } else setTimeout(function () { kartu.remove(); }, 3000);
  }

  /* ================= catatan baca ================= */
  function catatBaca(b) {
    if (!K.setelan().logBaca || !L.konfigSiap() || !S.online || !L.tokenBaca()) return;
    var log = L.simpan.get('lipa:logbaca', {}), hari = L.hariIni();
    if (log[b.id] === hari) return;
    log[b.id] = hari;
    Object.keys(log).forEach(function (k) { if (log[k] !== hari) delete log[k]; });
    L.simpan.set('lipa:logbaca', log);
    var badan = JSON.stringify({ aksi: 'logBaca', idBuku: b.id, idPerangkat: L.idPerangkat(), token: L.tokenBaca() });
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(L.gasUrl(), new Blob([badan], { type: 'text/plain;charset=utf-8' }))) return;
    } catch (e) { }
    fetch(L.gasUrl(), { method: 'POST', body: badan, mode: 'no-cors', keepalive: true }).catch(function () { });
  }

  /* ================= zoom (cubit & geser) ================= */
  function bukaZoom(hal) {
    var s = sesi; if (!s || !s.doc) return;
    tahanBilah();
    var i = hal != null ? hal : halTampil()[0];
    var lapis = L.el('<div class="zoom-lapis" role="dialog" aria-label="Perbesar halaman ' + (i + 1) + '"><div class="zoom-kanvas"></div>' +
      '<button type="button" class="ikon-btn tutup" aria-label="Tutup zoom">' + ikon('x') + '</button>' +
      '<div class="kontrol-zoom"><button type="button" class="ikon-btn" data-z="-1" aria-label="Perkecil">' + ikon('zoom-out') + '</button>' +
      '<button type="button" class="ikon-btn" data-z="1" aria-label="Perbesar">' + ikon('zoom-in') + '</button></div></div>');
    s.akar.appendChild(lapis);
    var petunjuk = L.el('<div class="toast info petunjuk-zoom">' + ikon('info') + '<span>Cubit atau ketuk 2x untuk memperbesar</span></div>');
    lapis.appendChild(petunjuk);
    setTimeout(function () { petunjuk.remove(); }, 2200);
    var wadah = $('.zoom-kanvas', lapis);
    var vw = lapis.clientWidth, vh = lapis.clientHeight;
    var st = { s: 1, x: 0, y: 0, w: 0, h: 0 };
    s.doc.getPage(i + 1).then(function (page) {
      var vp1 = page.getViewport({ scale: 1 });
      var muatW = Math.min(vw, vh * (vp1.width / vp1.height));
      st.w = muatW; st.h = muatW * vp1.height / vp1.width;
      var piksel = Math.min(4096, Math.round(muatW * Math.min(window.devicePixelRatio || 1, 2) * 2.5));
      var skala = piksel / vp1.width;
      if (vp1.height * skala > 4096) skala = 4096 / vp1.height;
      var vp = page.getViewport({ scale: skala });
      var c = document.createElement('canvas');
      c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
      c.style.width = st.w + 'px'; c.style.height = st.h + 'px';
      wadah.appendChild(c);
      st.x = (vw - st.w) / 2; st.y = (vh - st.h) / 2; terapkan();
      return page.render({ canvasContext: c.getContext('2d', { alpha: false }), viewport: vp }).promise;
    }).catch(function () { });

    function batasi() {
      var cw = st.w * st.s, ch = st.h * st.s;
      st.x = cw <= vw ? (vw - cw) / 2 : Math.min(0, Math.max(vw - cw, st.x));
      st.y = ch <= vh ? (vh - ch) / 2 : Math.min(0, Math.max(vh - ch, st.y));
    }
    function terapkan() { wadah.style.transform = 'translate(' + st.x + 'px,' + st.y + 'px) scale(' + st.s + ')'; }
    function zoomDi(sBaru, cx, cy) {
      sBaru = Math.max(1, Math.min(5, sBaru));
      st.x = cx - (cx - st.x) * (sBaru / st.s);
      st.y = cy - (cy - st.y) * (sBaru / st.s);
      st.s = sBaru; batasi(); terapkan();
    }
    var jari = new Map(), cubit = null, geser = null, ketukAkhir = 0;
    lapis.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) return;
      lapis.setPointerCapture(e.pointerId);
      jari.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (jari.size === 2) {
        var p = Array.from(jari.values());
        cubit = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), s: st.s };
        geser = null;
      } else if (jari.size === 1) {
        geser = { x: e.clientX, y: e.clientY, sx: st.x, sy: st.y, t: Date.now() };
      }
    });
    lapis.addEventListener('pointermove', function (e) {
      if (!jari.has(e.pointerId)) return;
      jari.set(e.pointerId, { x: e.clientX, y: e.clientY });
      var r = lapis.getBoundingClientRect();
      if (jari.size === 2 && cubit) {
        var p = Array.from(jari.values());
        var d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
        zoomDi(cubit.s * d / cubit.d, (p[0].x + p[1].x) / 2 - r.left, (p[0].y + p[1].y) / 2 - r.top);
      } else if (geser) {
        st.x = geser.sx + (e.clientX - geser.x); st.y = geser.sy + (e.clientY - geser.y);
        batasi(); terapkan();
      }
    });
    function lepas(e) {
      var g = geser;
      jari.delete(e.pointerId);
      if (jari.size < 2) cubit = null;
      if (jari.size === 0) {
        geser = null;
        if (g && Math.abs(e.clientX - g.x) < 8 && Math.abs(e.clientY - g.y) < 8 && Date.now() - g.t < 300) {
          var kini = Date.now(), r = lapis.getBoundingClientRect();
          if (kini - ketukAkhir < 320) { zoomDi(st.s > 1.4 ? 1 : 2.5, e.clientX - r.left, e.clientY - r.top); ketukAkhir = 0; }
          else ketukAkhir = kini;
        }
      }
    }
    lapis.addEventListener('pointerup', lepas);
    lapis.addEventListener('pointercancel', lepas);
    lapis.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = lapis.getBoundingClientRect();
      zoomDi(st.s * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });
    $('.tutup', lapis).onclick = tutupZoom;
    lapis.querySelectorAll('[data-z]').forEach(function (b) {
      b.onclick = function () { zoomDi(st.s * (b.dataset.z === '1' ? 1.5 : 1 / 1.5), vw / 2, vh / 2); };
    });
    if (window.Motion && !L.anim.kurangGerak) Motion.animate(lapis, { opacity: [0, 1] }, { duration: .2 });
  }
  function tutupZoom() {
    var s = sesi; if (!s) return;
    var z = $('.zoom-lapis', s.akar);
    if (!z) return;
    var c = z.querySelector('canvas'); if (c) { c.width = 0; c.height = 0; }
    z.remove();
  }
})();
