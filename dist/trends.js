import {externalVolume,harder,loadModes,modeFor,sameLoad} from './loads.js';
import {btn,esc,ic} from './ui.js';
import {progressChart} from './progress-chart.js';
import {addDays,dayKey,dayNumber,parseDay,shortDate,num,fromKg,inKg,clock,TYPES,TRACKING,plural,trackingMode,exerciseDef,exercisePosition,roundRest,recordedSetSeconds} from './model.js';
import {markedDays} from './habits.js';
import {hasBlocks,hasReserve,matchesPlannedSeries,normalSeries} from './series-blocks.js';

function reviewDays(state,start,days,offset=0,attended){
  const weights=[],points=[];
  let complete=0,partial=0,kcal=0,known=0,gymDays=0;
  for(let i=0;i<days;i++){
    const date=dayKey(addDays(start,i)),weight=state.weights?.[date],day=state.food?.days?.[date];
    if(Number.isFinite(weight)&&weight>0){weights.push(weight);points.push({day:i+offset,weight,date});}
    if(attended?.has(date))gymDays++;
    if(!day?.entries?.length)continue;
    if(!day.complete){partial++;continue;}
    complete++;
    if(day.entries.every(e=>Number.isFinite(e.nutrients?.kcal)&&Number.isFinite(e.qty))){
      kcal+=day.entries.reduce((n,e)=>n+e.qty*e.nutrients.kcal,0);known++;
    }
  }
  return {start,points,complete,partial,gymDays,known,meanKcal:known?kcal/known:null,mean:weights.length?weights.reduce((a,b)=>a+b,0)/weights.length:null};
}

// The weight chart shows four trailing seven-day windows.
export function reviewWeeks(state,key) {
  const gym=state.habits?.find(h=>h.id==='gym');
  const attended=gym?markedDays(gym,state.history||[]):new Set();
  return Array.from({length:4},(_,w)=>reviewDays(state,addDays(parseDay(key),(w-3)*7-6),7,w*7,attended));
}
export function weightChart(state,key,target){
  const weeks=reviewWeeks(state,key),points=weeks.flatMap(w=>w.points);
  let chart='<p class="form-help">Registra un pesaje para iniciar tu gráfica.</p>';
  if(points.length){
    const values=points.map(p=>p.weight);
    if(Number.isFinite(target))values.push(target);
    const lo=Math.floor(Math.min(...values))-.5,hi=Math.ceil(Math.max(...values))+.5;
    const x=i=>40+244*i/27,y=v=>10+96*(hi-v)/(hi-lo);
    const rule=(v,label,color,dash='')=>`<line x1="38" x2="286" y1="${y(v)}" y2="${y(v)}" stroke="${color}" stroke-dasharray="${dash}"/><text x="1" y="${y(v)+4}" fill="currentColor" font-size="10">${label}</text>`;
    chart=`<svg viewBox="0 0 295 130" width="100%" role="img" aria-label="Pesajes y medias semanales de cuatro semanas">${rule(hi,num(hi),'#ccc')}${rule(lo,num(lo),'#ccc')}${Number.isFinite(target)?rule(target,num(target),'var(--accent)','4 3'):''}
      ${weeks.map((w,i)=>w.mean===null?'':`<line x1="${x(i*7)}" x2="${x(i*7+6)}" y1="${y(w.mean)}" y2="${y(w.mean)}" stroke="#4176af" stroke-width="3"/>`).join('')}
      ${points.map(p=>`<circle cx="${x(p.day)}" cy="${y(p.weight)}" r="3.1" fill="currentColor"><title>${p.date} · ${num(p.weight,2)} kg</title></circle>`).join('')}
      <text x="38" y="127" fill="currentColor" font-size="11">${shortDate(weeks[0].start)}</text><text x="286" y="127" text-anchor="end" fill="currentColor" font-size="11">${shortDate(parseDay(key))}</text></svg>
      <p class="form-help">● Pesajes en kg · Azul: media semanal${Number.isFinite(target)?' · Punteado: objetivo '+num(target)+' kg':''}</p>`;
  }
  const complete=weeks.reduce((n,w)=>n+w.complete,0),partial=weeks.reduce((n,w)=>n+w.partial,0);
  return `<section><h3>Las últimas cuatro semanas</h3>${chart}<p class="form-help">${complete+partial} de 28 días con comidas · ${complete} completos · ${partial} parciales.</p><details class="credits"><summary>Revisar alimentación, peso y gimnasio</summary>${weeks.slice().reverse().map(w=>`<p><b>${shortDate(w.start)} – ${shortDate(addDays(w.start,6))}</b><br>${w.complete} días completos · ${w.partial} parciales · ${w.gymDays} de gimnasio<br>${w.meanKcal==null?'Sin media calórica':num(w.meanKcal,0)+' kcal/día en '+w.known+' días completos con calorías'} · ${w.mean==null?'Sin pesajes':num(w.mean,2)+' kg de media ('+w.points.length+' pesajes)'}</p>`).join('')}</details></section>`;
}
const conditionText=value=>typeof value==='string'?value.trim().replace(/\s+/g,' ').normalize('NFC').toLocaleLowerCase('es'):'';

