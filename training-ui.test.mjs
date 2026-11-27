import test from 'node:test';
import assert from 'node:assert/strict';
import {sheetContent} from './dist/dialogs.js';
import {beginSeries, completeBlock, configureBlocks, configureTracking, exerciseEnergy, finishSession, initialState, makeExercise, moveBlock, roundRest, setGroup, startSession, toggleSet, totals, trackingMode} from './dist/model.js';
import {routineSnapshot} from './dist/routine-editor.js';
import {copyFirstSeriesValue,exampleBlocks} from './dist/series-blocks.js';
import {release} from './dist/version.js';
import {page} from './dist/views.js';
import {adjustedTime,correctRecordedExercise,editRecordedWorkout} from './dist/record-editor.js';

const ui = {offline:'ready'};

test('un entrenamiento antiguo abre sus series y estadísticas sin ficha ni hora guardadas',()=>{
  const state=initialState(), {definition,...item}=makeExercise('bench','lbs');
  Object.assign(item,{code:'old-gym-exercise',name:'Remo anterior',sets:[{...item.sets[0],done:true,kg:10,reps:8}]});
  const record={id:'legacy-workout',day:'2026-11-24',name:'Mi sesión anterior',sets:1,items:[item]};
  state.history=[record];
  const detail=page(state,'registro',record.id,ui);
  assert.match(detail,/24 de noviembre de 2026/);
  assert.match(detail,/<strong>Remo anterior<\/strong>/);
  assert.match(detail,/aria-label="Sin imagen"/);
  assert.match(detail,/<li>22\.05 lbs × 8 rep\.<\/li>/);
  assert.match(detail,/Duración<\/span><\/dt><dd>Sin registrar<\/dd>/);
  const stats=sheetContent(state,{kind:'exercise-stats',code:item.code,tab:'history',period:'all',today:record.day},ui);
  assert.match(stats,/id="sheet-title">Remo anterior<\/h2>/);
});

test('Ajustes abre durante una sesión y muestra la versión y la opción de cancelación', () => {
  const state = initialState();
  startSession(state);
  const html = sheetContent(state, {kind:'settings'}, ui);
  assert.match(html, /id="sheet-title">Ajustes/);
  assert.ok(html.includes('Versión ' + release.version));
  assert.match(html, /Lista sin conexión/);
  assert.ok(html.includes('data-act="discard" data-id="' + state.active.id + '"'));
});

test('el registro y el descanso se eligen sin abrir las preferencias y las estadísticas conservan sus dos pestañas',()=>{
  const state=initialState();
  const item=state.routine.items[0], code=item.code;
  state.strengthGoals={[code]:{kg:25,reps:10}};
  for(const tab of ['summary','history']){
    const stats=sheetContent(state,{kind:'exercise-stats',code,tab,period:'month'},ui);
    const values=[...stats.matchAll(/data-act="exercise-stats-tab" data-value="([^"]+)"/g)].map(match=>match[1]);
    assert.deepEqual(values,['summary','history']);
    assert.doesNotMatch(stats,/Guía|Objetivo y equipo|Meta de fuerza|strength-save|exercise-preferences/);
  }
  const routine=sheetContent(state,{kind:'preview',context:'routine',id:item.id},ui);
  assert.doesNotMatch(routine,/<summary>.*[Tt]écnica/);
  assert.ok(routine.indexOf('name="tracking"')<routine.indexOf('<legend>Series</legend>'));
  assert.match(routine,/option value="blocks"[^>]*>Por bloques/);
  assert.match(routine,/name="rest"/);
  assert.doesNotMatch(routine,/name="equipment"|name="rangeOfMotion"|exercise-preferences/);
  startSession(state);
  const settings=sheetContent(state,{kind:'more',context:'active',id:state.active.items[0].id},ui);
  assert.match(settings,/data-active-tracking/);
  assert.match(settings,/data-act="rest-config"/);
  assert.doesNotMatch(settings,/exercise-preferences|exercise-conditions/);
  assert.doesNotMatch(settings,/<summary>.*[Tt]écnica/);
});

