const PREFIX = "tanda-offline:" + self.registration.scope + ":";
const CACHE = PREFIX + "9819b5a27b1e57";
const PHOTO_PREFIX = "tanda-photos:" + self.registration.scope + ":";
const PHOTO_CACHE = PHOTO_PREFIX + "df6c0116498044";
const MAX_PHOTOS = 240;
const FILES = [
  "./adaptive.js",
  "./app.js",
  "./assets/barlow-condensed-bold.ttf",
  "./assets/barlow-condensed-extrabold-italic.ttf",
  "./assets/barlow-license.txt",
  "./assets/cover.webp",
  "./assets/exercises/abductormachine-1.webp",
  "./assets/exercises/abductormachine-2.webp",
  "./assets/exercises/adductormachine-1.webp",
  "./assets/exercises/adductormachine-2.webp",
  "./assets/exercises/altcurl-1.webp",
  "./assets/exercises/altcurl-2.webp",
  "./assets/exercises/backsquat-ai.webp",
  "./assets/exercises/barbellrdl-1.webp",
  "./assets/exercises/barbellrdl-2.webp",
  "./assets/exercises/barbellrow-1.webp",
  "./assets/exercises/barbellrow-2.webp",
  "./assets/exercises/barcurl-ai.webp",
  "./assets/exercises/bench-1.webp",
  "./assets/exercises/bench-2.webp",
  "./assets/exercises/bench-ai.webp",
  "./assets/exercises/bodylunge-ai.webp",
  "./assets/exercises/bulgariansquat-1.webp",
  "./assets/exercises/bulgariansquat-2.webp",
  "./assets/exercises/burpee-ai.webp",
  "./assets/exercises/burpeepull-ai.webp",
  "./assets/exercises/cablecurl-ai.webp",
  "./assets/exercises/calf-1.webp",
  "./assets/exercises/calf-2.webp",
  "./assets/exercises/chestpressmachine-1.webp",
  "./assets/exercises/chestpressmachine-2.webp",
  "./assets/exercises/crunch-ai.webp",
  "./assets/exercises/curl-1.webp",
  "./assets/exercises/curl-2.webp",
  "./assets/exercises/curl-ai.webp",
  "./assets/exercises/dbbench-ai.webp",
  "./assets/exercises/declinepush-ai.webp",
  "./assets/exercises/diamond-ai.webp",
  "./assets/exercises/dips-ai.webp",
  "./assets/exercises/frontdb-ai.webp",
  "./assets/exercises/frontdumbbellraise-1.webp",
  "./assets/exercises/frontdumbbellraise-2.webp",
  "./assets/exercises/goblet-1.webp",
  "./assets/exercises/goblet-2.webp",
  "./assets/exercises/hacksquat-1.webp",
  "./assets/exercises/hacksquat-2.webp",
  "./assets/exercises/hammer-ai.webp",
  "./assets/exercises/hipthrust-1.webp",
  "./assets/exercises/hipthrust-2.webp",
  "./assets/exercises/inclinedbbench-1.webp",
  "./assets/exercises/inclinedbbench-2.webp",
  "./assets/exercises/jumpsquat-ai.webp",
  "./assets/exercises/lateral-1.webp",
  "./assets/exercises/lateral-2.webp",
  "./assets/exercises/lateral-ai.webp",
  "./assets/exercises/legcurl-ai.webp",
  "./assets/exercises/legextension-ai.webp",
  "./assets/exercises/legpress-ai.webp",
  "./assets/exercises/legraise-ai.webp",
  "./assets/exercises/lunge-1.webp",
  "./assets/exercises/lunge-2.webp",
  "./assets/exercises/machinerow-1.webp",
  "./assets/exercises/machinerow-2.webp",
  "./assets/exercises/machineshoulderpress-1.webp",
  "./assets/exercises/machineshoulderpress-2.webp",
  "./assets/exercises/open/LICENSE.txt",
  "./assets/exercises/overheadtricepsdb-1.webp",
  "./assets/exercises/overheadtricepsdb-2.webp",
  "./assets/exercises/pecdeck-1.webp",
  "./assets/exercises/pecdeck-2.webp",
  "./assets/exercises/plank-ai.webp",
  "./assets/exercises/pulldown-1.webp",
  "./assets/exercises/pulldown-2.webp",
  "./assets/exercises/pulldown-ai.webp",
  "./assets/exercises/pullup-ai.webp",
  "./assets/exercises/pushdown-ai.webp",
  "./assets/exercises/pushdownbar-1.webp",
  "./assets/exercises/pushdownbar-2.webp",
  "./assets/exercises/pushup-1.webp",
  "./assets/exercises/pushup-2.webp",
  "./assets/exercises/pushup-ai.webp",
  "./assets/exercises/rdl-1.webp",
  "./assets/exercises/rdl-2.webp",
  "./assets/exercises/row-1.webp",
  "./assets/exercises/row-2.webp",
  "./assets/exercises/scottmachine-1.webp",
  "./assets/exercises/scottmachine-2.webp",
  "./assets/exercises/seatedlegcurl-1.webp",
  "./assets/exercises/seatedlegcurl-2.webp",
  "./assets/exercises/seatedrow-ai.webp",
  "./assets/exercises/shoulder-1.webp",
  "./assets/exercises/shoulder-2.webp",
  "./assets/exercises/stationarybike-1.webp",
  "./assets/exercises/stationarybike-2.webp",
  "./assets/exercises/sumosquatdb-1.webp",
  "./assets/exercises/sumosquatdb-2.webp",
  "./assets/exercises/treadmill-1.webp",
  "./assets/exercises/treadmill-2.webp",
  "./assets/exercises/twist-ai.webp",
  "./assets/exercises/vup-ai.webp",
  "./assets/exercises/widepush-ai.webp",
  "./assets/icon-180.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/label-ocr/LICENSE-core.txt",
  "./assets/label-ocr/LICENSE-js.txt",
  "./assets/label-ocr/LICENSE-modelo.txt",
  "./assets/label-ocr/eng.traineddata.gz",
  "./assets/label-ocr/spa.traineddata.gz",
  "./assets/label-ocr/tesseract-core-lstm.wasm.js",
  "./assets/label-ocr/tesseract.min.js",
  "./assets/label-ocr/tesseract.min.js.LICENSE.txt",
  "./assets/label-ocr/worker.min.js",
  "./assets/label-ocr/worker.min.js.LICENSE.txt",
  "./assets/muscle-map.webp",
  "./assets/scanner/LICENSE.txt",
  "./assets/scanner/zxing.min.js",
  "./assets/tanda-logo-180.png",
  "./assets/tanda-logo-192.png",
  "./assets/tanda-logo-512.png",
  "./backup-files.js",
  "./backup-format.js",
  "./backup-merge.js",
  "./backup-network.js",
  "./backups.js",
  "./barcode-live.js",
  "./barcode.js",
  "./block-editor.js",
  "./calendar.css",
  "./cardio.js",
  "./daily-history.js",
  "./day-energy.js",
  "./db.js",
  "./dialogs.js",
  "./exercises.css",
  "./exercises.js",
  "./food-import.js",
  "./food-photo.js",
  "./food-units.js",
  "./food.css",
  "./food.js",
  "./habits.js",
  "./history.css",
  "./index.html",
  "./label-crop.js",
  "./label-ocr.js",
  "./label-review.js",
  "./lift-catalog.js",
  "./loads.js",
  "./manifest.webmanifest",
  "./model.js",
  "./muscle-catalog.js",
  "./nutrition-label.js",
  "./open-exercises.js",
  "./open-food-facts.js",
  "./open-muscles.js",
  "./phone.css",
  "./profile.css",
  "./profile.js",
  "./progress-chart.js",
  "./progression.js",
  "./record-editor.js",
  "./routine-editor.js",
  "./routine-order.js",
  "./series-blocks.js",
  "./steps.js",
  "./styles.css",
  "./todo-actions.js",
  "./todo-device.js",
  "./todo-drag.js",
  "./todo-model.js",
  "./todo-view.js",
  "./todo.css",
  "./training.css",
  "./training.js",
  "./trends.js",
  "./ui.js",
  "./views.js",
  "./water-log.js",
  "./week-calendar.js",
  "./weight.js",
  "./version.js"
];
const home = new URL("./index.html", self.registration.scope).href;
const photoDirectory = new URL("./assets/exercises/open/", self.registration.scope).pathname;
const urls = new Set(FILES.map(p => new URL(p, self.registration.scope).href));
async function catalogPhoto(request, key) {
  let cache;
  try {
    cache = await caches.open(PHOTO_CACHE);
    const saved = await cache.match(key);
    if (saved) return saved;
  } catch { /* The connection can still deliver the image. */ }
  const response = await fetch(request);
  if (cache && response.ok && (response.headers.get("Content-Type") || "").startsWith("image/webp")) {
    try {
      await cache.put(key, response.clone());
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_PHOTOS)).map(old => cache.delete(old)));
    } catch { /* A full cache leaves the image available while connected. */ }
  }
  return response;
}
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all([...urls].map(async url => {
      const response = await fetch(new Request(url, {cache:"reload", credentials:"same-origin"}));
      const isHTML = (response.headers.get("Content-Type") || "").includes("text/html");
      if (!response.ok || isHTML !== (url === home)) throw new Error("Recurso sin descargar");
      if (url === home && !(await response.clone().text()).includes('src="./app.js"')) throw new Error("Inicio de Tanda no disponible");
      // A navigation in manual redirect mode cannot replay a followed redirect chain.
      if (response.redirected) {
        const headers = new Headers(response.headers);
        headers.delete("Content-Encoding");
        headers.delete("Content-Length");
        await cache.put(url, new Response(response.body, {status:response.status, statusText:response.statusText, headers}));
      } else {
        await cache.put(url, response);
      }
    }));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if ((key.startsWith(PREFIX) && key !== CACHE) || (key.startsWith(PHOTO_PREFIX) && key !== PHOTO_CACHE)) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("notificationclick", event => {
  if (event.notification.data?.tanda !== "pendientes") return;
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL("./#pendientes", self.registration.scope).href;
    const tabs = await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const existing = tabs.find(tab => tab.url === url);
    if (existing) await existing.focus();
    else await self.clients.openWindow(url);
  })());
});
self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const root = new URL("./", self.registration.scope).pathname;
  if (url.pathname === root + "version.json" && req.cache === "no-store") return;
  const isHome = req.mode === "navigate" && [root,root+"index.html"].includes(url.pathname);
  url.search = ""; url.hash = "";
  if (url.pathname.startsWith(photoDirectory) && url.pathname.endsWith(".webp")) {
    event.respondWith(catalogPhoto(req, url.href));
    return;
  }
  if (isHome || urls.has(url.href)) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(isHome ? home : url.href)) || fetch(req)));
  }
});
