import {copyFile, cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const source = fileURLToPath(new URL('.', import.meta.url));
if (!process.argv[2]) throw new Error('Indica una carpeta nueva para preparar la publicación de Tanda.');
const destination = resolve(process.argv[2]);
await mkdir(destination);
const browser = join(destination, 'dist/client');
const server = join(destination, 'dist/server');
await mkdir(server, {recursive:true});
await mkdir(join(destination, '.openai'));
await copyFile(join(source, '.openai/hosting.json'), join(destination, '.openai/hosting.json'));
await cp(join(source, 'dist'), browser, {recursive:true});
const worker = await readFile(join(source, 'worker/index.js'), 'utf8');
const format = await readFile(join(browser, 'backup-format.js'), 'utf8');
const workerBody = worker.replace(/^import .* from '\.\.\/dist\/backup-format\.js';\r?\n/, '');
await writeFile(join(server, 'index.js'), format.replace(/^export /gm,'')+'\n'+workerBody);
await writeFile(join(server, 'wrangler.json'), JSON.stringify({
  name:'tanda',
  main:'index.js',
  compatibility_date:'2026-05-01',
  assets:{directory:'../client',binding:'ASSETS',run_worker_first:['/api/tanda-backup','/api/tanda-backup/*']},
  r2_buckets:[{binding:'BUCKET',bucket_name:'tanda-backups'}]
}, null, 2)+'\n');