test('la primera serie propone sus valores solo a series pendientes con el mismo patrón',()=>{
  const item=makeExercise('bench','kg');
  const first=item.sets[0], pending=item.sets[1], separate=item.sets[2];
  separate.kg=15;
  const done={...pending,id:'done',done:true}, begun={...pending,id:'begun',began:100}, warm={...pending,id:'warm',type:'warm'};
  item.sets.push(done,begun,warm);
  assert.deepEqual(copyFirstSeriesValue(item,first,'kg',0,20),[pending]);
  assert.deepEqual(item.sets.map(set=>set.kg),[0,20,15,0,0,0]);
  assert.deepEqual(copyFirstSeriesValue(item,pending,'kg',20,30),[]);
  assert.equal(configureTracking(item,'reps'),false);
  assert.equal(trackingMode(item),'load-reps');
  assert.equal(trackingMode(makeExercise('pushup','kg')),'reps');
  assert.equal(trackingMode(makeExercise('plank','kg')),'time');
});

test('Añadir ejercicio ordena por sesiones realizadas y cuenta cada ejercicio una vez por sesión',()=>{
  const state=initialState();
  const item=(code,sets)=>({code,sets});
  const done={done:true}, pending={done:false};
  state.history=[
    {items:[item('bench',[done,done]),item('bench',[done]),item('dips',[pending]),item('cablecurl',[done])]},
    {items:[item('bench',[{reps:8}]),item('treadmill',[done])]},
    {items:[item('bench',[done])]},
    {kind:'cardio',cardio:{activity:'treadmill'},items:[]}
  ];
  const catalog=sheetContent(state,{kind:'catalog',context:'routine'},ui);
  const rows=[...catalog.matchAll(/data-act="choose-exercise" data-value="([^"]+)"[^>]*>\s*.*?<small>([^<]*)<\/small>/gs)];
  assert.deepEqual(rows.slice(0,3).map(([,code])=>code),['bench','treadmill','cablecurl']);
  assert.match(rows[0][2],/^3 sesiones/);
  assert.match(rows[1][2],/^2 sesiones/);
  assert.match(rows[2][2],/^1 sesión/);
  assert.doesNotMatch(rows.find(([,code])=>code==='dips')[2],/sesión/);
  assert.match(catalog,/data-act="catalog-filters" aria-controls="catalog-equipment-filter" aria-expanded="false"/);
  assert.match(catalog,/id="catalog-equipment-filter" class="field-label" hidden/);
  assert.match(catalog,/data-catalog-count hidden><\/p>/);
});

test('la revisión de configuración compara valores y conserva conflictos reales de las series', () => {
  const exercise = makeExercise('bodylunge', 'lbs');
  const same = {...exercise, notes:'', sets:exercise.sets.map(({done, ...set}) => ({done,...set}))};
  assert.equal(routineSnapshot(exercise), routineSnapshot(same));
  same.sets[0].reps++;
  assert.notEqual(routineSnapshot(exercise), routineSnapshot(same));
});

test('la sesión activa reúne las series y deja el orden y las adiciones en Cambiar ejercicio', () => {
  const state = initialState();
  startSession(state);
  state.active.items[0].sets[0].began = Date.now();
  const html = page(state, 'sesion', null, ui);
  assert.ok(html.includes('data-act="discard" data-id="' + state.active.id + '"'));
  assert.match(html, /Cancelar entrenamiento/);
  assert.match(html, /Completar serie 1/);
  assert.match(html, /data-act="session-exercises"[^>]*>[\s\S]*?Cambiar ejercicio/);
  assert.match(html, /<span>Peso \(lbs\)<\/span><span>Rep\.<\/span>/);
  assert.doesNotMatch(html, /Tiempo activo|data-elapsed|data-series-timer|data-act="exercise-move"|Ejercicio 1 de|Añadir ejercicio/);
  const picker=sheetContent(state,{kind:'session-exercises',context:'active',sessionId:state.active.id},ui);
  assert.match(picker,/data-act="catalog" data-context="active"/);
  assert.match(picker,/Orden y superseries/);
  assert.ok(picker.includes(`data-id="${state.active.items[0].id}" aria-current="true"`));
});

