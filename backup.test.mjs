import test from 'node:test';
import assert from 'node:assert/strict';
import {initialState} from './dist/model.js';
import {captureBackup,exportBackup,importBackup} from './dist/backup-files.js';
import {chunkBytes} from './dist/backup-format.js';
import worker from './worker/index.js';

function journal() {
  const state=initialState();
  state.food={foods:[{id:'food',name:'Avena',nutrients:{kcal:200}}],
    meals:[],days:{'2026-11-24':{water:750,entries:[{id:'entry',name:'Avena',qty:1,nutrients:{kcal:200}}]}}};
  return state;
}

test('una copia portátil devuelve el diario y todos los archivos, incluso los grandes',async()=>{
  const saved=journal();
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
