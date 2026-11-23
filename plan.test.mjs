import assert from 'node:assert/strict';
import test from 'node:test';
import {nutritionDay} from './dist/profile.js';

test('la solución reproduce el cambio de peso del modelo con ingesta constante desde el inicio',()=>{
  const from='2026-11-23', deadline='2027-11-23';
  const profile={from,age:40,heightCm:180,weightKg:80,goalKg:75,activity:'1.4',sex:'male',deadline};
  const s={profile,weights:{'2027-02-01':79}};
  const first=nutritionDay(s,from), later=nutritionDay(s,'2027-02-01');
  const predictedKg=80+(first.base-first.maintenance)/22*(1-Math.exp(-365*22/9100));
  assert.ok(Math.abs(predictedKg-75)<1e-8);
  assert.equal(first.base,later.base);
  assert.ok(later.maintenance<first.maintenance);
});

const day='2026-11-23';
const adult={from:day, age:40, heightCm:180, weightKg:80, activity:'1.4', sex:'male'};
const evaluate=(profile,state={})=>nutritionDay({profile,...state},day);

test('el gasto puede consultarse con plan pendiente, vencido o manual',()=>{
  for(const details of [{},{goalKg:78},{goalKg:78,deadline:'2026-10-01'},{overrides:{kcal:2000}}]){
    const t=evaluate({...adult,...details});
    assert.equal(t.rest,1730);
    assert.equal(t.maintenance,2422);
    assert.equal(t.kcal,details.overrides?2000:null);
  }
  const incomplete=evaluate({...adult,activity:null});
  assert.equal(incomplete.rest,1730);
  assert.equal(incomplete.kcal,null);
});

test('metas opuestas ajustan la comida y suman la actividad registrada una vez',()=>{
  for(const goalKg of [78,82]){
    const t=evaluate({...adult,goalKg,deadline:'2027-05-23'},{history:[{day,activeKcal:210}]});
    assert.equal(Math.sign(t.base-t.maintenance),Math.sign(goalKg-adult.weightKg));
    assert.equal(t.kcal,Math.round(t.base+210));
  }
});

test('un plazo exigente conserva la fecha y muestra calorías y ritmo proyectado',()=>{
  for(const goalKg of [84]){
    const p={...adult,goalKg,deadline:'2026-11-30'}, t=evaluate(p);
    assert.ok(t.kcal>=t.rest);
    assert.ok(t.limited);
    assert.ok(t.requestedWeeklyLb>t.projectedWeeklyLb);
    const expected=Math.abs(t.base-t.maintenance)/22*(-Math.expm1(-7*22/9100))*2.20462262185;
    assert.ok(Math.abs(t.projectedWeeklyLb-expected)<1e-9);
    assert.equal(p.deadline,'2026-11-30');
  }
});

test('el ritmo de la captura muestra una meta diaria sin mover el 10 de enero',()=>{
  const p={...adult,goalKg:adult.weightKg-1.57/2.20462262185*48/7,deadline:'2027-01-10'};
  const t=evaluate(p);
  assert.ok(Math.abs(t.requestedWeeklyLb-1.57)<1e-9);
  assert.ok(t.base<1730 && t.base>1000);
  assert.ok(t.deficit>750);
  assert.equal(t.limited,false);
  assert.ok(Math.abs(t.projectedWeeklyLb-1.57)<1e-9);
  for(const daysLater of ['2027-01-12','2027-01-15']){
    assert.ok(evaluate({...p,deadline:daysLater}).base>t.base);
  }
  const extreme=evaluate({...p,deadline:'2026-11-30'});
  assert.equal(extreme.kcal,null);
  assert.equal(extreme.lowIntake,true);
});

test('el último pesaje cambia el gasto desde su fecha y alcanzar el objetivo detiene el ajuste',()=>{
  const p={...adult,goalKg:78,deadline:'2027-05-23'};
  const s={profile:p,weights:{'2026-12-12':78}};
  assert.equal(nutritionDay(s,day).rest,1730);
  const reached=nutritionDay(s,'2026-12-12');
  assert.equal(reached.rest,1710);
  assert.equal(reached.deficit,0);
  assert.equal(reached.base,reached.maintenance);
});
