import test from 'node:test';
import assert from 'node:assert/strict';
import {finishSession,initialState,startSession} from './dist/model.js';
import {captureBackup,exportBackup,importBackup} from './dist/backup-files.js';
import {chunkBytes} from './dist/backup-format.js';
import {reconcileBackups} from './dist/backup-merge.js';
import worker from './worker/index.js';

function journal() {
  const state=initialState();
  state.food={foods:[{id:'food',name:'Avena',nutrients:{kcal:200}}],
    meals:[],days:{'2026-11-24':{water:750,entries:[{id:'entry',name:'Avena',qty:1,nutrients:{kcal:200}}]}}};
  return state;
}

test('una copia portátil devuelve el diario y todos los archivos, incluso los grandes',async()=>{
  const saved=journal();
  const began=Date.parse('2026-11-24T16:00:00Z');
  Object.assign(saved.routine.items[0],{equipment:'Mancuerna del gimnasio',rangeOfMotion:'Hasta paralelo'});
  startSession(saved,began);
  Object.assign(saved.active.items[0].sets[0],{done:true,began,finished:began+8000,rir:2});
  saved.active.ended=began+9000;
  finishSession(saved,saved.active.id);
  const photo=new Uint8Array([1,2,3]).buffer;
  const video=new Uint8Array(chunkBytes+25);
  video.set([37,55,92],chunkBytes-1);
  const capture=await captureBackup({journal:saved,files:[['photo',photo],['exercise-photo',{mime:'video/mp4',bytes:video.buffer}]]});
  assert.equal(capture.snapshot.files[1].chunks.length,2);
  const archive=exportBackup(capture);
  const restored=await importBackup(archive);
  assert.deepEqual(restored.journal,saved);
  assert.deepEqual(restored.files.map(f=>[f.id,f.kind,f.mime,f.bytes]),[
    ['photo','photo','image/jpeg',photo],['exercise-photo','exercise','video/mp4',video.buffer]
  ]);
  await assert.rejects(importBackup(archive.slice(0,-1)),/invalid_file/);
  const corrupted=new Blob([archive.slice(0,-1),new Uint8Array([255])]);
  await assert.rejects(importBackup(corrupted),/invalid_file/);
});

test('un diario con fotos pendientes conserva sus referencias en la próxima copia',async()=>{
  const saved=await captureBackup({journal:journal(),files:[['photo',new Uint8Array([7,2,8]).buffer]]});
  const [file]=saved.snapshot.files;
  const cloudFile={account:'a'.repeat(64),file};
  const deferred=await captureBackup({journal:journal(),files:[['photo',{cloudFile}]]});
  assert.deepEqual(deferred.snapshot.files,[file]);
  assert.deepEqual([...deferred.cloudChunks],[[file.chunks[0],cloudFile.account]]);
  assert.equal(deferred.chunks.size,0);
  assert.throws(()=>exportBackup(deferred),/invalid_file/);
  const cached=await captureBackup({journal:saved.snapshot.journal,files:[['photo',{cloudFile,bytes:new Uint8Array([7,2,8]).buffer}]]});
  assert.equal(cached.cloudChunks.size,0);
  assert.deepEqual((await importBackup(exportBackup(cached))).files[0].bytes,new Uint8Array([7,2,8]).buffer);
});

test('combina registros de ambos equipos y conserva las eliminaciones de la copia común',async()=>{
  const date='2026-11-24', original=journal();
  const baseline={format:'tanda-1',journal:original,files:[]};
  const local=structuredClone(baseline),remote=structuredClone(baseline);
  const breakfast=local.journal.food.days[date], dinner=remote.journal.food.days[date];
  breakfast.entries=[{id:'desayuno',name:'Fruta'}];
  dinner.entries.push({id:'cena',name:'Sopa'});
  dinner.complete=true;
  breakfast.water=1000;breakfast.waterLast={id:'vaso',before:750,after:1000,ml:250};
  dinner.water=1250;dinner.waterLast={id:'botella',before:750,after:1250,ml:500};
  local.journal.weights={[date]:82.5};
  remote.journal.habits[0].days=[date];
  remote.journal.history=[{id:'cardio',day:date,kind:'cardio',name:'Bicicleta',ms:1200000}];
  const {snapshot,conflicts}=reconcileBackups(baseline,local,remote);
  assert.deepEqual(conflicts,[]);
  const merged=snapshot.journal.food.days[date];
  assert.deepEqual(merged.entries.map(row=>row.id),['cena','desayuno']);
  assert.equal(merged.water,1500);
  assert.deepEqual(merged.waterLast,{id:'vaso',before:1250,after:1500,ml:250});
  assert.equal(merged.complete,false);
  assert.equal(snapshot.journal.weights[date],82.5);
  assert.deepEqual(snapshot.journal.habits[0].days,[date]);
  assert.equal(snapshot.journal.history[0].id,'cardio');
  assert.equal(remote.journal.food.days[date].entries.length,2);
});

test('combina dos diarios anteriores sin duplicar sus valores iniciales',async()=>{
  const date='2026-11-24',local=journal(),remote=journal();
  local.food.days[date].entries=[{id:'pc',name:'Almuerzo de la PC'}];
  remote.routine.name='Rutina del iPhone';
  remote.habits[0].start='2026-10-01';
  remote.habits[0].rules[0].from='2026-10-01';
  remote.history=[{id:'gym-1',day:date,kind:'cardio',name:'Bicicleta',ms:1200000}];
  const wrap=journal=>({format:'tanda-1',journal,files:[]});
  const {snapshot,conflicts}=reconcileBackups(null,wrap(local),wrap(remote));
  assert.deepEqual(conflicts,[]);
  assert.deepEqual(snapshot.journal.food.days[date].entries.map(row=>row.id),['entry','pc']);
  assert.equal(snapshot.journal.routine.name,'Rutina del iPhone');
  assert.equal(snapshot.journal.habits[0].start,'2026-10-01');
  assert.equal(snapshot.journal.history[0].id,'gym-1');
});

