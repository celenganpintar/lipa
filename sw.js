/* Lipa — sw.js (service worker)
 * Cangkang aplikasi disimpan saat dipasang (cache-first, buka instan & bisa offline).
 * Sampul dari Google Drive disimpan saat pertama tampil. PDF disimpan oleh aplikasi di cache "lipa-pdf-v1".
 * SETIAP MEMPERBARUI FRONTEND: naikkan angka VERSI di bawah agar HP pembaca mengambil versi baru. */
const VERSI = '1.1.0';
const CACHE_SHELL = 'lipa-shell-' + VERSI;
const CACHE_SAMPUL = 'lipa-sampul-v1';
const CACHE_RUNTIME = 'lipa-runtime-' + VERSI;
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './favicon.png',
  './css/style.css',
  './js/admin.js',
  './js/akun.js',
  './js/anim.js',
  './js/app.js',
  './js/inti.js',
  './js/pembaca.js',
  './js/tampilan.js',
  './vendor/ScrollTrigger.min.js',
  './vendor/SplitText.min.js',
  './vendor/gsap.min.js',
  './vendor/lenis.min.js',
  './vendor/motion.min.js',
  './vendor/page-flip.min.js',
  './fonts/fredoka-latin-500-normal.woff2',
  './fonts/fredoka-latin-600-normal.woff2',
  './fonts/fredoka-latin-700-normal.woff2',
  './fonts/oswald-latin-700-normal.woff2',
  './fonts/quicksand-latin-400-normal.woff2',
  './fonts/quicksand-latin-500-normal.woff2',
  './fonts/quicksand-latin-600-normal.woff2',
  './fonts/quicksand-latin-700-normal.woff2',
  './img/lilo-admin.webp',
  './img/lilo-avatar-128.webp',
  './img/lilo-avatar.webp',
  './img/lilo-baca.webp',
  './img/lilo-bagikan.webp',
  './img/lilo-lanjutkan-membaca.webp',
  './img/lilo-malam.webp',
  './img/lilo-offline.webp',
  './img/lilo-pencarian.webp',
  './img/lilo-rak-buku.webp',
  './img/lilo-sambutan.webp',
  './img/lilo-selesai.webp',
  './img/lilo-tidak-ditemukan.webp',
  './img/lilo-unduh.webp',
  './icons/lipa-180.png',
  './icons/lipa-192.png',
  './icons/lipa-32.png',
  './icons/lipa-512.png',
  './icons/lipa-maskable-512.png',
  './vendor/pdfjs/pdf.min.mjs',
  './vendor/pdfjs/pdf.worker.min.mjs',
  './js/config.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE_SHELL).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys
      .filter((k) => (k.startsWith('lipa-shell-') && k !== CACHE_SHELL) || (k.startsWith('lipa-runtime-') && k !== CACHE_RUNTIME))
      .map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => { if (e.data === 'LEWATI') self.skipWaiting(); });

async function batasiCache(nama, maks) {
  const c = await caches.open(nama);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - maks; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Server Apps Script: selalu lewat jaringan
  if (/(^|\.)script\.google(usercontent)?\.com$/.test(url.hostname)) return;

  // Sampul buku dari Google Drive (gambar): simpan setelah tampil pertama kali
  if (url.hostname === 'www.googleapis.com') {
    if (req.destination !== 'image') return;
    e.respondWith(caches.open(CACHE_SAMPUL).then(async (c) => {
      const kunci = url.origin + url.pathname;
      const ada = await c.match(kunci);
      if (ada) return ada;
      const res = await fetch(req);
      if (res.ok || res.type === 'opaque') { c.put(kunci, res.clone()); batasiCache(CACHE_SAMPUL, 400); }
      return res;
    }).catch(() => fetch(req)));
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/__pdf__/')) return;

  // Navigasi: cangkang aplikasi (SPA dengan rute #hash)
  if (req.mode === 'navigate') {
    e.respondWith(caches.match('./index.html', { ignoreSearch: true }).then((r) => r || fetch(req)).catch(() => caches.match('./index.html', { ignoreSearch: true })));
    return;
  }

  // Alamat server: jaringan dulu (agar perubahan config.js langsung terpakai), cadangan dari cache
  if (url.pathname.endsWith('/js/config.js')) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then((res) => {
      if (res.ok) { const salin = res.clone(); caches.open(CACHE_SHELL).then((c) => c.put('./js/config.js', salin)); }
      return res;
    }).catch(() => caches.match('./js/config.js')));
    return;
  }

  // Berkas statis: cache dulu, lalu jaringan (disimpan untuk berikutnya)
  e.respondWith(caches.match(req, { ignoreSearch: url.pathname.endsWith('.mjs') }).then((r) => r || fetch(req).then((res) => {
    if (res.ok && res.type === 'basic') { const salin = res.clone(); caches.open(CACHE_RUNTIME).then((c) => c.put(req, salin)); }
    return res;
  })));
});
