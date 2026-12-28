// Built by scripts/postbuild.mjs. Pages and code are saved up front; the larger
// engines are saved the first time a tool uses them, or all at once on request.
const SHELL = "__SHELL__";
const ENGINES = "__ENGINES__";
const FILES = __FILES__;
const known = new Set(FILES);
// Some hosts can't send these, so saved pages and workers get them here.
const RULES = __HEADERS__;
const guarded = (hit) => { const h = new Headers(hit.headers); for (const k in RULES) h.set(k, RULES[k]); return new Response(hit.body, { status: hit.status, headers: h }); };

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    for (let i = 0; i < FILES.length; i += 24) await cache.addAll(FILES.slice(i, i + 24).map((u) => new Request(u, { cache: "reload" })));
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("fluxdrop-") && k !== SHELL && k !== ENGINES) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  let path = url.pathname;
  if (request.mode === "navigate" && !known.has(path) && known.has(`${path}/`)) path += "/";
  if (known.has(path)) {
    e.respondWith((async () => {
      const hit = await (await caches.open(SHELL)).match(path);
      if (!hit) return fetch(request);
      // A cached response carries its own address, which makes a worker lose the settings
      // the bundler puts after the "#". A fresh response keeps the address that was asked for.
      return request.destination === "worker" || request.mode === "navigate" ? guarded(hit) : hit;
    })());
  } else if (path.startsWith("/engines/") && path !== "/engines/index.json") {
    e.respondWith((async () => {
      const cache = await caches.open(ENGINES);
      const hit = await cache.match(path);
      if (hit) return hit;
      const res = await fetch(request);
      if (res.ok && res.status === 200) e.waitUntil(cache.put(path, res.clone()));
      return res;
    })());
  } else if (request.mode === "navigate") {
    e.respondWith(fetch(request).catch(async () => (await (await caches.open(SHELL)).match("/404.html")) ?? Response.error()));
  }
});