test('priorizar un cambio en conflicto combina los demás datos de los dos equipos',()=>{
  const date='2026-11-24',base={format:'tanda-1',journal:journal(),files:[]};
  const local=structuredClone(base),remote=structuredClone(base);
  local.journal.food.days[date].entries[0].qty=2;
  remote.journal.food.days[date].entries[0].qty=3;
  local.journal.food.days[date].entries.push({id:'pc',name:'Almuerzo'});
  remote.journal.weights={[date]:83};
  const a=reconcileBackups(base,local,remote,'device'), b=reconcileBackups(base,local,remote,'account');
  for(const [merge,amount] of [[a,2],[b,3]]){
    assert.deepEqual(merge.conflicts,['comidas']);
    assert.equal(merge.snapshot.journal.weights[date],83);
    assert.deepEqual(merge.snapshot.journal.food.days[date].entries.map(row=>[row.id,row.qty]),[['entry',amount],['pc',undefined]]);
  }
});

class Bucket {
  objects = new Map();
  async get(key) {
    const row=this.objects.get(key);
    return row&&{etag:row.etag,body:new Response(row.value).body,json:async()=>JSON.parse(row.value)};
  }
  async put(key,value,{onlyIf}={}) {
    const old=this.objects.get(key);
    if(onlyIf&&(onlyIf.etagMatches&&old?.etag!==onlyIf.etagMatches||onlyIf.etagDoesNotMatch==='*'&&old))return null;
    const row={value,etag:crypto.randomUUID()};
    this.objects.set(key,row);
    return row;
  }
  async list({prefix}) {
    return {objects:[...this.objects].filter(([key])=>key.startsWith(prefix)).map(([key,row])=>({key,size:row.value.byteLength}))};
  }
  async delete(keys) {for(const key of [keys].flat())this.objects.delete(key);}
}

test('la copia privada se publica solo con sus archivos y rechaza una versión desactualizada',async()=>{
  const endpoint='https://tanda.test/api/tanda-backup';
  const env={BUCKET:new Bucket()},ctx={waitUntil(){}};
  const call=(user,path='',options={})=>worker.fetch(new Request(endpoint+path,{
    ...options,headers:{...user&&{'oai-authenticated-user-id':user},...options.headers}
  }),env,ctx);
  assert.equal((await call()).status,401);
  const one=await (await call('one')).json(), two=await (await call('two')).json();
  assert.notEqual(one.account,two.account);
  const copy=await captureBackup({journal:journal(),files:[['photo',new Uint8Array([1,2,3]).buffer]]});
  const [hash,data]=[...copy.chunks.entries()][0];
  const upload=(snapshot,base)=>call('one','',{method:'PUT',headers:{
    'X-Tanda-Account':one.account,'Content-Type':'application/json'
  },body:JSON.stringify({snapshot,base})});
  assert.equal((await upload(copy.snapshot,null)).status,422);
  const part=await call('one','/chunks/'+hash,{method:'PUT',headers:{
    'X-Tanda-Account':one.account,'Content-Type':'application/octet-stream'
  },body:data});
  assert.equal(part.status,204);
  const first=await upload(copy.snapshot,null);
  assert.equal(first.status,201);
  const head=(await first.json()).versions[0];
  assert.equal((await upload(copy.snapshot,null)).status,200);
  const other=structuredClone(copy.snapshot);other.journal.food.days['2026-11-24'].water=500;
  assert.equal((await upload(other,null)).status,409);
  const changed=await upload(other,head.id);
  assert.equal(changed.status,201);
  const versions=(await changed.json()).versions;
  assert.equal(versions[1].id,head.id);
  assert.deepEqual(await (await call('one','/versions/'+head.id,{headers:{'X-Tanda-Account':one.account}})).json(),
    JSON.parse(JSON.stringify(copy.snapshot)));
  assert.equal((await call('two','/chunks/'+hash,{headers:{'X-Tanda-Account':two.account}})).status,404);
  assert.equal((await call('two','/chunks/'+hash,{headers:{'X-Tanda-Account':one.account}})).status,409);
});

test('una copia de recuperación protege el diario sin sustituir el que ven los equipos',async()=>{
  const endpoint='https://tanda.test/api/tanda-backup',env={BUCKET:new Bucket()},ctx={waitUntil(){}};
  const call=(path='',options={})=>worker.fetch(new Request(endpoint+path,{
    ...options,headers:{'oai-authenticated-user-id':'owner',...options.headers}
  }),env,ctx);
  const {account}=await (await call()).json();
  const headers={'X-Tanda-Account':account,'Content-Type':'application/json'};
  const put=(path,base,snapshot)=>call(path,{method:'PUT',headers,body:JSON.stringify({base,snapshot})});
  const {snapshot}=await captureBackup({journal:journal(),files:[]});
  const initial=await (await put('',null,snapshot)).json();
  const live=initial.versions[0].id;
  const local=structuredClone(snapshot);
  local.journal.food.days['2026-11-24'].water=1000;

  assert.equal((await put('/checkpoints',null,local)).status,409);
  const result=await put('/checkpoints',live,local);
  assert.equal(result.status,201);
  const {versions}=await result.json();
  assert.equal(versions[0].id,live);
  assert.equal(versions[1].checkpoint,true);
  assert.deepEqual(await (await call('/versions/'+versions[1].id,{headers})).json(),local);
  assert.deepEqual(await (await put('/checkpoints',live,local)).json(),{account,versions});
  assert.equal((await (await call()).json()).versions[0].id,live);
});
