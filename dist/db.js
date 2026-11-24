import { initialState, uid } from './model.js';
import {materializeFile} from './backup-files.js';
import {downloadChunk} from './backup-network.js';

let opened;
const connectionErrors = new Set(['AbortError', 'InvalidStateError', 'TransactionInactiveError', 'UnknownError']);
export const isStorageInterrupted = error => connectionErrors.has(error?.name);

function database() {
  if (opened) return opened;
  const connection = new Promise((resolve, reject) => {
    const req = indexedDB.open('tanda-diario', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('journal');
      req.result.createObjectStore('photos');
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onclose = () => {
        if (opened === connection) opened = null;
      };
      db.onversionchange = () => {
        if (opened === connection) opened = null;
        db.close();
      };
      resolve(db);
    };
    req.onerror = () => reject(req.error);
  });
  opened = connection;
  connection.catch(() => {
    if (opened === connection) opened = null;
  });
  return connection;
}

async function withDatabase(operation, {retryAfterEdit = false} = {}) {
  let retry = true;
  while (true) {
    const connection = database();
    let db, editing = false;
    try {
      db = await connection;
      return await operation(db, () => { editing = true; });
    } catch (error) {
      if (!isStorageInterrupted(error)) throw error;
      if (opened === connection) opened = null;
      db?.close();
      // Only replay a write after its callback if the caller can reconcile the result.
      if (!retry || editing && !retryAfterEdit) throw error;
      retry = false;
    }
  }
}

