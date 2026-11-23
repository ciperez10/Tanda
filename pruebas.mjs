import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dayKey, finishSession, fromKg, grouped, inKg, initialState, moveBlock, parseDay, setGroup, startSession, toggleSet, totals } from './dist/model.js';
import { addRule, due, habitStreak, markedDays, newHabit, succeeded, toggleHabit } from './dist/habits.js';
import { foodRing } from './dist/food.js';
import { bodyMassIndex, nutritionDay, weightAverage } from './dist/profile.js';
import { reviewWeeks, exerciseHistory, exerciseProgress } from './dist/trends.js';
import { gramsPerServing } from './dist/food.js';

test('la revisión incluye solo días confirmados en la media y cada fecha de gimnasio una vez',()=>{
  const s=initialState(),day='2026-11-23';
  const entry=kcal=>({qty:1,nutrients:{kcal}});
  s.history=[{day},{day}];s.weights={'2026-11-22':81,'2026-11-23':79,'2026-11-24':90};
  s.food={days:{'2026-11-21':{entries:[entry(450)]},'2026-11-22':{complete:true,entries:[entry(1800)]},[day]:{complete:true,entries:[entry(2000)]}}};
  const w=reviewWeeks(s,day).at(-1);
  assert.deepEqual([w.mean,w.meanKcal,w.complete,w.partial,w.gymDays],[80,1900,2,1,1]);
  s.food.days[day].complete=false;
  assert.equal(reviewWeeks(s,day).at(-1).meanKcal,1800);
});

test('convierte por masa declarada y conserva raciones antiguas sin inferir densidad',()=>{
  assert.equal(gramsPerServing({serving:'40 g'}),40);
  assert.equal(65/gramsPerServing({serving:'1 taza',grams:40})*160,260);
  assert.equal(gramsPerServing({serving:'40 ml'}),null);
});

test('la meta de fuerza exige peso y repeticiones en la misma serie',()=>{
  const s=initialState();s.strengthGoals={a:{kg:20,reps:10}};
  const w=(day,sets)=>({day,ended:Date.parse(day),items:[{code:'a',sets}]});
  s.history=[w('2026-11-23',[{kg:20,reps:10}]),w('2026-11-22',[{kg:30,reps:5},{kg:10,reps:10}])];
  assert.deepEqual(exerciseHistory(s,'a').map(r=>r.volume),[250,200]);
  assert.match(exerciseProgress(s,'a'),/Alcanzada/);
  s.history.shift();assert.match(exerciseProgress(s,'a'),/Pendiente/);
});

test('IMC y media semanal solo usan medidas disponibles al día seleccionado',()=>{
  assert.equal(bodyMassIndex(81,180),25);
  assert.equal(bodyMassIndex(81,null),null);
  assert.deepEqual(weightAverage({'2026-11-16':88,'2026-11-17':80,'2026-11-23':82,'2026-11-24':95},'2026-11-23'),{count:2,kg:81});
  assert.deepEqual(weightAverage({},'2026-11-23'),{count:0,kg:null});
});

test('desglose de mantenimiento y actividad conocida con una sesión incompleta',()=>{
  const day='2026-11-23',profile={from:day,sex:'male',weightKg:80,goalKg:80,heightCm:180,age:40,activity:'1.4'};
  const s={profile,history:[{day,activeKcal:120},{day,activeKcal:null}]};
  const t=nutritionDay(s,day);
  assert.equal(t.rest,1730);assert.equal(t.base,2422);assert.equal(t.deficit,0);
  assert.equal(t.kcal,2542);assert.equal(t.burned,null);assert.equal(t.knownBurn,120);
  profile.age=19;assert.equal(nutritionDay(s,day).kcal,null);
});

test('el anillo diario distingue los límites y los datos pendientes',()=>{
  const ring=(kcal,goal=2000)=>foodRing([{qty:1,nutrients:{kcal}}],goal);
  assert.equal(foodRing([],2000),'empty');
  assert.equal(ring(2100),'green');
  assert.equal(ring(2101),'yellow');
  assert.equal(ring(2200),'yellow');
  assert.equal(ring(2201),'red');
  assert.equal(ring(null),'unknown');
  assert.equal(ring(2100,null),'unknown');
});

