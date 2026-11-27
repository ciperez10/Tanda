import {referenceMet} from './lift-catalog.js';
import {calendarState,weekCalendar} from './week-calendar.js';
import {exerciseRecommendation,latestWorkSet,pendingFinalReserve,recommendationChanges,recommendationHistory,recommendationKey,todayRecommendation} from './progression.js';
import {loadModes,modeFor} from './loads.js';
import {sessionGains} from './trends.js';
import {historyPage} from './daily-history.js';
import { cardioDetails } from './cardio.js';
import { exerciseMedia } from './exercises.js';
import { exerciseDef, exerciseEnergy, exercisePosition, TYPES, TRACKING, clock, currentWeight, dayKey, duration, fromKg, fullDate, isBodyweightExercise, num, parseDay, plural, runningSeries, shortDate, totals, trackingMode, weightText } from './model.js';
import { foodPage } from './food.js';
import { todoPage } from './todo-view.js';
import { habitsPage } from './habits.js';
import { brandMark, btn, calendarDate, emptyState, esc, ib, ic, pageHeading, touchToggle } from './ui.js';
import {muscleGroups,reserveChoices,setResult} from './training.js';
import {hasBlocks,hasReserve} from './series-blocks.js';
import {openOrderButton,orderGroups,roundRestControl} from './routine-order.js';
import {backupBadge} from './backups.js';

