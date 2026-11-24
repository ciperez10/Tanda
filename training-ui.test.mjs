import test from 'node:test';
import assert from 'node:assert/strict';
import {sheetContent} from './dist/dialogs.js';
import {beginSeries, completeBlock, configureBlocks, exerciseEnergy, finishSession, initialState, makeExercise, moveBlock, setGroup, startSession, toggleSet, totals} from './dist/model.js';
import {routineSnapshot} from './dist/routine-editor.js';
import {exampleBlocks} from './dist/series-blocks.js';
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

test('dos series por bloques conservan su ritmo y excluyen las pausas del tiempo activo', () => {
  const state=initialState(), curl=makeExercise('curl','kg');
  state.routine.items=[curl];
  for(const set of curl.sets)set.kg=10;
  assert.equal(configureBlocks(curl,exampleBlocks,2),true);
  assert.deepEqual(curl.sets.map(set=>set.reps),[25,25]);
  startSession(state,1000);
  const workout=state.active, item=workout.items[0];
  let now=2000;
  for(const [index,set] of item.sets.entries()){
    for(const [blockIndex,block] of set.blocks.entries()){
      assert.equal(beginSeries(workout,set,now),true);
      now+=2000;
      assert.equal(completeBlock(workout,item,set,blockIndex,now),true);
      if(blockIndex<set.blocks.length-1){
        assert.equal(set.done,false);
        assert.equal(totals(workout,80).sets,index);
        assert.equal(workout.restEnd,now+block.rest*1000);
        assert.equal(beginSeries(workout,set,now),false);
        assert.equal(completeBlock(workout,item,set,blockIndex,now),false);
        now=workout.restEnd;
      }else{
        assert.equal(set.done,true);
        assert.equal(set.blockMs,10000);
        assert.equal(workout.restEnd,now+item.rest*1000);
        now=workout.restEnd;
      }
    }
  }
  assert.equal(exerciseEnergy(item,80).minutes,20000/60000);
  assert.equal(totals(workout,80).volume,500);
  workout.ended=now;
  finishSession(state,workout.id);
  assert.equal(state.history[0].sets,2);
  assert.deepEqual(state.history[0].items[0].sets[0].blocks,exampleBlocks);
  assert.deepEqual(state.routine.items[0].sets[0].blocks,exampleBlocks);
  assert.equal(state.routine.items[0].sets[0].blockMs,undefined);
  assert.match(page(state,'registro',workout.id,ui),/Por bloques · 10 kg × 25 rep. · 3 rep. \+ 10 s de pausa/);
});

test('configurar bloques durante una sesión conserva la serie hecha y el cronómetro en curso', () => {
  const state=initialState();
  startSession(state,1000);
  const a=state.active, item=a.items[0];
  const [done,running,pending]=item.sets;
  assert.equal(toggleSet(a,item,done,2000),true);
  assert.equal(beginSeries(a,running,a.restEnd),true);
  const began=running.began;
  assert.equal(configureBlocks(item,exampleBlocks,2),true);
  assert.deepEqual(item.sets.slice(0,3),[done,running,pending]);
  assert.equal(done.done,true);
  assert.equal(running.began,began);
  assert.equal(running.blocks,undefined);
  assert.deepEqual(item.sets.slice(2).map(set=>set.reps),[25,25]);
});

test('el orden mueve la superserie junta y permite reordenar o cambiar sus integrantes', () => {
  const state=initialState(), plan=state.routine;
  const [first,second,third]=plan.items, fourth=makeExercise('curl','kg');
  plan.items.push(fourth);
  assert.equal(setGroup(plan,undefined,[first.id,third.id]),true);
  assert.deepEqual(plan.items,[first,third,second,fourth]);
  assert.match(page(state,'entrenar',null,ui),/Superserie 1 · 2 ejercicios/);
  assert.equal(moveBlock(plan,first.id,1),true);
  assert.deepEqual(plan.items,[second,first,third,fourth]);
  assert.equal(moveBlock(plan,third.id,-1,true),true);
  assert.deepEqual(plan.items,[second,third,first,fourth]);
  assert.equal(setGroup(plan,third.id,[first.id,fourth.id]),true);
  assert.equal(third.group,null);
  assert.equal(first.group,fourth.group);
  startSession(state,1000);
  const workout=state.active, [, , one,two]=workout.items;
  workout.selected=one.id;
  assert.match(page(state,'sesion',null,ui),/Superserie 1 · 1 de 2/);
  assert.equal(toggleSet(workout,one,one.sets[0],2000),true);
  assert.equal(workout.selected,two.id);
  assert.equal(workout.restEnd,null);
  assert.equal(toggleSet(workout,two,two.sets[0],4000),true);
  assert.equal(workout.selected,one.id);
  assert.equal(workout.restEnd,4000+two.rest*1000);
});