test('la meta vigente por fecha suma cada sesión y respeta las metas personales anteriores',()=>{
  const s=initialState();
  const first='2026-11-15', second='2026-11-23';
  s.profileVersions=[{from:first,overrides:{kcal:2100,protein:110}},{from:second,overrides:{kcal:2000,protein:120}}];
  s.history=[{day:first,activeKcal:180},{day:second,activeKcal:25},{day:second,activeKcal:75}];
  assert.equal(nutritionDay(s,first).kcal,2280);
  assert.equal(nutritionDay(s,first).protein,110);
  assert.equal(nutritionDay(s,second).kcal,2100);
  s.history.pop();
  assert.equal(nutritionDay(s,second).kcal,2025);
});

test('el volumen suma solo repeticiones completadas en una unidad común',()=>{
  const s=initialState();startSession(s,1000);
  const a=s.active,[x,y]=a.items;
  Object.assign(x.sets[0],{kg:inKg(20,'lbs'),reps:8,done:true});
  Object.assign(y.sets[0],{kg:10,reps:6,done:true});
  Object.assign(y.sets[1],{kg:50,reps:10,done:false});
  Object.assign(a,{ended:721000,pausedMs:120000});
  const m=totals(a,70);
  assert.equal(m.volume,20*.45359237*8+60);assert.equal(m.ms,600000);assert.equal(m.sets,2);assert.equal(m.kcal,null);
  assert.equal(fromKg(inKg(20,'lbs'),'lbs'),20);
  finishSession(s,a.id);finishSession(s,a.id);
  assert.equal(s.history.length,1);assert.equal(s.history[0].items.length,2);
  assert.ok(s.routine.items.every(item=>item.sets.every(set=>!set.done)));
});
test('las superseries permanecen juntas, alternan y descansan al completar la ronda',()=>{
  const s=initialState();startSession(s);const a=s.active;
  const [x,y,z]=a.items;
  setGroup(a,x.id,[x.id,z.id]);assert.deepEqual(a.items.map(v=>v.id),[x.id,z.id,y.id]);
  moveBlock(a,x.id,1);assert.deepEqual(a.items.map(v=>v.id),[y.id,x.id,z.id]);
  assert.equal(grouped(a.items).length,2);
  assert.ok(toggleSet(a,x,x.sets[0],1000));assert.equal(a.selected,z.id);assert.equal(a.restEnd,null);
  assert.ok(toggleSet(a,z,z.sets[0],1000));assert.equal(a.restEnd,91000);
  toggleSet(a,z,z.sets[0],1100);assert.equal(a.restEnd,null);
  x.sets[1].reps=null;assert.equal(toggleSet(a,x,x.sets[1]),false);
});
test('un día de gimnasio con dos sesiones se puede marcar y anular una vez',()=>{
  const h=initialState().habits[0],key=dayKey(new Date()),log=[{day:key},{day:key}];
  assert.equal(markedDays(h,log).size,1);toggleHabit(h,log,key);assert.equal(markedDays(h,log).size,0);
  toggleHabit(h,log,key);assert.equal(markedDays(h,log).size,1);
});
test('rachas, incidencias y repeticiones usan días locales',()=>{
  const start='2024-03-04', h=newHabit(start);h.rules=[{from:start,mode:'weekdays',values:[1,3,5]}];
  assert.ok(due(h,'2024-03-06'));assert.equal(due(h,'2024-03-05'),false);
  for(const k of [start,'2024-03-06','2024-03-08'])toggleHabit(h,[],k);
  assert.deepEqual(habitStreak(h,markedDays(h,[]),'2024-03-10'),{current:3,best:3});
  assert.deepEqual(habitStreak(h,markedDays(h,[]),'2024-03-12'),{current:0,best:3});
  const bad=newHabit(start);bad.type='bad';assert.ok(succeeded(bad,markedDays(bad,[]),start));
  toggleHabit(bad,[],start);assert.equal(succeeded(bad,markedDays(bad,[]),start),false);
  toggleHabit(bad,[],start);assert.ok(succeeded(bad,markedDays(bad,[]),start));
  addRule(h,{mode:'interval',n:3},'2024-03-12');assert.ok(due(h,'2024-03-15'));assert.equal(due(h,'2024-03-14'),false);assert.ok(due(h,'2024-03-06'));
  addRule(h,{mode:'monthdays',values:[29]},'2024-03-21');assert.ok(due(h,'2024-03-29'));assert.equal(due(h,'2024-03-28'),false);
  assert.equal(dayKey(addDays(parseDay('2024-02-28'),1)),'2024-02-29');
});