test('el temporizador de una serie de tiempo sigue disponible durante la serie',()=>{
  const state=initialState();
  state.routine.items=[makeExercise('plank','lbs')];
  startSession(state);
  assert.equal(beginSeries(state.active,state.active.items[0].sets[0]),true);
  const html=page(state,'sesion',null,ui);
  assert.match(html,/data-series-timer="\d+" role="timer"/);
  assert.match(html,/Objetivo 00:30/);
  assert.match(html,/data-act="complete-series"/);
});

test('el detalle muestra solo series realizadas y conserva los datos pendientes',()=>{
  const s=initialState(), lift=makeExercise('bench','lbs');
  lift.sets=[{done:true,type:'warm',kg:null,reps:8},{done:false,kg:80,reps:99},{kg:0,reps:null}];
  const workout={id:'registro-anterior',name:'Fuerza',day:'2026-11-23',ended:Date.parse('2026-11-23'),ms:600000,items:[lift]};
  s.history=[workout];
  const detail=page(s,'registro',workout.id,ui);
  const sets=detail.match(/<ol class="record-sets"[^>]*>(.*?)<\/ol>/)?.[1];
  assert.equal(sets,'<li>Calentamiento · Carga sin registrar · 8 rep.</li><li>0 lbs · Repeticiones sin registrar</li>');
  assert.match(detail,/class="record-exercise-title" data-act="exercise-progress"/);
  assert.match(detail,/Falta una serie de trabajo/);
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
  assert.match(page(state,'entrenar',null,ui),/Superserie 1[\s\S]*01:30 entre rondas/);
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
  assert.match(page(state,'sesion',null,ui),/class="session-superset".*Superserie 1<\/small>/);
  assert.equal(toggleSet(workout,one,one.sets[0],2000),true);
  assert.equal(workout.selected,two.id);
  assert.equal(workout.restEnd,null);
  assert.equal(toggleSet(workout,two,two.sets[0],4000),true);
  assert.equal(workout.selected,one.id);
  assert.equal(workout.restEnd,4000+two.rest*1000);
});

test('una superserie antigua toma el descanso del último ejercicio y lo conserva al reordenarla', () => {
  const state=initialState(), [one,two]=state.routine.items;
  one.group=two.group='guardada';
  one.rest=45;two.rest=105;
  assert.equal(roundRest([one,two]),105);
  assert.equal(moveBlock(state.routine,two.id,-1,true),true);
  assert.deepEqual(state.routine.items.slice(0,2).map(item=>item.roundRest),[105,105]);
  const view=page(state,'entrenar',null,ui);
  assert.match(view,/01:45 entre rondas/);
  assert.doesNotMatch(view,/00:45 de descanso|01:45 de descanso/);
  one.notes='Nota de una rutina antigua';
  const editor=sheetContent(state,{kind:'preview',id:one.id},ui);
  assert.match(editor,/<details class="panel exercise-disclosure plan-options">/);
  assert.doesNotMatch(editor,/name="notes"|Nota de una rutina antigua/);
  assert.match(editor,/data-act="exercise-move"/);
  assert.doesNotMatch(editor,/name="rest"/);
  assert.match(editor,/name="roundRest"[^>]*value="105"/);
  assert.equal(setGroup(state.routine,two.id,[one.id,two.id],60),true);
  startSession(state,1000);
  const [first,second]=state.active.items;
  const workout=state.active;
  assert.equal(toggleSet(workout,first,first.sets[0],2000),true);
  assert.equal(workout.selected,second.id);
  assert.equal(workout.restEnd,null);
  assert.equal(toggleSet(workout,second,second.sets[0],5000),true);
  assert.equal(workout.selected,first.id);
  assert.equal(workout.restEnd,65000);
});