function recordedPauses(members,items){
  const series=members.map(member=>member.sets.filter(set=>set.done!==false&&normalSeries(set)));
  const count=series[0].length;
  if(count<2||series.some(sets=>sets.length!==count||sets.some(set=>
    Number.isFinite(set.began)&&Number.isFinite(set.finished)&&set.began>set.finished)))return null;

  const completed=items.flatMap(item=>item.sets.filter(set=>set.done!==false&&Number.isFinite(set.finished)));
  const pauses=[];
  for(let i=1;i<count;i++){
    if(series.some(sets=>!Number.isFinite(sets[i-1].finished)||!Number.isFinite(sets[i].began))){pauses.push(null);continue;}
    const end=Math.max(...series.map(sets=>sets[i-1].finished));
    const start=Math.min(...series.map(sets=>sets[i].began));
    const interrupted=completed.some(set=>set.finished>end&&(set.finished<=start||set.began<start));
    pauses.push(start<end||interrupted?null:Math.round((start-end)/1000));
  }
  return pauses.some(Number.isFinite)?pauses:null;
}

export function trainingSetup(item,items,{measureRest=false}={}){
  const group=item.group?items.filter(row=>row.group===item.group):[];
  return {
    group:group.map(row=>row.code).join('|'),
    equipment:conditionText(item.equipment)||conditionText(exerciseDef(item)?.gear),
    rangeOfMotion:conditionText(item.rangeOfMotion),
    rest:group.length?roundRest(group):item.rest,
    pauses:measureRest?recordedPauses(group.length?group:[item],items):null
  };
}

const sameExerciseConditions=(a,b)=>a&&b&&a.group===b.group&&a.equipment===b.equipment&&a.rangeOfMotion===b.rangeOfMotion;

export function sameTrainingSetup(a,b,{upcoming=false}={}){
  if(!sameExerciseConditions(a,b))return false;
  const samePlan=a.rest==null||b.rest==null||a.rest===b.rest;
  if(upcoming||!a.pauses&&!b.pauses)return samePlan;
  if(a.pauses&&b.pauses&&a.pauses.length!==b.pauses.length)return false;
  return (a.pauses??b.pauses).every((_,index)=>{
    const left=a.pauses?.[index], right=b.pauses?.[index];
    if(left==null&&right==null)return samePlan;
    const previous=left??a.rest, recent=right??b.rest;
    return Number.isFinite(previous)&&Number.isFinite(recent)&&Math.abs(previous-recent)<=15;
  });
}

function atPosition(item,items,position){
  const {index,count}=exercisePosition(item,items);
  return index===position.index&&count===position.count;
}

