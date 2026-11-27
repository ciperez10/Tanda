import assert from 'node:assert/strict';
import test from 'node:test';
import {exerciseRecommendation,recommendationHistory} from './dist/progression.js';
import {addDays,dayKey,finishSession,inKg,initialState,makeExercise,makeSet,startSession} from './dist/model.js';

const set=(kg,reps=12,type='normal',done=true)=>({kg,reps,type,done});
const item={id:'planned',code:'goblet',sets:[set(0,12,'normal',false),set(0,12,'normal',false),set(0,12,'normal',false)]};
const row=(day,sets)=>({day,ended:Date.parse(day),items:[{code:'goblet',sets}]});
const three=(kg,reps=12,rir)=>[set(kg,reps),set(kg,reps),{...set(kg,reps),rir}];
function timedSeries(kg,pauses,rir=2){
  let began=1000;
  return three(kg,12,rir).map((entry,index)=>{
    const series={...entry,began,finished:began+8000};
    began=series.finished+(pauses[index]??0)*1000;
    return series;
  });
}
const relativeDay=offset=>dayKey(addDays(new Date(),offset));
const state=(a,b,inc=1)=>({history:[row(relativeDay(-1),b),row(relativeDay(-4),a)],strengthTraining:{goblet:{incrementKg:inc}}});
const weights=rec=>rec.targets.map(set=>set.kg);
const reps=rec=>rec.targets.map(set=>set.reps);

test('calentamientos, series especiales y cargas ausentes no sirven como referencia',()=>{
  const s=state([set(21,5,'warm')],[set(30,8,'fail'),set(30,8,'drop'),set(20,8,'normal',false)]);
  assert.deepEqual(exerciseRecommendation(s,item).targets,[]);
  assert.equal(exerciseRecommendation(state([],three(0)),item).title,'Completa el registro');
  assert.equal(exerciseRecommendation(state([],[]),item),null);
});

test('dos días al objetivo y con reserva permiten un incremento real en kg o libras',()=>{
  const kg=inKg(35,'lbs'),step=inKg(2.5,'lbs'),s=state(three(kg,12,2),[set(kg*2,1,'drop'),...three(kg,12,2)],step);
  assert.deepEqual(weights(exerciseRecommendation(s,item)),[kg+step,kg+step,kg+step]);
  assert.equal(exerciseRecommendation(s,item).title,'Prueba más carga');
  s.history[0].day=s.history[1].day;
  assert.deepEqual(weights(exerciseRecommendation(s,item)),[kg,kg,kg]);
  s.history[0].day=relativeDay(-1);
  delete s.history[1].items[0].sets.at(-1).rir;
  assert.deepEqual(weights(exerciseRecommendation(s,item)),[kg,kg,kg]);
});

test('el esfuerzo sin registrar y una caída de repeticiones frenan la progresión',()=>{
  assert.equal(exerciseRecommendation(state(three(20,9),three(20)),item).title,'Repite la carga');
  const flat=exerciseRecommendation(state(three(20,9,3),three(20,7,3)),item);
  assert.match(flat.reason,/bajó en repeticiones/);
  assert.deepEqual(reps(flat),[7,7,7]);
  const hard=exerciseRecommendation(state(three(20,10,3),three(20,10,0)),item);
  assert.deepEqual(reps(hard),[10,10,8]);
  assert.equal(hard.title,'Deja 2 rep. en reserva');
});

test('una sesión parcial y una distribución de cargas distinta conservan el plan',()=>{
  assert.deepEqual(exerciseRecommendation(state(three(20),[set(20,12)]),item).targets,[]);
  const plan={...item,sets:[set(20),set(21),set(22)].map(set=>({...set,done:false}))};
  const varied=exerciseRecommendation(state([], [set(20),set(22),set(22)]),plan);
  assert.equal(varied.title,'Mantén la distribución');
  assert.deepEqual(varied.targets,[]);
});

test('guardar dos sesiones parciales conserva el objetivo y bloquea una subida desde el historial',()=>{
  const s=initialState(), lift=makeExercise('pulldown','kg');
  lift.sets=Array.from({length:3},()=>makeSet(8,20));
  s.routine={name:'Fuerza',items:[lift]};
  s.strengthTraining={pulldown:{focus:'strength',incrementKg:1}};
  for(const day of ['2026-11-19','2026-11-24']){
    const now=Date.parse(day+'T12:00:00');
    startSession(s,now);
    const a=s.active;
    Object.assign(a.items[0].sets[0],{done:true,rir:2});
    a.ended=now+60000;
    finishSession(s,a.id);
  }
  const [workout]=s.history;
  assert.equal(workout.items[0].sets.length,1);
  assert.equal(workout.items[0].plannedNormalSets,3);
  assert.equal(exerciseRecommendation(s,workout.items[0],{workout}).title,'Revisa las series');
  assert.deepEqual(exerciseRecommendation(s,s.routine.items[0],{day:'2026-11-26'}).targets,[]);
  for(const w of s.history)delete w.items[0].plannedNormalSets;
  assert.equal(exerciseRecommendation(s,workout.items[0],{workout}).title,'Mantén tus series');
  s.routine.name='Otra preparación';
  assert.deepEqual(exerciseRecommendation(s,workout.items[0],{workout}).targets,[]);
});

