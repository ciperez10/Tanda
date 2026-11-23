import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {illustrated,photographedExercises,activeRate,activeMinutes,technique} from './dist/lift-catalog.js';
import {CATALOG,dayKey,finishSession,initialState,makeExercise,startSession,toggleSet,totals,trackingMode} from './dist/model.js';
import {photo} from './dist/ui.js';
import {nutritionDay} from './dist/profile.js';

test('las 30 referencias tienen ficha, técnica, foto offline y categoría energética',()=>{
  assert.equal(illustrated.size,30);
  for(const code of illustrated){
    assert.ok(CATALOG[code] && technique[code]);
    assert.ok(existsSync(new URL(photo(code),new URL('./dist/',import.meta.url))));
    assert.ok(activeRate(code,null,75)>0);
  }
});

test('las fichas nuevas tienen técnica y dos fotos locales del ejercicio correcto',()=>{
  const codes=Object.keys(photographedExercises);
  assert.equal(codes.length,20);
  for (const code of codes) {
    assert.equal(CATALOG[code],photographedExercises[code]);
    assert.ok(technique[code]);
    for (const position of [1,2]) {
      assert.ok(existsSync(new URL(photo(code,position),new URL('./dist/',import.meta.url))), code);
    }
  }
});

test('la bicicleta y la cinta entran a la rutina como un bloque de tiempo libre',()=>{
  for (const code of ['stationarybike','treadmill']) {
    const exercise=makeExercise(code,'lbs');
    assert.equal(trackingMode(exercise),'time');
    assert.equal(exercise.sets.length,1);
    assert.equal(exercise.rest,0);
    assert.equal(exercise.sets[0].targetSeconds,undefined);
  }
  assert.ok(activeRate('stationarybike',null,75)>0);
  assert.equal(activeRate('treadmill',null,75),null);
});
test('energía de fuerza: peso real, minutos de movimiento y prioridad de la tasa personal',()=>{
  const x={code:'bench',sets:[{done:true,began:10000,finished:70000,kg:20,reps:8},{done:true,began:220000,finished:280000,kg:20,reps:8}]};
  const w={started:0,ended:300000,items:[x]};
  assert.equal(activeMinutes(x),2);
  assert.equal(totals(w,80).activeKcal,7);
  assert.equal(totals(w,null).activeKcal,null);
  x.minutes=5;x.definition={rate:6};
  assert.equal(totals(w,null).activeKcal,30);
  delete x.minutes;delete x.sets[0].began;
  assert.equal(totals(w,80).activeKcal,null);
});

test('las series de tiempo y solo carga se guardan sin convertirlas en volumen',()=>{
  const timed={code:'bench',tracking:'time',rest:0,sets:[{id:'time',done:false}]};
  const load={code:'row',tracking:'load',rest:0,sets:[{id:'load',kg:20,done:false}]};
  const workout={started:0,ended:130000,items:[timed,load]};
  assert.equal(toggleSet(workout,timed,timed.sets[0],60000),false);
  timed.sets[0].began=1000;
  assert.equal(toggleSet(workout,timed,timed.sets[0],61000),true);
  assert.equal(toggleSet(workout,load,load.sets[0],120000),true);
  const summary=totals(workout,80);
  assert.equal(summary.sets,2);
  assert.equal(summary.volume,0);
  assert.equal(summary.activeKcal,null);
  assert.equal(activeMinutes(timed),1);
});

test('las calorías manuales, incluido cero, sustituyen la estimación en Comida',()=>{
  const state=initialState(), now=Date.now(), key=dayKey(new Date(now));
  state.weights={[key]:80};
  state.profile={from:key,overrides:{kcal:2000}};
  startSession(state,now-120000);
  const workout=state.active, item=workout.items[0], set=item.sets[0];
  set.began=now-90000;
  toggleSet(workout,item,set,now-10000);
  workout.ended=now;
  assert.ok(totals(workout,80).activeKcal>0);
  workout.manualKcal=0;
  assert.equal(totals(workout,80).activeKcal,0);
  workout.manualKcal=83;
  finishSession(state,workout.id);
  assert.equal(state.history[0].kcalSource,'manual');
  assert.equal(nutritionDay(state,key).kcal,2083);
});