export function exerciseHistory(state,code,mode=state.strengthTraining?.[code]?.loadMode||'standard',tracking=code==='plank'?'time':'load-reps',position){
  return state.history.slice().sort((a,b)=>a.day.localeCompare(b.day)||(a.ended??0)-(b.ended??0)).flatMap(w=>{
    const shape=TRACKING[tracking], items=w.items||[];
    const exercises=items.filter(x=>x.code===code&&trackingMode(x)===tracking&&
      (!shape.load||(x.loadMode||'standard')===mode)&&(!position||atPosition(x,items,position)));
    const sets=exercises.flatMap(x=>x.sets.filter(t=>t.done!==false && (!shape.reps||Number.isInteger(t.reps)&&t.reps>0)));
    const volume=tracking==='load-reps'?sets.reduce((n,t)=>n+externalVolume(t,mode),0):0;
    const exercise=exercises.length===1?exercises[0]:null;
    const setup=exercise?trainingSetup(exercise,items,{measureRest:shape.reps}):null;
    return sets.length?[{id:w.id,day:w.day,ended:w.ended,sets,volume,setup,
      position:exercise?exercisePosition(exercise,items):null,
      plannedNormalSets:exercise?.plannedNormalSets,measuresRest:!!exercise&&!exercise.group}]:[];
  });
}
const recorded=t=>normalSeries(t)&&Number.isFinite(t.kg)&&t.kg>=0;
export function measuredRest(sets,set){
  if(!Number.isFinite(set?.began))return null;
  const ends=sets.filter(t=>t!==set && t.done!==false && Number.isFinite(t.finished) && t.finished<=set.began).map(t=>t.finished);
  return ends.length?Math.round((set.began-Math.max(...ends))/1000):null;
}
export function restContext(state,item,set){
  if(item.group||hasBlocks(set))return '';
  const seconds=measuredRest(item.sets,set);
  if(seconds==null)return '';
  const label=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
  const sameType=t=>!hasBlocks(t)&&(t.type||'normal')===(set.type||'normal');
  const index=item.sets.filter(sameType).indexOf(set);
  const items=state.active?.items||[item];
  const prior=exerciseHistory(state,item.code,modeFor(state,item),trackingMode(item),exercisePosition(item,items)).at(-1);
  const setup=trainingSetup(item,items);
  const previous=prior?.measuresRest&&sameExerciseConditions(prior.setup,setup)?prior.sets.filter(sameType)[index]:null;
  const priorRest=previous && measuredRest(prior.sets,previous);
  const comparison=previous && Math.abs(previous.kg-set.kg)<1e-5 && priorRest!=null;
  return '<p class="form-help">Descanso medido · '+label(seconds)+(comparison?' ('+set.reps+' rep.) · Sesión anterior: '+label(priorRest)+' ('+previous.reps+' rep.)':'')+'</p>';
}
function bestSet(sets,mode){
  return sets.reduce((best,t)=>recorded(t)&&(!best || harder(t.kg,best.kg,mode) || t.kg===best.kg&&t.reps>best.reps)?t:best,null);
}
const loadLabel=(kg,unit)=>num(fromKg(kg,unit),2)+' '+unit;
function comparisonKey(item,items){
  const {index,count}=exercisePosition(item,items);
  return [item.code,item.loadMode||'standard',index,count].join('|');
}
function comparisonName(item,items){
  const {index,count}=exercisePosition(item,items), name=exerciseDef(item)?.name||item.code;
  return count>1?`${name} (${index+1})`:name;
}
export function weeklyReview(state,end,focus,start=dayKey(addDays(parseDay(end),-6))){
  const prior=addDays(parseDay(start),-7),prevStart=dayKey(prior),prevEnd=dayKey(addDays(parseDay(end),-7));
  const unit=state.settings.unit;
  const dates=prevStart===prevEnd?shortDate(prior):shortDate(prior)+' – '+shortDate(parseDay(prevEnd));
  const comparison=show=>show?'<p class="history-previous">Anterior · '+dates+'</p>':'';
  if(focus==='cut'){
    const days=dayNumber(end)-dayNumber(start)+1;
    const now=reviewDays(state,parseDay(start),days),before=reviewDays(state,prior,days);
    const compared=before.mean!=null&&now.mean!=null;
    const weigh=now.mean==null?'Sin pesajes':loadLabel(now.mean,unit);
    const food=now.known?num(now.meanKcal,0)+' kcal/día':'Sin media';
    const daysLogged=now.known?now.known+' '+plural(now.known,'día completo','días completos'):
      now.complete?'Calorías pendientes':now.partial?'Diarios abiertos':'';
    return '<dl class="history-week-stats"><div><dt>Peso medio</dt><dd><strong>'+weigh+'</strong>'+
      (now.points.length?'<small>'+now.points.length+' '+plural(now.points.length,'pesaje','pesajes')+'</small>':'')+
      (compared?'<small>Antes · '+loadLabel(before.mean,unit)+'</small>':'')+'</dd></div>'+
      '<div><dt>Comida media</dt><dd><strong>'+food+'</strong>'+(daysLogged?'<small>'+daysLogged+'</small>':'')+'</dd></div></dl>'+comparison(compared);
  }
  const byLift=new Map();
  for(const w of state.history.filter(w=>w.day>=prevStart && w.day<=end)){
    if(w.day>prevEnd&&w.day<start)continue;
    for(const x of w.items||[]){
      if(trackingMode(x)!=='load-reps')continue;
      const mode=x.loadMode||'standard',sets=x.sets.filter(t=>t.done!==false&&recorded(t)&&Number.isInteger(t.reps)&&t.reps>0);
      if(!sets.length)continue;
      const key=comparisonKey(x,w.items);
      const def=exerciseDef(x);
      if(!byLift.has(key))byLift.set(key,{name:comparisonName(x,w.items),body:/peso corporal/i.test(def?.gear||''),mode,days:new Set(),now:[],before:[]});
      const lift=byLift.get(key);
      const row={sets,setup:trainingSetup(x,w.items,{measureRest:true}),plannedNormalSets:x.plannedNormalSets};
      if(w.day>=start){lift.days.add(w.day);lift.now.push(row);}
      else lift.before.push(row);
    }
  }
  const label=(t,lift)=>t.kg===0&&lift.body&&lift.mode!=='assist'?t.reps+' rep.':loadLabel(t.kg,unit)+' × '+t.reps;
  const work=lift=>lift.now.reduce((sum,row)=>sum+row.sets.length,0);
  const lifts=[...byLift.values()].filter(x=>x.now.length).sort((a,b)=>b.days.size-a.days.size || work(b)-work(a));
  let compared=false;
  const performance=lifts.map(x=>{
    const now=bestSet(x.now.flatMap(row=>row.sets),x.mode);
    const reference=x.now.find(row=>row.sets.includes(now));
    const matching=matchesPlannedSeries(reference,reference.sets.length)?x.before.filter(row=>
      row.sets.length===reference.sets.length&&matchesPlannedSeries(row,row.sets.length)&&sameTrainingSetup(row.setup,reference.setup)):[];
    const before=bestSet(matching.flatMap(row=>row.sets),x.mode);
    if(before)compared=true;
    return '<li><div><strong>'+esc(x.name)+'</strong>'+(x.mode!=='standard'&&loadModes[x.mode]?'<small>'+esc(loadModes[x.mode])+'</small>':'')+
      '</div><div><b>'+label(now,x)+'</b>'+(now.rir==null?'':'<small>'+(now.rir===4?'4+':now.rir)+' en reserva</small>')+
      (before?'<small>Antes · '+label(before,x)+'</small>':'')+'</div></li>';
  }).join('');
  return '<section class="history-best"><h3>Mejores series normales</h3>'+comparison(compared)+
    (performance?'<ul>'+performance+'</ul>':'<p>Sin series registradas esta semana.</p>')+'</section>';
}
function comparableSets(workout){
  const rows=new Map();
  for(const item of workout.items||[]){
    if(trackingMode(item)!=='load-reps')continue;
    const sets=(item.sets||[]).filter(set=>set.done!==false&&recorded(set)&&Number.isInteger(set.reps)&&set.reps>0);
    if(!sets.length||!matchesPlannedSeries(item,sets.length))continue;
    const mode=item.loadMode||'standard';
    rows.set(comparisonKey(item,workout.items),{item,mode,sets,setup:trainingSetup(item,workout.items,{measureRest:true})});
  }
  return rows;
}