test('dos apariciones del mismo ejercicio comparan sus propias series y conservan su posición al guardar',async()=>{
  const {exerciseProgress}=await import('./dist/trends.js');
  const s=initialState();
  const exercises=[20,30].map(kg=>({...makeExercise('pulldown','kg'),sets:Array.from({length:3},()=>makeSet(8,kg))}));
  s.routine={name:'Dos jalones',items:exercises};
  s.strengthTraining={pulldown:{focus:'strength',incrementKg:1}};
  for(const day of ['2026-11-19','2026-11-24']){
    const now=Date.parse(day+'T12:00:00');
    startSession(s,now);
    const a=s.active;
    for(const item of a.items)for(const set of item.sets)Object.assign(set,{done:true,rir:2});
    a.ended=now+60000;
    finishSession(s,a.id);
  }
  const [workout]=s.history;
  assert.deepEqual(workout.items.map(item=>item.position),[{index:0,count:2},{index:1,count:2}]);
  // A complete record from before this metadata also retains its position by order.
  for(const item of s.history[1].items)delete item.position;
  const next=items=>items.map(item=>weights(exerciseRecommendation(s,item,{day:'2026-11-26'}))[0]);
  assert.deepEqual(next(s.routine.items),[21,31]);
  assert.deepEqual(workout.items.map(item=>weights(exerciseRecommendation(s,item,{workout}))[0]),[21,31]);
  const comparison=exerciseProgress(s,'pulldown',{today:'2026-11-24'});
  assert.match(comparison,/Aparición 1 de 2[\s\S]*Misma carga y total de repeticiones/);
  assert.match(comparison,/Aparición 2 de 2[\s\S]*Misma carga y total de repeticiones/);

  const now=Date.parse('2026-11-25T12:00:00');
  startSession(s,now);
  for(const set of s.active.items[1].sets)Object.assign(set,{done:true,rir:2});
  s.active.ended=now+60000;
  finishSession(s,s.active.id);
  assert.deepEqual(s.history[0].items.map(item=>item.position),[{index:1,count:2}]);
  assert.deepEqual(s.routine.items.map(item=>recommendationHistory(s,item).at(-1).day),['2026-11-24','2026-11-25']);
});

test('la marca de una repetición se puede medir con series de fuerza de varias reps',()=>{
  const s=state(three(20,8,3),three(20,8,3));
  s.strengthTraining.goblet.focus='strength';
  s.strengthGoals={goblet:{kg:24,reps:1}};
  const next=exerciseRecommendation(s,item);
  assert.deepEqual(weights(next),[21,21,21]);
  assert.deepEqual(reps(next),[6,6,6]);
});

test('cargas distintas permiten progresar solo en una serie con una referencia equivalente',()=>{
  const before=[set(20,8),set(22,8),set(18,10)];
  const recent=[set(20,8),{...set(22,8),rir:3},{...set(18,10),rir:2}];
  const plan={...item,sets:before.map(set=>({...set,done:false}))};
  const advice=exerciseRecommendation(state(before,recent),plan);
  assert.equal(advice.title,'Suma 1 repetición');
  assert.deepEqual(weights(advice),[20,22,18]);
  assert.deepEqual(reps(advice),[8,9,10]);
  before[1].kg=24;
  assert.deepEqual(reps(exerciseRecommendation(state(before,recent),plan)),[8,8,10]);
});

test('vuelve a tomar una referencia tras varias semanas sin datos recientes',()=>{
  const s=state(three(20,12,3),three(20,12,3));
  s.history[0].day=relativeDay(-35);
  s.history[1].day=relativeDay(-38);
  const advice=exerciseRecommendation(s,item);
  assert.equal(advice.title,'Retoma con margen');
  assert.deepEqual(advice.targets,[]);
  s.history[0].day=relativeDay(-1);
  assert.equal(exerciseRecommendation(s,item).title,'Repite la carga');
});

test('cuando el salto de equipo es grande añade una rep solo cuando hay margen',()=>{
  const s=state(three(20,12,3),three(20,12,3),5);
  const next=exerciseRecommendation(s,item);
  assert.deepEqual(weights(next),[20,20,20]);
  assert.deepEqual(reps(next),[12,12,13]);
  s.history[0].items[0].sets.at(-1).reps=14;
  assert.deepEqual(reps(exerciseRecommendation(s,item)),[12,12,14]);
});

