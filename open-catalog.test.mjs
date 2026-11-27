import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {CATALOG, makeExercise, trackingMode} from './dist/model.js';
import {openAliases, openExercises} from './dist/open-exercises.js';
import {catalogMuscles,muscleLabels,musclePicker} from './dist/muscle-catalog.js';
import {photo} from './dist/ui.js';

test('las 876 fichas abiertas se incorporan o reutilizan un ejercicio de Tanda', () => {
  const imported = Object.entries(openExercises);
  const matched = Object.entries(openAliases);
  assert.equal(imported.length + matched.length, 876);
  assert.equal(Object.keys(CATALOG).length, 885);
  for (const [code, aliases] of matched) {
    assert.ok(CATALOG[code] && aliases);
    assert.ok(!CATALOG[code].openCatalog);
  }
  for (const [code, entry] of imported) {
    assert.equal(CATALOG[code], entry);
    assert.ok(entry.name && entry.muscle && entry.gear && entry.category);
    for (let frame=1; frame<=entry.photoCount; frame++) {
      const bytes = readFileSync(new URL('./dist/'+photo(code,frame),import.meta.url));
      assert.equal(bytes.subarray(8,12).toString(), 'WEBP', code);
    }
  }
  assert.equal(trackingMode(makeExercise('open-kettlebell-one-legged-deadlift','lbs')), 'load-reps');
  const cardio = makeExercise('open-elliptical-trainer','lbs');
  assert.equal(trackingMode(cardio), 'time');
  assert.equal(cardio.sets.length, 1);
  assert.equal(cardio.rest, 0);
});

test('el mapa clasifica todo el catálogo y distingue músculos principales, secundarios y cardio',()=>{
  for(const [code,exercise] of Object.entries(CATALOG)){
    const {primary,secondary}=catalogMuscles(code,exercise);
    assert.ok(primary.length&&primary.every(id=>id!=='other'&&Object.hasOwn(muscleLabels,id)),code);
    assert.ok(secondary.every(id=>Object.hasOwn(muscleLabels,id)&&!primary.includes(id)),code);
  }
  assert.deepEqual(catalogMuscles('bench',CATALOG.bench).primary,['chest']);
  assert.ok(catalogMuscles('bench',CATALOG.bench).secondary.includes('triceps'));
  assert.deepEqual(catalogMuscles('pulldown',CATALOG.pulldown).primary,['lats']);
  assert.deepEqual(catalogMuscles('open-decline-oblique-crunch',CATALOG['open-decline-oblique-crunch']).primary,['obliques']);
  assert.ok(catalogMuscles('treadmill',CATALOG.treadmill).secondary.includes('calves'));
  assert.deepEqual(catalogMuscles('adductormachine',CATALOG.adductormachine).primary,['adductors']);
  assert.deepEqual(catalogMuscles('abductormachine',CATALOG.abductormachine).primary,['abductors','glutes']);
  assert.deepEqual(catalogMuscles('open-elliptical-trainer',CATALOG['open-elliptical-trainer']).primary,['cardio']);
  assert.match(musclePicker(),/data-muscle-view="front"/);
  assert.match(musclePicker(),/data-muscle-view="back"/);
});

test('la app descarga el catálogo al instalarse y guarda las fotos que se consultan', async () => {
  const worker = readFileSync(new URL('./dist/sw.js',import.meta.url),'utf8');
  const origin='https://tanda.invalid', scope=origin+'/';
  const handlers={}, stores=new Map(), downloaded=[];
  let online=true;
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store=stores.get(name);
      return {
        match: async key => store.get(key)?.clone(),
        put: async (key,value) => { store.set(key,value); },
        keys: async () => [...store.keys()],
        delete: async key => store.delete(key)
      };
    },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); }
  };
  runInNewContext(worker,{
    URL,Request,Response,Headers,caches,
    self:{registration:{scope},location:{origin},addEventListener:(name,fn)=>{handlers[name]=fn;},skipWaiting:async()=>{}},
    fetch:async request=>{
      if(!online)throw new Error('Sin conexión');
      const url = new URL(request.url);
      downloaded.push(url.pathname);
      if(url.pathname==='/index.html')return new Response('<script type="module" src="./app.js"></script>',{headers:{'Content-Type':'text/html'}});
      const type=url.pathname.endsWith('.webp')?'image/webp':'text/plain';
      return new Response(url.pathname,{headers:{'Content-Type':type}});
    }
  });
  let installed;
  handlers.install({waitUntil:promise=>{installed=promise;}});
  await installed;
  assert.ok(downloaded.includes('/open-exercises.js'));
  const photos=downloaded.filter(path=>path.startsWith('/assets/exercises/open/') && path.endsWith('.webp'));
  assert.deepEqual(photos,[]);

  const request=new Request(new URL(photo('open-elliptical-trainer'),scope));
  let response;
  const visit=()=>{
    handlers.fetch({request,respondWith:promise=>{response=promise;}});
    return response;
  };
  assert.equal(await (await visit()).text(),new URL(request.url).pathname);
  online=false;
  assert.equal(await (await visit()).text(),new URL(request.url).pathname);
  assert.equal(downloaded.filter(path=>path===new URL(request.url).pathname).length,1);
});