const totalReps=sets=>sets.reduce((n,set)=>n+set.reps,0);

function gainText(unit,mode,now,old){
  const delta=totalReps(now)-totalReps(old);
  if(delta>0&&now.every((set,i)=>sameLoad(set.kg,old[i].kg)))
    return '+'+delta+' '+plural(delta,'repetición','repeticiones')+' con la misma carga';
  const sameReps=now.every((set,i)=>set.reps>=old[i].reps);
  const harderLoad=(set,i)=>!sameLoad(set.kg,old[i].kg)&&harder(set.kg,old[i].kg,mode);
  if(!sameReps||!now.some(harderLoad)||!now.every((set,i)=>sameLoad(set.kg,old[i].kg)||harderLoad(set,i)))return '';
  const loads=sets=>[...new Set(sets.map(set=>loadLabel(set.kg,unit)))].join(' / ');
  return (mode==='assist'?'Menos asistencia':'Más carga')+' · '+loads(old)+' → '+loads(now);
}

export function strengthChanges(history,start,end){
  const previous=new Map(), bySession=new Map(), improvements=[];
  let comparisons=0;
  const sessions=history.filter(w=>w.day<=end&&w.kind!=='cardio')
    .slice().sort((a,b)=>a.day.localeCompare(b.day)||(a.ended??0)-(b.ended??0));
  for(const workout of sessions){
    for(const [key,{item,mode,sets,setup}] of comparableSets(workout)){
      const old=previous.get(key);
      previous.set(key,{day:workout.day,sets,setup});
      if(workout.day<start||old?.day===workout.day||old?.sets.length!==sets.length||!sameTrainingSetup(old.setup,setup))continue;
      comparisons++;
      const text=gainText(item.unit,mode,sets,old.sets);
      if(!text)continue;
      const improvement={workoutId:workout.id,day:workout.day,previousDay:old.day,exercise:comparisonName(item,workout.items),
        text,previous:old.sets,current:sets};
      improvements.push(improvement);
      const session=bySession.get(workout.id)||[];
      session.push(improvement);
      bySession.set(workout.id,session);
    }
  }
  return {comparisons,improvements,bySession};
}

