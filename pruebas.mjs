import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dayKey, finishSession, fromKg, grouped, inKg, initialState, moveBlock, parseDay, setGroup, startSession, toggleSet, totals } from './dist/model.js';
import { addRule, due, habitStreak, markedDays, newHabit, succeeded, toggleHabit } from './dist/habits.js';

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
