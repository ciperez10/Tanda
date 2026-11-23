import test from 'node:test';
import assert from 'node:assert/strict';
import {cardioAction,cardioEnergy} from './dist/cardio.js';
import {nutritionDay} from './dist/profile.js';
import {markedDays} from './dist/habits.js';

test('el gasto neto del trote descuenta el reposo y respeta las lecturas manuales',()=>{
  assert.equal(cardioEnergy('jog',30,70,null),239);
  assert.equal(cardioEnergy('jog',30,70,0),0);
  assert.equal(cardioEnergy('other',30,null,123),123);
  assert.equal(cardioEnergy('run',30,null,null),null);
  assert.equal(cardioEnergy('other',30,70,null),null);
});

test('guardar, reintentar y editar cardio actualiza una sola sesión y su día',async()=>{
  const state={history:[],weights:{'2026-01-01':70},habits:[{id:'gym',days:[],omitted:['2026-01-02']}]};
  const api={state,change:async fn=>fn(state),close(){},render(){},pulse(){},toast(){}};
  const fields={day:{value:'2026-01-02'},activity:{value:'jog'},title:{value:'Parque'},
    minutes:{valueAsNumber:30},km:{value:'4',valueAsNumber:4},energy:{value:''}};
  const form={elements:fields,reportValidity:()=>true,dataset:{id:'a',edit:'false'}};
  await cardioAction('cardio-save',{form},api);
  await cardioAction('cardio-save',{form},api);
  assert.equal(state.history.length,1);
  assert.equal(state.history[0].cardio.km,4);
  assert.equal(state.history[0].ms,1800000);
  assert.equal(nutritionDay(state,'2026-01-02').knownBurn,239);
  assert.ok(markedDays(state.habits[0],state.history).has('2026-01-02'));
  form.dataset.edit='true';fields.day.value='2026-01-03';fields.energy={value:'210',valueAsNumber:210};
  await cardioAction('cardio-save',{form},api);
  assert.equal(nutritionDay(state,'2026-01-02').knownBurn,0);
  assert.equal(nutritionDay(state,'2026-01-03').knownBurn,210);
});