test('el incremento de equipo, la meta de carga y el foco se respetan',()=>{
  assert.deepEqual(weights(exerciseRecommendation(state(three(20,12,2),three(20,12,2),5),item)),[20,20,20]);
  const s=state(three(20,12,2),three(20,12,2),2);
  s.strengthGoals={goblet:{kg:21,reps:12}};
  assert.equal(exerciseRecommendation(s,item).title,'Repite la carga');
  s.strengthGoals.goblet.kg=22;
  assert.deepEqual(weights(exerciseRecommendation(s,item)),[22,22,22]);
  s.strengthTraining.goblet.focus='muscle';
  assert.deepEqual(weights(exerciseRecommendation(s,item)),[22,22,22]);
  delete s.strengthGoals;
  s.history=state(three(20,8,2),three(20,8,2)).history;
  s.strengthTraining.goblet.focus='strength';
  assert.deepEqual(reps(exerciseRecommendation(s,item)),[6,6,6]);
  delete s.strengthTraining.goblet.incrementKg;
  assert.match(exerciseRecommendation(s,item).reason,/incremento.*registros comparables/);
});

test('la recomendación usa la siguiente carga pequeña ya registrada sin pedir preferencias',()=>{
  const s=state(three(20,12,3),three(20,12,3));
  delete s.strengthTraining;
  s.history.push(row(relativeDay(-8),three(22,10,3)));
  const next=exerciseRecommendation(s,item);
  assert.equal(next.title,'Prueba más carga');
  assert.deepEqual(weights(next),[22,22,22]);
  s.history[2].items[0].rest=60;
  s.history[0].items[0].rest=s.history[1].items[0].rest=90;
  assert.equal(exerciseRecommendation(s,item).title,'Suma 1 repetición');
});

test('dominadas: conserva cuatro series y añade una sola repetición si hay margen',()=>{
  const pullup={...item,code:'pullup',sets:[...item.sets,{...item.sets[0]}]};
  const completed=[set(0,3),set(0,3),set(0,2),set(0,2)];
  const s=state([],completed);
  for(const w of s.history)w.items[0].code='pullup';
  assert.equal(exerciseRecommendation(s,pullup).title,'Repite las series');
  assert.deepEqual(reps(exerciseRecommendation(s,pullup)),[3,3,2,2]);
  s.history[1].items[0].sets=structuredClone(completed);
  assert.deepEqual(reps(exerciseRecommendation(s,pullup)),[3,3,2,2]);
  completed[3].rir=3;
  const extra=exerciseRecommendation(s,pullup);
  assert.equal(extra.title,'Suma 1 repetición');
  assert.deepEqual(reps(extra),[3,3,2,3]);
  assert.ok(weights(extra).every(kg=>kg===0));
});

test('al repetir el jueves, la primera sesión solo permite añadir una repetición con margen registrado',()=>{
  const kg=inKg(35,'lbs'),day='2026-11-26';
  const planned={...item,code:'pulldown',sets:three(kg,10).map(s=>({...s,done:false}))};
  const recorded={...row('2026-11-24',three(kg,10)),items:[{code:'pulldown',sets:three(kg,10)}]};
  const s={history:[recorded],strengthTraining:{pulldown:{incrementKg:inKg(2.5,'lbs')}}};
  const advice=()=>exerciseRecommendation(s,planned,{day});
  assert.deepEqual(reps(advice()),[10,10,10]);
  assert.match(advice().reason,/repeticiones te quedaban/);
  recorded.items[0].sets.at(-1).rir=3;
  assert.equal(advice().title,'Suma 1 repetición');
  assert.deepEqual(weights(advice()),[kg,kg,kg]);
  assert.deepEqual(reps(advice()),[10,10,11]);
  recorded.items[0].sets.at(-1).rir=0;
  assert.deepEqual(reps(advice()),[10,10,8]);
});

test('una caída marcada al final de la superserie pide descanso y reserva antes de sumar repeticiones',()=>{
  const dips={...item,code:'dips',group:'pair',plannedNormalSets:4,sets:[{...set(0,6),rir:3},set(0,6),set(0,5),set(0,3)]};
  const pullup={...item,code:'pullup',group:'pair',sets:[set(0,3),set(0,3),set(0,2),set(0,2)]};
  const workout={id:'dips-session',day:'2026-11-24',items:[pullup,dips]};
  const s={history:[workout]};
  const advice=()=>exerciseRecommendation(s,dips,{workout,day:'2026-11-26'});
  assert.equal(advice().title,'Repite las series');
  assert.deepEqual(reps(advice()),[6,6,5,3]);
  assert.match(advice().reason,/6 a 3.*tras cada ronda.*reserva/);
  dips.sets.at(-1).rir=3;
  assert.deepEqual(reps(advice()),[6,6,5,4]);
});