export function offlineText(status) {
  return {ready:'Lista sin conexión', pending:'Preparando modo sin conexión', error:'Modo sin conexión pendiente'}[status];
}
function nav(active) {
  return `<nav class="bottom-nav" aria-label="Secciones de Tanda">${[['entrenar','train','Entrenar'],['habitos','habits','Hábitos'],['comida','meal','Comida'],['pendientes','tasks','To Do'],['historial','history','Historial']].map(([id,icon,label])=>`<button type="button" data-act="nav" data-to="${id}" class="nav-item ${active===id?'active':''}" ${active===id?'aria-current="page"':''}>${ic(icon)}<span>${label}</span></button>`).join('')}</nav>`;
}
const counts = items => ({count:items.length, sets:items.reduce((n,x)=>n+x.sets.length,0)});
function planSummary(item, active, grouped) {
  const mode = trackingMode(item), n = item.sets.length;
  if (active) return item.sets.filter(set=>set.done).length + '/' + n + ' series completadas';
  const targets = new Set(item.sets.map(set=>mode==='time'?set.targetSeconds:TRACKING[mode].reps?set.reps:null));
  const target = targets.size===1 ? targets.values().next().value : null;
  return n+' '+plural(n,'serie','series')+(target?' × '+target+(mode==='time'?' s':' rep.'):'')
    +(item.sets.some(hasBlocks)?' · por bloques':'')+(!grouped&&item.rest?' · '+clock(item.rest*1000)+' de descanso':'');
}
export function itemList(items, active, editable=true) {
  let index=0;
  return orderGroups(items).map(({items:block,label})=>`<div class="exercise-block ${label?'super':''}" ${label?`role="group" aria-label="${label}"`:''}>${label?`<div class="superset-heading"><span class="group-label">${ic('link',14)} ${label}</span>${roundRestControl(block,editable?(active?'active':'routine'):'')}</div>`:''}
    ${block.map(x=>{const e=exerciseDef(x); ++index;
      return `<button class="exercise-row" data-act="${active?'jump-exercise':'preview'}" data-id="${x.id}"><span class="row-n">${index}</span>${exerciseMedia(x)}<span class="row-title"><strong>${esc(e.name)}</strong><small>${planSummary(x,active,!!label)}</small></span>${ic(active?'right':'edit',17)}</button>`;}).join('')}</div>`).join('');
}
function trainingCalendar(history,dates){
  const trained=new Set(history.map(w=>w.day));
  return weekCalendar({...dates,classes:'training-calendar',status:day=>({
      recorded:trained.has(day),
      label:trained.has(day)?'entrenamiento registrado':day<=dates.today?'sin entrenamiento registrado':''
    })});
}
function home(s,ui) {
  const a=s.active, plan=a||s.routine, c=counts(plan.items);
  const dates=calendarState(ui,'entrenar'), {key,today}=dates;
  const sessions=s.history.filter(w=>w.day===key);
  const top=pageHeading('Entrenar')+trainingCalendar(s.history,dates);
  const records=sessions.map(w=>`<button type="button" class="training-record" data-act="record" data-id="${esc(w.id)}">
    <span class="record-icon">${ic(w.kind==='cardio'?'timer':'train',18)}</span><span><strong>${esc(w.name)}</strong><small>${duration(w.ms)}</small></span>${ic('right',15)}</button>`).join('');
  const history=`<section class="panel training-history"><div class="panel-title"><h2>Entrenamientos del día</h2>
    ${records?btn('go-activity','Actividad','history','button small',`data-day="${key}"`):''}</div>
    ${records?'<div class="training-records">'+records+'</div>':'<p class="training-no-records">Sin registros este día.</p>'}
    ${key!==today?`<div class="training-day-actions">${btn('ex-library','Ejercicios','grid')}</div>`:''}</section>`;
  if(key!==today)return top+`<div class="narrow">${history}</div>`;
  const muscles=[...new Set(plan.items.flatMap(x=>muscleGroups(exerciseDef(x).muscle)))].filter(group=>group!=='Sin clasificar');
  return `${top}
    <div class="training-layout">
      <div class="training-quick" role="group" aria-label="Accesos rápidos">
      ${btn('ex-library','Ejercicios','grid','button')}
      ${btn('cardio-open','Registrar cardio','timer','button')}
      ${btn('profile-measures','Registrar peso','target','button',`data-day="${today}"`)}</div>
      <section class="routine-hero"><div class="hero-top"><span class="hero-tag">${a?(a.ended?'Por guardar':'Sesión en curso'):'Preparar sesión'}</span>
      ${btn('routines','Mis rutinas','layers','hero-change')}</div><div class="hero-content"><h2>${esc(plan.name)}</h2>
      ${c.count?`<div class="hero-meta"><span>${ic('train',17)}${c.count} ${plural(c.count,'ejercicio','ejercicios')}</span><i></i><span>${ic('layers',17)}${c.sets} ${plural(c.sets,'serie','series')}</span></div>`:''}
      ${a||c.count?btn(a?'resume':'start',a?(a.ended?'Revisar resumen':'Continuar sesión'):'Iniciar entrenamiento','play','button primary hero-cta')
        :btn('catalog','Añadir primer ejercicio','plus','button primary hero-cta','data-context="routine"')}
      ${a?btn('discard','Cancelar entrenamiento','close','text-danger session-cancel hero-cancel',`data-id="${esc(a.id)}"`):''}</div></section>
      ${c.count?`<section class="panel routine-list"><div class="panel-title"><h2>Ejercicios de la rutina</h2>${!a?.ended?btn('catalog','Añadir','plus','button small',`data-context="${a?'active':'routine'}"`):''}</div>
      ${c.count>1&&!a?.ended?openOrderButton(a?'active':'routine'):''}
      ${itemList(plan.items,!!a,!a?.ended)}
      ${muscles.length?`<div class="routine-muscles"><h3>Grupos musculares</h3><ul>${muscles.map(group=>'<li>'+esc(group)+'</li>').join('')}</ul></div>`:''}
      ${btn('save-template',a&&plan.templateId?'Guardar una copia':plan.templateId?'Guardar rutina':'Guardar como rutina','save','button small routine-save')}</section>`:''}
      ${records?history:''}</div>`;
}
export function sessionExerciseList(workout) {
  const groups=orderGroups(workout.items);
  return `<div class="session-switch-actions">${btn('catalog','Añadir ejercicio','plus','button small','data-context="active"')}
    ${workout.items.length>1?openOrderButton('active'):''}</div><div class="session-switch-list">${groups.map(({items,label})=>`
    <div class="exercise-block${label?' super':''}" ${label?`role="group" aria-label="${label}"`:''}>${label?`<span class="group-label">${ic('link',14)} ${label}</span>`:''}
    ${items.map(item=>{
      const current=item.id===workout.selected, done=item.sets.filter(set=>set.done).length;
      const completed=done>0&&done===item.sets.length;
      return `<button type="button" class="exercise-row session-switch-row" data-act="select-exercise" data-id="${esc(item.id)}" ${current?'aria-current="true"':''}>
        ${exerciseMedia(item)}<span class="row-title"><strong>${esc(exerciseDef(item).name)}</strong><small>${done} de ${item.sets.length} series${current?' · Actual':''}</small></span>
        ${completed?ic('check',17):current?'':ic('right',16)}</button>`;
    }).join('')}</div>`).join('')}</div>`;
}
function recommendationLoad(item,kg,mode){
  if(!Number.isFinite(kg))return mode==='assist'?'Asistencia pendiente':'Carga pendiente';
  const load=num(fromKg(kg,item.unit),2)+' '+item.unit;
  if(mode==='assist')return kg===0?'Sin asistencia':load+' de asistencia';
  if(kg===0&&(mode==='added'||isBodyweightExercise(item)))return 'Peso corporal';
  return load;
}

