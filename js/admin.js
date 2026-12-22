/* Lipa — admin.js
 * Panel Admin: masuk PIN (dengan wajib ganti PIN awal), Dashboard, Kelola Buku, Upload/Edit (upload berpotongan + sampul otomatis),
 * Kelola Rak (seret untuk mengurutkan), Kelola Pembaca (email Google yang boleh masuk), dan Pengaturan Admin (kunci Drive, Client ID Google, PIN, migrasi). */
(function () {
  'use strict';
  var L = window.Lipa, S = L.S, $ = L.$, $$ = L.$$, esc = L.esc, ikon = L.ikon, T = L.tampilan;
  var A = L.admin = { data: L.simpan.get('lipa:adminData', null) };
  var WARNA = ['#4F8EF7', '#3DBE8B', '#8E6CEF', '#FFC93C', '#F0533A'];
  var IKON = ['flag', 'calculator', 'users', 'book-open', 'library', 'graduation-cap', 'lightbulb', 'landmark', 'globe', 'sparkles'];

  /* ================= data admin ================= */
  A.muat = function () {
    return L.api('adminBoot').then(function (d) {
      A.data = d;
      try { sessionStorage.setItem('lipa:adminData', JSON.stringify(d)); } catch (e) { }
      L.simpan.del('lipa:adminData');
      return d;
    });
  };
  function rakAdmin(id) { return (A.data && A.data.rak || []).filter(function (r) { return r.id === id; })[0] || null; }
  function bukuAdmin(id) { return (A.data && A.data.buku || []).filter(function (b) { return b.id === id; })[0] || null; }
  function sampulAdmin(b, kelas) { var r = rakAdmin(b.rak); return T.sampul(b, kelas, { warna: r ? r.warna : '#F4E9CF', namaRak: r ? r.nama : '' }); }
  try { A.data = JSON.parse(sessionStorage.getItem('lipa:adminData')) || null; } catch (e) { A.data = null; }

  /** Setelah perubahan: perbarui data admin & katalog pembaca di latar. */
  function segarkan() {
    return Promise.all([A.muat(), L.katalog.muat(true).catch(function () { })]).then(function () { var j = L.urai().jalur; if (/^\/admin/.test(j) && j !== '/admin/upload') L.tampilkan({ diam: true }); });
  }

  /** Penjaga rute admin. */
  A.jaga = function (fn) {
    return function (p, q, o) {
      if (!L.konfigSiap()) { T.render('<div class="halaman tanpa-nav">' + T.kosong('afilio-simbol', 'Konfigurasi belum lengkap', 'Isi alamat server di js/config.js lalu terbitkan ulang.') + '</div>', { judul: 'Admin' }); return; }
      if (!L.adminAktif()) { L.aturAdmin(null); A.layarPin(); return; }
      if (!A.data) {
        T.render('<div class="halaman tanpa-nav"><div class="kosong"><img src="img/afilio-simbol.webp" alt="" width="168" height="168"><h3>Memuat panel admin…</h3></div></div>', { judul: 'Admin' });
        A.muat().then(function () { L.tampilkan({ diam: true }); }).catch(galatAdmin);
        return;
      }
      if (A.data.wajibGantiPin) { L.aturAdmin(null); A.layarPin(); return; }
      fn(p, q, o);
    };
  };
  function galatAdmin(e) {
    if (e && e.kode === 'SESI') { L.toast('Sesi berakhir. Silakan masuk lagi.', 'peringatan'); A.layarPin(); return; }
    if (e && e.kode === 'WAJIB_GANTI_PIN') { L.aturAdmin(null); A.layarPin(); return; }
    L.toast((e && e.pesan) || 'Terjadi kesalahan.', 'galat', { durasi: 4500 });
  }
  A.galat = galatAdmin;

  /* ================= layar PIN ================= */
  A.layarPin = function () {
    var st = { pin: '', mode: 'masuk', pinLama: '', pinBaru: '', sibuk: false, kunciSampai: 0 };
    var judul = { masuk: 'Masuk Admin', baru: 'Buat PIN Baru', ulang: 'Ulangi PIN Baru' };
    var bantu = {
      masuk: 'Masukkan PIN 6 angka.',
      baru: 'PIN awal harus diganti. Gunakan 6 angka yang tidak mudah ditebak.',
      ulang: 'Ketik ulang PIN baru untuk memastikan.'
    };
    var h = '<div class="halaman tanpa-nav" style="align-items:center;gap:18px"><div class="baris" style="align-self:stretch">' + T.tombolKembali('Kembali ke beranda') + '</div>' +
      '<img src="img/afilio-simbol.webp" alt="" width="140" height="140" style="width:140px" data-muncul>' +
      '<h1 class="judul-layar" id="judulPin" style="text-align:center">' + judul.masuk + '</h1>' +
      '<p class="teks-redup" id="bantuPin" style="text-align:center;font-weight:600;min-height:44px;max-width:32ch">' + bantu.masuk + '</p>' +
      '<div class="pin-titik" id="titikPin" aria-live="polite" aria-label="0 dari 6 angka">' + '<i></i>'.repeat(6) + '</div>' +
      '<div class="pesan-salah" id="pesanPin" role="alert" style="min-height:20px;text-align:center"></div>' +
      '<div class="papan-pin" id="papanPin">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button type="button" data-d="' + n + '">' + n + '</button>'; }).join('') +
      '<button type="button" class="ok" data-ok aria-label="Masuk">' + ikon('check') + '</button><button type="button" data-d="0">0</button>' +
      '<button type="button" data-hapus aria-label="Hapus angka">' + ikon('delete') + '</button></div></div>';
    T.render(h, { nav: null, judul: 'Masuk Admin' });
    var titik = $('#titikPin'), pesan = $('#pesanPin'), papan = $('#papanPin');
    function gambar() {
      $$('i', titik).forEach(function (t, i) { t.classList.toggle('isi', i < st.pin.length); });
      titik.setAttribute('aria-label', st.pin.length + ' dari 6 angka');
    }
    function setMode(m) {
      st.mode = m; st.pin = '';
      $('#judulPin').textContent = judul[m]; $('#bantuPin').textContent = bantu[m];
      gambar();
    }
    function goyang(teks) {
      pesan.textContent = teks;
      titik.classList.add('salah');
      if (window.Motion && !L.anim.kurangGerak) Motion.animate(titik, { x: [0, -10, 10, -8, 8, 0] }, { duration: .4 });
      setTimeout(function () { titik.classList.remove('salah'); st.pin = ''; gambar(); }, 450);
    }
    function terkunci(sampai) {
      st.kunciSampai = sampai;
      papan.style.opacity = '.4'; papan.style.pointerEvents = 'none';
      var tik = function () {
        var sisa = st.kunciSampai - Date.now();
        if (sisa <= 0 || !papan.isConnected) { papan.style.opacity = ''; papan.style.pointerEvents = ''; pesan.textContent = papan.isConnected ? 'Silakan coba lagi.' : ''; return; }
        var d = Math.ceil(sisa / 1000);
        pesan.textContent = 'Terlalu banyak percobaan. Coba lagi dalam ' + String(Math.floor(d / 60)).padStart(2, '0') + ':' + String(d % 60).padStart(2, '0');
        setTimeout(tik, 500);
      };
      tik();
    }
    function kirimPin() {
      if (st.pin.length !== 6 || st.sibuk) return;
      pesan.textContent = '';
      if (st.mode === 'masuk') {
        st.sibuk = true;
        L.api('login', { pin: st.pin }).then(function (d) {
          L.aturAdmin(d);
          if (d.wajibGantiPin) { st.pinLama = st.pin; setMode('baru'); return; }
          masuk();
        }).catch(function (e) {
          if (e.kode === 'TERKUNCI' && e.data) { st.pin = ''; gambar(); terkunci(e.data.kunciSampai); }
          else goyang(e.pesan || 'Gagal masuk.');
        }).finally(function () { st.sibuk = false; });
      } else if (st.mode === 'baru') {
        if (cekLemah(st.pin)) { goyang('Gunakan 6 angka yang tidak mudah ditebak.'); return; }
        if (st.pin === st.pinLama) { goyang('PIN baru harus berbeda dari PIN awal.'); return; }
        st.pinBaru = st.pin; setMode('ulang');
      } else {
        if (st.pin !== st.pinBaru) { goyang('PIN tidak sama. Ulangi dari awal.'); setTimeout(function () { setMode('baru'); }, 460); return; }
        st.sibuk = true;
        L.api('gantiPin', { pinLama: st.pinLama, pinBaru: st.pinBaru }).then(function (d) {
          L.aturAdmin(d); st.pinLama = st.pinBaru = '';
          L.toast('PIN baru tersimpan. Simpan baik-baik ya!', 'sukses');
          masuk();
        }).catch(function (e) { goyang(e.pesan || 'Gagal mengganti PIN.'); setTimeout(function () { setMode('baru'); }, 460); })
          .finally(function () { st.sibuk = false; });
      }
    }
    function masuk() {
      pesan.textContent = '';
      $('#bantuPin').textContent = 'Memuat panel admin…';
      A.muat().then(function () {
        if (L.urai().jalur.indexOf('/admin') === 0) L.tampilkan({}); else L.ke('/admin');
      }).catch(galatAdmin);
    }
    function tekan(d) {
      if (st.sibuk || st.kunciSampai > Date.now()) return;
      if (d === 'hapus') st.pin = st.pin.slice(0, -1);
      else if (d === 'ok') return kirimPin();
      else if (st.pin.length < 6) st.pin += d;
      gambar();
      if (st.pin.length === 6) setTimeout(kirimPin, 120);
    }
    papan.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      tekan(b.hasAttribute('data-hapus') ? 'hapus' : b.hasAttribute('data-ok') ? 'ok' : b.dataset.d);
    });
    var saatTombol = function (e) {
      if (!papan.isConnected) { document.removeEventListener('keydown', saatTombol); return; }
      if (/^\d$/.test(e.key)) tekan(e.key);
      else if (e.key === 'Backspace') tekan('hapus');
      else if (e.key === 'Enter') tekan('ok');
    };
    document.addEventListener('keydown', saatTombol);
  };
  function cekLemah(p) {
    if (!/^\d{6}$/.test(p) || /^(\d)\1{5}$/.test(p) || /^(\d\d)\1\1$/.test(p) || /^(\d{3})\1$/.test(p)) return true;
    var naik = true, turun = true;
    for (var i = 1; i < 6; i++) { var d = p.charCodeAt(i) - p.charCodeAt(i - 1); if (d !== 1) naik = false; if (d !== -1) turun = false; }
    return naik || turun;
  }

  /* ================= Dashboard ================= */
  A.dashboard = A.jaga(function (p, q, o) {
    var d = A.data.dashboard || {}, dr = d.drive || {};
    var maks = (d.terpopuler || []).reduce(function (m, x) { return Math.max(m, x.jumlah); }, 1);
    var pakai = dr.batas ? Math.min(100, dr.terpakai / dr.batas * 100) : 0;
    var h = '<div class="halaman"><header class="kepala-admin"><div class="avatar"><img src="img/afilio-simbol.webp" alt="" width="46" height="46"></div>' +
      '<div class="isi"><div class="judul-kartu" style="font:700 22px/1.1 var(--f-display)">Halo, Admin</div><span class="pil-admin">MODE ADMIN</span></div>' +
      '<a class="ikon-btn" href="#/admin/pembaca" aria-label="Kelola pembaca">' + ikon('users') + '</a>' +
      '<a class="ikon-btn" href="#/admin/pengaturan" aria-label="Pengaturan admin">' + ikon('settings') + '</a></header>';
    if (!A.data.rahasia || !A.data.rahasia.DRIVE_API_KEY || !A.data.rahasia.DRIVE_API_KEY.ada) {
      h += '<a class="banner kuning" href="#/admin/pengaturan" style="text-decoration:none" data-muncul>' + ikon('key-round') + '<span>Pasang API key Google Drive agar pembaca bisa membuka buku. Ketuk untuk mengatur.</span></a>';
    }
    if (!(A.data.pengaturan || {}).GOOGLE_CLIENT_ID) {
      h += '<a class="banner kuning" href="#/admin/pengaturan" style="text-decoration:none" data-muncul>' + ikon('users') + '<span>Pasang Google Client ID agar pembaca bisa masuk dengan akun Google. Ketuk untuk mengatur.</span></a>';
    }
    h += '<div class="grid-stat">' +
      stat('Total Buku', d.totalBuku, true) + stat('Total Rak', d.totalRak) + stat('Disembunyikan', d.sembunyi) + stat('Total Ukuran', L.fmtUkuran(d.totalUkuran)) + '</div>' +
      '<div class="kartu pad tumpuk" style="gap:10px" data-muncul><div class="baris antara"><span class="label">Penyimpanan Drive</span><span class="teks-kecil">' +
      (dr.batas ? L.fmtUkuran(dr.terpakai) + ' dari ' + L.fmtUkuran(dr.batas) : 'Tidak diketahui') + '</span></div>' +
      '<div class="progres" style="height:14px"><i style="width:' + pakai.toFixed(1) + '%"></i></div></div>' +
      '<section class="kartu pad tumpuk" style="gap:14px"><h2 class="judul-seksi" data-judul>Terpopuler 30 Hari</h2>';
    if (!d.logAktif) h += '<p class="teks-redup" style="font-weight:600">Catatan baca dimatikan. Aktifkan di Pengaturan Admin untuk melihat statistik.</p>';
    else if (!(d.terpopuler || []).length) h += '<p class="teks-redup" style="font-weight:600">Belum ada buku yang dibuka dalam 30 hari terakhir.</p>';
    else h += (d.terpopuler || []).map(function (x) {
      return '<div class="batang" data-muncul><div class="atas"><span>' + esc(x.judul) + '</span><span>' + x.jumlah + 'x dibuka</span></div>' +
        '<div class="rel"><i style="width:' + Math.max(4, x.jumlah / maks * 100) + '%"></i></div></div>';
    }).join('');
    h += '</section></div>';
    T.render(h, { nav: 'admin', navAktif: 'admin', gulir: o.gulir, diam: o.diam, judul: 'Dashboard Admin' });
    if (!o.diam && window.gsap && !L.anim.kurangGerak) gsap.from('.batang .rel i', { scaleX: 0, duration: .8, ease: 'power3.out', stagger: .08, delay: .2 });
    if (!o.diam) A.muat().then(function (baru) {
      if (L.urai().jalur === '/admin' && JSON.stringify(baru.dashboard) !== JSON.stringify(d)) L.tampilkan({ diam: true });
    }).catch(galatAdmin);
  });
  function stat(label, nilai, kuning) {
    return '<div class="kartu stat' + (kuning ? ' kuning' : '') + '" data-kartu><span class="label">' + esc(label) + '</span><span class="angka">' + esc(nilai == null ? '0' : nilai) + '</span></div>';
  }

  /* ================= Kelola Buku ================= */
  A.buku = A.jaga(function (p, q, o) {
    var rak = A.data.rak, kata = L.normal(q.q || ''), fRak = q.rak || '', fStatus = q.status || '';
    var daftar = A.data.buku.filter(function (b) {
      if (fRak && b.rak !== fRak) return false;
      if (fStatus && b.status !== fStatus) return false;
      return !kata || L.normal(b.judul + ' ' + b.penulis).indexOf(kata) >= 0;
    });
    function tautan(perubahan) {
      var nq = Object.assign({ q: q.q || '', rak: fRak, status: fStatus }, perubahan);
      var s = Object.keys(nq).filter(function (k) { return nq[k]; }).map(function (k) { return k + '=' + encodeURIComponent(nq[k]); }).join('&');
      return '#/admin/buku' + (s ? '?' + s : '');
    }
    var h = '<div class="halaman"><header class="baris antara"><h1 class="judul-layar" data-judul>Kelola Buku</h1>' +
      '<a class="tombol kuning kecil" href="#/admin/upload">' + ikon('plus', 'kecil') + 'Upload</a></header>' +
      '<label class="cari" data-muncul><span class="sr">Cari judul</span>' + ikon('search') + '<input id="cariAdmin" type="search" placeholder="Cari judul" value="' + esc(q.q || '') + '" autocomplete="off"></label>' +
      '<nav class="chips" aria-label="Filter rak" data-muncul><a class="chip' + (!fRak ? ' aktif' : '') + '" href="' + tautan({ rak: '' }) + '">Semua</a>' +
      rak.map(function (r) { return '<a class="chip' + (fRak === r.id ? ' aktif' : '') + '" href="' + tautan({ rak: r.id }) + '"><span>' + esc(r.nama) + '</span></a>'; }).join('') + '</nav>' +
      '<div class="baris" style="gap:8px" data-muncul><a class="lencana hijau" style="height:30px;padding:0 12px;text-decoration:none' + (fStatus === 'Tampil' ? ';outline:2px solid var(--ink)' : '') + '" href="' + tautan({ status: fStatus === 'Tampil' ? '' : 'Tampil' }) + '">Tampil</a>' +
      '<a class="lencana abu" style="height:30px;padding:0 12px;text-decoration:none' + (fStatus === 'Sembunyi' ? ';outline:2px solid var(--ink)' : '') + '" href="' + tautan({ status: fStatus === 'Sembunyi' ? '' : 'Sembunyi' }) + '">Sembunyi</a>' +
      '<span class="teks-kecil" style="margin-left:auto">' + daftar.length + ' buku</span></div>';
    if (!A.data.buku.length) h += T.kosong('afilio-simbol', 'Belum ada buku', 'Unggah PDF pertamamu.', '<a class="tombol kuning sedang" href="#/admin/upload">' + ikon('plus', 'kecil') + 'Upload PDF</a>');
    else if (!daftar.length) h += T.kosong('afilio-simbol', 'Tidak ada yang cocok', 'Ubah filter atau kata pencarian.');
    else h += '<div class="daftar">' + daftar.map(function (b) {
      var r = rakAdmin(b.rak);
      return '<div class="baris-item" data-kartu>' + sampulAdmin(b, 'mini') +
        '<div class="isi tumpuk" style="gap:4px"><div class="judul-buku">' + esc(b.judul) + '</div>' +
        '<div class="teks-kecil" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + esc(r ? r.nama : '—') + ' · ' + b.hal + ' hal · ' + L.fmtUkuran(b.ukuran) + '</div>' +
        '<div><span class="lencana ' + (b.status === 'Tampil' ? 'hijau' : 'abu') + ' kecil">' + b.status + '</span></div></div>' +
        '<button type="button" class="ikon-btn" style="border:0;background:none" data-aksi="' + esc(b.id) + '" aria-label="Aksi untuk ' + esc(b.judul) + '">' + ikon('ellipsis-vertical') + '</button></div>';
    }).join('') + '</div>';
    T.render(h + '</div>', { nav: 'admin', navAktif: 'admin-buku', gulir: o.gulir, diam: o.diam, judul: 'Kelola Buku' });
    var cari = $('#cariAdmin'), waktu;
    cari.addEventListener('input', function () {
      clearTimeout(waktu);
      waktu = setTimeout(function () { history.replaceState(null, '', tautan({ q: cari.value })); L.tampilkan({ diam: true }); var c = $('#cariAdmin'); c.focus(); c.setSelectionRange(c.value.length, c.value.length); }, 300);
    });
    $$('[data-aksi]').forEach(function (b) { b.onclick = function () { menuBuku(bukuAdmin(b.dataset.aksi)); }; });
  });

  function menuBuku(b) {
    if (!b) return;
    var lb = L.bukaLembar('<h3 style="font-size:18px;text-transform:none;font-family:var(--f-body)">' + esc(b.judul) + '</h3><div class="menu-aksi">' +
      '<button type="button" data-m="edit">' + ikon('pencil') + 'Edit info buku</button>' +
      '<button type="button" data-m="ganti">' + ikon('file-up') + 'Ganti file PDF</button>' +
      '<button type="button" data-m="status">' + ikon(b.status === 'Tampil' ? 'eye-off' : 'eye') + (b.status === 'Tampil' ? 'Sembunyikan dari pembaca' : 'Tampilkan ke pembaca') + '</button>' +
      (b.status === 'Tampil' ? '<button type="button" data-m="lihat">' + ikon('external-link') + 'Lihat sebagai pembaca</button>' : '') +
      '<button type="button" class="merah" data-m="hapus">' + ikon('trash-2') + 'Hapus buku</button></div>', { fokus: false });
    lb.el.addEventListener('click', function (e) {
      var m = e.target.closest('[data-m]'); if (!m) return;
      var aksi = m.dataset.m;
      lb.tutup();
      if (aksi === 'edit') L.ke('/admin/upload?id=' + encodeURIComponent(b.id));
      if (aksi === 'ganti') L.ke('/admin/upload?id=' + encodeURIComponent(b.id) + '&ganti=1');
      if (aksi === 'lihat') L.ke('/buku/' + encodeURIComponent(b.id));
      if (aksi === 'status') {
        var baru = b.status === 'Tampil' ? 'Sembunyi' : 'Tampil', lama = b.status;
        b.status = baru; L.tampilkan({ diam: true });
        L.api('bukuStatus', { idBuku: b.id, status: baru }).then(function () {
          L.toast(baru === 'Sembunyi' ? 'Buku disembunyikan dari pembaca' : 'Buku ditampilkan ke pembaca', 'sukses');
          segarkan();
        }).catch(function (er) { b.status = lama; L.tampilkan({ diam: true }); galatAdmin(er); });
      }
      if (aksi === 'hapus') {
        L.konfirmasi({ judul: 'Hapus buku ini?', teks: '"' + b.judul + '" akan hilang dari rak. File PDF & sampul dipindah ke Sampah Drive (bisa dipulihkan 30 hari).', tombol: 'Hapus', bahaya: true, ketik: b.judul })
          .then(function (ya) {
            if (!ya) return;
            L.api('bukuHapus', { idBuku: b.id }).then(function () {
              A.data.buku = A.data.buku.filter(function (x) { return x.id !== b.id; });
              L.tampilkan({ diam: true });
              L.toast('Buku dihapus', 'sukses');
              segarkan();
            }).catch(galatAdmin);
          });
      }
    });
  }

  /* ================= Upload / Edit ================= */
  A.upload = A.jaga(function (p, q, o) {
    var edit = q.id ? bukuAdmin(q.id) : null;
    if (q.id && !edit) { L.toast('Buku tidak ditemukan.', 'peringatan'); return L.ke('/admin/buku', { ganti: true }); }
    if (!A.data.rak.length) {
      T.render('<div class="halaman">' + T.kosong('afilio-simbol', 'Buat rak dulu', 'Buku harus ditaruh di rak. Buat minimal satu rak.', '<a class="tombol kuning sedang" href="#/admin/rak">Kelola Rak</a>') + '</div>', { nav: 'admin', navAktif: 'admin-upload' });
      return;
    }
    var st = { file: null, hal: 0, sampul: null, sibuk: false, batal: false, idUpload: null };
    var tampilZona = !edit || q.ganti === '1';
    var batasMb = Math.round((A.data.batasByte || 104857600) / 1048576);
    var h = '<div class="halaman tanpa-nav" style="padding-bottom:0"><header class="baris">' + T.tombolKembali() + '<h1 class="judul-layar isi" data-judul>' + (edit ? (q.ganti === '1' ? 'Ganti File' : 'Edit Buku') : 'Upload Buku') + '</h1></header>' +
      '<form id="formBuku" class="tumpuk" style="gap:16px" novalidate>' +
      (edit ? '<div class="kartu berkas-dipilih" id="fileLama">' + sampulAdmin(edit, '') + '<div class="isi tumpuk" style="gap:4px"><div class="judul-kartu">File saat ini</div><div class="teks-kecil">' +
        L.fmtUkuran(edit.ukuran) + ' · ' + edit.hal + ' halaman</div>' + (tampilZona ? '' : '<button type="button" class="tombol garis kecil" data-ganti style="align-self:flex-start;margin-top:4px">' + ikon('file-up', 'kecil') + 'Ganti file PDF</button>') + '</div></div>' : '') +
      '<label class="zona-unggah" id="zona"' + (tampilZona ? '' : ' hidden') + '>' + ikon('cloud-upload', 'besar') + '<b>Pilih file PDF</b><span class="teks-kecil">Maks. ' + batasMb + ' MB · ketuk atau seret ke sini</span>' +
      '<input type="file" id="inputPdf" accept="application/pdf,.pdf"></label>' +
      '<div class="pesan-salah" id="salahFile" role="alert" hidden></div>' +
      '<div class="kartu berkas-dipilih" id="fileBaru" hidden></div>' +
      '<div class="bidang"><label for="fJudul">Judul *</label><input id="fJudul" class="masukan" maxlength="120" autocomplete="off" value="' + esc(edit ? edit.judul : '') + '"><div class="pesan-salah" data-salah="judul" hidden></div></div>' +
      '<div class="bidang"><label for="fPenulis">Penulis (opsional)</label><input id="fPenulis" class="masukan" maxlength="80" autocomplete="off" value="' + esc(edit ? edit.penulis : '') + '"></div>' +
      '<div class="bidang"><label for="fRak">Rak</label><select id="fRak" class="masukan">' + A.data.rak.map(function (r) {
        return '<option value="' + esc(r.id) + '"' + ((edit ? edit.rak : (q.rak || A.data.rak[0].id)) === r.id ? ' selected' : '') + '>' + esc(r.nama) + (r.status === 'Sembunyi' ? ' (tersembunyi)' : '') + '</option>';
      }).join('') + '</select><div class="pesan-salah" data-salah="rak" hidden></div></div>' +
      '<div class="bidang"><label for="fDesk">Deskripsi</label><textarea id="fDesk" class="masukan" maxlength="1000" rows="4">' + esc(edit ? edit.desk : '') + '</textarea><span class="petunjuk" id="hitDesk"></span></div>' +
      (edit ? '<div class="bidang"><label for="fUrutan">Urutan di rak</label><input id="fUrutan" class="masukan" type="number" min="0" step="1" inputmode="numeric" value="' + esc(edit.urutan) + '"></div>' : '') +
      '<div class="baris antara"><span class="label">Status</span><div class="segmen" style="width:200px" id="fStatus">' +
      ['Tampil', 'Sembunyi'].map(function (s) { var a = (edit ? edit.status : 'Tampil') === s; return '<button type="button" class="' + (a ? 'aktif' : '') + '" data-nilai="' + s + '" aria-pressed="' + a + '">' + s + '</button>'; }).join('') + '</div></div>' +
      '<div class="kartu kotak-progres" id="kotakProgres" hidden><div class="baris antara"><b id="teksProgres">Mengunggah…</b><span class="teks-kecil" id="persenProgres">0%</span></div>' +
      '<div class="progres"><i id="barProgres"></i></div><span class="teks-kecil">Jangan tutup halaman ini</span></div>' +
      '<div class="bilah-simpan"><button type="button" class="tombol garis" data-batal-form>Batal</button><button type="submit" class="tombol" id="tombolSimpan">Simpan Buku</button></div>' +
      '</form></div>';
    T.render(h, { nav: null, gulir: o.gulir, diam: o.diam, judul: edit ? 'Edit Buku' : 'Upload Buku' });

    var form = $('#formBuku'), zona = $('#zona'), input = $('#inputPdf'), desk = $('#fDesk');
    var hitung = function () { $('#hitDesk').textContent = desk.value.length + '/1000'; };
    desk.addEventListener('input', hitung); hitung();
    var btnGanti = $('[data-ganti]');
    if (btnGanti) btnGanti.onclick = function () { zona.hidden = false; btnGanti.remove(); input.click(); };
    $('#fStatus').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      $$('#fStatus button').forEach(function (x) { x.classList.toggle('aktif', x === b); x.setAttribute('aria-pressed', x === b); });
    });
    ['dragenter', 'dragover'].forEach(function (ev) { zona.addEventListener(ev, function (e) { e.preventDefault(); zona.classList.add('seret'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { zona.addEventListener(ev, function (e) { e.preventDefault(); zona.classList.remove('seret'); }); });
    zona.addEventListener('drop', function (e) { var f = e.dataTransfer && e.dataTransfer.files[0]; if (f) pilihFile(f); });
    input.addEventListener('change', function () { if (input.files[0]) pilihFile(input.files[0]); });

    function salahFile(teks) { var e = $('#salahFile'); e.textContent = teks || ''; e.hidden = !teks; }
    function pilihFile(f) {
      salahFile('');
      st.file = null;
      $('#fileBaru').hidden = true;
      if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { salahFile('File ini bukan PDF.'); return; }
      if (f.size > (A.data.batasByte || 104857600)) { salahFile('Ukuran PDF melebihi ' + batasMb + ' MB. Kompres dulu agar ringan dibuka di HP.'); return; }
      var kotak = $('#fileBaru');
      kotak.hidden = false;
      kotak.innerHTML = '<div class="sampul skel" style="width:66px;aspect-ratio:3/4"></div><div class="isi"><b>' + esc(f.name) + '</b><div class="teks-kecil">Membaca PDF…</div></div>';
      f.slice(0, 5).arrayBuffer().then(function (ab) {
        if (new TextDecoder().decode(ab) !== '%PDF-') throw { pesan: 'File ini bukan PDF.' };
        return f.arrayBuffer();
      }).then(function (buf) { return L.pembaca.bukaDokumen(new Uint8Array(buf)); })
        .then(function (doc) {
          st.hal = doc.numPages;
          return doc.getPage(1).then(function (page) {
            var vp1 = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: 480 / vp1.width });
            var c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
            var ctx = c.getContext('2d', { alpha: false }); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
            return page.render({ canvasContext: ctx, viewport: vp }).promise.then(function () {
              return new Promise(function (r) { c.toBlob(r, 'image/jpeg', 0.7); });
            });
          }).then(function (blob) { doc.destroy(); return blob; });
        }).then(function (blob) {
          st.file = f; st.sampul = blob;
          var url = URL.createObjectURL(blob);
          kotak.innerHTML = '<div class="sampul" style="width:66px"><img src="' + url + '" alt="Pratinjau sampul"></div><div class="isi tumpuk" style="gap:3px">' +
            '<b style="overflow-wrap:anywhere">' + ikon('file-text', 'kecil') + ' ' + esc(f.name) + '</b><span class="teks-kecil">' + L.fmtUkuran(f.size) + ' · ' + st.hal + ' halaman</span>' +
            '<span class="teks-kecil" style="font-weight:500">Sampul dibuat otomatis dari halaman 1</span></div>';
          var judul = $('#fJudul');
          if (!judul.value.trim()) judul.value = f.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
            .replace(/(^|\s)(\S)/g, function (m, a, b) { return a + b.toUpperCase(); }).slice(0, 120);
          L.anim.masuk(kotak);
        }).catch(function (e) {
          kotak.hidden = true;
          salahFile(e && e.name === 'PasswordException' ? 'PDF ini terkunci kata sandi. Buka kuncinya dulu sebelum diunggah.' : (e && e.pesan) || 'PDF tidak bisa dibaca. File mungkin rusak.');
          input.value = '';
        });
    }

    function salah(kolom, teks) {
      var e = $('[data-salah="' + kolom + '"]'); if (!e) return;
      e.textContent = teks || ''; e.hidden = !teks;
      var inp = kolom === 'judul' ? $('#fJudul') : $('#fRak');
      inp.classList.toggle('salah', !!teks);
    }
    $('[data-batal-form]').onclick = function () {
      if (st.sibuk) {
        L.konfirmasi({ judul: 'Batalkan upload?', teks: 'Bagian yang sudah terkirim akan dibuang.', tombol: 'Batalkan', bahaya: true }).then(function (ya) { if (ya) st.batal = true; });
        return;
      }
      if (history.length > 1) history.back(); else L.ke('/admin/buku');
    };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (st.sibuk) return;
      var judul = $('#fJudul').value.replace(/\s+/g, ' ').trim();
      salah('judul', judul.length < 3 || judul.length > 120 ? 'Judul wajib diisi (3–120 karakter).' : '');
      salah('rak', $('#fRak').value ? '' : 'Pilih rak untuk buku ini.');
      if (!edit && !st.file) { salahFile('Pilih file PDF dulu.'); zona.hidden = false; }
      if (judul.length < 3 || judul.length > 120 || !$('#fRak').value || (!edit && !st.file)) {
        var pertama = $('.pesan-salah:not([hidden])'); if (pertama) pertama.scrollIntoView({ block: 'center', behavior: 'smooth' });
        return;
      }
      var data = {
        id: edit ? edit.id : undefined, judul: judul, penulis: $('#fPenulis').value.trim(), rak: $('#fRak').value,
        desk: desk.value.trim(), status: $('#fStatus .aktif').dataset.nilai, urutan: $('#fUrutan') ? $('#fUrutan').value : undefined
      };
      simpan(data);
    });

    function simpan(data) {
      st.sibuk = true; st.batal = false;
      var tombol = $('#tombolSimpan');
      tombol.disabled = true; tombol.textContent = 'Menyimpan…';
      $$('input, select, textarea, #fStatus button', form).forEach(function (x) { x.disabled = true; });
      var jaga = function (e) { e.preventDefault(); e.returnValue = ''; };
      window.addEventListener('beforeunload', jaga);
      var proses = Promise.resolve();
      if (st.file) {
        $('#kotakProgres').hidden = false;
        proses = A.unggahPdf(st.file, function (i, n, persen) {
          $('#teksProgres').textContent = 'Mengunggah ' + i + ' dari ' + n;
          $('#persenProgres').textContent = persen + '%';
          $('#barProgres').style.width = persen + '%';
        }, st).then(function (idFile) {
          data.pdf = idFile; data.hal = st.hal;
          $('#teksProgres').textContent = 'Menyimpan sampul…';
          return keBase64(st.sampul).then(function (b64) { return L.api('uploadSampul', { data: b64 }); })
            .then(function (r) { data.sampul = r.idFile; }, function () { /* sampul opsional */ });
        });
      }
      proses.then(function () {
        if (st.batal) throw { batal: true };
        return L.api('bukuSimpan', { buku: data });
      }).then(function (r) {
        window.removeEventListener('beforeunload', jaga);
        st.sibuk = false;
        L.toast(edit ? 'Perubahan tersimpan' : 'Buku berhasil diunggah', 'sukses');
        return segarkan().then(function () { L.ke('/admin/buku', { ganti: true }); });
      }).catch(function (e) {
        window.removeEventListener('beforeunload', jaga);
        st.sibuk = false;
        if (!form.isConnected) return;
        tombol.disabled = false; tombol.textContent = 'Simpan Buku';
        $$('input, select, textarea, #fStatus button', form).forEach(function (x) { x.disabled = false; });
        $('#kotakProgres').hidden = true;
        if (e && e.batal) { L.toast('Upload dibatalkan', 'info'); return; }
        if (e && e.kode === 'VALIDASI' && /Judul/.test(e.pesan)) salah('judul', e.pesan);
        else if (e && e.kode === 'VALIDASI' && /rak/i.test(e.pesan)) salah('rak', e.pesan);
        galatAdmin(e);
      });
    }
  });

  function keBase64(blob) {
    return new Promise(function (ok, gagal) {
      var r = new FileReader();
      r.onload = function () { ok(String(r.result).split(',')[1] || ''); };
      r.onerror = function () { gagal(r.error); };
      r.readAsDataURL(blob);
    });
  }

  /**
   * Unggah PDF per potongan ke backend (sesi resumable Drive). Lanjut otomatis saat koneksi putus.
   * @param st objek status dengan flag .batal
   * @return Promise<string> ID file Drive
   */
  A.unggahPdf = function (file, saatProgres, st) {
    var idUpload, pot, total = file.size, n;
    return L.api('uploadMulai', { namaFile: file.name, ukuran: total }).then(function (m) {
      idUpload = m.idUpload; pot = m.ukuranPotongan; n = Math.ceil(total / pot);
      st.idUpload = idUpload;
      var pos = 0;
      function kirimSatu(coba) {
        if (st.batal) { L.api('uploadBatal', { idUpload: idUpload }).catch(function () { }); return Promise.reject({ batal: true }); }
        if (pos >= total) return Promise.reject({ pesan: 'Upload tidak selesai.' });
        var ke = Math.floor(pos / pot) + 1;
        saatProgres(ke, n, Math.round(pos / total * 100));
        return keBase64(file.slice(pos, Math.min(total, pos + pot))).then(function (b64) {
          return L.api('uploadPotongan', { idUpload: idUpload, mulai: pos, data: b64 }, { timeout: 180000 });
        }).then(function (r) {
          if (r.selesai) { saatProgres(n, n, 100); return r.idFile; }
          pos = r.diterima;
          return kirimSatu(0);
        }, function (e) {
          if (e && (e.kode === 'SESI' || e.kode === 'VALIDASI' || e.kode === 'UPLOAD_HABIS')) throw e;
          if (coba >= 3) throw e;
          return L.tunggu(1200 * (coba + 1)).then(function () {
            return (e && e.kode === 'POSISI' && e.data ? Promise.resolve(e.data) : L.api('uploadStatus', { idUpload: idUpload }));
          }).then(function (s) {
            if (s.selesai) { saatProgres(n, n, 100); return s.idFile; }
            pos = s.diterima;
            return kirimSatu(coba + 1);
          });
        });
      }
      return kirimSatu(0);
    });
  };

  /* ================= Kelola Rak ================= */
  A.rak = A.jaga(function (p, q, o) {
    var h = '<div class="halaman"><header class="baris antara"><h1 class="judul-layar" data-judul>Kelola Rak</h1>' +
      '<button type="button" class="tombol kuning kecil" data-tambah>' + ikon('plus', 'kecil') + 'Tambah Rak</button></header>' +
      '<p class="teks-kecil" data-muncul>Seret ' + ikon('grip-vertical', 'kecil') + ' untuk mengubah urutan rak di Beranda.</p>';
    h += A.data.rak.length ? '<div class="daftar" id="daftarRak">' + A.data.rak.map(barisRak).join('') + '</div>'
      : T.kosong('afilio-simbol', 'Belum ada rak', 'Buat rak pertama, misalnya TWK atau Umum.');
    T.render(h + '</div>', { nav: 'admin', navAktif: 'admin-rak', gulir: o.gulir, diam: o.diam, judul: 'Kelola Rak' });
    $('[data-tambah]').onclick = function () { formRak(null); };
    var daftar = $('#daftarRak');
    if (!daftar) return;
    daftar.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var r = rakAdmin(b.closest('[data-rak]').dataset.rak);
      if (b.hasAttribute('data-edit')) formRak(r);
      if (b.hasAttribute('data-hapus')) hapusRak(r);
    });
    pasangSeret(daftar);
  });
  function barisRak(r) {
    var isi = r.jumlah || 0;
    return '<div class="baris-rak" data-rak="' + esc(r.id) + '" data-kartu><button type="button" class="pegang-rak" data-pegang aria-label="Pindahkan rak ' + esc(r.nama) + ' (panah atas/bawah)">' + ikon('grip-vertical') + '</button>' +
      '<span class="bulat-warna" style="background:' + esc(r.warna) + '">' + ikon(r.ikon, 'kecil') + '</span>' +
      '<div class="isi tumpuk" style="gap:2px"><b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(r.nama) + '</b>' +
      '<span class="teks-kecil">' + isi + ' buku' + (r.status === 'Sembunyi' ? ' · <span class="lencana abu kecil">Sembunyi</span>' : '') + '</span></div>' +
      '<button type="button" class="ikon-btn" data-edit aria-label="Ubah rak ' + esc(r.nama) + '">' + ikon('pencil', 'kecil') + '</button>' +
      '<button type="button" class="ikon-btn bahaya" data-hapus aria-label="Hapus rak ' + esc(r.nama) + '"' + (isi ? ' style="opacity:.4"' : '') + '>' + ikon('trash-2', 'kecil') + '</button></div>';
  }
  function hapusRak(r) {
    if (r.jumlah) { L.toast('Pindahkan atau hapus dulu ' + r.jumlah + ' buku di rak ini.', 'peringatan', { durasi: 4000 }); return; }
    L.konfirmasi({ judul: 'Hapus rak "' + r.nama + '"?', teks: 'Rak kosong ini akan dihapus.', tombol: 'Hapus', bahaya: true }).then(function (ya) {
      if (!ya) return;
      L.api('rakHapus', { idRak: r.id }).then(function () {
        A.data.rak = A.data.rak.filter(function (x) { return x.id !== r.id; });
        L.tampilkan({ diam: true }); L.toast('Rak dihapus', 'sukses'); segarkan();
      }).catch(galatAdmin);
    });
  }
  function formRak(r) {
    var w = r ? r.warna : WARNA[0], ik = r ? r.ikon : IKON[3];
    var lb = L.bukaLembar('<h3>' + (r ? 'Ubah Rak' : 'Rak Baru') + '</h3>' +
      '<div class="bidang"><label for="namaRak">Nama Rak</label><input id="namaRak" class="masukan" maxlength="40" autocomplete="off" value="' + esc(r ? r.nama : '') + '"><div class="pesan-salah" id="salahRak" hidden></div></div>' +
      '<div class="bidang"><span class="label">Warna</span><div class="pilih-warna" id="pilihWarna">' + WARNA.map(function (x) {
        return '<button type="button" style="background:' + x + '" data-w="' + x + '" class="' + (x === w ? 'aktif' : '') + '" aria-label="Warna ' + x + '" aria-pressed="' + (x === w) + '">' + (x === w ? ikon('check', 'kecil') : '') + '</button>';
      }).join('') + '</div></div>' +
      '<div class="bidang"><span class="label">Ikon</span><div class="pilih-ikon" id="pilihIkon">' + IKON.map(function (x) {
        return '<button type="button" data-i="' + x + '" class="' + (x === ik ? 'aktif' : '') + '" aria-label="Ikon ' + x + '" aria-pressed="' + (x === ik) + '">' + ikon(x) + '</button>';
      }).join('') + '</div></div>' +
      '<div class="baris antara"><span class="label">Tampilkan rak ke pembaca</span><label class="saklar"><input type="checkbox" id="tampilRak"' + (!r || r.status !== 'Sembunyi' ? ' checked' : '') + ' aria-label="Tampilkan rak"><span></span></label></div>' +
      '<button type="button" class="tombol penuh" id="simpanRak">Simpan Rak</button>');
    var el = lb.el;
    $('#pilihWarna', el).addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      w = b.dataset.w;
      $$('#pilihWarna button', el).forEach(function (x) { var a = x === b; x.classList.toggle('aktif', a); x.setAttribute('aria-pressed', a); x.innerHTML = a ? ikon('check', 'kecil') : ''; });
    });
    $('#pilihIkon', el).addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      ik = b.dataset.i;
      $$('#pilihIkon button', el).forEach(function (x) { var a = x === b; x.classList.toggle('aktif', a); x.setAttribute('aria-pressed', a); });
    });
    $('#simpanRak', el).onclick = function () {
      var nama = $('#namaRak', el).value.replace(/\s+/g, ' ').trim(), sl = $('#salahRak', el);
      var dobel = A.data.rak.some(function (x) { return x.nama.toLowerCase() === nama.toLowerCase() && (!r || x.id !== r.id); });
      var teks = nama.length < 2 || nama.length > 40 ? 'Nama rak 2–40 karakter.' : dobel ? 'Nama rak sudah dipakai.' : '';
      sl.textContent = teks; sl.hidden = !teks; $('#namaRak', el).classList.toggle('salah', !!teks);
      if (teks) return;
      var tombol = this; tombol.disabled = true; tombol.textContent = 'Menyimpan…';
      L.api('rakSimpan', { rak: { id: r ? r.id : undefined, nama: nama, warna: w, ikon: ik, status: $('#tampilRak', el).checked ? 'Tampil' : 'Sembunyi' } }).then(function () {
        lb.tutup(); L.toast(r ? 'Rak diperbarui' : 'Rak dibuat', 'sukses'); segarkan();
      }).catch(function (e) { tombol.disabled = false; tombol.textContent = 'Simpan Rak'; sl.textContent = e.pesan || 'Gagal menyimpan.'; sl.hidden = false; });
    };
  }

  /** Seret pegangan untuk mengurutkan (sentuh & tetikus), panah atas/bawah untuk keyboard. */
  function pasangSeret(daftar) {
    var seret = null;
    function urutanBaru() { return $$('[data-rak]', daftar).map(function (x) { return x.dataset.rak; }); }
    function simpanUrutan(lama) {
      var baru = urutanBaru();
      if (baru.join() === lama.join()) return;
      var peta = {}; A.data.rak.forEach(function (r) { peta[r.id] = r; });
      A.data.rak = baru.map(function (id, i) { peta[id].urutan = i + 1; return peta[id]; });
      L.api('rakUrutkan', { urutan: baru }).then(function () { L.toast('Urutan rak disimpan', 'sukses', { durasi: 1500 }); segarkan(); })
        .catch(function (e) { galatAdmin(e); segarkan(); });
    }
    daftar.addEventListener('pointerdown', function (e) {
      var p = e.target.closest('[data-pegang]'); if (!p) return;
      e.preventDefault();
      var baris = p.closest('[data-rak]');
      seret = { baris: baris, y0: e.clientY, awal: urutanBaru(), id: e.pointerId };
      p.setPointerCapture(e.pointerId);
      baris.classList.add('diseret');
    });
    daftar.addEventListener('pointermove', function (e) {
      if (!seret || e.pointerId !== seret.id) return;
      var b = seret.baris, dy = e.clientY - seret.y0;
      b.style.transform = 'translateY(' + dy + 'px)';
      var tinggi = b.offsetHeight + 12;
      if (dy > tinggi / 2 && b.nextElementSibling) { daftar.insertBefore(b.nextElementSibling, b); seret.y0 += tinggi; b.style.transform = 'translateY(' + (e.clientY - seret.y0) + 'px)'; }
      else if (dy < -tinggi / 2 && b.previousElementSibling) { daftar.insertBefore(b, b.previousElementSibling); seret.y0 -= tinggi; b.style.transform = 'translateY(' + (e.clientY - seret.y0) + 'px)'; }
    });
    function selesai(e) {
      if (!seret || e.pointerId !== seret.id) return;
      seret.baris.classList.remove('diseret'); seret.baris.style.transform = '';
      var lama = seret.awal; seret = null;
      simpanUrutan(lama);
    }
    daftar.addEventListener('pointerup', selesai);
    daftar.addEventListener('pointercancel', selesai);
    daftar.addEventListener('keydown', function (e) {
      var p = e.target.closest('[data-pegang]'); if (!p || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      e.preventDefault();
      var b = p.closest('[data-rak]'), lama = urutanBaru();
      if (e.key === 'ArrowUp' && b.previousElementSibling) daftar.insertBefore(b, b.previousElementSibling);
      else if (e.key === 'ArrowDown' && b.nextElementSibling) daftar.insertBefore(b.nextElementSibling, b);
      p.focus();
      simpanUrutan(lama);
    });
  }

  /* ================= Kelola Pembaca ================= */
  var RE_EMAIL = /^[A-Za-z0-9._%+'-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
  try { A.dataPembaca = JSON.parse(sessionStorage.getItem('lipa:adminPembaca')) || null; } catch (e) { A.dataPembaca = null; }
  function muatPembaca() {
    return L.api('pembacaDaftar').then(function (d) {
      A.dataPembaca = d;
      try { sessionStorage.setItem('lipa:adminPembaca', JSON.stringify(d)); } catch (e) { }
      return d;
    });
  }
  function segarkanPembaca() {
    return muatPembaca().then(function () { if (L.urai().jalur === '/admin/pembaca') L.tampilkan({ diam: true }); }).catch(galatAdmin);
  }
  function pembacaEmail(email) { return ((A.dataPembaca && A.dataPembaca.pembaca) || []).filter(function (x) { return x.email === email; })[0] || null; }

  A.pembaca = A.jaga(function (p, q, o) {
    var d = A.dataPembaca, kata = L.normal(q.q || ''), fStatus = q.status || '';
    var h = '<div class="halaman"><header class="baris">' + T.tombolKembali('Kembali') + '<h1 class="judul-layar isi" data-judul>Pembaca</h1>' +
      '<button type="button" class="tombol kuning kecil" data-tambah>' + ikon('plus', 'kecil') + 'Tambah</button></header>';
    if (!d) {
      h += '<div class="daftar">' + [1, 2, 3].map(function () { return '<div class="skel" style="height:78px;border-radius:20px"></div>'; }).join('') + '</div>';
      T.render(h + '</div>', { nav: 'admin', navAktif: '', gulir: o.gulir, diam: o.diam, judul: 'Kelola Pembaca' });
      $('[data-tambah]').onclick = function () { formPembaca(null); };
      muatPembaca().then(function () { if (L.urai().jalur === '/admin/pembaca') L.tampilkan({ diam: true }); }).catch(galatAdmin);
      return;
    }
    var semua = d.pembaca || [], aktif = semua.filter(function (x) { return x.status === 'Aktif'; }).length;
    var daftar = semua.filter(function (x) {
      if (fStatus && x.status !== fStatus) return false;
      return !kata || L.normal(x.email + ' ' + x.nama).indexOf(kata) >= 0;
    });
    function tautan(perubahan) {
      var nq = Object.assign({ q: q.q || '', status: fStatus }, perubahan);
      var t = Object.keys(nq).filter(function (k) { return nq[k]; }).map(function (k) { return k + '=' + encodeURIComponent(nq[k]); }).join('&');
      return '#/admin/pembaca' + (t ? '?' + t : '');
    }
    if (!d.clientId) h += '<a class="banner kuning" href="#/admin/pengaturan" style="text-decoration:none" data-muncul>' + ikon('key-round') + '<span>Login Google belum aktif. Pasang Google Client ID dulu agar pembaca bisa masuk.</span></a>';
    h += '<p class="teks-kecil" data-muncul>Hanya email di daftar ini yang bisa masuk dan membaca. Email yang dihapus atau dinonaktifkan langsung kehilangan akses.</p>';
    if (semua.length) {
      h += '<label class="cari" data-muncul><span class="sr">Cari email atau nama</span>' + ikon('search') + '<input id="cariPembaca" type="search" placeholder="Cari email atau nama" value="' + esc(q.q || '') + '" autocomplete="off"></label>' +
        '<div class="baris" style="gap:8px" data-muncul>' +
        '<a class="lencana hijau" style="height:30px;padding:0 12px;text-decoration:none' + (fStatus === 'Aktif' ? ';outline:2px solid var(--ink)' : '') + '" href="' + tautan({ status: fStatus === 'Aktif' ? '' : 'Aktif' }) + '">Aktif · ' + aktif + '</a>' +
        '<a class="lencana abu" style="height:30px;padding:0 12px;text-decoration:none' + (fStatus === 'Nonaktif' ? ';outline:2px solid var(--ink)' : '') + '" href="' + tautan({ status: fStatus === 'Nonaktif' ? '' : 'Nonaktif' }) + '">Nonaktif · ' + (semua.length - aktif) + '</a>' +
        '<span class="teks-kecil" style="margin-left:auto">' + semua.length + ' terdaftar</span></div>';
    }
    if (!semua.length) h += T.kosong('afilio-simbol', 'Belum ada pembaca', 'Tambahkan email Google pembaca. Mereka bisa langsung masuk setelah ditambahkan.', '<button type="button" class="tombol kuning sedang" data-tambah>' + ikon('plus', 'kecil') + 'Tambah Pembaca</button>');
    else if (!daftar.length) h += T.kosong('afilio-simbol', 'Tidak ada yang cocok', 'Ubah kata pencarian atau filter.');
    else h += '<div class="daftar">' + daftar.map(barisPembaca).join('') + '</div>';
    T.render(h + '</div>', { nav: 'admin', navAktif: '', gulir: o.gulir, diam: o.diam, judul: 'Kelola Pembaca' });

    $$('[data-tambah]').forEach(function (b) { b.onclick = function () { formPembaca(null); }; });
    $$('[data-aksi-pembaca]').forEach(function (b) { b.onclick = function () { menuPembaca(pembacaEmail(b.dataset.aksiPembaca)); }; });
    var cari = $('#cariPembaca'), waktu;
    if (cari) cari.addEventListener('input', function () {
      clearTimeout(waktu);
      waktu = setTimeout(function () { history.replaceState(null, '', tautan({ q: cari.value })); L.tampilkan({ diam: true }); var c = $('#cariPembaca'); c.focus(); c.setSelectionRange(c.value.length, c.value.length); }, 300);
    });
    if (!o.diam) muatPembaca().then(function (baru) {
      if (L.urai().jalur === '/admin/pembaca' && JSON.stringify(baru) !== JSON.stringify(d)) L.tampilkan({ diam: true });
    }).catch(galatAdmin);
  });

  function barisPembaca(x) {
    var huruf = esc(String(x.nama || x.email).charAt(0).toUpperCase());
    var masuk = x.terakhir ? 'Masuk ' + L.fmtRelatif(Date.parse(x.terakhir)) : 'Belum pernah masuk';
    return '<div class="baris-item" data-kartu><span class="foto-akun' + (x.status === 'Aktif' ? '' : ' redup') + '" aria-hidden="true"><b>' + huruf + '</b></span>' +
      '<div class="isi tumpuk" style="gap:4px"><div class="judul-buku">' + esc(x.nama || x.email) + '</div>' +
      (x.nama ? '<div class="teks-kecil potong">' + esc(x.email) + '</div>' : '') +
      '<div class="baris" style="gap:8px"><span class="lencana ' + (x.status === 'Aktif' ? 'hijau' : 'abu') + ' kecil">' + x.status + '</span><span class="teks-kecil potong">' + esc(masuk) + '</span></div></div>' +
      '<button type="button" class="ikon-btn" style="border:0;background:none" data-aksi-pembaca="' + esc(x.email) + '" aria-label="Aksi untuk ' + esc(x.email) + '">' + ikon('ellipsis-vertical') + '</button></div>';
  }

  function menuPembaca(x) {
    if (!x) return;
    var aktif = x.status === 'Aktif';
    var lb = L.bukaLembar('<h3 style="font-size:18px;text-transform:none;font-family:var(--f-body);overflow-wrap:anywhere">' + esc(x.nama || x.email) + '</h3>' +
      (x.nama ? '<p class="teks-kecil" style="margin-top:-10px;overflow-wrap:anywhere">' + esc(x.email) + '</p>' : '') + '<div class="menu-aksi">' +
      '<button type="button" data-m="ubah">' + ikon('pencil') + 'Ubah email atau nama</button>' +
      '<button type="button" data-m="status">' + ikon(aktif ? 'eye-off' : 'eye') + (aktif ? 'Nonaktifkan sementara' : 'Aktifkan lagi') + '</button>' +
      '<button type="button" class="merah" data-m="hapus">' + ikon('trash-2') + 'Hapus dan cabut akses</button></div>');
    lb.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-m]'); if (!b) return;
      var m = b.dataset.m;
      lb.tutup();
      if (m === 'ubah') formPembaca(x);
      if (m === 'status') {
        L.api('pembacaSimpan', { pembaca: { emailLama: x.email, email: x.email, nama: x.nama, status: aktif ? 'Nonaktif' : 'Aktif' } }).then(function () {
          x.status = aktif ? 'Nonaktif' : 'Aktif';
          L.tampilkan({ diam: true });
          L.toast(aktif ? 'Akses ' + x.email + ' dinonaktifkan' : 'Akses ' + x.email + ' aktif lagi', 'sukses');
          segarkanPembaca();
        }).catch(galatAdmin);
      }
      if (m === 'hapus') {
        L.konfirmasi({ judul: 'Hapus ' + x.email + '?', teks: 'Pembaca ini tidak bisa masuk lagi. Buku yang tersimpan di HP-nya ikut dihapus saat HP itu online.', tombol: 'Hapus', bahaya: true }).then(function (ya) {
          if (!ya) return;
          L.api('pembacaHapus', { email: x.email }).then(function () {
            A.dataPembaca.pembaca = A.dataPembaca.pembaca.filter(function (y) { return y.email !== x.email; });
            L.tampilkan({ diam: true }); L.toast('Pembaca dihapus', 'sukses'); segarkanPembaca();
          }).catch(galatAdmin);
        });
      }
    });
  }

  function formPembaca(x) {
    var ubah = !!x;
    var lb = L.bukaLembar('<h3>' + (ubah ? 'Ubah Pembaca' : 'Tambah Pembaca') + '</h3>' +
      (ubah ? '' : '<div class="segmen" role="radiogroup" id="modePembaca"><button type="button" role="radio" aria-checked="true" class="aktif" data-mode="satu">Satu email</button><button type="button" role="radio" aria-checked="false" data-mode="banyak">Banyak sekaligus</button></div>') +
      '<div class="tumpuk" data-isi="satu" style="gap:14px">' +
      '<div class="bidang"><label for="pEmail">Email Google</label><input id="pEmail" class="masukan" type="email" inputmode="email" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="254" placeholder="nama@gmail.com" value="' + esc(ubah ? x.email : '') + '"></div>' +
      '<div class="bidang"><label for="pNama">Nama <span class="teks-redup" style="font-weight:600">(opsional)</span></label><input id="pNama" class="masukan" maxlength="80" autocomplete="off" placeholder="Terisi otomatis dari Google" value="' + esc(ubah ? x.nama : '') + '"></div>' +
      (ubah ? '<div class="baris antara"><span class="label">Boleh masuk & membaca</span><label class="saklar"><input type="checkbox" id="pAktif"' + (x.status === 'Aktif' ? ' checked' : '') + ' aria-label="Boleh masuk dan membaca"><span></span></label></div>' : '') +
      '</div>' +
      (ubah ? '' : '<div class="bidang" data-isi="banyak" hidden><label for="pBanyak">Daftar email</label><textarea id="pBanyak" class="masukan" rows="6" spellcheck="false" autocapitalize="none" placeholder="siti@gmail.com&#10;budi@gmail.com, rina@gmail.com"></textarea>' +
        '<span class="petunjuk">Pisahkan dengan baris baru, koma, atau spasi. Bisa juga tempel dari daftar kontak. Maksimal 500 email; yang sudah terdaftar dilewati.</span></div>') +
      '<div class="pesan-salah" id="salahPembaca" hidden></div>' +
      '<button type="button" class="tombol penuh" id="simpanPembaca">' + (ubah ? 'Simpan Perubahan' : 'Tambah Pembaca') + '</button>');
    var el = lb.el, mode = 'satu', tombol = $('#simpanPembaca', el);
    var label = function () { return ubah ? 'Simpan Perubahan' : mode === 'banyak' ? 'Tambah Semua' : 'Tambah Pembaca'; };
    function salah(t) { var e = $('#salahPembaca', el); e.textContent = t || ''; e.hidden = !t; }
    var seg = $('#modePembaca', el);
    if (seg) seg.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      mode = b.dataset.mode;
      $$('button', seg).forEach(function (y) { var a = y === b; y.classList.toggle('aktif', a); y.setAttribute('aria-checked', a); });
      $$('[data-isi]', el).forEach(function (w) { w.hidden = w.dataset.isi !== mode; });
      tombol.textContent = label(); salah('');
      var f = mode === 'banyak' ? $('#pBanyak', el) : $('#pEmail', el); if (f) f.focus();
    });
    $('#pEmail', el).addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); tombol.click(); } });
    tombol.onclick = function () {
      salah('');
      if (mode === 'banyak') {
        var teks = $('#pBanyak', el).value;
        if (!teks.trim()) { salah('Tempelkan minimal satu email.'); return; }
        tombol.disabled = true; tombol.textContent = 'Menambahkan…';
        L.api('pembacaImpor', { teks: teks }).then(function (r) {
          lb.tutup();
          var bagian = [r.ditambah + ' email ditambahkan'];
          if (r.sudahAda) bagian.push(r.sudahAda + ' sudah terdaftar');
          if (r.jumlahTidakValid) bagian.push(r.jumlahTidakValid + ' tidak valid');
          L.toast(bagian.join(' · '), r.ditambah ? 'sukses' : 'info', { durasi: 4500 });
          segarkanPembaca();
        }).catch(function (e) {
          tombol.disabled = false; tombol.textContent = label();
          salah((e.pesan || 'Gagal menambahkan.') + (e.data && e.data.tidakValid && e.data.tidakValid.length ? ' Contoh: ' + e.data.tidakValid.slice(0, 3).join(', ') : ''));
        });
        return;
      }
      var email = $('#pEmail', el).value.trim().toLowerCase(), nama = $('#pNama', el).value.replace(/\s+/g, ' ').trim();
      if (!RE_EMAIL.test(email)) { salah('Masukkan alamat email yang benar, misalnya nama@gmail.com.'); $('#pEmail', el).classList.add('salah'); return; }
      var dobel = ((A.dataPembaca && A.dataPembaca.pembaca) || []).some(function (y) { return y.email === email && (!ubah || y.email !== x.email); });
      if (dobel) { salah('Email ini sudah terdaftar.'); return; }
      var status = ubah ? ($('#pAktif', el).checked ? 'Aktif' : 'Nonaktif') : 'Aktif';
      tombol.disabled = true; tombol.textContent = 'Menyimpan…';
      L.api('pembacaSimpan', { pembaca: { email: email, nama: nama, status: status, emailLama: ubah ? x.email : undefined } }).then(function () {
        lb.tutup();
        L.toast(ubah ? 'Pembaca diperbarui' : email + ' bisa masuk sekarang', 'sukses');
        segarkanPembaca();
      }).catch(function (e) { tombol.disabled = false; tombol.textContent = label(); salah(e.pesan || 'Gagal menyimpan.'); });
    };
  }

  /* ================= Pengaturan Admin ================= */
  A.pengaturan = A.jaga(function (p, q, o) {
    var s = A.data.pengaturan || {}, rh = (A.data.rahasia || {}).DRIVE_API_KEY || {};
    var h = '<div class="halaman"><header class="baris">' + T.tombolKembali() + '<h1 class="judul-layar isi" data-judul>Pengaturan Admin</h1></header>' +
      '<div class="kolom-dua"><div class="tumpuk" style="gap:24px">' +
      '<section class="seksi"><h2 class="judul-seksi" data-judul>Aplikasi</h2><form class="kartu pad tumpuk" id="formApp" style="gap:14px" data-muncul novalidate>' +
      '<div class="bidang"><label for="sNama">Nama aplikasi</label><input id="sNama" class="masukan" maxlength="30" value="' + esc(s.NAMA_APP) + '"></div>' +
      '<div class="bidang"><label for="sSambut">Teks sambutan</label><input id="sSambut" class="masukan" maxlength="120" value="' + esc(s.TEKS_SAMBUTAN) + '"></div>' +
      '<div class="bidang"><label for="sBatas">Batas ukuran upload (MB)</label><input id="sBatas" class="masukan" type="number" min="5" max="200" inputmode="numeric" value="' + esc(s.BATAS_UKURAN_MB) + '"></div>' +
      '<div class="baris antara"><div class="tumpuk" style="gap:2px"><span class="label">Catatan baca</span><span class="petunjuk">Untuk grafik buku terpopuler. Tanpa data pribadi.</span></div>' +
      '<label class="saklar"><input type="checkbox" id="sLog"' + (String(s.LOG_BACA_AKTIF).toUpperCase() === 'TRUE' ? ' checked' : '') + ' aria-label="Catatan baca"><span></span></label></div>' +
      '<div class="pesan-salah" id="salahApp" hidden></div><button type="submit" class="tombol sedang">Simpan Pengaturan</button></form></section>' +
      '<section class="seksi"><h2 class="judul-seksi" data-judul>Kunci Google Drive</h2><div class="kartu pad tumpuk" style="gap:14px" data-muncul>' +
      '<div class="baris antara"><span class="label">Status</span>' + (rh.ada ? '<span class="lencana hijau"><span>Terpasang · ' + esc(rh.samaran) + '</span></span>' : '<span class="lencana abu"><span>Belum dipasang</span></span>') + '</div>' +
      '<div class="bidang"><label for="sKunci">' + (rh.ada ? 'Ganti API key' : 'API key') + '</label><input id="sKunci" class="masukan" type="password" autocomplete="off" spellcheck="false" placeholder="AIza…"><span class="petunjuk">Batasi di Google Cloud: perujuk https://USERNAME.github.io/* dan hanya Google Drive API.</span></div>' +
      '<div class="pesan-salah" id="salahKunci" hidden></div><div class="aksi-baris"><button type="button" class="tombol garis sedang" id="ujiKunci">Uji kunci</button><button type="button" class="tombol sedang" id="simpanKunci">Simpan kunci</button></div></div></section>' +
      '<section class="seksi"><h2 class="judul-seksi" data-judul>Login Pembaca</h2><div class="kartu pad tumpuk" style="gap:14px" data-muncul>' +
      '<div class="baris antara"><span class="label">Masuk dengan Google</span>' + (s.GOOGLE_CLIENT_ID ? '<span class="lencana hijau"><span>Aktif</span></span>' : '<span class="lencana abu"><span>Belum dipasang</span></span>') + '</div>' +
      '<div class="bidang"><label for="sClient">Google Client ID</label><input id="sClient" class="masukan" autocomplete="off" spellcheck="false" autocapitalize="none" placeholder="1234567890-abc….apps.googleusercontent.com" value="' + esc(s.GOOGLE_CLIENT_ID || '') + '">' +
      '<span class="petunjuk">Google Cloud Console → Credentials → OAuth client ID (jenis Web application). Isi Authorized JavaScript origins dengan https://USERNAME.github.io.</span></div>' +
      '<div class="pesan-salah" id="salahClient" hidden></div><div class="aksi-baris"><a class="tombol garis sedang" href="#/admin/pembaca">' + ikon('users', 'kecil') + 'Kelola Pembaca</a><button type="button" class="tombol sedang" id="simpanClient">Simpan</button></div></div></section>' +
      '</div><div class="tumpuk" style="gap:24px">' +
      '<section class="seksi"><h2 class="judul-seksi" data-judul>Keamanan</h2><form class="kartu pad tumpuk" id="formPin" style="gap:14px" data-muncul novalidate>' +
      '<div class="bidang"><label for="pLama">PIN lama</label><input id="pLama" class="masukan" type="password" inputmode="numeric" maxlength="6" autocomplete="current-password"></div>' +
      '<div class="bidang"><label for="pBaru">PIN baru</label><input id="pBaru" class="masukan" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></div>' +
      '<div class="bidang"><label for="pUlang">Ulangi PIN baru</label><input id="pUlang" class="masukan" type="password" inputmode="numeric" maxlength="6" autocomplete="new-password"></div>' +
      '<div class="pesan-salah" id="salahPin" hidden></div><button type="submit" class="tombol sedang">Ganti PIN</button>' +
      '<button type="button" class="tombol garis sedang" id="keluarSemua">' + ikon('log-out', 'kecil') + 'Keluar dari semua perangkat</button></form></section>' +
      '<section class="seksi"><h2 class="judul-seksi" data-judul>Migrasi Data</h2><div class="kartu pad tumpuk" style="gap:14px" data-muncul>' +
      '<p class="teks-redup" style="font-weight:600">Salin rak, buku, dan catatan baca dari spreadsheet Afilio lama (akun Google yang sama). Spreadsheet lama hanya dibaca.</p>' +
      '<div class="bidang"><label for="mSumber">ID atau tautan spreadsheet lama</label><input id="mSumber" class="masukan" autocomplete="off" spellcheck="false" placeholder="https://docs.google.com/spreadsheets/d/…"></div>' +
      '<div class="aksi-baris"><button type="button" class="tombol garis sedang" id="mPindai">Pindai</button><button type="button" class="tombol sedang" id="mImpor">Impor</button></div>' +
      '<div id="mLaporan"></div></div></section></div></div>' +
      '<p class="teks-kecil" style="text-align:center">Afilio ' + L.VERSI + ' · versi server ' + esc(A.data.versiServer || '') + '</p></div>';
    T.render(h, { nav: 'admin', navAktif: 'admin', gulir: o.gulir, diam: o.diam, judul: 'Pengaturan Admin' });

    function pesan(id, t) { var e = $('#' + id); e.textContent = t || ''; e.hidden = !t; }
    function sibuk(btn, ya, teks) { btn.disabled = ya; if (teks) btn.textContent = teks; }
    $('#formApp').addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = $('button[type=submit]', this); sibuk(btn, true, 'Menyimpan…'); pesan('salahApp', '');
      L.api('pengaturanSimpan', { pengaturan: { NAMA_APP: $('#sNama').value, TEKS_SAMBUTAN: $('#sSambut').value, BATAS_UKURAN_MB: $('#sBatas').value, LOG_BACA_AKTIF: $('#sLog').checked } })
        .then(function () { L.toast('Pengaturan disimpan', 'sukses'); return segarkan(); })
        .catch(function (er) { pesan('salahApp', er.pesan); })
        .finally(function () { if (btn.isConnected) sibuk(btn, false, 'Simpan Pengaturan'); });
    });
    $('#simpanKunci').onclick = function () {
      var v = $('#sKunci').value.trim(), btn = this;
      if (!/^AIza[0-9A-Za-z_-]{35}$/.test(v)) { pesan('salahKunci', 'API key Google diawali "AIza" dan panjangnya 39 karakter.'); return; }
      pesan('salahKunci', ''); sibuk(btn, true, 'Menyimpan…');
      L.api('pengaturanSimpan', { rahasia: { DRIVE_API_KEY: v } }).then(function () {
        L.toast('Kunci Drive disimpan', 'sukses'); return segarkan();
      }).catch(function (er) { pesan('salahKunci', er.pesan); }).finally(function () { if (btn.isConnected) sibuk(btn, false, 'Simpan kunci'); });
    };
    $('#simpanClient').onclick = function () {
      var v = $('#sClient').value.trim(), btn = this;
      if (v && !/^[0-9]{6,30}-[a-z0-9]{8,64}\.apps\.googleusercontent\.com$/.test(v)) { pesan('salahClient', 'Client ID Google berakhiran ".apps.googleusercontent.com", misalnya 1234567890-abc123def456.apps.googleusercontent.com.'); return; }
      pesan('salahClient', ''); sibuk(btn, true, 'Menyimpan…');
      L.api('pengaturanSimpan', { pengaturan: { GOOGLE_CLIENT_ID: v } }).then(function () {
        L.toast(v ? 'Login Google aktif' : 'Client ID dihapus', 'sukses'); return segarkan();
      }).catch(function (er) { pesan('salahClient', er.pesan); }).finally(function () { if (btn.isConnected) sibuk(btn, false, 'Simpan'); });
    };
    $('#ujiKunci').onclick = function () {
      var btn = this;
      var contoh = (A.data.buku || [])[0];
      if (!contoh) { pesan('salahKunci', 'Unggah satu buku dulu agar kunci bisa diuji.'); return; }
      sibuk(btn, true, 'Menguji…'); pesan('salahKunci', '');
      L.katalog.muat(true).catch(function () { }).then(function () {
        var kunci = S.katalog && S.katalog.kunciDrive;
        if (!kunci) throw { pesan: 'Kunci belum terpasang.' };
        return fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(contoh.pdf) + '?fields=id,name&key=' + encodeURIComponent(kunci), { cache: 'no-store' });
      }).then(function (res) {
        if (res.ok) { L.toast('Kunci Drive berfungsi ✓', 'sukses'); return; }
        return res.json().catch(function () { return {}; }).then(function (j) {
          var alasan = j && j.error ? (j.error.message || j.error.status) : res.status;
          throw { pesan: 'Drive menolak (' + res.status + '): ' + alasan };
        });
      }).catch(function (er) { pesan('salahKunci', er.pesan || 'Tidak bisa menghubungi Google Drive.'); })
        .finally(function () { if (btn.isConnected) sibuk(btn, false, 'Uji kunci'); });
    };
    $('#formPin').addEventListener('submit', function (e) {
      e.preventDefault();
      var lama = $('#pLama').value, baru = $('#pBaru').value, ulang = $('#pUlang').value, btn = $('button[type=submit]', this);
      if (!/^\d{6}$/.test(lama) || !/^\d{6}$/.test(baru)) { pesan('salahPin', 'PIN harus 6 angka.'); return; }
      if (baru !== ulang) { pesan('salahPin', 'PIN baru dan ulangannya tidak sama.'); return; }
      if (cekLemah(baru)) { pesan('salahPin', 'Gunakan 6 angka yang tidak mudah ditebak.'); return; }
      pesan('salahPin', ''); sibuk(btn, true, 'Menyimpan…');
      L.api('gantiPin', { pinLama: lama, pinBaru: baru }).then(function (d) {
        L.aturAdmin(d); L.toast('PIN diganti. Perangkat lain otomatis keluar.', 'sukses');
        $('#formPin').reset();
      }).catch(function (er) { pesan('salahPin', er.pesan); }).finally(function () { if (btn.isConnected) sibuk(btn, false, 'Ganti PIN'); });
    });
    $('#keluarSemua').onclick = function () {
      L.konfirmasi({ judul: 'Keluar dari semua perangkat?', teks: 'Semua sesi admin, termasuk di perangkat ini, akan berakhir.', tombol: 'Keluar semua', bahaya: true }).then(function (ya) {
        if (!ya) return;
        L.api('keluarSemua').catch(function () { }).then(function () { A.keluar(true); });
      });
    };
    function migrasi(pindai) {
      var sumber = $('#mSumber').value.trim(), wadah = $('#mLaporan');
      if (!sumber) { wadah.innerHTML = '<div class="pesan-salah">Isi ID atau tautan spreadsheet lama.</div>'; return; }
      var jalan = function () {
        wadah.innerHTML = '<div class="teks-kecil">' + (pindai ? 'Memindai…' : 'Mengimpor…') + '</div>';
        L.api(pindai ? 'migrasiPindai' : 'migrasiImpor', { idSumber: sumber }, { timeout: 120000 }).then(function (d) {
          var lap = d.laporan;
          wadah.innerHTML = '<div class="banner ' + (pindai ? 'kuning' : '') + '" style="flex-direction:column;align-items:stretch;gap:6px"><b>' + (pindai ? 'Hasil pindai (belum ada yang ditulis)' : 'Impor selesai') + ' · ' + esc(d.sumber) + '</b>' +
            Object.keys(lap).map(function (k) { return '<span>' + esc(k) + ': ' + lap[k].ditambah + ' ditambah, ' + lap[k].diubah + ' diubah, ' + lap[k].dilewati + ' dilewati</span>'; }).join('') + '</div>';
          if (!pindai) segarkan();
        }).catch(function (er) { wadah.innerHTML = '<div class="pesan-salah">' + esc(er.pesan) + '</div>'; });
      };
      if (pindai) jalan();
      else L.konfirmasi({ judul: 'Impor dari spreadsheet lama?', teks: 'Data baru ditambahkan dan data yang sama diperbarui. Status Tampil/Sembunyi di aplikasi ini tidak ditimpa.', tombol: 'Impor' }).then(function (ya) { if (ya) jalan(); });
    }
    $('#mPindai').onclick = function () { migrasi(true); };
    $('#mImpor').onclick = function () { migrasi(false); };
  });

  A.keluar = function (semua) {
    L.aturAdmin(null);
    A.data = null; A.dataPembaca = null;
    try { sessionStorage.removeItem('lipa:adminData'); sessionStorage.removeItem('lipa:adminPembaca'); } catch (e) { }
    L.toast(semua ? 'Semua sesi admin diakhiri' : 'Keluar dari mode admin', 'info');
    L.ke('/', { ganti: true });
  };

  L.dengar('sesi-habis', function () {
    A.data = null; A.dataPembaca = null;
    try { sessionStorage.removeItem('lipa:adminData'); sessionStorage.removeItem('lipa:adminPembaca'); } catch (e) { }
  });
})();
