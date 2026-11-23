import assert from 'node:assert/strict';
import test from 'node:test';
import {exerciseRecommendation} from './dist/progression.js';
import {inKg} from './dist/model.js';

const set=(kg,reps=12,type='normal',done=true)=>({kg,reps,type,done});
const item={code:'goblet',sets:[set(0),set(0),set(0)]};
const row=(day,sets)=>({day,ended:Date.parse(day),items:[{code:'goblet',sets}]});
const three=(kg,reps=12)=>[set(kg,reps),set(kg,reps),set(kg,reps)];
const state=(a,b,inc=1)=>({history:[row('2026-11-23',b),row('2026-11-20',a)],strengthTraining:{goblet:{incrementKg:inc}}});

test('faltan datos útiles: no asigna cargas a partir de la plantilla o calentamientos',()=>{
  const s=state([set(21,5,'warm')],[set(30,8,'fail'),set(30,8,'drop'),set(20,8,'normal',false)]);
  const r=exerciseRecommendation(s,item);
  assert.equal(r.kg,null);assert.equal(r.applicable,false);
  assert.equal(exerciseRecommendation(state([],three(0)),item).kg,null);
});
test('dos sesiones completas permiten un solo incremento real en kg o libras',()=>{
  const kg=inKg(35,'lbs'),step=inKg(2.5,'lbs'),s=state(three(kg),[set(kg*2,1,'fail'),...three(kg)],step);
  const r=exerciseRecommendation(s,item);
  assert.equal(r.kg,kg+step);assert.equal(r.reps,8);assert.equal(r.sets,3);
  s.history[0].day=s.history[1].day;
  assert.equal(exerciseRecommendation(s,item).kg,kg);
});
test('un récord aislado, menor rendimiento o una sesión con pocas series no activa más peso',()=>{
  assert.equal(exerciseRecommendation(state(three(20,9),three(20)),item).kg,20);
  const flat=exerciseRecommendation(state(three(20),three(20,7)),item);
  assert.equal(flat.kg,20);assert.equal(flat.reps,7);
  assert.equal(exerciseRecommendation(state(three(20),[set(20,12)]),item).sets,1);
  assert.equal(exerciseRecommendation(state(three(20),[set(20),set(22)]),item).applicable,false);
});
test('equipo, objetivo y foco de trabajo modifican los siguientes pasos',()=>{
  assert.equal(exerciseRecommendation(state(three(20),three(20),5),item).kg,20);
  const s=state(three(20),three(20),2);
  s.strengthGoals={goblet:{kg:21,reps:12}};
  assert.equal(exerciseRecommendation(s,item).kg,20);
  s.strengthGoals.goblet.kg=22;
  assert.equal(exerciseRecommendation(s,item).kg,22);
  s.strengthTraining.goblet.focus='muscle';
  assert.deepEqual([exerciseRecommendation(s,item).kg,exerciseRecommendation(s,item).sets],[20,4]);
  s.strengthTraining.goblet.focus='strength';
  assert.equal(exerciseRecommendation(s,item).reps,4);
});
test('el trabajo de peso corporal conserva los cero kg externos registrados',()=>{
  const s=state(three(0,8),three(0,8));
  for(const w of s.history)w.items[0].code='pushup';
  const r=exerciseRecommendation(s,{...item,code:'pushup'});assert.equal(r.kg,0);assert.equal(r.reps,9);
});

test('guía en sesión: distingue series previas, objetivo y ausencia de historial',async()=>{
  const {sessionGuidance}=await import('./dist/views.js');
  const active={...item,unit:'kg'};
  const html=sessionGuidance(state(three(20),[set(10,6,'warm'),...three(20)]),active);
  assert.match(html,/Calentamiento · 10 kg × 6/);
  assert.match(html,/3 series de 8 rep. · 21 kg/);
  assert.match(sessionGuidance({history:[]},active),/Primer registro.*3 series de 8 rep\. · elige una carga cómoda/s);
  assert.match(sessionGuidance(state([], [set(20),set(22)]),active),/Repite las cargas/);
});