test('el historial muestra la reserva y distingue los bloques sin carga y la plancha sin tiempo',async()=>{
  const {makeExercise}=await import('./dist/model.js');
  const {exampleBlocks}=await import('./dist/series-blocks.js');
  const {page}=await import('./dist/views.js');
  const curl={...makeExercise('barcurl','lbs'),sets:[{...set(0,25),blocks:exampleBlocks}]};
  const plank={...makeExercise('plank','lbs'),estimatedMinutes:2,sets:[{done:true,began:1000,finished:1000}]};
  const dips={...makeExercise('dips','lbs'),sets:[{...set(0,6),rir:2}]};
  const workout={id:'three-exercises',name:'Prueba',day:'2026-11-24',ended:Date.parse('2026-11-24'),ms:900000,items:[curl,plank,dips],timeEdit:{}};
  const s={settings:{unit:'lbs'},history:[workout]};
  const advice=exercise=>exerciseRecommendation(s,exercise,{workout});
  assert.equal(advice(curl).title,'Registra la carga');
  assert.deepEqual(advice(curl).targets,[]);
  assert.equal(advice(plank).title,'Registra el tiempo');
  const html=page(s,'registro',workout.id,{offline:'ready'});
  assert.match(html,/Registra la carga/);
  assert.match(html,/Tiempo sin registrar/);
  assert.match(html,/Registra el tiempo/);
  assert.match(html,/6 rep\. · 2 en reserva/);
  curl.sets[0].kg=inKg(15,'lbs');
  assert.equal(advice(curl).title,'Repite los bloques');
  plank.sets[0].recordedSeconds=30;
  assert.equal(advice(plank),null);
  assert.match(page(s,'registro',workout.id,{offline:'ready'}),/class="record-sets" aria-label="Series de Plancha de antebrazos"><li>00:30<\/li>/);
});

test('una variante intercalada no oculta el último día comparable',()=>{
  const earlier=row('2026-11-19',three(20,8,2));
  const alternate=row('2026-11-23',three(24,8,2));
  const latest=row('2026-11-24',three(20,8,2));
  alternate.items[0].equipment='Otra máquina';
  const s={history:[latest,alternate,earlier],strengthTraining:{goblet:{focus:'strength',incrementKg:1}}};
  const advice=exerciseRecommendation(s,item,{day:'2026-11-26'});
  assert.equal(advice.title,'Prueba más carga');
  assert.deepEqual(weights(advice),[21,21,21]);
  assert.deepEqual(reps(advice),[6,6,6]);
  latest.items[0].sets[0].reps=7;
  assert.match(exerciseRecommendation(s,item,{day:'2026-11-26'}).reason,/bajó en repeticiones/);
});

test('las dominadas en modo solo repeticiones pueden progresar sin escribir una carga',()=>{
  const planned={...item,code:'pullup',tracking:'reps',sets:[3,3,2,2].map(reps=>({reps,done:false}))};
  const recorded={id:'pullup-session',day:'2026-11-24',items:[{...planned,sets:planned.sets.map(s=>({...s,done:true}))}]};
  const s={routine:{items:[planned]},history:[recorded]};
  const advice=()=>exerciseRecommendation(s,planned,{day:'2026-11-26'});
  assert.equal(advice().title,'Repite las series');
  recorded.items[0].sets.at(-1).rir=3;
  assert.equal(advice().title,'Suma 1 repetición');
  assert.deepEqual(advice().targets,[{reps:3},{reps:3},{reps:2},{reps:3}]);
});

test('superseries: compara la pareja y el descanso entre rondas',()=>{
  const s=state(three(20,12,2),three(20,12,2));
  const grouped={...item,group:'current',roundRest:90};
  s.routine={items:[grouped,{code:'dips',group:'current',roundRest:90}]};
  for(const w of s.history)w.items=[
    {...w.items[0],group:'original',roundRest:90},{code:'dips',group:'original',roundRest:90,sets:[set(0,10)]}
  ];
  assert.equal(exerciseRecommendation(s,grouped).title,'Prueba más carga');
  s.history[1].items[1].code='bench';
  assert.equal(exerciseRecommendation(s,grouped).title,'Repite la carga');
  grouped.roundRest=60;
  assert.deepEqual(exerciseRecommendation(s,grouped).targets,[]);
});

test('compara equipo y recorrido registrados, con los valores anteriores como referencia',async()=>{
  const {weeklyReview}=await import('./dist/trends.js');
  const s=state(three(20,12,2),three(20,12,2));
  const plan={...item,equipment:'  Mancuerna   del gimnasio  ',rangeOfMotion:'Hasta el pecho'};
  for(const w of s.history)Object.assign(w.items[0],{equipment:'mancuerna del gimnasio',rangeOfMotion:'hasta el pecho'});
  assert.equal(exerciseRecommendation(s,plan).title,'Prueba más carga');
  s.history[1].items[0].equipment='Mancuerna de casa';
  assert.equal(exerciseRecommendation(s,plan).title,'Repite la carga');
  s.history[0].items[0].rangeOfMotion='Parcial';
  assert.equal(exerciseRecommendation(s,plan).title,'Mantén tu plan');
  s.settings={unit:'kg'};
  s.history[0].day='2026-11-24';
  s.history[1].day='2026-11-17';
  assert.doesNotMatch(weeklyReview(s,'2026-11-24','strength','2026-11-23'),/Antes ·/);
});

