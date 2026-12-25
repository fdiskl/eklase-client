// Service worker: keeps the app itself (index.html, JS, CSS, fonts) on the device, so a reload or a reopened tab starts
// without waiting for the network. The data is cached separately (src/lib/persist.ts, IndexedDB).
// - Pages: answer with the stored index.html at once and fetch a fresh one in the background for next time.
// - /assets/*: file names carry a content hash, so a stored copy is always right: cache first.
// - /api/* and other origins: not touched.
// Built by the `serviceWorker` plugin in vite.config.ts, which fills in the placeholders below.

const VERSION = "__VERSION__";
/** Every file of this build. */
const FILES = __FILES__;
/** The ones downloaded on install; the rest (big, rarely used: file previews) are kept the first time they load. */
const PRECACHE = __PRECACHE__;

const SHELL = "ek-shell";
const ASSETS = "ek-assets";
const META = "ek-meta";
const PAGE = "/";

// The host answers a missing file (an old build's chunk) with index.html and 200; stored under the file's name it would
// break that file for good.
const usable = (r) => !!r && r.ok && !r.headers.get("content-type")?.startsWith("text/html");

self.addEventListener("install", (e) => {
  e.waitUntil(
    (async () => {
      const assets = await caches.open(ASSETS);
      // Unchanged files keep their names between builds: only fetch what's new. The HTTP cache may answer (not "reload"):
      // the names carry a hash, and on a first visit the page has only just downloaded most of them.
      await Promise.all(
        PRECACHE.map(async (f) => {
          if (usable(await assets.match(f, { ignoreVary: true }))) return;
          const r = await fetch(f);
          if (!usable(r)) throw new Error(`Not a build file: ${f}`); // keep the old worker, try again next time
          await assets.put(f, r);
        }),
      );
      // The page that goes with these files.
      const page = await fetch(PAGE, { cache: "reload" });
      if (page.ok) await (await caches.open(SHELL)).put(PAGE, page);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      // Keep this build's files and the previous build's (a tab still open on it may load one of its chunks later).
      const meta = await caches.open(META);
      const prev = await meta.match("files").then((r) => (r ? r.json() : []), () => []);
      const keep = new Set([...FILES, ...prev].map((f) => new URL(f, self.location.origin).href));
      const assets = await caches.open(ASSETS);
      for (const req of await assets.keys()) if (!keep.has(req.url)) await assets.delete(req);
      await meta.put("files", new Response(JSON.stringify(FILES)));
      await meta.put("version", new Response(VERSION));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    e.respondWith(page(e));
  } else if (url.pathname.startsWith("/assets/")) {
    e.respondWith(asset(req));
  }
});

async function page(e) {
  const shell = await caches.open(SHELL);
  const fresh = fetch(PAGE, { cache: "no-cache" }).then(async (r) => {
    if (r.ok && !r.redirected) await shell.put(PAGE, r.clone());
    return r;
  });
  const cached = await shell.match(PAGE);
  if (cached) {
    e.waitUntil(fresh.catch(() => {}));
    return cached;
  }
  // First visit (or cache cleared): the network as usual.
  return fresh.catch(() => fetch(e.request));
}

async function asset(req) {
  const assets = await caches.open(ASSETS);
  const hit = await assets.match(req, { ignoreSearch: true, ignoreVary: true });
  if (usable(hit)) return hit;
  const r = await fetch(req);
  if (usable(r) && r.type === "basic") await assets.put(req, r.clone());
  return r;
}