function recapResult(item,set,mode){
  if(trackingMode(item)!=='load-reps')return setResult(item,set,false);
  const load=recommendationLoad(item,set.kg,mode);
  return load+(mode==='assist'||load==='Peso corporal'?' · ':' × ')+num(set.reps,0)+' rep.';
}

function recommendationLine(item,targets,mode){
  if(!targets.length)return '';
  const first=targets[0], reps=targets.map(set=>set.reps);
  const withLoad=TRACKING[trackingMode(item)].load;
  if(withLoad&&!targets.every(set=>Math.abs(set.kg-first.kg)<0.00001)){
    return targets.length<=4?targets.map(set=>recapResult(item,set,mode)).join(' / '):targets.length+' series a cargas distintas';
  }
  const series=reps.every(n=>n===first.reps)?reps.length+' × '+first.reps+' rep.':
    reps.length<=6?reps.join(' / ')+' rep.':reps.length+' series · '+Math.min(...reps)+'–'+Math.max(...reps)+' rep.';
  return withLoad?recommendationLoad(item,first.kg,mode)+' · '+series:series;
}

function sessionEffort(active,item,work){
  const local=work?{item,set:work}:null;
  const latest=active?.items?.reduce((last,exercise)=>{
    if(!TRACKING[trackingMode(exercise)].reps)return last;
    const set=latestWorkSet(exercise);
    return set?.finished>(last?.set.finished??0)?{item:exercise,set}:last;
  },local);
  return latest&&latest.set.rir==null?latest:local;
}