export function sessionGains(state,workout){
  const day=workout.day||dayKey(new Date(workout.ended));
  const past=state.history.filter(w=>w.id!==workout.id&&w.ended<=workout.ended);
  const rows=strengthChanges([...past,{...workout,day}],day,day).bySession.get(workout.id)||[];
  const list=sets=>sets.map(t=>t.reps).join('/');
  const reserve=sets=>sets.map(t=>t.rir===4?'4+':t.rir).join('/');
  return rows.length?`<section><h3>Avances de esta sesión</h3>${rows.map(({exercise,text,previousDay,previous,current})=>
    `<div class="lift-card"><strong>${esc(exercise)}</strong><p>${esc(text)}</p><small>${shortDate(parseDay(previousDay))} · ${list(previous)} → ${list(current)} rep.</small>
    ${[...previous,...current].every(hasReserve)?`<p>En reserva · ${reserve(previous)} → ${reserve(current)}</p>`:''}</div>`).join('')}</section>`:'';
}
export function strengthGoalDay(state,code){
  const goal=state.strengthGoals?.[code];
  if(!goal)return null;
  const mode=state.strengthTraining?.[code]?.loadMode||'standard';
  return exerciseHistory(state,code,mode,'load-reps').find(row=>row.sets.some(set=>
    recorded(set)&&(mode==='assist'?set.kg<=goal.kg+1e-8:set.kg+1e-8>=goal.kg)&&set.reps>=goal.reps))?.day??null;
}

const statPeriods=[['week','7 días',7],['month','30 días',30],['quarter','90 días',90],['all','Todo el historial',0]];
const statTabs=[['summary','Estadísticas'],['history','Historial']];
const maxOf=values=>values.length?Math.max(...values):null;
const minOf=values=>values.length?Math.min(...values):null;
const sumOf=values=>values.length?values.reduce((sum,value)=>sum+value,0):null;

function sessionStats(row,tracking,mode){
  const shape=TRACKING[tracking], checks=row.sets.filter(set=>(set.type||'normal')!=='warm');
  const normals=checks.filter(normalSeries);
  const kg=shape.load?normals.map(set=>set.kg).filter(n=>Number.isFinite(n)&&(mode==='assist'?n>=0:n>0)):[];
  const reps=shape.reps?normals.map(set=>set.reps).filter(n=>Number.isSafeInteger(n)&&n>0):[];
  const work=shape.reps?checks.filter(set=>Number.isSafeInteger(set.reps)&&set.reps>0):[];
  const volume=shape.load&&mode!=='assist'?work.map(set=>externalVolume(set,mode)).filter(n=>Number.isFinite(n)&&n>0):[];
  const estimates=tracking==='load-reps'&&!['assist','added'].includes(mode)?normals
    .filter(set=>set.kg>0&&Number.isFinite(set.kg)&&Number.isSafeInteger(set.reps)&&set.reps>=1&&set.reps<=10)
    .map(set=>set.kg*(set.reps===1?1:1+set.reps/30)):[];
  const seconds=shape.time?checks.map(recordedSetSeconds).filter(n=>n!=null):[];
  return {load:mode==='assist'?minOf(kg):maxOf(kg),reps:maxOf(reps),totalReps:sumOf(work.map(set=>set.reps)),
    volume:sumOf(volume),setVolume:maxOf(volume),oneRep:maxOf(estimates),time:maxOf(seconds),totalTime:sumOf(seconds)};
}
function statMetrics(tracking,mode,withWeight){
  const weight=mode==='assist'?'Menor asistencia':mode==='added'?'Mayor lastre':'Mayor peso';
  const load=['load',weight,'weight',mode==='assist'];
  const reps=[['reps','Reps. en una serie','reps'],['totalReps','Reps. por sesión','reps']];
  if(tracking==='time')return [['time','Serie más larga','time'],['totalTime','Tiempo por sesión','time']];
  if(tracking==='load')return [load];
  if(tracking==='reps'||!withWeight)return reps;
  if(mode==='assist')return [load,...reps];
  return [load,['volume','Volumen por sesión','volume'],['setVolume','Volumen en una serie','volume'],
    ...(mode==='added'?[]:[['oneRep','Máximo de 1 rep. estimado','weight']]),...reps];
}
const statFormat=(n,dimension,unit)=>dimension==='time'?clock(n*1000):dimension==='reps'?num(n,0)+' rep.':
  dimension==='volume'?num(fromKg(n,unit),1)+' '+unit+'·rep.':loadLabel(n,unit);
