import {addDays,dayKey,parseDay,shortDate,num,fromKg} from './model.js';
import {markedDays} from './habits.js';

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
export function exerciseHistory(state,code){
  return state.history.slice().sort((a,b)=>a.ended-b.ended).flatMap(w=>{
    const sets=w.items.filter(x=>x.code===code).flatMap(x=>x.sets.filter(t=>t.done!==false));
    return sets.length?[{day:w.day,ended:w.ended,sets,volume:sets.reduce((n,t)=>n+(t.kg||0)*t.reps,0)}]:[];
  });
}
export function exerciseProgress(state,code){
  const rows=exerciseHistory(state,code),unit=state.settings.unit;
  const goal=state.strengthGoals?.[code];
  const achieved=goal&&rows.find(r=>r.sets.some(t=>t.kg+1e-8>=goal.kg&&t.reps>=goal.reps));
  const status=goal?`<p class="sheet-help"><b>Meta de fuerza · ${num(fromKg(goal.kg,unit),2)} ${unit} × ${goal.reps}</b><br>${achieved?'Alcanzada el '+parseDay(achieved.day).toLocaleDateString('es-DO'):'Pendiente en tus sesiones guardadas'}</p>`:'';
  if(!rows.length)return status+'<p class="sheet-help">Aquí aparecerán las series de tus sesiones guardadas.</p>';
  const first=new Map();
  for(const row of rows)for(const t of row.sets){const k=t.kg+'|'+t.reps;if(!first.has(k))first.set(k,row);}
  let change='';
  if(rows.length>=2){
    const recent=rows.at(-1), prior=rows.at(-2);
    const load=r=>Math.max(...r.sets.map(t=>t.kg));
    const reps=r=>r.sets.reduce((total,t)=>total+t.reps,0);
    const diff=(n,u)=> (n>0?'+':'')+num(n,2)+' '+u;
    change=`<p class="sheet-help"><b>Última sesión frente a la anterior</b><br>Carga máxima: ${diff(fromKg(load(recent)-load(prior),unit),unit)} · Repeticiones totales: ${diff(reps(recent)-reps(prior),'')} · Volumen: ${diff(fromKg(recent.volume-prior.volume,unit),unit)}</p>`;
  }
  return status+change+rows.slice().reverse().map(r=>`<section class="settings-section"><h3>${new Date(r.ended).toLocaleDateString('es-DO',{year:'numeric',month:'short',day:'numeric'})}</h3><p>${r.sets.length} series · ${num(fromKg(r.volume,unit),2)} ${unit} de volumen</p>${r.sets.map(t=>`<div>${num(fromKg(t.kg,unit),2)} ${unit} × ${t.reps}${first.get(t.kg+'|'+t.reps)===r?' · Primera sesión con esta marca':''}</div>`).join('')}</section>`).join('');
}