export function sessionGuidance(state,item,context='active',quickReserve=null) {
  const mode=modeFor(state,item), tracking=trackingMode(item), history=recommendationHistory(state,item);
  const last=history.at(-1), routine=context==='routine';
  const work=!routine&&TRACKING[tracking].reps?latestWorkSet(item):null;
  const recent=!routine?sessionEffort(state.active,item,work):null;
  const effort=recent?.set===quickReserve?.set?null:recent;
  if(!last&&!effort)return '';
  const rec=routine?exerciseRecommendation(state,item,{history}):todayRecommendation(state,item,history);
  const running=!routine&&state.active&&runningSeries(state.active);
  const changes=running?[]:recommendationChanges(item,rec);
  const line=rec&&!work?recommendationLine(item,rec.targets,mode):'';
  const apply=changes.length?btn(routine?'apply-recommendation':'use-for-today',routine?'Usar en la próxima':'Usar para hoy','check','button primary small',
    `data-id="${esc(item.id)}" data-recommendation="${esc(recommendationKey(changes))}"`):'';
  const recommendation=rec?`<div class="session-last-target"><div>
      <h4>${routine?'Próxima sesión':'Para hoy'}</h4>
      <strong>${esc(rec.title)}</strong>${line?`<small>${esc(line)}</small>`:''}
    </div>${apply}<p>${esc(rec.reason)}</p></div>`:'';
  const effortRow=effort?`<div class="session-last-effort"><span>${effort.item!==item?esc(exerciseDef(effort.item).name)+' · ':''}Serie ${effort.item.sets.indexOf(effort.set)+1} de hoy</span>${effort.set.rir==null?
    btn('open-reserve','Anotar esfuerzo','edit','button small',`data-id="${esc(effort.item.id)}" data-set="${esc(effort.set.id)}" ${running?'disabled':''}`):
    `<strong>${effort.set.rir===4?'4+':effort.set.rir} rep. en reserva</strong>`}</div>`:'';
  return `<details class="panel exercise-disclosure session-last" data-recap-id="${esc(item.id)}">
    <summary class="exercise-disclosure-label">${ic(last?'history':'train',18)}<strong>${last?'Última sesión':'Esfuerzo de hoy'}</strong>
      ${last?`<time datetime="${esc(last.day)}">${shortDate(parseDay(last.day))}</time>`:''}${ic('down',16)}</summary>
    <div class="session-last-content">${last?`<dl class="session-last-values"><div><dt>Series</dt><dd>${last.sets.length}</dd></div><div><dt>Última serie</dt><dd>${esc(recapResult(item,last.sets.at(-1),mode))}</dd></div></dl>`:''}
    ${effortRow}${recommendation}</div></details>`;
}
function setsPanel(state,item,running,next,group,flash) {
  const attrs=`data-id="${esc(item.id)}"`, tracking=TRACKING[trackingMode(item)];
  const completed=item.sets.filter(s=>s.done).length;
  const fieldCount=tracking.load&&tracking.reps?2:1;
  const loadLabel=modeFor(state,item)==='assist'?'Asistencia':'Peso';
  return `<section class="panel sets-panel" aria-labelledby="session-exercise" style="--set-fields:${fieldCount}">
    <header class="session-exercise-head"><div><h2 id="session-exercise" tabindex="-1">${esc(exerciseDef(item).name)}</h2>
      ${group?`<small class="session-superset">${ic('link',14)} ${group.label}</small>`:''}</div>
      ${btn('session-exercises','Cambiar ejercicio','replace','button small session-switch')}</header>
    <div class="panel-title session-series-meta"><p class="series-count"><strong>${completed} de ${item.sets.length}</strong> series</p>${tracking.load?`<div class="segmented" role="group" aria-label="Unidad de peso">${['lbs','kg'].map(u=>`<button type="button" data-act="unit" ${attrs} data-value="${u}" class="${item.unit===u?'on':''}" aria-pressed="${item.unit===u}">${u}</button>`).join('')}</div>`:''}</div>
    <div class="set-grid set-head"><span>Serie</span>${tracking.load?`<span>${loadLabel} (${item.unit})</span>`:''}${tracking.reps?'<span>Rep.</span>':''}
    ${tracking.time?'<span>Tiempo</span>':''}<span class="sr">Completada</span></div>
    ${item.sets.map((s,i)=>{const a=`${attrs} data-set="${s.id}"`;
    const blocks=hasBlocks(s);
    const type=TYPES[s.type]||TYPES.normal;
    const label=`${s.done?'Desmarcar':'Completar'} serie ${i+1}`;
    return `<div class="set-grid set-row ${s.done?'checked':s===next?'next-set':''}${s.done&&s.id===flash?' celebrate':''}"><button class="set-type ${esc(s.type||'normal')}" data-act="set-type" ${a} aria-label="Tipo de la serie ${i+1}, ${type.name}">${type===TYPES.normal?i+1:type.mark}</button>
      ${tracking.load?`<input class="number-box" data-field="weight" inputmode="decimal" autocomplete="off" ${a} aria-label="Carga de la serie ${i+1} en ${item.unit}" value="${weightText(s.kg,item.unit)}">`:''}
      ${tracking.reps?(blocks?`<span class="block-reps">${num(s.reps,0)}</span>`:`<input class="number-box" data-field="reps" inputmode="numeric" autocomplete="off" ${a} aria-label="Repeticiones de la serie ${i+1}" value="${s.reps??''}">`):''}
      ${tracking.time?`<span class="set-time">${s.done?setResult(item,s):s===running?.set?'En curso':s.targetSeconds?clock(s.targetSeconds*1000):'Libre'}</span>`:''}
      ${(tracking.time&&!s.done&&s!==running?.set)||(blocks&&s===running?.set)?'<span></span>':touchToggle(`data-act="toggle-set" ${a}`,s.done,label,'check','set-check')}</div>
      ${blocks?`<small class="series-block-caption">${s.blocks.map(block=>block.reps).join(' + ')} rep.</small>`:''}
      ${s.done&&hasReserve(s)?`<small class="reserve-caption">${s.rir===4?'4+':s.rir} en reserva</small>`:''}`;
    }).join('')}
    <footer class="series-extras">${btn('add-set','Añadir serie','plus','button small',attrs)}
      ${btn('more','Registro y descanso','gear','button small',attrs+' data-context="active" aria-label="Ajustes del ejercicio"')}</footer></section>`;
}
function seriesControl(a,item,running,next,finished){
  const primary='button primary';
  const complete=(label,attrs)=>touchToggle(`data-act="complete-series" ${attrs}`,false,label,'check',primary+' series-confirm',true);
  if(finished)return `<strong>Series completadas</strong>${btn('finish','Terminar entrenamiento','check',primary,`data-id="${esc(a.id)}"`)}`;
  if(running&&running.item!==item)return `<div class="series-next-label"><span>Serie en curso</span><strong>${esc(exerciseDef(running.item).name)}</strong></div>
    ${btn('select-exercise','Volver al ejercicio','train',primary,`data-id="${running.item.id}"`)}`;
  if(next){
    const attrs=`data-id="${item.id}" data-set="${next.id}"`, n=item.sets.indexOf(next)+1;
    if(hasBlocks(next)){
      const run=next.blockRun, index=run?.index??0, block=next.blocks[index], timing=Number.isFinite(run?.began);
      return `<div class="series-next-label"><span>Serie ${n} · Bloque ${index+1} de ${next.blocks.length}</span><strong>${block.reps} rep.</strong></div>
        ${timing?complete('Completar bloque',attrs+` data-block="${index}"`):btn('begin-set','Iniciar bloque','play',primary,attrs)}
        ${run?btn('cancel-series','Reiniciar serie','','series-cancel',attrs):''}`;
    }
    const timed=TRACKING[trackingMode(item)].time;
    const target=timed&&next.targetSeconds?`<small>Objetivo ${clock(next.targetSeconds*1000)}</small>`:'';
    const label=running&&timed?`<span>Serie ${n} de ${item.sets.length}</span><strong data-series-timer="${next.began}" role="timer">${clock(Date.now()-next.began)}</strong>`:
      `<strong>Serie ${n} de ${item.sets.length}</strong>`;
    return `<div class="series-next-label">${label}${target}</div>
      ${running?complete('Completar serie',attrs):btn('begin-set','Iniciar serie','play',primary,attrs)}
      ${running?btn('cancel-series','Reiniciar serie','','series-cancel',attrs):''}`;
  }
  const index=a.items.indexOf(item);
  const other=[...a.items.slice(index+1),...a.items.slice(0,index)].find(x=>x.sets.some(set=>!set.done));
  return other?`<div class="series-next-label"><span>Siguiente</span><strong>${esc(exerciseDef(other).name)}</strong></div>
    ${btn('select-exercise','Siguiente ejercicio','play',primary,`data-id="${other.id}"`)}`:'';
}
function sessionDock(a,item,running,next,finished,quickReserve){
  const series=seriesControl(a,item,running,next,finished), resting=!finished&&a.restEnd>Date.now();
  const betweenBlocks=running?.set.blockRun&&running.set.id===a.restSet;
  const betweenRounds=a.restSet&&a.items.some(x=>x.group&&x.sets.some(set=>set.id===a.restSet));
  return `<aside id="session-dock" class="session-dock" aria-label="Controles de la sesión" ${finished?'data-finished':''} ${!resting&&!series?'hidden':''}>
    ${quickReserve?`<section class="session-quick-reserve" aria-label="Repeticiones en reserva">
      <strong>¿Cuántas más podías hacer?</strong>${quickReserve.item!==item?`<small>${esc(exerciseDef(quickReserve.item).name)}</small>`:''}
      ${reserveChoices(`data-session-id="${esc(a.id)}" data-id="${esc(quickReserve.item.id)}" data-set="${esc(quickReserve.set.id)}"`)}</section>`:''}
    ${series?`<div id="series-dock" class="session-dock-body series-next ${running?.item===item?'timing':''}" ${resting?'hidden':''}>${series}</div>`:''}
    <div id="rest-dock" class="session-dock-body" ${resting?'':'hidden'}>
      <div class="series-next-label"><span>${betweenBlocks?'Pausa entre bloques':betweenRounds?'Descanso entre rondas':'Descanso'}</span><strong data-rest role="timer">00:00</strong></div>
      ${btn('skip-rest','Omitir descanso','play','button primary')}
      <div class="rest-adjustments" role="group" aria-label="Ajustar descanso">${btn('adjust-rest','−15 s','','button small','data-value="-15" aria-label="Restar 15 segundos"')}
        ${btn('adjust-rest','+15 s','','button small','data-value="15" aria-label="Sumar 15 segundos"')}</div></div></aside>`;
}
function session(s,flash) {
  const a=s.active, item=a.items.find(x=>x.id===a.selected)||a.items[0];
  const workout=`data-id="${esc(a.id)}"`;
  const series=counts(a.items).sets, done=a.items.reduce((n,x)=>n+x.sets.filter(set=>set.done).length,0);
  const finished=series>0&&done===series, running=runningSeries(a);
  const next=running?.item===item?running?.set:item?.sets.find(set=>!set.done);
  const group=orderGroups(a.items).find(group=>group.label&&group.items.includes(item));
  const quickReserve=pendingFinalReserve(a);
  return `<div class="session-layout"><header class="session-head">
    <div class="session-topline">${btn('home','Entrenar','left','back-link')}
      ${btn('discard','Cancelar','','text-danger session-cancel',workout+' aria-label="Cancelar entrenamiento"')}</div>
    <div class="session-title-row"><h1 tabindex="-1">${esc(a.name)}</h1>
      ${finished?'':btn('finish','Terminar','check','button small',workout)}</div></header>
    <div class="panel session-progress session-completion"><div><span>Progreso</span><strong>${done} de ${series} series</strong></div>
      <progress max="${series||1}" value="${done}" aria-label="Progreso del entrenamiento"></progress></div>
    ${item?setsPanel(s,item,running,next,group,flash)+sessionGuidance(s,item,'active',quickReserve):
      emptyState('train','Añade tu primer ejercicio','Elige un ejercicio para registrar tus series.',btn('catalog','Elegir ejercicio','plus','button primary','data-context="active"'))}</div>
    ${sessionDock(a,item,running,next,finished,quickReserve)}`;
}
function metrics(m,unit) {
  const time=Number.isFinite(m.ms)&&m.ms>=0?duration(m.ms):'Sin registrar';
  return `<dl class="metrics">${[['timer','Duración',time],['train','Volumen',Number.isFinite(m.volume)?num(fromKg(m.volume,unit))+' '+unit:'Pendiente'],['layers','Series',m.sets??'Pendientes'],['fire','Calorías activas',m.kcal==null?'Pendientes':num(m.kcal,0)+' kcal']].map(([icon,label,value])=>`<div><dt>${ic(icon,16)}<span>${label}</span></dt><dd>${value}</dd></div>`).join('')}</dl>`;
}
function photoInput(w) {
  return `<label class="progress-photo ${w.hasPhoto?'with-photo':''}">${w.hasPhoto?`<img data-photo="${w.id}" alt="Foto de progreso de ${esc(w.name)}">`:''}<span>${ic('camera',22)} ${w.hasPhoto?'Cambiar foto':'Añadir foto de progreso'}</span><input type="file" accept="image/*" data-field="photo" data-id="${w.id}" aria-label="${w.hasPhoto?'Cambiar':'Añadir'} foto de progreso"></label>`;
}
function summaryEnergy(a,m,kg,key) {
  const manual = Number.isFinite(a.manualKcal);
  const items = a.items.filter(x=>x.sets.some(set=>set.done));
  const needWeight = !(kg>0) && items.some(x=>referenceMet(x.code) && exerciseEnergy(x,kg).rate==null);
  return `<section class="summary-energy"><h3>Calorías de la sesión</h3>
    <p>${manual?'Valor introducido por ti.':m.activeKcal==null?'Estimación pendiente. Revisa los datos de los ejercicios marcados.':'Estimación según el tiempo activo y la tasa de cada ejercicio.'}</p>
    <div class="summary-energy-actions">${btn('workout-energy',manual?'Editar calorías':'Anotar calorías de mi reloj','edit','button small')}
    ${needWeight&&!manual?btn('profile-measures','Registrar peso','target','button small',`data-day="${key}"`):''}</div>
    <details class="credits" ${m.activeKcal==null?'open':''}><summary>Tiempo y calorías por ejercicio</summary>
      <div>${items.map(item=>{
        const {minutes,rate,kcal}=exerciseEnergy(item,kg);
        const missing=[!minutes?'Falta el tiempo activo':'',rate==null?(referenceMet(item.code)?'Falta tu peso':'Falta una tasa personal'):''].filter(Boolean).join(' · ');
        return `<button data-act="ex-time" data-id="${item.id}" class="energy-exercise"><span><strong>${esc(exerciseDef(item).name)}</strong><small>${missing||num(minutes,2)+' min activos · '+num(kcal,1)+' kcal est.'}</small></span>${ic('edit',17)}</button>`;
      }).join('')}</div></details></section>`;
}
function summary(s) {
  const a=s.active, key=dayKey(new Date(a.ended)), kg=currentWeight(s,key)??s.settings.bodyKg;
  const m=totals(a,kg);
  return `<div class="narrow">${pageHeading('Resumen de sesión',{before:btn('back-session','Volver a la sesión','left','back-link')})}
    <section class="panel summary-panel"><div class="summary-title"><span class="summary-status">${ic('check',16)} Por guardar</span>
    <span class="summary-date">${fullDate(new Date(a.ended))}</span></div>${metrics(m,s.settings.unit)}
    <label class="field-label">Nombre del entrenamiento<input data-field="workout-name" value="${esc(a.name)}" maxlength="80"></label>
    ${summaryEnergy(a,m,kg,key)}
    ${sessionGains(s,a)}${photoInput(a)}<div class="summary-actions">${btn('save-workout','Guardar entrenamiento','check','button primary wide')}${btn('discard','Cancelar entrenamiento','close','text-danger wide',`data-id="${esc(a.id)}"`)}</div></section></div>`;
}
function workoutGuidance(state,workout){
  const advice=workout.items.flatMap(item=>{
    const next=exerciseRecommendation(state,item,{workout});
    if(!next)return [];
    const line=recommendationLine(item,next.targets,item.loadMode||'standard');
    const {index,count}=exercisePosition(item,workout.items), name=exerciseDef(item).name;
    return `<details class="record-coach-exercise"><summary><span><strong>${esc(count>1?`${name} (${index+1})`:name)}</strong>
      <small>${esc(next.title)}${line?' · '+esc(line):''}</small></span>${ic('down',16)}</summary><p>${esc(next.reason)}</p></details>`;
  });
  if(!advice.length)return '';
  return `<details class="panel exercise-disclosure record-coaching" data-workout-id="${esc(workout.id)}">
    <summary class="exercise-disclosure-label">${ic('chart',18)}<strong>Próximo entrenamiento</strong>${ic('down',16)}</summary>
    <div>${advice.join('')}</div></details>`;
}