function bestMetric(rows,[key,,,lower]){
  let winner;
  for(const row of rows){
    const n=row.stats[key], previous=winner?.stats[key];
    if(n!=null&&(previous==null||(lower?n<previous:n>previous)))winner=row;
  }
  return winner;
}
const variantOf=(tracking,mode)=>tracking+'|'+(TRACKING[tracking].load?mode:'standard');

function exerciseOptions(state,code,view){
  const preferred=state.active?.items.find(item=>item.code===code&&item.id===state.active.selected)||
    state.routine?.items.find(item=>item.code===code);
  const mode=preferred?.loadMode||state.strengthTraining?.[code]?.loadMode||'standard';
  const initial=variantOf(view.tracking||trackingMode(preferred||{code}),view.loadMode||mode);
  const all=new Set([initial]);
  for(const workout of state.history)for(const item of workout.items||[]){
    if(item.code===code&&item.sets.some(set=>set.done!==false))all.add(variantOf(trackingMode(item),item.loadMode||'standard'));
  }
  const options=[...all].map(value=>{
    const [tracking,loadMode]=value.split('|');
    return [value,TRACKING[tracking].label+(TRACKING[tracking].load?' · '+(loadModes[loadMode]||loadModes.standard):'')];
  });
  const rowsFor=value=>{
    const [tracking,loadMode]=value.split('|');
    return exerciseHistory(state,code,loadMode,tracking).filter(row=>!view.today||row.day<=view.today);
  };
  const selected=all.has(view.variant)?view.variant:rowsFor(initial).length?initial:
    options.slice(1).find(([value])=>rowsFor(value).length)?.[0]||initial;
  const [tracking,loadMode]=selected.split('|');
  return {options,selected,tracking,mode:loadMode,rows:rowsFor(selected).map(row=>({...row,stats:sessionStats(row,tracking,loadMode)}))};
}
const liftSelect=(field,label,options,selected)=>`<label class="lift-select"><span>${label}</span><select data-field="lift-${field}">
  ${options.map(([key,text])=>`<option value="${esc(key)}" ${key===selected?'selected':''}>${esc(text)}</option>`).join('')}</select></label>`;

const normalCount=row=>row.sets.filter(normalSeries).length;
function comparableDays(before,last){
  const count=normalCount(last);
  return before.position?.index===last.position?.index&&before.position?.count===last.position?.count&&
    before.day<last.day&&normalCount(before)===count&&matchesPlannedSeries(before,count)&&
    matchesPlannedSeries(last,count)&&sameTrainingSetup(before.setup,last.setup);
}

function periodComparison(rows,mode,unit,caption=''){
  const sessions=rows.map(row=>({...row,sets:row.sets.filter(normalSeries)})).filter(row=>
    row.sets.length&&matchesPlannedSeries(row,row.sets.length)&&row.sets.every(set=>recorded(set)&&Number.isSafeInteger(set.reps)&&set.reps>0));
  const last=sessions.at(-1);
  if(!last)return '';
  const reference=sessions.find(row=>comparableDays(row,last));
  const prefix=caption?`<small>${esc(caption)}</small>`:'';
  if(!reference)return `<p class="lift-comparison">${prefix}Repite el esquema de series otro día para poder comparar.</p>`;

  const before=reference.sets, current=last.sets;
  const delta=totalReps(current)-totalReps(before);
  const gain=gainText(unit,mode,current,before);
  const sameLoads=current.every((set,index)=>sameLoad(set.kg,before[index].kg));
  const label=gain||(sameLoads?(delta<0?`−${-delta} ${plural(-delta,'repetición','repeticiones')} con la misma carga`:'Misma carga y total de repeticiones'):'Cambió la carga de trabajo');
  const effort=[before.at(-1).rir,current.at(-1).rir];
  const dates=shortDate(parseDay(reference.day))+' → '+shortDate(parseDay(last.day));
  const paired=reference.setup.pauses?.flatMap((seconds,i)=>
    seconds!=null&&last.setup.pauses?.[i]!=null?[[seconds,last.setup.pauses[i]]]:[])||[];
  const avg=index=>clock(Math.round(paired.reduce((sum,pair)=>sum+pair[index],0)/paired.length)*1000);
  const rest=paired.length?`<small>Descanso medido · ${avg(0)} → ${avg(1)}</small>`:'';
  return `<div class="lift-comparison">${prefix}<strong>${esc(label)}</strong><small>${dates} · ${current.length} ${plural(current.length,'serie normal','series normales')}</small>
    ${rest}${effort.every(n=>Number.isInteger(n)&&n>=0&&n<=4)?`<small>Última serie · ${effort.map(n=>n===4?'4+':n).join(' → ')} rep. en reserva</small>`:''}</div>`;
}

