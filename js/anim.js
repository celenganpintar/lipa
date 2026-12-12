/* Lipa — anim.js
 * Gerak halus: Lenis (gulir), GSAP + ScrollTrigger + SplitText (judul muncul per kata & elemen muncul satu per satu),
 * Motion (kartu masuk & hover). Semua dimatikan bila pengguna memilih "kurangi gerakan". */
(function () {
  'use strict';
  var L = window.Lipa;
  var kurang = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var adaGsap = !!(window.gsap && window.ScrollTrigger);
  var anim = L.anim = { kurangGerak: kurang, lenis: null, _bersih: [] };

  if (adaGsap) {
    gsap.registerPlugin(ScrollTrigger);
    if (window.SplitText) gsap.registerPlugin(SplitText);
    gsap.config({ nullTargetWarn: false });
  }

  /* ---------- Lenis: gulir halus, tersambung ke ScrollTrigger ---------- */
  if (!kurang && window.Lenis) {
    try {
      anim.lenis = new Lenis({
        autoRaf: !adaGsap, lerp: 0.12, smoothWheel: true, syncTouch: false, allowNestedScroll: true,
        prevent: function (n) { return !!(n.closest && n.closest('[data-lenis-prevent], #pembaca, .latar')); }
      });
      if (adaGsap) {
        anim.lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add(function (t) { anim.lenis.raf(t * 1000); });
        gsap.ticker.lagSmoothing(0);
      }
    } catch (e) { anim.lenis = null; }
  }

  anim.keAtas = function (y) {
    y = y || 0;
    if (anim.lenis) anim.lenis.scrollTo(y, { immediate: true, force: true });
    else window.scrollTo(0, y);
  };

  /** Bersihkan animasi halaman sebelumnya. */
  anim.bersih = function () {
    anim._bersih.forEach(function (f) { try { f(); } catch (e) { } });
    anim._bersih = [];
    if (adaGsap) ScrollTrigger.getAll().forEach(function (t) { t.kill(); });
  };

  /** Judul: muncul per kata saat masuk layar (GSAP SplitText + ScrollTrigger). */
  function judulPerKata(root) {
    var daftar = root.querySelectorAll('[data-judul]');
    daftar.forEach(function (h) {
      if (h.dataset.terpecah) return;
      h.dataset.terpecah = '1';
      var kata;
      if (window.SplitText) {
        var sp = SplitText.create(h, { type: 'words', wordsClass: 'kata', mask: 'words' });
        kata = sp.words;
        anim._bersih.push(function () { try { sp.revert(); } catch (e) { } });
      } else {
        h.innerHTML = h.textContent.split(/(\s+)/).map(function (w) { return /^\s+$/.test(w) ? w : '<span class="kata-wrap"><span class="kata">' + L.esc(w) + '</span></span>'; }).join('');
        kata = h.querySelectorAll('.kata');
      }
      gsap.from(kata, {
        yPercent: 115, opacity: 0, rotate: 4, duration: .55, ease: 'power3.out', stagger: .07,
        scrollTrigger: { trigger: h, start: 'top 92%', once: true }
      });
    });
  }

  /** Elemen biasa: muncul satu per satu saat digulir (ScrollTrigger.batch). */
  function munculSatuSatu(root) {
    var el = Array.prototype.slice.call(root.querySelectorAll('[data-muncul]'));
    if (!el.length) return;
    gsap.set(el, { opacity: 0, y: 18 });
    ScrollTrigger.batch(el, {
      start: 'top 94%', once: true,
      onEnter: function (kelompok) { gsap.to(kelompok, { opacity: 1, y: 0, duration: .45, ease: 'power2.out', stagger: .07, overwrite: true }); }
    });
  }

  /** Kartu: masuk dengan pegas & hover/press (Motion). */
  function kartuMotion(root) {
    var M = window.Motion;
    if (!M) return;
    var kartu = Array.prototype.slice.call(root.querySelectorAll('[data-kartu]'));
    kartu.forEach(function (k) { k.style.opacity = '0'; });
    var hentiLihat = M.inView(kartu, function (k) {
      var deret = k.parentElement ? Array.prototype.indexOf.call(k.parentElement.children, k) : 0;
      M.animate(k, { opacity: [0, 1], y: [26, 0], scale: [.95, 1] }, { type: 'spring', bounce: .28, duration: .6, delay: Math.min(deret, 6) * 0.05 });
    }, { amount: 0.15 });
    anim._bersih.push(function () { if (typeof hentiLihat === 'function') hentiLihat(); });
    var hentiHover = M.hover(kartu, function (k) {
      M.animate(k, { y: -5, rotate: -0.6 }, { type: 'spring', stiffness: 400, damping: 18 });
      return function () { M.animate(k, { y: 0, rotate: 0 }, { type: 'spring', stiffness: 400, damping: 20 }); };
    });
    var hentiTekan = M.press(kartu, function (k) {
      M.animate(k, { scale: .97 }, { duration: .12 });
      return function () { M.animate(k, { scale: 1 }, { type: 'spring', stiffness: 500, damping: 22 }); };
    });
    anim._bersih.push(function () { if (typeof hentiHover === 'function') hentiHover(); if (typeof hentiTekan === 'function') hentiTekan(); });
  }

  /** Pasang semua animasi pada tampilan yang baru dirender. opsi.diam = render ulang tanpa animasi. */
  anim.pasang = function (root, opsi) {
    opsi = opsi || {};
    if (kurang || opsi.diam) {
      root.querySelectorAll('[data-kartu],[data-muncul]').forEach(function (e) { e.style.opacity = ''; });
      return;
    }
    try {
      if (adaGsap) { judulPerKata(root); munculSatuSatu(root); }
      kartuMotion(root);
      if (adaGsap) requestAnimationFrame(function () { ScrollTrigger.refresh(); });
    } catch (e) {
      root.querySelectorAll('[data-kartu],[data-muncul]').forEach(function (x) { x.style.opacity = ''; x.style.transform = ''; });
    }
  };

  /** Gerak kecil untuk elemen tunggal (mis. hasil cari diperbarui). */
  anim.masuk = function (elemen, tunda) {
    if (kurang || !window.Motion || !elemen) return;
    Motion.animate(elemen, { opacity: [0, 1], y: [10, 0] }, { duration: .3, delay: tunda || 0 });
  };
})();
