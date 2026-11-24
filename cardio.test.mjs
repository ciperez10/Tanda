import test from 'node:test';
import assert from 'node:assert/strict';
import {cardioAction,cardioDetails,cardioEnergy} from './dist/cardio.js';
import {nutritionDay} from './dist/profile.js';
import {markedDays} from './dist/habits.js';

test('velocidad observada, población y rangos publicados limitan la estimación',()=>{
  const km=mph=>mph*1.609344/2;
  assert.equal(cardioEnergy('runFlat',30,70,null,19,km(5)),276);
  assert.equal(cardioEnergy('runFlat',30,70,null,59,km(6)),305);
  assert.equal(cardioEnergy('walkFlat',30,70,null,40,km(3)),103);
  assert.equal(cardioEnergy('runFlat',30,70,null,40,km(5.4)),null);
  assert.equal(cardioEnergy('walkFlat',30,70,null,40,null),null);
  for(const age of [undefined,18,60]) {
    assert.equal(cardioEnergy('jog',30,70,null,age),null);
    assert.equal(cardioEnergy('jog',30,70,150,age),150);
  }
});

test('el gasto neto del trote descuenta el reposo y respeta las lecturas manuales',()=>{
  assert.equal(cardioEnergy('jog',30,70,null,40),239);
  assert.equal(cardioEnergy('jog',30,70,0),0);
  assert.equal(cardioEnergy('other',30,null,123),123);
  assert.equal(cardioEnergy('run',30,null,null),null);
  assert.equal(cardioEnergy('other',30,70,null),null);
});

test('guardar, reintentar y editar cardio actualiza una sola sesión y su día',async()=>{
  const state={profile:{age:40,from:'2026-01-01'},history:[],weights:{'2026-01-01':70},habits:[{id:'gym',days:[],omitted:['2026-01-02']}]};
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

test('caminadora guarda calorías activas, distancia, tiempo y elevación en la unidad elegida',async()=>{
  const day='2026-01-03',state={history:[],habits:[]};
  const api={state,change:async fn=>fn(state),close(){},render(){},pulse(){},toast(){}};
  const number=value=>({value:String(value),valueAsNumber:value});
  const fields={day:{value:day},activity:{value:'treadmill'},title:{value:''},minutes:number(28),
    km:number(3.5),energy:number(240),elevation:{value:''},elevationUnit:{value:'percent'}};
  const form={elements:fields,reportValidity:()=>true,dataset:{id:'caminadora',edit:'false'}};
  await cardioAction('cardio-save',{form},api);
  assert.equal(state.history.length,0);
  fields.elevation=number(0);
  await cardioAction('cardio-save',{form},api);
  const saved=state.history[0];
  assert.deepEqual([saved.name,saved.activeKcal,saved.cardio.km,saved.ms],['Caminadora',240,3.5,1680000]);
  assert.deepEqual(saved.cardio.elevation,{value:0,unit:'percent'});
  assert.match(cardioDetails(saved),/Inclinación<\/span><b>0 %/);
  form.dataset.edit='true';fields.elevation=number(65);fields.elevationUnit.value='m';
  await cardioAction('cardio-save',{form},api);
  assert.equal(state.history.length,1);
  assert.equal(nutritionDay(state,day).knownBurn,240);
  assert.match(cardioDetails(state.history[0]),/Elevación acumulada<\/span><b>65 m/);
});
