// The build step replaces these two placeholders. Restrict this worker to
// known app files. Never cache the site, user exports or arbitrary requests.
const prefix = "mowen-pages-app-v1-";
const version = prefix + "3eb0412b37a6bd29";
const base = self.registration.scope;
const assets = JSON.parse("[\"THIRD-PARTY-NOTICES.txt\",\"assets/index-D2jxe76p.js\",\"assets/index-DNVhqAy_.css\",\"assets/jieba_rs_wasm_bg-qi1WFSCj.wasm\",\"assets/qingshi-ferry-CkxPqr4S.webp\",\"assets/reading-passages-jfp8MJtE.bin\",\"assets/reading-worker-BMqA50kN.js\",\"assets/reading-zh-Cn-GpT38.bin\",\"assets/study-worker-KtHJaBeO.js\",\"covers/historical-romance.webp\",\"covers/modern-romance.webp\",\"covers/mystery.webp\",\"covers/pastoral.webp\",\"covers/post-apocalypse.webp\",\"covers/scifi.webp\",\"covers/xianxia.webp\",\"covers/xuanhuan.webp\",\"favicon.svg\",\"index.html\"]").map(
  (item) => new URL(item, base).href,
);
const index = new URL("index.html", base).href;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(version);
      await cache.addAll(
        assets.map(
          (url) => new Request(url, { cache: "reload", credentials: "omit" }),
        ),
      );
      // A network-first navigation can already be running the new editor.
      // Once all its files are present, switch the offline shell too. Waiting
      // for every old tab to close would restore an older reader offline.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((name) => name.startsWith(prefix) && name !== version)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  url.hash = "";
  if (request.mode === "navigate") {
    url.search = "";
    if (url.href !== base && url.href !== index) return;
    event.respondWith(
      (async () => {
        try {
          const response = await fetch(request, { cache: "no-cache" });
          if (response.ok) return response;
          return (
            (await caches.match(index, { cacheName: version })) || response
          );
        } catch {
          return (
            (await caches.match(index, { cacheName: version })) ||
            Response.error()
          );
        }
      })(),
    );
  } else if (assets.includes(url.href)) {
    event.respondWith(
      (async () =>
        (await caches.match(url.href, { cacheName: version })) ||
        fetch(request))(),
    );
  }
});
