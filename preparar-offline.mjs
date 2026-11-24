import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), 'dist');
async function walk(dir) {
  const files = [];
  for (const entry of await readdir(dir, {withFileTypes:true})) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(path));
    else if (!['sw.js','version.js','version.json'].includes(entry.name)) files.push(path);
  }
  return files;
}
const files = (await walk(root)).sort();
const paths = files.map(p => './' + relative(root, p).replaceAll('\\', '/'));
const isCatalogPhoto = path => path.startsWith('./assets/exercises/open/') && path.endsWith('.webp');
// Worker changes must install in a fresh cache even when all asset bytes match.
const hash = createHash('sha256').update(await readFile(fileURLToPath(import.meta.url)));
const photos = createHash('sha256');
for (let i=0; i<files.length; i++) {
  const data = await readFile(files[i]);
  hash.update(paths[i]).update(data);
  if (isCatalogPhoto(paths[i])) photos.update(paths[i]).update(data);
}
const revision = hash.digest('hex').slice(0, 14);
const photoRevision = photos.digest('hex').slice(0, 14);
const manifestPath = join(root, 'version.json');
let previous;
try { previous = JSON.parse(await readFile(manifestPath, 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const version = previous?.revision === revision ? previous.version : (previous?.version ?? 12) + 1;
const release = JSON.stringify({version, revision});
await writeFile(manifestPath, release + '\n');
await writeFile(join(root, 'version.js'), 'export const release = ' + release + ';\n');
const shellFiles = paths.filter(path => !isCatalogPhoto(path));
shellFiles.push('./version.js');
const worker = [
  'const PREFIX = "tanda-offline:" + self.registration.scope + ":";',
  'const CACHE = PREFIX + ' + JSON.stringify(revision) + ';',
  'const PHOTO_PREFIX = "tanda-photos:" + self.registration.scope + ":";',
  'const PHOTO_CACHE = PHOTO_PREFIX + ' + JSON.stringify(photoRevision) + ';',
  'const MAX_PHOTOS = 240;',
  'const FILES = ' + JSON.stringify(shellFiles, null, 2) + ';',
  'const home = new URL("./index.html", self.registration.scope).href;',
  'const photoDirectory = new URL("./assets/exercises/open/", self.registration.scope).pathname;',
  'const urls = new Set(FILES.map(p => new URL(p, self.registration.scope).href));',
  'async function catalogPhoto(request, key) {',
  '  let cache;',
  '  try {',
  '    cache = await caches.open(PHOTO_CACHE);',
  '    const saved = await cache.match(key);',
  '    if (saved) return saved;',
  '  } catch { /* The connection can still deliver the image. */ }',
  '  const response = await fetch(request);',
  '  if (cache && response.ok && (response.headers.get("Content-Type") || "").startsWith("image/webp")) {',
  '    try {',
  '      await cache.put(key, response.clone());',
  '      const keys = await cache.keys();',
  '      await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_PHOTOS)).map(old => cache.delete(old)));',
  '    } catch { /* A full cache leaves the image available while connected. */ }',
  '  }',
  '  return response;',
  '}',
  'self.addEventListener("install", event => {',
  '  event.waitUntil((async () => {',
  '    const cache = await caches.open(CACHE);',
  '    await Promise.all([...urls].map(async url => {',
  '      const response = await fetch(new Request(url, {cache:"reload", credentials:"same-origin"}));',
  '      const isHTML = (response.headers.get("Content-Type") || "").includes("text/html");',
  '      if (!response.ok || isHTML !== (url === home)) throw new Error("Recurso sin descargar");',
  '      if (url === home && !(await response.clone().text()).includes(\'src="./app.js"\')) throw new Error("Inicio de Tanda no disponible");',
  '      // A navigation in manual redirect mode cannot replay a followed redirect chain.',
  '      if (response.redirected) {',
  '        const headers = new Headers(response.headers);',
  '        headers.delete("Content-Encoding");',
  '        headers.delete("Content-Length");',
  '        await cache.put(url, new Response(response.body, {status:response.status, statusText:response.statusText, headers}));',
  '      } else {',
  '        await cache.put(url, response);',
  '      }',
  '    }));',
  '    await self.skipWaiting();',
  '  })());',
  '});',
  'self.addEventListener("activate", event => {',
  '  event.waitUntil((async () => {',
  '    for (const key of await caches.keys()) {',
  '      if ((key.startsWith(PREFIX) && key !== CACHE) || (key.startsWith(PHOTO_PREFIX) && key !== PHOTO_CACHE)) await caches.delete(key);',
  '    }',
  '    await self.clients.claim();',
  '  })());',
  '});',
  'self.addEventListener("notificationclick", event => {',
  '  if (event.notification.data?.tanda !== "pendientes") return;',
  '  event.notification.close();',
  '  event.waitUntil((async () => {',
  '    const url = new URL("./#pendientes", self.registration.scope).href;',
  '    const tabs = await self.clients.matchAll({type:"window",includeUncontrolled:true});',
  '    const existing = tabs.find(tab => tab.url === url);',
  '    if (existing) await existing.focus();',
  '    else await self.clients.openWindow(url);',
  '  })());',
  '});',
  'self.addEventListener("fetch", event => {',
  '  const req = event.request;',
  '  if (req.method !== "GET") return;',
  '  const url = new URL(req.url);',
  '  if (url.origin !== self.location.origin) return;',
  '  const root = new URL("./", self.registration.scope).pathname;',
  '  if (url.pathname === root + "version.json" && req.cache === "no-store") return;',
  '  const isHome = req.mode === "navigate" && [root,root+"index.html"].includes(url.pathname);',
  '  url.search = ""; url.hash = "";',
  '  if (url.pathname.startsWith(photoDirectory) && url.pathname.endsWith(".webp")) {',
  '    event.respondWith(catalogPhoto(req, url.href));',
  '    return;',
  '  }',
  '  if (isHome || urls.has(url.href)) {',
  '    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(isHome ? home : url.href)) || fetch(req)));',
  '  }',
  '});',
  ''
].join('\n');
await writeFile(join(root, 'sw.js'), worker);
console.log(shellFiles.length + ' recursos iniciales · ' + (paths.length + 1 - shellFiles.length) + ' fotos al consultar · ' + revision);
