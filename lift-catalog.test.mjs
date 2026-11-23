import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {illustrated,activeRate,activeMinutes,technique} from './dist/lift-catalog.js';
import {CATALOG,totals} from './dist/model.js';
import {photo} from './dist/ui.js';

test('las 13 referencias tienen ficha, técnica, foto offline y categoría energética',()=>{
  assert.equal(illustrated.size,13);
  for(const code of illustrated){
    assert.ok(CATALOG[code] && technique[code]);
    assert.ok(existsSync(new URL(photo(code),new URL('./dist/',import.meta.url))));
    assert.ok(activeRate(code,null,75)>0);
  }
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
