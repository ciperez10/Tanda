import {newLifts,referenceMet} from './lift-catalog.js';
import {calendarState,weekCalendar} from './week-calendar.js';
import {todayRecommendation,pendingWork} from './progression.js';
import {loadModes,modeFor} from './loads.js';
import {exerciseHistory,sessionGains,restContext} from './trends.js';
import {historyPage} from './daily-history.js';
import { cardioDetails } from './cardio.js';
import { exerciseMedia } from './exercises.js';
import { exerciseDef, exerciseEnergy, TYPES, TRACKING, clock, currentWeight, dayKey, duration, fromKg, fullDate, num, parseDay, plural, runningSeries, shortDate, totals, trackingMode, weightText } from './model.js';
import { foodPage } from './food.js';
import { habitsPage } from './habits.js';
import { brandMark, btn, emptyState, esc, ib, ic, pageHeading, photo, touchToggle } from './ui.js';
import {muscleGroups,setResult} from './training.js';
import {blockDetails,hasBlocks} from './series-blocks.js';
import {exerciseOrder,openOrderButton,orderGroups,roundRestControl} from './routine-order.js';

export function offlineText(status) {
  return {ready:'Lista sin conexión', pending:'Preparando modo sin conexión', error:'Modo sin conexión pendiente'}[status];
}
function nav(active, mobile) {
  return `<nav class="${mobile?'bottom-nav':'top-nav'}" aria-label="Secciones de Tanda">${[['entrenar','train','Entrenar'],['habitos','habits','Hábitos'],['comida','meal','Comida'],['historial','history','Historial']].map(([id,icon,label])=>`<button type="button" data-act="nav" data-to="${id}" class="nav-item ${active===id?'active':''}" ${active===id?'aria-current="page"':''}>${ic(icon)}<span>${label}</span></button>`).join('')}</nav>`;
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
    ${records?'<div class="training-records">'+records+'</div>':'<p class="training-no-records">Sin entrenamientos guardados para este día.</p>'}
    ${key!==today?`<div class="training-day-actions">${btn('ex-library','Ejercicios','grid')}</div>`:''}</section>`;
  if(key!==today)return top+`<div class="narrow">${history}</div>`;
  const muscles=[...new Set(plan.items.flatMap(x=>muscleGroups(exerciseDef(x).muscle)))].filter(group=>group!=='Sin clasificar');
  return `${top}
    <div class="training-layout">
      <div class="training-quick" role="group" aria-label="Accesos rápidos">
      ${btn('ex-library','Ejercicios','grid','button')}
      ${btn('cardio-open','Registrar cardio','timer','button')}
      ${btn('profile-measures','Registrar peso','target','button',`data-day="${today}"`)}</div>
      <section class="routine-hero"><div class="hero-top"><span class="hero-tag">${a?(a.ended?'Por guardar':'Sesión en curso'):'Rutina actual'}</span>
      ${btn('routines','Mis rutinas','layers','hero-change')}</div><div class="hero-content"><h2>${esc(plan.name)}</h2>
      ${c.count?`<div class="hero-meta"><span>${ic('train',17)}${c.count} ${plural(c.count,'ejercicio','ejercicios')}</span><i></i><span>${ic('layers',17)}${c.sets} ${plural(c.sets,'serie','series')}</span></div>`:''}
      ${a||c.count?btn(a?'resume':'start',a?(a.ended?'Revisar resumen':'Continuar sesión'):'Iniciar entrenamiento','play','button primary hero-cta')
        :btn('catalog','Añadir primer ejercicio','plus','button primary hero-cta','data-context="routine"')}
      ${a?btn('discard','Cancelar entrenamiento','close','text-danger session-cancel hero-cancel',`data-id="${esc(a.id)}"`):''}</div></section>
      ${c.count?`<section class="panel routine-list"><div class="panel-title"><h2>Ejercicios de la rutina</h2>${!a?.ended?btn('catalog','Añadir','plus','button small',`data-context="${a?'active':'routine'}"`):''}</div>
      ${c.count>1&&!a?.ended?openOrderButton(a?'active':'routine'):''}
      ${itemList(plan.items,!!a,!a?.ended)}
      ${muscles.length?`<div class="routine-muscles"><h3>Grupos musculares</h3><ul>${muscles.map(group=>'<li>'+esc(group)+'</li>').join('')}</ul></div>`:''}
      ${btn('save-template',plan.templateId?'Guardar una copia':'Guardar como rutina','save','button small routine-save')}</section>`:''}
      ${records?history:''}</div>`;
}
export function movement(item, frame) {
  const e=exerciseDef(item);
  if(e.media||e.custom||e.openCatalog&&!e.photoCount) return `<div class="movement-photo">${exerciseMedia(item,true)}</div>`;
  if(Object.hasOwn(newLifts,item.code)||e.openCatalog&&e.photoCount===1)return `<div class="movement-photo"><img src="${photo(item.code)}" alt="${esc(e.name)}"></div>`;
  return `<div class="movement-photo"><img src="${photo(item.code,frame)}" alt="${esc(e.name)}, posición ${frame} de 2"><button class="frame-button" data-act="frame" data-code="${esc(item.code)}" data-frame="${frame}" data-name="${esc(e.name)}" aria-label="Ver la otra posición de ${esc(e.name)}">${ic('replace',15)} <span>Posición ${frame}/2</span></button></div>`;
}
export function actions(item,ctx,group) {
  const attrs=`data-id="${item.id}" data-context="${ctx}"`;
  const rest=group?roundRestControl(group.items,ctx):btn('rest-config','Descanso '+clock(item.rest*1000),'timer','button small',attrs);
  return `<div class="exercise-actions">${rest}${btn('ex-time',item.minutes?num(item.minutes)+' min activos':'Tiempo activo','timer','button small',attrs)}${btn('more','Más','dots','button small',attrs)}${btn('remove-exercise','Quitar','trash','button small',attrs)}</div>`;
}
function carousel(a,groups) {
  let index=0;
  return `<div class="exercise-scroll" aria-label="Orden de ejercicios">${groups.map(({items,label})=>`<div class="sequence-group ${label?'super':''}" ${label?`role="group" aria-label="${label}"`:''}>${label?`<span class="group-label">${ic('link',12)} ${label}</span>`:''}<div class="sequence-steps">${items.map(x=>{
    const active=x.id===a.selected, n=++index, complete=x.sets.length>0&&x.sets.every(set=>set.done);
    return `<button type="button" class="sequence-item ${active?'selected':''}" data-act="select-exercise" data-id="${x.id}" aria-pressed="${active}" aria-label="Ejercicio ${n}, ${esc(exerciseDef(x).name)}${complete?', completado':''}">${exerciseMedia(x)}<span class="sequence-number">${n}</span>${complete?`<i class="sequence-done">${ic('check',12)}</i>`:''}</button>`;
  }).join('')}</div></div>`).join('')}</div>`;
}
export function sessionGuidance(state,item) {
  const history=exerciseHistory(state,item.code,modeFor(state,item),trackingMode(item));
  const last=history.at(-1);
  const rec=todayRecommendation(state,item,history);
  const load=kg=>kg>0?num(fromKg(kg,item.unit),2)+' '+item.unit:kg===0?(modeFor(state,item)==='assist'?'Sin asistencia':'Sin carga externa'):'Carga sin registrar';
  const previous=last?.sets.map(set=>{
    const type=TYPES[set.type];
    return (type && set.type!=='normal'?esc(type.name)+' · ':'')+load(set.kg)+' × '+set.reps;
  }).join(' / ');
  const special=item.sets.length && item.sets.every(set=>set.type && set.type!=='normal');
  const suggestion=rec.applicable?rec.sets+' '+plural(rec.sets,'serie','series')+' de '+rec.reps+' rep. · '+load(rec.kg):
    special?'Sigue las series especiales de tu rutina':
    rec.kg===null?rec.sets+' '+plural(rec.sets,'serie','series')+' de '+rec.reps+' rep. · elige una carga cómoda':'Repite las cargas y repeticiones de tu última sesión normal';
  const use=rec.applicable && pendingWork(item).length?btn('use-for-today','Usar para hoy','check','button small',`data-id="${esc(item.id)}"`):'';
  return `<div class="session-guidance"><small>Última sesión${last?' · '+shortDate(parseDay(last.day)):''}</small><p>${previous||'Primer registro de este ejercicio'}</p><small>Objetivo de hoy</small><strong>${suggestion}</strong>${use}<details><summary>Por qué se sugiere</summary><p>${esc(rec.reason)}</p></details></div>`;
}
function setsPanel(state,item,running,next) {
  const attrs=`data-id="${item.id}"`, mode=trackingMode(item), tracking=TRACKING[mode];
  const active=state.active, completed=item.sets.filter(s=>s.done).length;
  const fieldCount=tracking.load&&tracking.reps?2:1;
  const last=active.items.flatMap(x=>x.sets.filter(t=>t.done).map(t=>({item:x,set:t}))).sort((a,b)=>(b.set.finished||0)-(a.set.finished||0))[0];
  const reserve=last && trackingMode(last.item)==='load-reps' && last.set.rir==null && !hasBlocks(last.set) && !running
    ? btn('open-reserve','Anotar esfuerzo','edit','button small',`data-id="${last.item.id}" data-set="${last.set.id}" title="${esc(exerciseDef(last.item).name)}"`) : '';
  return `<section class="panel sets-panel" style="--set-fields:${fieldCount}">
    <div class="panel-title"><div><h2>Series</h2><p class="series-count">${completed} de ${item.sets.length} completas</p></div>${tracking.load?`<div class="segmented" role="group" aria-label="Unidad de peso">${['lbs','kg'].map(u=>`<button type="button" data-act="unit" ${attrs} data-value="${u}" class="${item.unit===u?'on':''}" aria-pressed="${item.unit===u}">${u}</button>`).join('')}</div>`:`<span class="series-mode">${tracking.label}</span>`}</div>
    <div class="set-grid set-head"><span>Serie</span>${tracking.load?`<span>Carga (${item.unit})</span>`:''}${tracking.reps?'<span>Rep.</span>':''}
    ${tracking.time?'<span>Tiempo</span>':''}<span class="sr">Completada</span></div>
    ${item.sets.map((s,i)=>{const a=`${attrs} data-set="${s.id}"`;
    const blocks=hasBlocks(s), adjusted=!s.done && Object.values(state.active.reserveChanges||{}).some(v=>v.target===s.id && v.kg===s.kg && v.reps===s.reps);
    const type=TYPES[s.type]||TYPES.normal;
    const label=`${s.done?'Desmarcar':'Completar'} serie ${i+1}`;
    return `<div class="set-grid set-row ${s.done?'checked':s===next?'next-set':''}"><button class="set-type ${esc(s.type||'normal')}" data-act="set-type" ${a} aria-label="Tipo de la serie ${i+1}, ${type.name}">${type===TYPES.normal?i+1:type.mark}</button>
      ${tracking.load?`<input class="number-box" data-field="weight" inputmode="decimal" autocomplete="off" ${a} aria-label="Carga de la serie ${i+1} en ${item.unit}" value="${weightText(s.kg,item.unit)}">`:''}
      ${tracking.reps?(blocks?`<span class="block-reps">${num(s.reps,0)}</span>`:`<input class="number-box" data-field="reps" inputmode="numeric" autocomplete="off" ${a} aria-label="Repeticiones de la serie ${i+1}" value="${s.reps??''}">`):''}
      ${tracking.time?`<span class="set-time">${s.done?setResult(item,s):s===running?.set?'En curso':s.targetSeconds?clock(s.targetSeconds*1000):'Libre'}</span>`:''}
      ${(tracking.time&&!s.done&&s!==running?.set)||(blocks&&s===running?.set)?'<span></span>':touchToggle(`data-act="toggle-set" ${a}`,s.done,label,'check','set-check')}</div>
      ${blocks?`<small class="series-block-caption">${blockDetails(s.blocks)}</small>`:''}
      ${s.done&&mode==='load-reps'?restContext(state,item,s):''}${s.done&&s.rir!=null?`<small class="reserve-caption">${s.rir===4?'4+':s.rir} en reserva</small>`:adjusted?'<small class="reserve-caption">Ajustada según tu esfuerzo</small>':''}`;
    }).join('')}
    <div class="series-extras">${btn('add-set','Añadir serie','plus','button small',attrs)}${tracking.reps?btn('series-blocks','Series por bloques','layers','button small',attrs+' data-context="active"'):''}${reserve}</div></section>`;
}
function seriesControl(a,item,running,next,finished){
  const primary='button primary';
  if(finished)return `<strong>Series completadas</strong>${btn('finish','Terminar entrenamiento','check',primary,`data-id="${esc(a.id)}"`)}`;
  if(running&&running.item!==item)return `<div class="series-next-label"><span>Serie en curso</span><strong>${esc(exerciseDef(running.item).name)}</strong></div>
    ${btn('select-exercise','Volver al cronómetro','timer',primary,`data-id="${running.item.id}"`)}`;
  if(next){
    const attrs=`data-id="${item.id}" data-set="${next.id}"`, n=item.sets.indexOf(next)+1;
    if(hasBlocks(next)){
      const run=next.blockRun, index=run?.index??0, block=next.blocks[index], timing=Number.isFinite(run?.began);
      return `<div class="series-next-label"><span>Serie ${n} · Bloque ${index+1} de ${next.blocks.length}</span><strong>${block.reps} rep.</strong>
        ${timing?`<small data-series-timer="${run.began}" role="timer">${clock(Date.now()-run.began)}</small>`:''}</div>
        ${timing?btn('complete-series','Completar bloque','check',primary,attrs+` data-block="${index}"`):btn('begin-set','Iniciar bloque','play',primary,attrs)}
        ${run?btn('cancel-series','Reiniciar serie','','series-cancel',attrs):''}`;
    }
    const target=TRACKING[trackingMode(item)].time&&next.targetSeconds?`<small>Objetivo ${clock(next.targetSeconds*1000)}</small>`:'';
    const label=running?`<span>Serie ${n} · Tiempo activo</span><strong data-series-timer="${next.began}" role="timer">${clock(Date.now()-next.began)}</strong>`:
      `<strong>Serie ${n} de ${item.sets.length}</strong>`;
    return `<div class="series-next-label">${label}${target}</div>
      ${running?btn('complete-series','Completar serie','check',primary,attrs):btn('begin-set','Iniciar serie','play',primary,attrs)}
      ${running?btn('cancel-series','Cancelar cronómetro','','series-cancel',attrs):''}`;
  }
  const index=a.items.indexOf(item);
  const other=[...a.items.slice(index+1),...a.items.slice(0,index)].find(x=>x.sets.some(set=>!set.done));
  return other?`<div class="series-next-label"><span>Siguiente</span><strong>${esc(exerciseDef(other).name)}</strong></div>
    ${btn('select-exercise','Siguiente ejercicio','play',primary,`data-id="${other.id}"`)}`:'';
}
function sessionDock(a,item,running,next,finished){
  const series=seriesControl(a,item,running,next,finished), resting=!finished&&a.restEnd>Date.now();
  const betweenBlocks=running?.set.blockRun&&running.set.id===a.restSet;
  const betweenRounds=a.restSet&&a.items.some(x=>x.group&&x.sets.some(set=>set.id===a.restSet));
  return `<aside id="session-dock" class="session-dock" aria-label="Controles de la sesión" ${finished?'data-finished':''} ${!resting&&!series?'hidden':''}>
    ${series?`<div id="series-dock" class="session-dock-body series-next ${running?.item===item?'timing':''}" ${resting?'hidden':''}>${series}</div>`:''}
    <div id="rest-dock" class="session-dock-body" ${resting?'':'hidden'}>
      <div class="series-next-label"><span>${betweenBlocks?'Pausa entre bloques':betweenRounds?'Descanso entre rondas':'Descanso'}</span><strong data-rest role="timer">00:00</strong></div>
      ${btn('skip-rest','Omitir descanso','play','button primary')}
      <div class="rest-adjustments" role="group" aria-label="Ajustar descanso">${btn('adjust-rest','−15 s','','button small','data-value="-15" aria-label="Restar 15 segundos"')}
        ${btn('adjust-rest','+15 s','','button small','data-value="15" aria-label="Sumar 15 segundos"')}</div></div></aside>`;
}
function session(s,ui) {
  const a=s.active, item=a.items.find(x=>x.id===a.selected)||a.items[0];
  const workout=`data-id="${esc(a.id)}"`;
  const series=counts(a.items).sets, done=a.items.reduce((n,x)=>n+x.sets.filter(set=>set.done).length,0);
  const finished=series>0&&done===series, running=runningSeries(a);
  const next=running?.item===item?running?.set:item?.sets.find(set=>!set.done);
  const def=item&&exerciseDef(item);
  const groups=orderGroups(a.items), currentGroup=groups.find(group=>group.label&&group.items.includes(item));
  const tools=`<div class="session-tools"><span class="timer-label" aria-label="Duración de la sesión">${ic('timer',18)}<b data-elapsed>${clock(Date.now()-a.started-(a.pausedMs||0))}</b></span>${finished?'':btn('finish','Terminar','check','button',workout)}</div>`;
  return `${pageHeading(a.name,{before:btn('home','Entrenar','left','back-link'),actions:tools,className:'session-head'})}
    <div class="panel session-progress">
      <div class="session-completion"><div><span>Progreso de la sesión</span><strong>${done} de ${series} series</strong></div><progress max="${series||1}" value="${done}" aria-label="Progreso del entrenamiento"></progress></div>
      ${btn('discard','Cancelar entrenamiento','close','text-danger session-cancel',workout)}
    </div>
    ${item?`<section class="panel session-current">
      ${exerciseOrder(a.items,item,'active')}
      <h2>${esc(def.name)}</h2><p class="exercise-caption">${[def.gear,def.muscle].filter(Boolean).map(esc).join(' · ')}</p></section>
      <div class="session-exercise-tools" role="group" aria-label="Ejercicios de la sesión">${carousel(a,groups)}
        ${btn('catalog','Añadir ejercicio','plus','button small session-add-exercise','data-context="active"')}
        ${a.items.length>1?openOrderButton('active'):''}
        ${currentGroup?`<small class="session-superset-step">${ic('link',14)} ${currentGroup.label} · ${currentGroup.items.indexOf(item)+1} de ${currentGroup.items.length}</small>`:''}</div>
      <div class="session-grid">${setsPanel(s,item,running,next)}<section class="panel current-exercise"><h2 class="technique-title">Técnica y ajustes</h2>${movement(item,ui.frame)}<div class="exercise-info">
      ${item.notes?`<div class="session-notes"><h3>Mis notas</h3><p>${esc(item.notes)}</p></div>`:''}
      ${actions(item,'active',currentGroup)}${trackingMode(item)==='load-reps'&&item.sets.some(set=>!hasBlocks(set))?`<details class="credits session-advice"><summary>Última sesión y objetivo</summary>${sessionGuidance(s,item)}
        ${btn('exercise-progress','Configurar equipo','gear','button small',`data-code="${esc(item.code)}" data-equipment="1"`)}</details>`:''}</div></section></div>`:
    emptyState('train','Añade tu primer ejercicio','Elige un ejercicio para registrar tus series.',btn('catalog','Elegir ejercicio','plus','button primary','data-context="active"'))}
    ${sessionDock(a,item,running,next,finished)}`;
}
function metrics(m,unit) {
  return `<dl class="metrics">${[['timer','Duración',duration(m.ms)],['train','Volumen',Number.isFinite(m.volume)?num(fromKg(m.volume,unit))+' '+unit:'Pendiente'],['layers','Series',m.sets??'Pendientes'],['fire','Calorías activas',m.kcal==null?'Pendientes':num(m.kcal,0)+' kcal']].map(([icon,label,value])=>`<div><dt>${ic(icon,16)}<span>${label}</span></dt><dd>${value}</dd></div>`).join('')}</dl>`;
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
function recordPage(s,w) {
  const heading=pageHeading(w.name,{before:btn('nav','Historial','left','back-link','data-to="historial"')});
  const viewFood=btn('history-food-day','Ver día en Comida','meal','button small record-food-link',`data-day="${esc(w.day)}"`);
  if(w.kind==='cardio') return `<div class="narrow">${heading}<section class="panel summary-panel"><div class="summary-date">${ic('calendar',18)}${parseDay(w.day).toLocaleDateString('es-DO',{dateStyle:'long'})}</div>${cardioDetails(w)}${viewFood}${btn('delete-record','Eliminar entrenamiento','trash','text-danger wide',`data-id="${w.id}"`)}</section></div>`;
  const kg=w.bodyKg??currentWeight(s,w.day)??s.settings.bodyKg;
  const exercises=orderGroups(w.items).map(({items,label})=>`<div class="exercise-block ${label?'super':''}">
    ${label?`<div class="group-label">${ic('link',14)} ${label}</div>`:''}${items.map(x=>{
      const mode=trackingMode(x);
      const energy=w.timeEdit?exerciseEnergy(x,kg):null;
      return `<button class="record-exercise" data-act="exercise-progress" data-code="${esc(x.code)}">${exerciseMedia(x)}
        <div><strong>${esc(exerciseDef(x).name)}</strong><small>${mode==='load-reps'?loadModes[x.loadMode||'standard']:TRACKING[mode].label}</small>
        ${energy?.minutes>0?`<small>${num(energy.minutes,1)} min activos est.${energy.kcal==null?'':' · '+num(energy.kcal,1)+' kcal est.'}</small>`:''}
        ${x.sets.map((t,i)=>`<small>${i+1}. ${hasBlocks(t)?'Por bloques':(TYPES[t.type]||TYPES.normal).name} · ${setResult(x,t)}</small>`).join('')}</div></button>`;
    }).join('')}</div>`).join('');
  return `<div class="narrow">${heading}<section class="panel summary-panel"><div class="summary-date">${ic('calendar',18)}${fullDate(new Date(w.ended))}</div>${metrics(w,s.settings.unit)}<p class="kcal-help">${!('activeKcal' in w)?'Estimación histórica según la duración total de la sesión.':w.activeKcal==null?'Calorías pendientes.':w.kcalSource==='manual'?'Calorías activas introducidas por ti.':w.timeEdit?'Calorías activas estimadas con la duración ajustada.':'Calorías activas estimadas según los ejercicios realizados.'}</p>
    <div class="summary-energy-actions">${btn('record-edit','Editar entrenamiento','edit','button small',`data-id="${esc(w.id)}"`)}${btn('workout-energy',w.kcalSource==='manual'?'Editar calorías':'Anotar calorías activas','edit','button small',`data-id="${esc(w.id)}"`)}${viewFood}</div>
    ${sessionGains(s,w)}<h2>Series completadas</h2><div class="record-exercises">${exercises}</div>${photoInput(w)}${btn("delete-record","Eliminar entrenamiento","trash","text-danger wide",`data-id="${w.id}"`)}</section></div>`;
}
export function page(s,route,arg,ui) {
  const active=route==='comida'?'comida':route==='habitos'?'habitos':route==='historial'||route==='registro'?'historial':'entrenar';
  const main=route==='comida'?foodPage(s,ui):route==='habitos'?habitsPage(s,ui):route==='historial'?historyPage(s,ui):route==='registro'?recordPage(s,s.history.find(w=>w.id===arg)):route==='resumen'?summary(s):route==='sesion'?session(s,ui):home(s,ui);
  return `<header class="app-header"><div class="header-inner"><button class="brand" data-act="home" aria-label="Tanda, inicio">${brandMark}<span>Tanda</span></button>${nav(active,false)}
   <div class="header-tools"><button type="button" class="offline-label" data-act="settings" data-state="${ui.offline}" aria-label="${offlineText(ui.offline)}">${ic('offline',16)}<span data-offline>${offlineText(ui.offline)}</span></button>${ib('settings','gear','Ajustes')}</div></div></header>
   <main id="main" class="content ${route==='sesion'?'session-page':route+'-page'}">${main}</main>${nav(active,true)}`;
}
