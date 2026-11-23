import { initialState } from './model.js';
let opened;
function database() {
  if (!opened) opened = new Promise((resolve, reject) => {
    const req = indexedDB.open('tanda-diario', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('journal');
      req.result.createObjectStore('photos');
    };
    req.onsuccess = () => { const db = req.result; db.onversionchange = () => { db.close(); opened = null; }; resolve(db); };
    req.onerror = () => { opened = null; reject(req.error); };
  });
  return opened;
}
export async function readState() {
  const db = await database();
  return new Promise((resolve, reject) => {
    const read = db.transaction('journal').objectStore('journal').get('data');
    read.onsuccess = () => resolve(read.result);
    read.onerror = () => reject(read.error);
  });
}
// Each edit reads the last committed version. Photos and their records commit together.
export async function changeState(edit) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['journal', 'photos'], 'readwrite');
    const journal = tx.objectStore('journal');
    const get = journal.get('data');
    let result, failure;
    get.onsuccess = () => {
      try {
        result = get.result || initialState();
        edit(result, tx.objectStore('photos'));
        journal.put(result, 'data');
      } catch (err) { failure = err; tx.abort(); }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(failure || tx.error || new Error('No se guardaron los cambios.'));
    tx.onerror = () => {};
  });
}
export async function readPhoto(id) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const req = db.transaction('photos').objectStore('photos').get(id);
    req.onsuccess = () => {
      const value = req.result;
      resolve(value instanceof ArrayBuffer ? new Blob([value], {type:'image/jpeg'}) : value);
    };
    req.onerror = () => reject(req.error);
  });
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