function recordPage(s,w) {
  const heading=pageHeading(w.name,{before:btn('nav','Historial','left','back-link','data-to="historial"')});
  const viewFood=btn('history-food-day','Ver día en Comida','meal','button small record-food-link',`data-day="${esc(w.day)}"`);
  if(w.kind==='cardio') return `<div class="narrow">${heading}<section class="panel summary-panel"><div class="summary-date">${ic('calendar',18)}${parseDay(w.day).toLocaleDateString('es-DO',{dateStyle:'long'})}</div>${cardioDetails(w)}${viewFood}${btn('delete-record','Eliminar entrenamiento','trash','text-danger wide',`data-id="${w.id}"`)}</section></div>`;
  const ended=new Date(w.ended??NaN), day=parseDay(w.day);
  const date=Number.isFinite(+ended)?fullDate(ended):Number.isFinite(+day)?calendarDate(day,true):'Fecha sin registrar';
  const kg=w.bodyKg??currentWeight(s,w.day)??s.settings.bodyKg;
  const performed=w.items.filter(item=>item.sets.some(set=>set.done!==false));
  const exercises=orderGroups(performed).map(({items,label})=>`<div class="exercise-block ${label?'super':''}">
    ${label?`<div class="group-label">${ic('link',14)} ${label}</div>`:''}${items.map(x=>{
      const mode=trackingMode(x);
      const energy=w.timeEdit?exerciseEnergy(x,kg):null;
      const loadMode=x.loadMode||'standard', loadLabel=TRACKING[mode].load&&loadMode!=='standard'?loadModes[loadMode]:'';
      const name=esc(exerciseDef(x).name);
      return `<section class="record-exercise"><button type="button" class="record-exercise-title" data-act="exercise-progress" data-code="${esc(x.code)}" data-tracking="${mode}" data-load-mode="${esc(loadMode)}" data-unit="${x.unit}" aria-label="Estadísticas de ${name}">
        ${exerciseMedia(x)}<strong>${name}</strong>${ic('right',16)}</button>
        ${loadLabel?`<small>${loadLabel}</small>`:''}
        ${energy?.minutes>0?`<small>${num(energy.minutes,1)} min activos est.${energy.kcal==null?'':' · '+num(energy.kcal,1)+' kcal est.'}</small>`:''}
        <ol class="record-sets" aria-label="Series de ${name}">${x.sets.filter(set=>set.done!==false).map(set=>{
          const type=hasBlocks(set)?'Por bloques':set.type==='normal'?'':TYPES[set.type]?.name;
          const reserve=hasReserve(set)?` · ${set.rir===4?'4+':set.rir} en reserva`:'';
          return `<li>${type?type+' · ':''}${esc(setResult(x,set))}${reserve}</li>`;
        }).join('')}</ol></section>`;
    }).join('')}</div>`).join('');
  return `<div class="narrow">${heading}<section class="panel summary-panel"><div class="summary-date">${ic('calendar',18)}${date}</div>${metrics(w,s.settings.unit)}<p class="kcal-help">${!('activeKcal' in w)?'Estimación histórica según la duración total de la sesión.':w.activeKcal==null?'Calorías pendientes.':w.kcalSource==='manual'?'Calorías activas introducidas por ti.':w.timeEdit?'Calorías activas estimadas con la duración ajustada.':'Calorías activas estimadas según los ejercicios realizados.'}</p>
    <div class="summary-energy-actions">${btn('record-edit','Editar entrenamiento','edit','button small',`data-id="${esc(w.id)}"`)}${btn('workout-energy',w.kcalSource==='manual'?'Editar calorías':'Anotar calorías activas','edit','button small',`data-id="${esc(w.id)}"`)}${viewFood}</div>
    ${sessionGains(s,w)}${workoutGuidance(s,w)}<h2>Series completadas</h2><div class="record-exercises">${exercises}</div>${photoInput(w)}${btn("delete-record","Eliminar entrenamiento","trash","text-danger wide",`data-id="${w.id}"`)}</section></div>`;
}
export function page(s,route,arg,ui) {
  const active=['comida','habitos','pendientes','historial'].includes(route)?route:route==='registro'?'historial':'entrenar';
  const main=route==='comida'?foodPage(s,ui):route==='habitos'?habitsPage(s,ui):route==='pendientes'?todoPage(s,ui):route==='historial'?historyPage(s,ui):route==='registro'?recordPage(s,s.history.find(w=>w.id===arg)):route==='resumen'?summary(s):route==='sesion'?session(s,ui.flash):home(s,ui);
  return `<header class="app-header"><div class="header-inner"><button class="brand" data-act="home" aria-label="Tanda, inicio">${brandMark}<span>Tanda</span></button>
   <div class="header-tools"><button type="button" class="sync-label" data-act="backup-manage" data-phase="${ui.backup?.phase??'pending'}" aria-label="Sincronización · ${backupBadge(ui.backup)}">${ic('cloud',16)}<span data-sync-status>${backupBadge(ui.backup)}</span></button>${ib('settings','gear','Ajustes')}</div></div></header>
   <main id="main" class="content ${route==='sesion'?'session-page':route+'-page'}">${main}</main>${nav(active)}`;
}