test('corregir una sesión reparte el tiempo activo, añade sus series y recalcula el gasto',()=>{
  const bench=makeExercise('bench','kg'), curl=makeExercise('curl','kg'), plank=makeExercise('plank','kg');
  for(const item of [bench,curl]){
    item.sets=item.sets.slice(0,2);
    for(const set of item.sets)Object.assign(set,{done:true,reps:8,kg:10,began:1000,finished:1001});
  }
  const workout={name:'Fuerza',items:[bench,curl],started:1000,ended:10000,day:'2026-11-24',id:'sesion-guardada',ms:9000};
  setGroup(workout,bench.id,[bench.id,curl.id],60);
  Object.assign(plank.sets[0],{done:true,recordedSeconds:60});
  const total=26*60000;
  assert.equal(adjustedTime([...workout.items,plank],total,null).restMs,120000);
  editRecordedWorkout(workout,[plank],total,null,80);
  assert.deepEqual([workout.ms,workout.sets,workout.volume,workout.activeKcal],[total,5,320,83]);
  assert.deepEqual(workout.items.map(item=>item.estimatedMinutes),[11.5,11.5,1]);
  assert.equal(workout.items[0].sets[0].finished,1001);
  assert.equal(workout.ended,10000);
  workout.kcalSource='manual';workout.kcal=workout.activeKcal=217;
  editRecordedWorkout(workout,[plank],total,0,80);
  assert.equal(workout.items.length,3);
  assert.equal(workout.activeKcal,217);
  assert.deepEqual(workout.items.map(item=>item.estimatedMinutes),[12.5,12.5,1]);
  assert.equal(adjustedTime(workout.items,1000,null).minutes,null);
});

test('editar duración y series conserva el tiempo cronometrado y usa los segundos corregidos',()=>{
  const plank=makeExercise('plank','kg'), curl=makeExercise('curl','kg');
  Object.assign(plank.sets[0],{done:true,began:1000,finished:31000});
  curl.sets=curl.sets.slice(0,1);
  Object.assign(curl.sets[0],{done:true,kg:10});
  const record={items:[plank,curl],day:'2026-11-24',started:1000,ended:360000,ms:359000};
  editRecordedWorkout(record,[],360000,120000,80);
  assert.equal(exerciseEnergy(plank,80).minutes,.5);
  assert.equal(curl.estimatedMinutes,3.5);
  const original=structuredClone(plank);
  const config={tracking:'time',equipment:null,rangeOfMotion:null,
    sets:[{id:plank.sets[0].id,done:true,type:'normal',reps:null,kg:0,recordedSeconds:45}]};
  const corrected=correctRecordedExercise(plank,config);
  assert.deepEqual(plank,original);
  const edits=new Map([[plank.id,{original,updated:corrected}]]);
  editRecordedWorkout(record,[],360000,120000,80,edits);
  assert.equal(exerciseEnergy(record.items[0],80).minutes,.75);
  assert.equal(record.items[0].sets[0].finished,31000);
  assert.equal(record.items[1].estimatedMinutes,3.25);
});

test('iniciar y terminar una rutina de la biblioteca no sustituye una preparación distinta',()=>{
  const state=initialState(), before=structuredClone(state.routine);
  const lift=makeExercise('pulldown','kg');
  const library={name:'Biblioteca',templateId:'saved',items:[lift]};
  startSession(state,Date.parse('2026-11-24T12:00:00'),library);
  const a=state.active;
  assert.equal(a.name,'Biblioteca');
  assert.deepEqual(state.routine,before);
  Object.assign(a.items[0].sets[0],{kg:20,reps:8,done:true});
  a.ended=a.started+60000;
  finishSession(state,a.id);
  assert.deepEqual(state.routine,before);
  assert.equal(state.history[0].templateId,'saved');
  assert.equal(state.history[0].items[0].sets.length,1);
});
