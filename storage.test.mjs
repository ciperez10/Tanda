import test from 'node:test';
import assert from 'node:assert/strict';
import {changeState, readState} from './dist/db.js';

test('recupera el diario tras un cierre y repite solo las ediciones que admiten reintento', async t => {
  let stored = {notes: '', food: ['Desayuno']};
  const connections = [];
  let abortWrite = false;
  const previous = globalThis.indexedDB;
  globalThis.indexedDB = {
    open() {
      const request = {};
      const db = {
        closed: false,
        close() { this.closed = true; },
        transaction() {
          if (this.closed) throw new DOMException('Conexión cerrada', 'InvalidStateError');
          const tx = {
            objectStore() {
              return {
                get() {
                  const read = {result: structuredClone(stored)};
                  queueMicrotask(() => read.onsuccess());
                  return read;
                },
                put(data) {
                  queueMicrotask(() => {
                    if (abortWrite) {
                      abortWrite = false;
                      tx.error = new DOMException('Escritura interrumpida', 'UnknownError');
                      tx.onabort();
                    } else {
                      stored = structuredClone(data);
                      tx.oncomplete();
                    }
                  });
                }
              };
            }
          };
          return tx;
        }
      };
      connections.push(db);
      queueMicrotask(() => {
        request.result = db;
        request.onsuccess();
      });
      return request;
    }
  };
  t.after(() => { globalThis.indexedDB = previous; });

  assert.deepEqual(await readState(), stored);
  connections[0].close();
  await changeState(s => { s.notes = 'Descanso de 60 segundos'; });
  assert.equal(connections.length, 2);
  assert.equal(stored.notes, 'Descanso de 60 segundos');

  abortWrite = true;
  let edits = 0;
  const edit = s => { edits++; s.notes = 'Carga de 12,5 lb'; };
  await assert.rejects(changeState(edit), {name: 'UnknownError'});
  assert.equal(edits, 1);
  assert.equal(stored.notes, 'Descanso de 60 segundos');

  edits = 0;
  abortWrite = true;
  await changeState(edit, {retryAfterEdit: true});
  assert.equal(edits, 2);
  assert.deepEqual(await readState(), {notes: 'Carga de 12,5 lb', food: ['Desayuno']});
});
