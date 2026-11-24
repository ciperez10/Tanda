import test from 'node:test';
import assert from 'node:assert/strict';
import {sheetContent} from './dist/dialogs.js';
import {initialState, makeExercise, startSession} from './dist/model.js';
import {routineSnapshot} from './dist/routine-editor.js';
import {release} from './dist/version.js';
import {page} from './dist/views.js';

const ui = {offline:'ready', frame:1};

test('Ajustes abre durante una sesión y muestra la versión y la opción de cancelación', () => {
  const state = initialState();
  startSession(state);
  const html = sheetContent(state, {kind:'settings'}, ui);
  assert.match(html, /id="sheet-title">Ajustes/);
  assert.ok(html.includes('Versión ' + release.version));
  assert.match(html, /Lista sin conexión/);
  assert.ok(html.includes('data-act="discard" data-id="' + state.active.id + '"'));
});

test('la revisión de configuración compara valores y conserva conflictos reales de las series', () => {
  const exercise = makeExercise('bodylunge', 'lbs');
  const same = {...exercise, notes:'', sets:exercise.sets.map(({done, ...set}) => ({done,...set}))};
  assert.equal(routineSnapshot(exercise), routineSnapshot(same));
  same.sets[0].reps++;
  assert.notEqual(routineSnapshot(exercise), routineSnapshot(same));
});

test('la sesión con una serie cronometrada ofrece un control visible para cancelarla', () => {
  const state = initialState();
  startSession(state);
  state.active.items[0].sets[0].began = Date.now();
  const html = page(state, 'sesion', null, ui);
  assert.ok(html.includes('data-act="discard" data-id="' + state.active.id + '"'));
  assert.match(html, /Cancelar entrenamiento/);
  assert.match(html, /Completar serie 1/);
  assert.match(html, /class="button small session-add-exercise" data-act="catalog" data-context="active"[^>]*>[\s\S]*?<span>Añadir ejercicio<\/span>/);
});
