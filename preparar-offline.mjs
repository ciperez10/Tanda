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
// Worker changes must install in a fresh cache even when all asset bytes match.
const hash = createHash('sha256').update(await readFile(fileURLToPath(import.meta.url)));
for (let i=0; i<files.length; i++) hash.update(paths[i]).update(await readFile(files[i]));
const revision = hash.digest('hex').slice(0, 14);
const manifestPath = join(root, 'version.json');
let previous;
try { previous = JSON.parse(await readFile(manifestPath, 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const version = previous?.revision === revision ? previous.version : (previous?.version ?? 12) + 1;
const release = JSON.stringify({version, revision});
await writeFile(manifestPath, release + '\n');
await writeFile(join(root, 'version.js'), 'export const release = ' + release + ';\n');
paths.push('./version.js');
const worker = [
  'const PREFIX = "tanda-offline:" + self.registration.scope + ":";',
  'const CACHE = PREFIX + ' + JSON.stringify(revision) + ';',
  'const FILES = ' + JSON.stringify(paths, null, 2) + ';',
  'const home = new URL("./index.html", self.registration.scope).href;',
  'const urls = new Set(FILES.map(p => new URL(p, self.registration.scope).href));',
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
  '    for (const key of await caches.keys()) if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);',
  '    await self.clients.claim();',
  '  })());',
  '});',
  'self.addEventListener("fetch", event => {',
  '  const req = event.request;',
  '  if (req.method !== "GET") return;',
  '  const url = new URL(req.url);',
  '  if (url.origin !== self.location.origin) return;',
  '  const root = new URL("./", self.registration.scope).pathname;',
  '  const isHome = req.mode === "navigate" && [root,root+"index.html"].includes(url.pathname);',
  '  url.search = ""; url.hash = "";',
  '  if (isHome || urls.has(url.href)) {',
  '    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(isHome ? home : url.href)) || fetch(req)));',
  '  }',
  '});',
  ''
].join('\n');
await writeFile(join(root, 'sw.js'), worker);
console.log(paths.length + ' recursos locales · ' + revision);