export function readState() {
  return withDatabase(db => new Promise((resolve, reject) => {
    const read = db.transaction('journal').objectStore('journal').get('data');
    read.onsuccess = () => resolve(read.result);
    read.onerror = () => reject(read.error);
  }));
}
// Each edit reads the last committed version. Photos and their records commit together.
export function changeState(edit, options) {
  return withDatabase((db, beginEdit) => new Promise((resolve, reject) => {
    const tx = db.transaction(['journal', 'photos'], 'readwrite');
    const journal = tx.objectStore('journal');
    const get = journal.get('data');
    let result, failure;
    get.onsuccess = () => {
      try {
        result = get.result || initialState();
        beginEdit();
        edit(result, tx.objectStore('photos'));
        journal.put(result, 'data');
        if (options?.trackBackup) journal.put(uid(), 'backup-edit');
      } catch (err) {
        failure = err;
        try { tx.abort(); } catch { reject(err); }
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure ?? tx.error ?? new DOMException('No se guardaron los cambios.', 'AbortError'));
  }),options);
}

export function readBackupLocal(includeFiles = false) {
  return withDatabase(db => new Promise((resolve, reject) => {
    const tx = db.transaction(['journal','photos']);
    const journal = tx.objectStore('journal'), photos = tx.objectStore('photos');
    const state = journal.get('data'), revision = journal.get('backup-edit'), receipt = journal.get('backup-receipt');
    const count = photos.count();
    const keys = includeFiles ? photos.getAllKeys() : null;
    const values = includeFiles ? photos.getAll() : null;
    tx.oncomplete = () => resolve({
      journal:state.result??null, revision:revision.result??null, receipt:receipt.result??null,
      fileCount:count.result, files:keys?.result.map((id,i)=>[id,values.result[i]])??[]
    });
    tx.onabort = () => reject(tx.error);
  }));
}

export function readBackupBase(id) {
  return withDatabase(db => new Promise((resolve,reject) => {
    const read=db.transaction('journal').objectStore('journal').get('backup-base');
    read.onsuccess=()=>resolve(read.result?.id===id?read.result.snapshot:null);
    read.onerror=()=>reject(read.error);
  }));
}

// The Cloud receipt is independent of the diary. A restore additionally swaps all of
// the local journal and attachments in one transaction after checking the local edit.
export function commitBackup(expected, receipt, replacement = null, base = null) {
  return withDatabase((db, beginEdit) => new Promise((resolve,reject) => {
    const tx = db.transaction(['journal','photos'],'readwrite');
    const journal = tx.objectStore('journal'), photos = tx.objectStore('photos');
    let committed = false, failure = null;
    const before = journal.get('backup-receipt');
    const data = replacement && journal.get('data');
    const revision = replacement && journal.get('backup-edit');
    const photoKeys = replacement?.keep?.size ? photos.getAllKeys() : null;
    (photoKeys || revision || before).onsuccess = () => {
      try {
        if (JSON.stringify(before.result??null)!==JSON.stringify(expected.receipt)) return;
        if (replacement && ((revision.result??null)!==expected.revision ||
          JSON.stringify(data.result??null)!==JSON.stringify(expected.journal))) return;
        beginEdit();
        if (replacement) {
          const token = uid();
          if(photoKeys){
            for(const id of photoKeys.result)if(!replacement.keep.has(id))photos.delete(id);
          }else photos.clear();
          for(const file of replacement.files){
            const value=file.cloudFile?{cloudFile:file.cloudFile}:file.kind==='photo'?file.bytes:{bytes:file.bytes,mime:file.mime};
            photos.put(value,file.id);
          }
          journal.put(replacement.journal,'data');
          journal.put(token,'backup-edit');
          receipt=receipt&&{...receipt,localRevision:token};
        }
        if (receipt) journal.put(receipt,'backup-receipt');
        else journal.delete('backup-receipt');
        if(base&&receipt)journal.put({id:receipt.remoteId,snapshot:base},'backup-base');
        else journal.delete('backup-base');
        committed = true;
      } catch (error) { failure = error; tx.abort(); }
    };
    tx.oncomplete = () => resolve(committed);
    tx.onabort = () => reject(failure??tx.error);
  }));
}

function readAttachment(id) {
  return withDatabase(db => new Promise((resolve, reject) => {
    const req = db.transaction('photos').objectStore('photos').get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));
}

function cacheAttachment(cloudFile,bytes) {
  return withDatabase((db,beginEdit)=>new Promise((resolve,reject)=>{
    const tx=db.transaction('photos','readwrite'), photos=tx.objectStore('photos');
    const req=photos.get(cloudFile.file.id);
    let current=false;
    req.onsuccess=()=>{
      current=JSON.stringify(req.result?.cloudFile)===JSON.stringify(cloudFile);
      if(current){beginEdit();photos.put({cloudFile,bytes},cloudFile.file.id);}
    };
    tx.oncomplete=()=>resolve(current);
    tx.onabort=()=>reject(tx.error);
  }));
}

const photoLoads=new Map();
function loadAttachment(cloudFile) {
  const key=JSON.stringify(cloudFile);
  if(!photoLoads.has(key)){
    const load=async()=>{
      const {file,account}=cloudFile;
      const {bytes}=await materializeFile(file,hash=>downloadChunk(account,hash));
      const current=await cacheAttachment(cloudFile,bytes).catch(()=>true);
      return current?bytes:undefined;
    };
    photoLoads.set(key,load().catch(()=>undefined).finally(()=>photoLoads.delete(key)));
  }
  return photoLoads.get(key);
}

export async function readPhoto(id) {
  const value=await readAttachment(id);
  if(value?.cloudFile){
    const {kind,mime}=value.cloudFile.file;
    const bytes=value.bytes??await loadAttachment(value.cloudFile);
    if(bytes)return kind==='photo'?new Blob([bytes],{type:mime}):{bytes,mime};
    return;
  }
  return value instanceof ArrayBuffer?new Blob([value],{type:'image/jpeg'}):value;
}
export async function photoBlob(file) {
  const img = new Image();
  const url = URL.createObjectURL(file);
  try {
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
    const ratio = Math.min(1, 1440 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Foto ilegible')), 'image/jpeg', 0.83));
  } finally { URL.revokeObjectURL(url); }
}