test('las pausas medidas coincidentes tienen prioridad sobre el descanso programado',async()=>{
  const {exerciseProgress}=await import('./dist/trends.js');
  const s=state(timedSeries(20,[90,90]),timedSeries(20,[92,92]));
  const plan={...item,unit:'kg',rest:120};
  s.settings={unit:'kg'};
  s.history[1].items[0].rest=60;
  s.history[0].items[0].rest=120;
  assert.equal(exerciseRecommendation(s,plan).title,'Prueba más carga');
  assert.match(exerciseProgress(s,'goblet'),/Descanso medido · 01:30 → 01:32/);
  s.history[0].items[0].sets=timedSeries(20,[130,90]);
  s.history[0].items[0].rest=s.history[1].items[0].rest=120;
  delete s.history[0].items[0].sets[2].began;
  assert.equal(exerciseRecommendation(s,plan).title,'Repite la carga');
  assert.doesNotMatch(exerciseProgress(s,'goblet'),/Descanso medido/);
  s.history[0].timeEdit={restOverrideMs:120000};
  assert.equal(exerciseRecommendation(s,plan).title,'Repite la carga');
});

test('editar la duración total conserva las pausas que separan dos sesiones de fuerza',async()=>{
  const {editRecordedWorkout}=await import('./dist/record-editor.js');
  const {exerciseHistory}=await import('./dist/trends.js');
  const s=state(timedSeries(20,[240,240]),timedSeries(20,[90,90]));
  for(const workout of s.history)workout.items[0].rest=90;
  const [latest]=s.history;
  latest.started=latest.ended-15*60000;
  const plan={...item,rest:90};
  assert.equal(exerciseRecommendation(s,plan).title,'Repite la carga');
  editRecordedWorkout(latest,[],16*60000,null,82);
  assert.deepEqual(exerciseHistory(s,'goblet').map(row=>row.setup.pauses),[[240,240],[90,90]]);
  assert.equal(exerciseRecommendation(s,plan).title,'Repite la carga');
});

test('el descanso real de una superserie empieza cuando termina toda la ronda',async()=>{
  const {trainingSetup}=await import('./dist/trends.js');
  const a={...item,group:'pair',roundRest:60,sets:[{...set(20),finished:8000},{...set(20),began:110000,finished:120000}]};
  const b={code:'dips',group:'pair',roundRest:60,sets:[{...set(0),began:8000,finished:20000},{...set(0),began:120000,finished:140000}]};
  assert.deepEqual(trainingSetup(a,[a,b],{measureRest:true}).pauses,[90]);
  assert.deepEqual(trainingSetup(b,[a,b],{measureRest:true}).pauses,[90]);
  const intervening={code:'row',sets:[{...set(10),began:60000,finished:80000}]};
  assert.equal(trainingSetup(a,[a,b,intervening],{measureRest:true}).pauses,null);
});

test('el toque de reserva aparece tras la última serie normal y apunta al ejercicio que terminó',async()=>{
  const {pendingFinalReserve,recordReserve}=await import('./dist/progression.js');
  const a={...item,tracking:'reps',sets:[{...set(0,5),finished:1000},{...set(0,5,'normal',false)}]};
  const b={...item,code:'dips',sets:[{...set(0,5,'normal',false)}]};
  const workout={items:[a,b],selected:b.id};
  assert.equal(pendingFinalReserve(workout),null);
  Object.assign(a.sets[1],{done:true,finished:2000});
  assert.deepEqual(pendingFinalReserve(workout),{item:a,set:a.sets[1]});
  b.sets[0].began=3000;
  assert.equal(pendingFinalReserve(workout),null);
  delete b.sets[0].began;
  assert.equal(recordReserve(a,a.sets[1],0),true);
  assert.equal(a.sets[1].rir,0);
  assert.equal(pendingFinalReserve(workout),null);
});

test('la asistencia baja en lugar de subir cuando se trata de progresar',()=>{
  const s=state(three(30,12,2),three(30,12,2),2);
  s.strengthTraining.goblet.loadMode='assist';
  for(const workout of s.history)workout.items[0].loadMode='assist';
  const advice=exerciseRecommendation(s,item);
  assert.equal(advice.title,'Reduce la asistencia');
  assert.deepEqual(weights(advice),[28,28,28]);
});

test('el resumen de sesión conserva la última serie y muestra el próximo paso',async()=>{
  const {sessionGuidance}=await import('./dist/views.js');
  const s=state(three(20,12,2),[set(10,6,'warm'),...three(20,12,2)]);
  const exercise={...item,unit:'kg'};
  const html=sessionGuidance(s,exercise);
  assert.match(html,/<details class="panel exercise-disclosure session-last" data-recap-id="planned">/);
  assert.match(html,/Última sesión/);
  assert.match(html,/<dt>Series<\/dt><dd>4<\/dd>/);
  assert.match(html,/<dt>Última serie<\/dt><dd>20 kg × 12 rep\.<\/dd>/);
  assert.match(html,/Para hoy<\/h4>\s*<strong>Prueba más carga<\/strong><small>21 kg · 3 × 10 rep\./);
  assert.match(html,/data-act="use-for-today"/);
  const routine=sessionGuidance(s,exercise,'routine');
  assert.match(routine,/Próxima sesión/);
  assert.match(routine,/data-act="apply-recommendation"/);
  assert.equal(sessionGuidance({history:[]},exercise),'');
  const plan={...exercise,sets:[set(20),set(22),set(23)].map(set=>({...set,done:false}))};
  const varied=sessionGuidance(state([], [set(20),set(22),set(22)]),plan);
  assert.match(varied,/22 kg × 12/);
  assert.doesNotMatch(varied,/Usar para hoy/);
});

