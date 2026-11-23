import test from 'node:test';
import assert from 'node:assert/strict';
import {calibrate} from './dist/adaptive.js';
import {addDays,dayKey,parseDay} from './dist/model.js';

const key='2026-11-23', profile={weightKg:80,heightCm:180,age:40,sex:'male',activity:'1.4'};
const date=i=>dayKey(addDays(parseDay(key),i));
function fixture(){
  const s={weights:{},food:{days:{}},history:[]};
  for(let i=-28;i<0;i++){
    s.weights[date(i)]=80;
    s.food.days[date(i)]={complete:true,entries:[{qty:2,nutrients:{kcal:1411}}]};
    s.history.push({day:date(i),activeKcal:200});
  }
  return s;
}
test('calibración usa solo días anteriores, resta ejercicio y no acumula correcciones',()=>{
  const s=fixture();
  const estimate=()=>calibrate(s,key,profile);
  assert.equal(estimate().offset,50);
  assert.equal(estimate().active,true);
  s.food.days[key]={complete:true,entries:[{qty:5,nutrients:{kcal:3600}}]};
  s.weights[key]=99;s.history.push({day:key,activeKcal:700});
  assert.equal(estimate().offset,50);
  s.history[0].activeKcal=null;
  assert.equal(estimate().offset,50);
  s.history[1].activeKcal=null;
  assert.equal(estimate().reason,'exercise');
  s.history[0].activeKcal=200;
  s.food.days[date(-2)].complete=false;
  assert.equal(estimate().meals,27);
  assert.equal(estimate().active,true);
  s.food.days[date(-3)].complete=false;
  assert.equal(estimate().active,false);
});
test('calibración detecta caída de peso, dispersión y cobertura por semana',()=>{
  const s=fixture();
  for(let i=-28;i<0;i++)s.weights[date(i)]=80-(i+14.5)*.02;
  assert.ok(Math.abs(calibrate(s,key,profile).offset-95.5)<=0.5);
  for(let i=-28;i<0;i++)s.weights[date(i)]+=i%2?3:-3;
  assert.equal(calibrate(s,key,profile).reason,'noise');
  for(let i=-28;i<-22;i++)delete s.weights[date(i)];
  assert.equal(calibrate(s,key,profile).active,false);
});
test('metas manuales, cambios de actividad y calorías desconocidas suspenden la calibración',()=>{
  const s=fixture();
  assert.equal(calibrate(s,key,{...profile,overrides:{kcal:2100}}).active,false);
  s.profileVersions=[{...profile,from:date(-40),activity:'1.6'},{...profile,from:date(-4)}];
  assert.equal(calibrate(s,key,profile).reason,'profile');
  s.food.days[date(-10)].entries[0].nutrients.kcal=null;
  assert.equal(calibrate(s,key,profile).meals,27);
});
