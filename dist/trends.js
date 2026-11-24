import {externalVolume,harder,loadModes,modeFor} from './loads.js';
import {esc,ic} from './ui.js';
import {addDays,dayKey,parseDay,shortDate,num,fromKg,TYPES,TRACKING,plural,trackingMode} from './model.js';
import {markedDays} from './habits.js';
import {setResult} from './training.js';
import {hasBlocks,normalSeries} from './series-blocks.js';

// Weekly windows end on the selected date, so future entries never affect a review.
export function reviewWeeks(state,key) {
  const gym=state.habits?.find(h=>h.id==='gym');
  const attended=gym?markedDays(gym,state.history||[]):new Set();
  return Array.from({length:4},(_,w)=>{
    const start=addDays(parseDay(key),(w-3)*7-6);
    const weights=[],points=[];
    let complete=0,partial=0,kcal=0,known=0,gymDays=0;
    for(let i=0;i<7;i++){
      const date=dayKey(addDays(start,i)),weight=state.weights?.[date],day=state.food?.days?.[date];
      if(Number.isFinite(weight)&&weight>0){weights.push(weight);points.push({day:i+w*7,weight,date});}
      if(attended.has(date))gymDays++;
      if(!day?.entries?.length)continue;
      if(!day.complete){partial++;continue;}
      complete++;
      if(day.entries.every(e=>Number.isFinite(e.nutrients?.kcal)&&Number.isFinite(e.qty))){
        kcal+=day.entries.reduce((n,e)=>n+e.qty*e.nutrients.kcal,0);known++;
      }
    }
    return {start,points,complete,partial,gymDays,known,meanKcal:known?kcal/known:null,mean:weights.length?weights.reduce((a,b)=>a+b,0)/weights.length:null};
  });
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
export function exerciseHistory(state,code,mode=state.strengthTraining?.[code]?.loadMode||'standard',tracking=code==='plank'?'time':'load-reps'){
  return state.history.slice().sort((a,b)=>a.ended-b.ended).flatMap(w=>{
    const usesLoad=TRACKING[tracking].load;
    const exercises=(w.items||[]).filter(x=>x.code===code && trackingMode(x)===tracking && (!usesLoad || (x.loadMode||'standard')===mode));
    const sets=exercises.flatMap(x=>x.sets.filter(t=>t.done!==false && (!TRACKING[tracking].reps || Number.isInteger(t.reps) && t.reps>0)));
    const volume=tracking==='load-reps'?sets.reduce((n,t)=>n+externalVolume(t,mode),0):0;
    return sets.length?[{day:w.day,ended:w.ended,sets,volume,measuresRest:!w.timeEdit&&!exercises.some(item=>item.group)}]:[];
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
  const prior=exerciseHistory(state,item.code,modeFor(state,item),trackingMode(item)).at(-1);
  const previous=prior?.measuresRest?prior.sets.filter(sameType)[index]:null;
  const priorRest=previous && measuredRest(prior.sets,previous);
  const comparison=previous && Math.abs(previous.kg-set.kg)<1e-5 && priorRest!=null;
  return '<p class="form-help">Descanso medido · '+label(seconds)+(comparison?' ('+set.reps+' rep.) · Sesión anterior: '+label(priorRest)+' ('+previous.reps+' rep.)':'')+'</p>';
}
function bestSet(sets,mode){
  return sets.reduce((best,t)=>recorded(t)&&(!best || harder(t.kg,best.kg,mode) || t.kg===best.kg&&t.reps>best.reps)?t:best,null);
}
const loadLabel=(kg,unit)=>num(fromKg(kg,unit),2)+' '+unit;
export function weeklyReview(state,end,focus){
  const start=dayKey(addDays(parseDay(end),-6)),prevStart=dayKey(addDays(parseDay(end),-13));
  const byLift=new Map();
  for(const w of state.history.filter(w=>w.day>=prevStart && w.day<=end)){
    for(const x of w.items||[]){
      if(trackingMode(x)!=='load-reps')continue;
      const mode=x.loadMode||'standard',sets=x.sets.filter(t=>t.done!==false && recorded(t));
      if(!sets.length)continue;
      const key=x.code+'|'+mode;
      if(!byLift.has(key))byLift.set(key,{name:x.definition?.name||x.code,mode,days:new Set(),now:[],before:[]});
      const lift=byLift.get(key);
      if(w.day>=start){lift.days.add(w.day);lift.now.push(...sets);}
      else lift.before.push(...sets);
    }
  }
  const unit=state.settings.unit;
  const label=t=>loadLabel(t.kg,unit)+' × '+t.reps+(t.rir==null?' · reserva sin registrar':' · '+(t.rir===4?'4+':t.rir)+' en reserva');
  const lifts=[...byLift.values()].filter(x=>x.now.length).sort((a,b)=>b.days.size-a.days.size || b.now.length-a.now.length);
  const performance=lifts.map(x=>{
    const before=bestSet(x.before,x.mode);
    return '<div class="lift-card"><h3>'+esc(x.name)+'</h3><small>'+loadModes[x.mode]+' · '+x.now.length+' series normales</small><p>Esta semana · '+label(bestSet(x.now,x.mode))+'</p><small>'+(before?'Semana anterior · '+label(before):'Sin registro comparable la semana anterior')+'</small></div>';
  }).join('')||'<p class="form-help">Sin series normales registradas esta semana.</p>';
  let nutrition='';
  if(focus==='cut'){
    const [before,now]=reviewWeeks(state,end).slice(-2);
    const kg=v=>num(v,2)+' kg';
    nutrition='<div class="lift-card"><h3>Peso medio</h3><p>'+(now.mean==null?'Sin pesajes':kg(now.mean)+' · '+now.points.length+' '+plural(now.points.length,'pesaje','pesajes'))+'</p><small>'+(before.mean!=null?'Semana anterior · '+kg(before.mean):'Sin pesajes la semana anterior')+'</small></div>'+
      '<div class="lift-card"><h3>Alimentación</h3><p>'+now.complete+' '+plural(now.complete,'día completo','días completos')+' · '+now.partial+' '+plural(now.partial,'parcial','parciales')+' · '+(7-now.complete-now.partial)+' sin comidas</p><small>'+(now.known?num(now.meanKcal,0)+' kcal/día de media en '+now.known+' días completos con calorías registradas':'Sin días completos con calorías para calcular la media')+'</small></div>';
  }
  return nutrition+'<h2>Mejor serie por ejercicio</h2>'+performance;
}
function comparableSets(workout){
  const rows=new Map();
  for(const item of workout.items||[]){
    if(trackingMode(item)!=='load-reps')continue;
    const sets=(item.sets||[]).filter(set=>set.done!==false&&recorded(set)&&Number.isInteger(set.reps)&&set.reps>0);
    if(!sets.length)continue;
    const mode=item.loadMode||'standard', key=item.code+'|'+mode;
    const row=rows.get(key)||{item,mode,sets:[]};
    row.sets.push(...sets);
    rows.set(key,row);
  }
  return rows;
}

function gainText(item,mode,now,old){
  const total=sets=>sets.reduce((n,set)=>n+set.reps,0);
  const equivalent=(a,b)=>Math.abs(a-b)<1e-5;
  const delta=total(now)-total(old);
  if(delta>0&&now.every((set,i)=>equivalent(set.kg,old[i].kg)))
    return '+'+delta+' '+plural(delta,'repetición','repeticiones')+' con la misma carga';
  const sameReps=now.every((set,i)=>set.reps>=old[i].reps);
  const harderLoad=(set,i)=>!equivalent(set.kg,old[i].kg)&&harder(set.kg,old[i].kg,mode);
  if(!sameReps||!now.some(harderLoad)||!now.every((set,i)=>equivalent(set.kg,old[i].kg)||harderLoad(set,i)))return '';
  const loads=sets=>[...new Set(sets.map(set=>loadLabel(set.kg,item.unit)))].join(' / ');
  return (mode==='assist'?'Menos asistencia':'Más carga')+' · '+loads(old)+' → '+loads(now);
}

export function strengthChanges(history,start,end){
  const previous=new Map(), bySession=new Map(), improvements=[];
  let comparisons=0;
  const sessions=history.filter(w=>w.day<=end&&w.kind!=='cardio')
    .slice().sort((a,b)=>a.day.localeCompare(b.day)||(a.ended??0)-(b.ended??0));
  for(const workout of sessions){
    for(const [key,{item,mode,sets}] of comparableSets(workout)){
      const old=previous.get(key);
      previous.set(key,{day:workout.day,sets});
      if(workout.day<start||old?.sets.length!==sets.length)continue;
      comparisons++;
      const text=gainText(item,mode,sets,old.sets);
      if(!text)continue;
      const improvement={workoutId:workout.id,day:workout.day,previousDay:old.day,exercise:item.definition?.name||item.code,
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
    ${[...previous,...current].every(set=>Number.isInteger(set.rir))?`<p>En reserva · ${reserve(previous)} → ${reserve(current)}</p>`:''}</div>`).join('')}</section>`:'';
}
const setLabel=(t,unit)=>t.kg>0?loadLabel(t.kg,unit)+' × '+t.reps:t.reps+' rep.';
export function latestPerformance(state,item){
  const mode=modeFor(state,item),tracking=trackingMode(item),rows=exerciseHistory(state,item.code,mode,tracking), row=rows.at(-1);
  if(!row)return '<p class="form-help">Todavía no hay series guardadas para este ejercicio.</p>';
  if(tracking!=='load-reps')return '<p>Última sesión · '+row.sets.map(set=>setResult(item,set)).join(' / ')+'</p>';
  const best=bestSet(row.sets,mode), reps=row.sets.reduce((n,t)=>n+t.reps,0);
  const sameLoad=best && rows.at(-2)?.sets.filter(t=>recorded(t)&&Math.abs(best.kg-t.kg)<.00001);
  const difference=sameLoad?.length?best.reps-Math.max(...sameLoad.map(t=>t.reps)):0;
  return '<div class="lift-heading"><h3>Última sesión</h3><small>'+shortDate(parseDay(row.day))+'</small></div>'+
    (best?'<small>Mejor serie normal</small><strong class="lift-number">'+setLabel(best,item.unit)+'</strong>':'')+
    '<p>'+row.sets.length+' '+plural(row.sets.length,'serie','series')+' · '+reps+' repeticiones totales</p>'+
    (difference?'<div class="lift-delta">'+(difference>0?'+':'')+difference+' '+plural(Math.abs(difference),'repetición','repeticiones')+' a igual carga frente a la sesión anterior</div>':'');
}
function loadGraph(rows,unit,mode){
  const points=rows.map(r=>({day:r.day,best:bestSet(r.sets,mode)})).filter(r=>r.best).slice(-12);
  if(!points.length)return '';
  const weighted=mode==='assist'||points.some(p=>p.best.kg>0);
  const values=points.map(p=>weighted?fromKg(p.best.kg,unit):p.best.reps);
  const min=Math.min(...values),max=Math.max(...values);
  const coords=values.map((v,i)=>({x:values.length===1?150:25+i*250/(values.length-1),y:max===min?46:70-(v-min)/(max-min)*42}));
  const labels=coords.map((p,i)=>{
    const value=num(values[i],2);
    const show=values.length<=5 || i===0 || i===values.length-1;
    return '<circle cx="'+p.x+'" cy="'+p.y+'" r="4"><title>'+shortDate(parseDay(points[i].day))+' · '+value+(weighted?' '+unit:' rep.')+'</title></circle>'+(show?'<text x="'+p.x+'" y="'+(p.y-10)+'" text-anchor="middle">'+value+'</text>':'');
  }).join('');
  return '<section class="lift-card"><h3>Evolución</h3><small>'+(mode==='assist'?'Menor asistencia por sesión ('+unit+')':weighted?'Carga máxima por sesión ('+unit+')':'Máximo de repeticiones por serie')+' · series normales</small><svg class="lift-graph" viewBox="0 0 300 84" role="img" aria-label="Evolución de las últimas '+values.length+' sesiones con series normales"><path d="M20 71H280" class="lift-axis"/><polyline points="'+coords.map(p=>p.x+','+p.y).join(' ')+'"/>'+labels+'</svg><div class="lift-heading"><small>'+shortDate(parseDay(points[0].day))+'</small>'+(points.length>1?'<small>'+shortDate(parseDay(points.at(-1).day))+'</small>':'')+'</div></section>';
}
export function exerciseProgress(state,code){
  const mode=state.strengthTraining?.[code]?.loadMode||'standard',rows=exerciseHistory(state,code,mode,'load-reps'), unit=state.settings.unit, goal=state.strengthGoals?.[code];
  const alternatives=['reps','load','time'].map(tracking=>{
    const history=exerciseHistory(state,code,mode,tracking);
    const item={unit,tracking};
    return history.length?`<section class="lift-card"><h3>${TRACKING[tracking].label}</h3>${history.slice().reverse().map(row=>`<p>${shortDate(parseDay(row.day))} · ${row.sets.map(set=>setResult(item,set)).join(' / ')}</p>`).join('')}</section>`:'';
  }).join('');
  const achieved=goal&&rows.find(r=>r.sets.some(t=>recorded(t)&&(mode==='assist'?t.kg<=goal.kg+1e-8:t.kg+1e-8>=goal.kg)&&t.reps>=goal.reps));
  const status=goal?'<section class="lift-card"><h3>Meta de fuerza</h3><strong>'+loadLabel(goal.kg,unit)+' × '+goal.reps+'</strong><p>'+(achieved?'Alcanzada el '+shortDate(parseDay(achieved.day)):'Pendiente en tus series normales')+'</p></section>':'';
  if(!rows.length)return status+(alternatives||'<p class="sheet-help">Aquí aparecerán las series de tus sesiones guardadas.</p>');
  let mark=null, markDate;
  const first=new Map();
  for(const row of rows)for(const t of row.sets){
    const key=t.kg+'|'+t.reps+'|'+(t.type||'normal'); if(!first.has(key))first.set(key,row);
    const candidate=bestSet(mark?[mark,t]:[t],mode);if(candidate!==mark){mark=candidate;markDate=row.day;}
  }
  const record=mark?'<section class="lift-card lift-record">'+ic('medal',34)+'<div><small>Mejor serie normal · '+loadModes[mode]+'</small><strong class="lift-number">'+setLabel(mark,unit)+'</strong><small>'+parseDay(markDate).toLocaleDateString('es-DO',{dateStyle:'long'})+'</small></div></section>':'';
  return '<div class="lift-flow">'+record+loadGraph(rows,unit,mode)+status+'<section class="lift-card"><h3>Historial de sesiones</h3>'+rows.slice().reverse().map((r,i)=>{
    const best=bestSet(r.sets,mode);
    return '<details class="lift-session" '+(i===0?'open':'')+'><summary><strong>'+shortDate(parseDay(r.day))+'</strong><span>'+r.sets.length+' '+plural(r.sets.length,'serie','series')+(best?' · '+setLabel(best,unit):'')+'</span></summary><table><thead><tr><th>Serie</th><th>Carga</th><th>Rep.</th></tr></thead><tbody>'+r.sets.map((t,j)=>{
      const blocked=hasBlocks(t),type=blocked?'Por bloques':TYPES[t.type||'normal']?.name||'Serie';
      const rest=r.measuresRest?measuredRest(r.sets,t):null;
      const firstDay=!blocked&&first.get(t.kg+'|'+t.reps+'|'+(t.type||'normal'))===r;
      return '<tr><td>'+ (j+1)+(normalSeries(t)?'':' · '+esc(type))+'</td><td>'+(Number.isFinite(t.kg)?loadLabel(t.kg,unit):'—')+'</td><td>'+t.reps+(rest!=null?' · descanso '+rest+' s':'')+(t.rir!=null?' · '+(t.rir===4?'4+':t.rir)+' en reserva':'')+(firstDay?' <span class="lift-first" title="Primera sesión con esta marca" aria-label="Primera sesión con esta marca">✦</span>':'')+'</td></tr>';
    }).join('')+'</tbody></table><p>'+(mode==='assist'?'Asistencia excluida del volumen externo':'Volumen registrado · '+loadLabel(r.volume,unit))+'</p></details>';
  }).join('')+'</section>'+alternatives+'</div>';
}