test('usar para hoy modifica las series previstas, respeta el registro y conserva la rutina',async()=>{
  const {initialState,startSession,finishSession,makeSet}=await import('./dist/model.js');
  const {useForToday,todayRecommendation,recommendationChanges,recommendationKey}=await import('./dist/progression.js');
  for(const linked of [true,false]){
    const s=initialState();
    s.history=state(three(20,8,3),three(20,8,3)).history;
    const base=s.routine.items[0];
    base.code='goblet';
    base.sets=[makeSet(6,20),makeSet(5,8,'warm'),makeSet(6,20),makeSet(6,20),makeSet(4,15,'drop')];
    if(linked){s.routine.templateId='t';s.savedRoutines=[structuredClone({...s.routine,id:'t'})];}
    const saved=structuredClone(s.routine);
    startSession(s);
    const a=s.active,x=a.items[0];
    const key=recommendationKey(recommendationChanges(x,todayRecommendation(s,x)));
    assert.equal(useForToday(s,x,'stale'),0);
    assert.equal(useForToday(s,x,key),3);
    assert.equal(useForToday(s,x,key),0);
    assert.deepEqual(x.sets.map(set=>set.reps),[8,5,8,9,4]);
    assert.deepEqual(s.routine,saved);
    x.sets[0].done=x.sets[2].done=x.sets[3].done=true;
    a.ended=Date.now();
    finishSession(s,a.id);
    assert.deepEqual(s.history[0].items[0].sets.map(set=>set.reps),[8,8,9]);
    assert.deepEqual(s.routine.items[0].sets.map(set=>set.reps),[6,5,6,6,4]);
    if(linked)assert.deepEqual(s.savedRoutines[0].items,saved.items);
  }
});

test('durante la sesión, anotar esfuerzo propone un cambio solo para la siguiente serie comparable',async()=>{
  const {initialState,startSession,makeSet}=await import('./dist/model.js');
  const {recordReserve,undoReserve,todayRecommendation,useForToday,recommendationChanges,recommendationKey}=await import('./dist/progression.js');
  for(const [rir,expected] of [[0,9],[1,9],[2,10],[3,10],[4,11]]){
    const s=initialState(),base=s.routine.items[0];base.code='goblet';
    base.sets=[makeSet(10,20),makeSet(4,7,'drop'),makeSet(10,20),makeSet(10,20)];
    s.strengthTraining={goblet:{incrementKg:1}};
    startSession(s);
    const x=s.active.items[0],[first,special,next,last]=x.sets;
    first.done=true;
    assert.equal(recordReserve(x,first,rir),true);
    assert.equal(recordReserve(x,first,rir),false);
    assert.equal(next.reps,10);
    const rec=todayRecommendation(s,x),changes=recommendationChanges(x,rec);
    assert.equal(changes.length,expected===10?0:1);
    if(changes.length)assert.equal(useForToday(s,x,recommendationKey(changes)),1);
    assert.deepEqual([next.kg,next.reps,special.kg,last.reps],[20,expected,7,10]);
    undoReserve(s.active,x,first);
    assert.equal(first.rir,undefined);
  }
});

test('el ajuste del día respeta series empezadas, cambios de carga y series por bloques',async()=>{
  const {recordReserve,todayRecommendation}=await import('./dist/progression.js');
  const first=set(20,8), block={...set(20,8),blocks:[{reps:3,rest:10},{reps:5,rest:0}]};
  const second=set(20,8,'normal',false);
  const s={history:[]}, x={...item,sets:[first,block,second]};
  assert.equal(recordReserve(x,block,0),false);
  assert.equal(recordReserve(x,first,4),true);
  second.began=1000;
  assert.equal(todayRecommendation(s,x),null);
  delete second.began;
  second.kg=21;
  assert.equal(todayRecommendation(s,x),null);
});

test('la revisión desde un entrenamiento anterior usa solo lo registrado hasta su fecha',async()=>{
  const {page}=await import('./dist/views.js');
  const {initialState,makeExercise}=await import('./dist/model.js');
  const s=initialState();
  s.strengthTraining={goblet:{incrementKg:1}};
  s.history=[20,23,24].map(day=>{
    const w=row('2026-11-'+day,three(day===24?40:20,12,2));
    w.id=String(day);w.name='Fuerza';w.started=w.ended-30000;w.items[0]={...makeExercise('goblet','kg'),sets:w.items[0].sets,plannedNormalSets:3};
    return w;
  });
  const [old,now]=s.history;
  assert.equal(exerciseRecommendation(s,old.items[0],{workout:old}).title,'Repite la carga');
  assert.deepEqual(weights(exerciseRecommendation(s,now.items[0],{workout:now})),[21,21,21]);
  const html=page(s,'registro',now.id,{offline:'ready'});
  assert.match(html,/Próximo entrenamiento[\s\S]*Prueba más carga · 21 kg · 3 × 10 rep\./);
  assert.doesNotMatch(html,/41 kg/);
});

