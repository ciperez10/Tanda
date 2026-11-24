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

test('la última sesión resume la última serie y muestra solo sugerencias aplicables',async()=>{
  const {sessionGuidance}=await import('./dist/views.js');
  const active={...item,unit:'kg',sets:item.sets.map(set=>({...set,done:false}))};
  const html=sessionGuidance(state(three(20),[set(10,6,'warm'),...three(20)]),active);
  assert.match(html,/<details class="panel exercise-disclosure session-last" data-recap-id="[^"]*">/);
  assert.match(html,/Última sesión/);
  assert.match(html,/<dt>Series<\/dt><dd>4<\/dd>/);
  assert.match(html,/<dt>Última serie<\/dt><dd>20 kg × 12 rep\.<\/dd>/);
  assert.match(html,/Sugerencia para hoy<\/h4>\s*<strong>21 kg × 8 rep\.<\/strong>\s*<small>3 series pendientes/);
  assert.doesNotMatch(html,/Calentamiento|Ver motivo/);
  const routine=sessionGuidance(state(three(20),three(20)),active,'routine');
  assert.match(routine,/Sugerencia para la rutina[\s\S]*3 series normales/);
  assert.match(routine,/data-act="apply-recommendation"/);
  assert.doesNotMatch(routine,/data-act="exercise-progress"/);
  assert.equal(sessionGuidance({history:[]},active),'');
  const varied=sessionGuidance(state([], [set(20),set(22)]),active);
  assert.match(varied,/22 kg × 12/);
  assert.doesNotMatch(varied,/Usar para hoy/);
});

test('usar para hoy respeta series, historial y rutina al finalizar y al repetir el toque',async()=>{
  const {initialState,startSession,finishSession,makeSet}=await import('./dist/model.js');
  const {useForToday,todayRecommendation}=await import('./dist/progression.js');
  const {sessionGuidance}=await import('./dist/views.js');
  for(const linked of [true,false]){
    const s=initialState();
    s.history=state(three(20,8),three(20,8)).history;
    const template=s.routine.items[0];
    template.code='goblet';
    template.sets=[makeSet(6,20),makeSet(5,8,'warm'),makeSet(10,12),makeSet(4,15,'drop')];
    if(linked){s.routine.templateId='t';s.savedRoutines=[structuredClone({...s.routine,id:'t'})];}
    const saved=structuredClone(s.routine);
    startSession(s);
    const a=s.active,x=a.items[0];
    x.sets[0].done=true;
    assert.equal(todayRecommendation(s,x).reps,6);
    assert.match(sessionGuidance(s,x),/Usar para hoy/);
    const snapshot=structuredClone(x.sets);
    for(let i=0;i<2;i++)assert.equal(useForToday(s,x),1);
    assert.deepEqual(x.sets,snapshot.map((v,i)=>i===2?{...v,kg:20,reps:6}:v));
    assert.deepEqual(s.routine,saved);
    x.sets[2].done=true;
    assert.doesNotMatch(sessionGuidance(s,x),/Usar para hoy/);
    a.ended=Date.now();
    finishSession(s,a.id);
    assert.equal(s.history[0].items[0].sets[1].kg,20);
    assert.equal(s.routine.items[0].sets[2].kg,12);
    assert.equal(s.routine.items[0].sets[2].reps,10);
    if(linked)assert.deepEqual(s.savedRoutines[0].items,saved.items);
  }
});

test('reserva: adapta solo la siguiente normal del mismo ejercicio en la sesión',async()=>{
  const {recordReserve,undoReserve}=await import('./dist/progression.js');
  const {initialState,startSession,finishSession,makeSet}=await import('./dist/model.js');
  for(const [rir,rep,kg,expected] of [[0,8,19,8],[1,10,20,9],[2,10,20,10],[3,10,20,10],[4,10,20,11],[4,12,21,11]]){
    const s=initialState(),base=s.routine.items[0];base.code='goblet';
    base.sets=[makeSet(rep,20),makeSet(4,7,'drop'),makeSet(7,15),makeSet(7,15)];
    s.strengthTraining={goblet:{incrementKg:1}};
    startSession(s);
    const a=s.active,x=a.items[0],[first,special,next,last]=x.sets;
    first.done=true;
    assert.equal(recordReserve(s,x,first,rir),next);
    assert.deepEqual([next.kg,next.reps,special.kg,last.kg],[kg,expected,7,15]);
    assert.equal(recordReserve(s,x,first,rir),null);
    undoReserve(a,x,first);assert.deepEqual([next.kg,next.reps,first.rir],[15,7,undefined]);
    recordReserve(s,x,first,rir);next.done=true;a.ended=Date.now();finishSession(s,a.id);
    assert.equal(s.history[0].items[0].sets[0].rir,rir);
    assert.deepEqual([s.routine.items[0].sets[2].kg,s.routine.items[0].sets[2].reps],[15,7]);
    assert.equal(s.routine.items[0].sets[0].rir,undefined);
  }
});
test('sin incremento configurado no inventa peso; una serie especial solo registra la reserva',async()=>{
  const {recordReserve}=await import('./dist/progression.js');
  const s={active:{}},a={...set(20),id:'a'},b={...set(20,9,'normal',false),id:'b'};
  const x={code:'goblet',sets:[a,b]};
  recordReserve(s,x,a,4);assert.deepEqual([b.kg,b.reps],[20,12]);
  b.type='warm';b.done=true;assert.equal(recordReserve(s,x,b,0),null);assert.equal(b.rir,0);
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
