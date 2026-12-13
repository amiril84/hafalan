/* Service worker Hafalan Ku (§13.2).
 *
 * - App shell (index.html + aset Vite ber-hash + font) di-cache, sehingga aplikasi tetap terbuka
 *   saat koneksi lemah atau terputus. Halaman diambil dari jaringan lebih dulu (deploy baru langsung
 *   terpakai); bila jaringan lambat/putus, shell dari cache yang dipakai.
 * - Data Qur'an & tafsir (/api/quran/*) tidak berubah → cache dulu, jaringan bila belum ada.
 * - Data pribadi (daftar hafalan, detail, Master, permintaan, profil) → jaringan dulu, cache bila
 *   gagal/lambat. Cache ini dihapus saat keluar dan saat sesi berakhir (401 dari /api/me).
 * - Audio, auth, admin, dan semua permintaan selain GET tidak disentuh (langsung ke jaringan).
 *
 * Respons dari cache untuk data pribadi diberi header `X-HK-Cache: 1`, agar aplikasi bisa
 * memberi tahu bahwa yang tampil adalah data tersimpan.
 */
const VERSION = "v1";
const SHELL = `hk-shell-${VERSION}`;
const ASSETS = `hk-assets-${VERSION}`;
const QURAN = `hk-quran-${VERSION}`;
const DATA = `hk-data-${VERSION}`; // data pribadi; nama yang sama dipakai di src/app/lib/pwa.ts
const KEEP = [SHELL, ASSETS, QURAN, DATA];

const MAX_ASSETS = 120;
const MAX_QURAN = 300;
const NAV_TIMEOUT = 3500;
const DATA_TIMEOUT = 4000;

const STATIC = ["/fonts/lpmq-isep-misbah.woff2", "/favicon.svg", "/manifest.webmanifest", "/icons/icon-192.png"];
const PRIVATE_DATA = [/^\/api\/me$/, /^\/api\/hafalan(\/\d+\/[\w-]+)?$/, /^\/api\/master$/, /^\/api\/requests$/];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      try {
        await refreshShell();
        const assets = await caches.open(ASSETS);
        await Promise.all(STATIC.map((u) => assets.add(new Request(u, { cache: "reload" })).catch(() => {})));
      } catch {
        /* offline saat dipasang: shell akan di-cache pada kunjungan berikutnya */
      }
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith("hk-") && !KEEP.includes(name)) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "clear-private") event.waitUntil(caches.delete(DATA));
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    if (!url.pathname.startsWith("/api/")) event.respondWith(navigate(req, event));
    return;
  }
  if (url.pathname.startsWith("/api/quran/")) {
    event.respondWith(cacheFirst(req, QURAN, MAX_QURAN));
    return;
  }
  if (PRIVATE_DATA.some((re) => re.test(url.pathname))) {
    event.respondWith(privateData(req, url, event));
    return;
  }
  if (url.pathname.startsWith("/assets/") || url.pathname.startsWith("/fonts/") || STATIC.includes(url.pathname)) {
    event.respondWith(cacheFirst(req, ASSETS, MAX_ASSETS));
  }
});

/** Ambil index.html terbaru, simpan sebagai shell, dan cache aset yang dirujuknya. */
async function refreshShell(res) {
  const response = res ?? (await fetch("/", { cache: "no-cache" }));
  if (!response.ok || !(response.headers.get("content-type") ?? "").includes("text/html")) return;
  const html = await response.clone().text();
  await (await caches.open(SHELL)).put("/", response);
  const urls = [...new Set(html.match(/\/assets\/[\w.-]+\.(?:js|css|woff2?)/g) ?? [])];
  const assets = await caches.open(ASSETS);
  await Promise.all(
    urls.map(async (u) => {
      if (!(await assets.match(u))) await assets.add(u).catch(() => {});
    }),
  );
}

async function navigate(req, event) {
  const network = fetch(req).then((res) => {
    if (res.ok) event.waitUntil(refreshShell(res.clone()).catch(() => {}));
    return res;
  });
  const cached = await caches.match("/", { cacheName: SHELL });
  if (!cached) return network;
  return raceTimeout(network, NAV_TIMEOUT).catch(() => cached);
}

async function cacheFirst(req, cacheName, max) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    await cache.put(req, res.clone());
    void trim(cache, max);
  }
  return res;
}

async function privateData(req, url, event) {
  const cache = await caches.open(DATA);
  const network = fetch(req).then(async (res) => {
    if (res.ok) await cache.put(req, res.clone());
    else if (res.status === 401 && url.pathname === "/api/me") await caches.delete(DATA);
    return res;
  });
  event.waitUntil(
    network.then(
      () => undefined,
      () => undefined,
    ),
  );
  const hit = await cache.match(req);
  if (!hit) return network;
  return raceTimeout(network, DATA_TIMEOUT).catch(() => markCached(hit));
}

function markCached(res) {
  const headers = new Headers(res.headers);
  headers.set("X-HK-Cache", "1");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

function raceTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

async function trim(cache, max) {
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}