test('la comparación del periodo conserva series y descanso e indica la reserva registrada',async()=>{
  const {exerciseProgress}=await import('./dist/trends.js');
  const s={settings:{unit:'kg'},history:[
    row('2026-11-02',three(20,4,4)),
    row('2026-11-08',three(20,8,3)),
    row('2026-11-13',three(20,8,2)),
    row('2026-11-24',three(20,9,2))
  ]};
  for(const w of s.history)w.items[0].rest=w.day==='2026-11-02'?60:90;
  const today='2026-11-24';
  const comparables=exerciseProgress(s,'goblet',{today,period:'month'});
  assert.match(comparables,/class="lift-comparison"><strong>\+3 repeticiones con la misma carga/);
  assert.match(comparables,/8 nov → 24 nov · 3 series normales/);
  assert.match(comparables,/Última serie · 3 → 2 rep\. en reserva/);
  assert.match(exerciseProgress(s,'goblet',{today,period:'week'}),/Repite el esquema de series/);
});
test('modo de carga, inventario y avances por sesión',async()=>{
  const {exerciseHistory,exerciseProgress,sessionGains}=await import('./dist/trends.js');
  const {externalVolume,nextLoad}=await import('./dist/loads.js');
  const session=(id,day,mode,kg,reps)=>({id,day,ended:Date.parse(day),items:[{code:'goblet',definition:{name:'Sentadilla'},unit:'kg',loadMode:mode,sets:reps.map((r,i)=>({...set(kg,r),rir:i}))}]});
  const old=session('a','2026-11-18','pair',20,[10,8,7]);
  const now=session('b','2026-11-23','pair',20,[10,9,8]);
  const s={history:[old],settings:{unit:'kg'},strengthTraining:{goblet:{loadMode:'pair',loads:[20,21.5,25]}}};
  assert.match(sessionGains(s,now),/\+2 repeticiones/);
  assert.match(sessionGains(s,now),/En reserva/);
  assert.equal(exerciseHistory(s,'goblet')[0].volume,1000);
  assert.equal(externalVolume(set(20,10),'single'),200);
  assert.equal(nextLoad(20,s.strengthTraining.goblet,true,'pair'),21.5);
  delete old.items[0].loadMode;
  assert.equal(sessionGains(s,now),'');
  assert.equal(exerciseHistory(s,'goblet').length,0);
  const a=session('c','2026-11-18','assist',40,[8,8]),b=session('d','2026-11-23','assist',30,[8,8]);
  s.history=[a,b];s.strengthTraining.goblet={loadMode:'assist',loads:[28,30,32,40]};
  assert.match(sessionGains(s,b),/40 kg → 30 kg/);
  assert.match(exerciseProgress(s,'goblet'),/lift-number">30 kg/);
  assert.equal(exerciseHistory(s,'goblet')[0].volume,0);
  assert.equal(nextLoad(30,s.strengthTraining.goblet,true,'assist'),28);
  assert.equal(nextLoad(30,s.strengthTraining.goblet,false,'assist'),32);
});

test('las estadísticas separan periodos y distinguen el trabajo registrado de los calentamientos',async()=>{
  const {exerciseProgress,workoutPersonalRecords}=await import('./dist/trends.js');
  const session=(id,day,rows,mode='pair')=>({id,day,ended:Date.parse(day),items:[{code:'goblet',loadMode:mode,sets:rows}]});
  const old=session('a','2026-10-01',[set(25,8),set(150,5,'warm')]);
  const newer=session('b','2026-11-20',[set(24,8),set(24,10)]);
  const newest=session('c','2026-11-24',[set(26,8),set(26,10),set(300,5,'warm')]);
  const assisted=session('assisted','2026-11-21',[set(80,20)],'assist');
  const state={history:[newest,assisted,newer,old],settings:{unit:'kg'},strengthTraining:{goblet:{loadMode:'pair'}}};
  const month=exerciseProgress(state,'goblet',{today:'2026-11-24',period:'month',metric:'volume'});
  assert.match(month,/lift-number">936 kg·rep\./);
  assert.match(month,/\+72 kg·rep\./);
  assert.match(month,/Máximo de 1 rep\. estimado/);
  assert.doesNotMatch(month,/300 kg|150 kg|80 kg/);
  const weekHistory=exerciseProgress(state,'goblet',{today:'2026-11-24',tab:'history',period:'week'});
  assert.match(weekHistory,/data-id="c"/);
  assert.match(weekHistory,/data-id="b"/);
  assert.doesNotMatch(weekHistory,/data-id="a"/);
  assert.deepEqual(workoutPersonalRecords(state,newest),[{name:'goblet',label:'Mayor peso',value:'26 kg'}]);
  assert.deepEqual(workoutPersonalRecords(state,old),[]);
});

test('los ejercicios por tiempo muestran su récord sin estimar fuerza',async()=>{
  const {exerciseProgress,workoutPersonalRecords}=await import('./dist/trends.js');
  const session=(id,day,seconds)=>({id,day,ended:Date.parse(day),items:[{code:'plank',tracking:'time',sets:[{done:true,recordedSeconds:seconds}]}]});
  const old=session('a','2026-11-17',30), latest=session('b','2026-11-24',45);
  const state={history:[latest,old],settings:{unit:'lbs'}};
  const html=exerciseProgress(state,'plank',{today:'2026-11-24',period:'all'});
  assert.match(html,/Serie más larga/);
  assert.match(html,/lift-number">00:45/);
  assert.doesNotMatch(html,/Máximo de 1 rep/);
  assert.deepEqual(workoutPersonalRecords(state,latest),[{name:'plank',label:'Serie más larga',value:'00:45'}]);
});

test('descanso de superserie: compara únicamente el mismo ejercicio y respeta datos antiguos',async()=>{
  const {restContext,measuredRest}=await import('./dist/trends.js');
  const {cleanPlan}=await import('./dist/model.js');
  const x={code:'goblet',sets:[{...set(20,10),finished:10000},{...set(20,8),began:65000,finished:95000}]};
  const s={active:{items:[x,{code:'other',sets:[{finished:44000}]}]},history:[row('2026-11-18',[{...set(20,10),finished:10000},{...set(20,10),began:130000}])]};
  assert.match(restContext(s,x,x.sets[1]),/0:55 \(8 rep.\).*2:00 \(10 rep.\)/);
  assert.equal(measuredRest(x.sets,x.sets[0]),null);
  assert.ok(cleanPlan([x])[0].sets.every(t=>t.began==null && t.finished==null));
});
test('revisión semanal: promedio solo de días completos y rendimiento con reserva',async()=>{
  const {weeklyReview}=await import('./dist/trends.js');
  const s={settings:{unit:'kg'},history:[row('2026-11-21',[{...set(22,8),rir:2}]),row('2026-11-14',[set(20,8)])],weights:{'2026-11-19':80,'2026-11-12':81},food:{days:{
    '2026-11-20':{complete:true,entries:[{qty:2,nutrients:{kcal:900}}]},
    '2026-11-21':{complete:false,entries:[{qty:1,nutrients:{kcal:300}}]}}}};
  assert.match(weeklyReview(s,'2026-11-23','cut'),/1 día completo/);
  assert.match(weeklyReview(s,'2026-11-23','cut').replace(/[.,]/g,''),/1800 kcal/);
  const strength=weeklyReview(s,'2026-11-23','strength');
  assert.match(strength,/22 kg × 8<\/b><small>2 en reserva<\/small>/);assert.match(strength,/Antes · 20 kg × 8/);
});
test('el análisis de una semana abierta compara los mismos días de la semana anterior',async()=>{
  const {weeklyReview}=await import('./dist/trends.js');
  const s={settings:{unit:'kg'},history:[row('2026-11-24',[set(22,8)]),row('2026-11-22',[set(99,8)]),
    row('2026-11-20',[set(42,8)]),row('2026-11-16',[set(18,8)])],
    weights:{'2026-11-24':79,'2026-11-22':83,'2026-11-20':85,'2026-11-16':81},food:{days:{
      '2026-11-23':{complete:true,entries:[{qty:1,nutrients:{kcal:1700}}]},
      '2026-11-21':{complete:true,entries:[{qty:1,nutrients:{kcal:2100}}]}}}};
  const strength=weeklyReview(s,'2026-11-24','strength','2026-11-23');
  assert.match(strength,/22 kg × 8[\s\S]*Antes · 18 kg × 8/);
  assert.doesNotMatch(strength,/99 kg|42 kg/);
  const weightAndFood=weeklyReview(s,'2026-11-24','cut','2026-11-23');
  assert.match(weightAndFood,/79 kg[\s\S]*Antes · 81 kg/);
  assert.match(weightAndFood,/1,700 kcal\/día/);
  assert.doesNotMatch(weightAndFood,/Mejores series|2,100 kcal/);
});
test('editar combinación desde el diario abre los ingredientes del original',async()=>{
  const {foodAction}=await import('./dist/food.js');
  const food={id:'i',name:'Avena',serving:'1 ración',nutrients:{kcal:100}};
  const meal={...food,id:'m',name:'Mi desayuno',yield:2,parts:[{id:'i',qty:3}]};
  const entry={...meal,id:'e',source:'m',qty:1,mealTime:'breakfast'};
  let html='';
  const api={ui:{foodDay:'2026-11-23'},state:{food:{foods:[food],meals:[meal],days:{'2026-11-23':{entries:[entry]}}}},open:(title,body)=>{html=body;}};
  await foodAction('food-entry',{dataset:{id:'e'}},api);assert.match(html,/Editar combinación guardada/);
  await foodAction('food-edit-source',{dataset:{id:'m',kind:'meals'}},api);assert.match(html,/id="food-recipe" data-id="m"/);assert.match(html,/Avena/);
});