function periodComparisons(state,code,mode,unit,start,end,visible){
  if(visible.every(row=>row.position?.count===1))return periodComparison(visible,mode,unit);
  const positions=new Map();
  const inPeriod=day=>day>=start&&day<=end;
  for(const workout of state.history.filter(row=>inPeriod(row.day))){
    for(const item of workout.items||[]){
      if(item.code!==code||trackingMode(item)!=='load-reps'||(item.loadMode||'standard')!==mode)continue;
      const position=exercisePosition(item,workout.items);
      positions.set(`${position.count}|${position.index}`,position);
    }
  }
  return [...positions.values()].sort((a,b)=>a.count-b.count||a.index-b.index).map(position=>{
    const rows=exerciseHistory(state,code,mode,'load-reps',position).filter(row=>inPeriod(row.day));
    const caption=position.count>1?`Aparición ${position.index+1} de ${position.count}`:'Una aparición en la rutina';
    return periodComparison(rows,mode,unit,caption);
  }).join('');
}

export function exerciseProgress(state,code,view={}){
  const {options,selected,tracking,mode,rows}=exerciseOptions(state,code,view);
  const unit=view.unit||state.settings.unit;
  const tab=statTabs.some(([id])=>id===view.tab)?view.tab:'summary';
  const header='<div class="segmented lift-tabs" role="group" aria-label="Vista del ejercicio">'+statTabs.map(([id,title])=>
    btn('exercise-stats-tab',title,'',id===tab?'on':'',`data-value="${id}" aria-pressed="${id===tab}"`)).join('')+'</div>';
  const variant=options.length>1?liftSelect('variant','Tipo de registro',options,selected):'';
  const today=view.today||rows.at(-1)?.day||dayKey(new Date()), period=statPeriods.find(([id])=>id===(view.period||'all'))||statPeriods[3];
  const start=period[2]?dayKey(addDays(parseDay(today),1-period[2])):'';
  const visible=rows.filter(row=>row.day>=start&&row.day<=today);
  const periodSelect=liftSelect('period','Periodo',statPeriods,period[0]);
  if(tab==='history'){
    const limit=view.limit||8, latest=visible.slice(-limit).reverse(), shape=TRACKING[tracking];
    const list=latest.map(row=>`<details class="lift-session"><summary><strong>${shortDate(parseDay(row.day))}</strong>
      <span>${row.sets.length} ${plural(row.sets.length,'serie','series')}</span></summary><table><thead><tr><th>Serie</th>
      ${shape.load?`<th>${mode==='assist'?'Asistencia':'Peso'}</th>`:''}${shape.reps?'<th>Rep.</th>':''}${shape.time?'<th>Tiempo</th>':''}</tr></thead>
      <tbody>${row.sets.map((set,index)=>{
        const type=normalSeries(set)?'':hasBlocks(set)?' · Por bloques':' · '+(TYPES[set.type]?.name||'Especial');
        const rest=row.measuresRest?measuredRest(row.sets,set):null;
        const seconds=shape.time?recordedSetSeconds(set):null;
        const extra=[rest!=null?'Descanso '+rest+' s':'',hasReserve(set)?(set.rir===4?'4+':set.rir)+' en reserva':''].filter(Boolean).join(' · ');
        return `<tr><td>${index+1}${esc(type)}</td>${shape.load?`<td>${Number.isFinite(set.kg)?loadLabel(set.kg,unit):'—'}</td>`:''}
          ${shape.reps?`<td>${num(set.reps,0)}</td>`:''}${shape.time?`<td>${seconds!=null?clock(seconds*1000):'—'}</td>`:''}</tr>
          ${extra?`<tr class="lift-set-extra"><td colspan="${shape.load&&shape.reps?3:2}">${extra}</td></tr>`:''}`;
      }).join('')}</tbody></table>${row.id?btn('record','Ver entrenamiento','','button small',`data-id="${esc(row.id)}"`):''}</details>`).join('');
    return `${header}${variant}<div class="lift-filter-row">${periodSelect}</div><section class="lift-card"><h3>Sesiones guardadas</h3>
      ${list||'<p>Sin sesiones en este periodo.</p>'}${visible.length>limit?btn('exercise-history-more','Ver más sesiones','plus','button wide'):''}</section>`;
  }
  const metrics=statMetrics(tracking,mode,!rows.length||rows.some(row=>row.stats.load!=null||row.stats.volume!=null));
  const metric=metrics.find(([key])=>key===view.metric)||metrics[0];
  const [key,label,dimension,lower]=metric, format=n=>statFormat(n,dimension,unit);
  const measured=visible.filter(row=>row.stats[key]!=null);
  const points=measured.map(row=>({day:row.day,time:row.ended,value:row.stats[key]}));
  const last=points.at(-1), previous=points.at(-2);
  const comparable=previous&&(tracking!=='load-reps'||comparableDays(measured.at(-2),measured.at(-1)));
  const delta=comparable?last.value-previous.value:0, changeText=delta?format(Math.abs(delta)):'';
  const comparison=tracking==='load-reps'?periodComparisons(state,code,mode,unit,start,today,visible):'';
  const recordCards=metrics.filter(([id])=>id!=='totalReps'&&id!=='totalTime').map(row=>{
    const winner=bestMetric(rows,row);
    return winner?`<div><dt>${row[1]}</dt><dd><b>${statFormat(winner.stats[row[0]],row[2],unit)}</b><time datetime="${winner.day}">${shortDate(parseDay(winner.day))}</time></dd></div>`:'';
  }).join('');
  return `${header}${variant}<div class="lift-flow">
    <section class="lift-card lift-stat-chart"><h3>${ic('chart',19)} Progreso</h3>
      <div class="lift-filter-row">${liftSelect('metric','Estadística',metrics,metric[0])}${periodSelect}</div>
      ${last?`<div class="lift-stat-reading"><div><small>${shortDate(parseDay(last.day))}</small><strong class="lift-number">${format(last.value)}</strong></div>
        ${changeText?`<span class="lift-stat-delta ${(lower?delta<0:delta>0)?'up':''}">${delta<0?'−':'+'}${changeText}<small>vs. anterior</small></span>`:''}</div>
        ${progressChart(points.map(point=>dimension==='weight'||dimension==='volume'?{...point,value:fromKg(point.value,unit)}:point),{
          label,format:n=>format(dimension==='weight'||dimension==='volume'?inKg(n,unit):n),digits:dimension==='time'||dimension==='reps'?0:1})}`:
        `<div class="lift-chart-empty">${ic('chart',25)}<p>${rows.length?'Sin datos para esta estadística en el periodo.':'Tu progreso aparecerá al guardar una sesión con este ejercicio.'}</p></div>`}
      ${key==='oneRep'?'<small>Estimación con series normales de hasta 10 repeticiones.</small>':key==='volume'||key==='setVolume'?'<small>Volumen = peso × repeticiones de trabajo.</small>':''}
      ${comparison}
    </section>
    ${recordCards?`<section class="lift-card lift-personal"><div class="lift-heading"><h3>${ic('medal',19)} Récords personales</h3><small>Todo el historial</small></div>
      <dl class="lift-record-grid">${recordCards}</dl></section>`:''}</div>`;
}

export function workoutPersonalRecords(state,workout){
  const records=[];
  const seen=new Set();
  for(const item of workout.items||[]){
    const tracking=trackingMode(item), mode=item.loadMode||'standard', variant=item.code+'|'+variantOf(tracking,mode);
    if(seen.has(variant))continue;
    seen.add(variant);
    const rows=exerciseHistory(state,item.code,mode,tracking);
    const current=rows.find(row=>row.id===workout.id);
    const prior=rows.filter(row=>row.day<workout.day||row.day===workout.day&&row.id!==workout.id&&row.ended<workout.ended);
    if(!current||!prior.length)continue;
    const stats=sessionStats(current,tracking,mode), history=prior.map(row=>({...row,stats:sessionStats(row,tracking,mode)}));
    for(const metric of statMetrics(tracking,mode,stats.load!=null||stats.volume!=null)){
      const [key,label,dimension,lower]=metric, value=stats[key], previous=bestMetric(history,metric)?.stats[key];
      if(value!=null&&previous!=null&&(lower?previous-value:value-previous)>1e-6&&
        statFormat(value,dimension,state.settings.unit)!==statFormat(previous,dimension,state.settings.unit)){
        records.push({name:item.definition?.name||item.code,label,value:statFormat(value,dimension,state.settings.unit)});
        break;
      }
    }
  }
  return records;
}
