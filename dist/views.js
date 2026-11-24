import {newLifts,referenceMet} from './lift-catalog.js';
import {weekCalendar} from './week-calendar.js';
import {todayRecommendation,pendingWork} from './progression.js';
import {loadModes,modeFor} from './loads.js';
import {exerciseHistory,sessionGains,restContext} from './trends.js';
import {historyPage} from './daily-history.js';
import { cardioDetails } from './cardio.js';
import { exerciseMedia } from './exercises.js';
import { exerciseDef, exerciseEnergy, TYPES, TRACKING, addDays, clock, currentWeight, dayKey, duration, fromKg, fullDate, grouped, num, parseDay, plural, runningSeries, shortDate, totals, trackingMode, weightText } from './model.js';
import { foodPage } from './food.js';
import { habitsPage } from './habits.js';
import { brandMark, btn, cap, esc, ib, ic, photo, touchToggle } from './ui.js';
import {muscleGroups,setResult} from './training.js';

export function offlineText(status) {
  return {ready:'Lista sin conexión', pending:'Preparando modo sin conexión', error:'Modo sin conexión pendiente'}[status];
}
function nav(active, mobile) {
  return `<nav class="${mobile?'bottom-nav':'top-nav'}" aria-label="${mobile?'Navegación móvil':'Navegación principal'}">${[['entrenar','train','Entrenar'],['habitos','habits','Hábitos'],['comida','meal','Comida'],['historial','history','Historial']].map(([id,icon,label])=>`<button data-act="nav" data-to="${id}" class="nav-item ${active===id?'active':''}" ${active===id?'aria-current="page"':''}>${ic(icon)}<span>${label}</span></button>`).join('')}</nav>`;
}
const dateLine = date => cap(new Intl.DateTimeFormat('es-DO', {weekday:'long', day:'numeric', month:'long'}).format(date));
const counts = items => ({count:items.length, sets:items.reduce((n,x)=>n+x.sets.length,0)});
function planSummary(item, active) {
  const mode = trackingMode(item), n = item.sets.length;
  if (active) return item.sets.filter(set=>set.done).length + '/' + n + ' series completadas';
  const targets = new Set(item.sets.map(set=>mode==='time'?set.targetSeconds:TRACKING[mode].reps?set.reps:null));
  const target = targets.size===1 ? targets.values().next().value : null;
  return n+' '+plural(n,'serie','series')+(target?' × '+target+(mode==='time'?' s':' rep.'):'')
    +(item.rest?' · '+clock(item.rest*1000)+' de descanso':'');
}
export function itemList(items, active) {
  let index=0;
  return grouped(items).map(block=>`<div class="exercise-block ${block.length>1?'super':''}">${block.length>1?`<div class="group-label">${ic('link',14)} Superserie</div>`:''}
    ${block.map(x=>{const e=exerciseDef(x); ++index;
      return `<button class="exercise-row" data-act="${active?'jump-exercise':'preview'}" data-id="${x.id}"><span class="row-n">${index}</span>${exerciseMedia(x)}<span class="row-title"><strong>${esc(e.name)}</strong><small>${planSummary(x,active)}</small></span>${ic(active?'right':'edit',17)}</button>`;}).join('')}</div>`).join('');
}
function trainingCalendar(history,key,start,today){
  const trained=new Set(history.map(w=>w.day));
  return weekCalendar({key,start,today,label:'Calendario de entrenamientos',classes:'training-calendar',
    actions:['train-prev','train-today','train-next','train-day'],status:day=>({
      ring:trained.has(day)?'train-checked':'fd-ring-empty',check:trained.has(day),
      label:trained.has(day)?'entrenamiento registrado':day<=today?'sin entrenamiento registrado':''
    })});
}
function home(s,ui) {
  const a=s.active, plan=a||s.routine, c=counts(plan.items);
  const today=dayKey(new Date()), key=ui.trainDay||today, date=parseDay(key);
  const start=ui.trainStart?parseDay(ui.trainStart):addDays(date,-5);
  const sessions=s.history.filter(w=>w.day===key);
  const top=`<div class="page-head"><div><div class="date-line">${ic('calendar',16)}${dateLine(date)}</div><h1>Entrenar</h1></div>${btn("ex-library","Ejercicios","grid","button")}</div>`;
  const calendar=trainingCalendar(s.history,key,start,today);
  const records=sessions.map(w=>btn('record',esc(w.name),'history','button wide',`data-id="${esc(w.id)}"`)).join('');
  if(key!==today)return top+calendar+(records||'<p class="empty compact">Sin entrenamientos registrados para este día.</p>');
  const muscles=[...new Set(plan.items.flatMap(x=>muscleGroups(exerciseDef(x).muscle)))].filter(group=>group!=='Sin clasificar');
  return `${top}
    <div class="training-layout"><div class="training-main"><section class="routine-hero"><div class="hero-top"><span class="hero-tag">${a?(a.ended?'Por guardar':'Sesión en curso'):'Rutina actual'}</span>
      ${btn('routines','Mis rutinas','layers','hero-change')}</div><div class="hero-content"><h2>${esc(plan.name)}</h2>
      <div class="hero-meta"><span>${ic('train',17)}${c.count} ${plural(c.count,'ejercicio','ejercicios')}</span><i></i><span>${ic('layers',17)}${c.sets} ${plural(c.sets,'serie','series')}</span></div>
      ${a||c.count?btn(a?'resume':'start',a?(a.ended?'Revisar resumen':'Continuar sesión'):'Iniciar entrenamiento','play','button primary hero-cta')
        :btn('catalog','Añadir primer ejercicio','plus','button primary hero-cta','data-context="routine"')}
      ${a?btn('discard','Cancelar entrenamiento','close','text-danger session-cancel hero-cancel',`data-id="${esc(a.id)}"`):''}</div></section>
      <div class="training-quick">
      ${btn('cardio-open','Registrar cardio','timer','button')}
      ${btn('profile-measures','Registrar peso','target','button',`data-day="${today}"`)}</div>
      <section class="panel routine-list"><div class="panel-title"><h2>Ejercicios de la rutina</h2>${!a?.ended && c.count?btn('catalog','Añadir','plus','button small',`data-context="${a?'active':'routine'}"`):''}</div>
      ${c.count?itemList(plan.items,!!a):'<p class="empty compact">Tu rutina está vacía. Añade ejercicios para empezar a entrenar.</p>'}
      ${muscles.length?`<div class="routine-muscles"><h3>Grupos musculares</h3><ul>${muscles.map(group=>'<li>'+esc(group)+'</li>').join('')}</ul></div>`:''}
      ${c.count?btn('save-template',plan.templateId?'Guardar una copia':'Guardar como rutina','save','button small routine-save'):''}</section></div>
      <aside class="training-aside"><section class="panel training-history"><div class="panel-title"><h2>Entrenamientos por día</h2>
      ${btn('go-activity','Actividad','history','button small')}</div>${calendar}${records||'<p class="form-help">Hoy todavía no hay entrenamientos guardados.</p>'}</section></aside></div>`;
}
export function movement(item, frame) {
  const e=exerciseDef(item);
  if(e.media||e.custom||e.openCatalog&&!e.photoCount) return `<div class="movement-photo">${exerciseMedia(item,true)}</div>`;
  if(Object.hasOwn(newLifts,item.code)||e.openCatalog&&e.photoCount===1)return `<div class="movement-photo"><img src="${photo(item.code)}" alt="${esc(e.name)}"></div>`;
  return `<div class="movement-photo"><img src="${photo(item.code,frame)}" alt="${esc(e.name)}, posición ${frame} de 2"><button class="frame-button" data-act="frame" data-code="${esc(item.code)}" data-frame="${frame}" data-name="${esc(e.name)}" aria-label="Ver la otra posición de ${esc(e.name)}">${ic('replace',15)} <span>Posición ${frame}/2</span></button></div>`;
}
export function actions(item,ctx) {
  const attrs=`data-id="${item.id}" data-context="${ctx}"`;
  return `<div class="exercise-actions">${btn('rest-config','Descanso '+clock(item.rest*1000),'timer','button small',attrs)}${btn('ex-time',item.minutes?num(item.minutes)+' min activos':'Tiempo activo','timer','button small',attrs)}${btn('more','Más','dots','button small',attrs)}${btn('remove-exercise','Quitar','trash','button small',attrs)}</div>`;
}
function carousel(a) {
  let index=0;
  return `<div class="exercise-scroll" aria-label="Orden de ejercicios">${grouped(a.items).map(group=>`<div class="sequence-group ${group.length>1?'super':''}" ${group.length>1?'role="group" aria-label="Superserie"':''}>${group.map(x=>{
    const active=x.id===a.selected, n=++index;
    return `<button class="sequence-item ${active?'selected':''}" data-act="select-exercise" data-id="${x.id}" aria-pressed="${active}" aria-label="Ejercicio ${n}, ${esc(exerciseDef(x).name)}">${exerciseMedia(x)}<span>${n}</span></button>`;
  }).join('')}</div>`).join('')}${ib('catalog','plus','Añadir ejercicio','data-context="active"')}</div>`;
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
function setsPanel(state,item) {
  const attrs=`data-id="${item.id}"`, mode=trackingMode(item), tracking=TRACKING[mode];
  const active=state.active, running=runningSeries(active), ownTimer=running?.item===item;
  const completed=item.sets.filter(s=>s.done).length, next=ownTimer?running.set:item.sets.find(s=>!s.done);
  const index=active.items.indexOf(item), other=[...active.items.slice(index+1),...active.items.slice(0,index)].find(x=>x.sets.some(set=>!set.done));
  const fieldCount=tracking.load&&tracking.reps?2:1;
  const nextAttrs=attrs+` data-set="${next?.id||''}"`;
  const n=item.sets.indexOf(next)+1;
  const start=next && (ownTimer?btn('complete-series','Completar serie '+n,'check','button primary',nextAttrs)
    :btn('begin-set','Iniciar serie '+n,'play','button primary',nextAttrs));
  const last=active.items.flatMap(x=>x.sets.filter(t=>t.done).map(t=>({item:x,set:t}))).sort((a,b)=>(b.set.finished||0)-(a.set.finished||0))[0];
  const reserve=last && trackingMode(last.item)==='load-reps' && last.set.rir==null && !running
    ? btn('open-reserve','Anotar esfuerzo','edit','button small',`data-id="${last.item.id}" data-set="${last.set.id}" title="${esc(exerciseDef(last.item).name)}"`) : '';
  return `<section class="panel sets-panel" style="--set-fields:${fieldCount}">
    <div class="panel-title"><h2>Series</h2>${tracking.load?`<div class="segmented" aria-label="Unidad de peso">${['lbs','kg'].map(u=>`<button data-act="unit" ${attrs} data-value="${u}" class="${item.unit===u?'on':''}" aria-pressed="${item.unit===u}">${u}</button>`).join('')}</div>`:`<span class="form-help">${tracking.label}</span>`}</div>
    <div class="series-next">
    ${running&&!ownTimer?`<p>Serie en curso en ${esc(exerciseDef(running.item).name)}</p>${btn('select-exercise','Volver al cronómetro','timer','button primary',`data-id="${running.item.id}"`)}`
      :next?`<div class="series-next-label"><span>${ownTimer?'Tiempo activo':'Siguiente serie'}</span><strong ${ownTimer?`data-series-timer="${next.began}" role="timer"`:''}>${ownTimer?clock(Date.now()-next.began):'Serie '+n+' de '+item.sets.length}</strong>
      ${tracking.time&&next.targetSeconds?`<small>Objetivo ${clock(next.targetSeconds*1000)}</small>`:''}</div>${start}
      ${ownTimer?btn('cancel-series','Cancelar cronómetro','','series-cancel',nextAttrs):''}`
      :other?`<p>Completaste este ejercicio</p>${btn('select-exercise','Siguiente ejercicio','play','button primary',`data-id="${other.id}"`)}<small>${esc(exerciseDef(other).name)}</small>`
      :completed?`<p>Series completadas</p>${btn('finish','Terminar entrenamiento','check','button primary',`data-id="${esc(active.id)}"`)}`:'<p>Añade una serie para registrar este ejercicio.</p>'}
    </div>
    <div class="set-grid set-head"><span>Serie</span>${tracking.load?`<span>Carga (${item.unit})</span>`:''}${tracking.reps?'<span>Rep.</span>':''}
    ${tracking.time?'<span>Tiempo</span>':''}<span class="sr">Completada</span></div>
    ${item.sets.map((s,i)=>{const a=`${attrs} data-set="${s.id}"`;
    const adjusted=!s.done && Object.values(state.active.reserveChanges||{}).some(v=>v.target===s.id && v.kg===s.kg && v.reps===s.reps);
    const type=TYPES[s.type]||TYPES.normal;
    const label=`${s.done?'Desmarcar':'Completar'} serie ${i+1}`;
    return `<div class="set-grid set-row ${s.done?'checked':s===next?'next-set':''}"><button class="set-type ${esc(s.type||'normal')}" data-act="set-type" ${a} aria-label="Tipo de la serie ${i+1}, ${type.name}">${type===TYPES.normal?i+1:type.mark}</button>
      ${tracking.load?`<input class="number-box" data-field="weight" inputmode="decimal" autocomplete="off" ${a} aria-label="Carga de la serie ${i+1} en ${item.unit}" value="${weightText(s.kg,item.unit)}">`:''}
      ${tracking.reps?`<input class="number-box" data-field="reps" inputmode="numeric" autocomplete="off" ${a} aria-label="Repeticiones de la serie ${i+1}" value="${s.reps??''}">`:''}
      ${tracking.time?`<span class="set-time">${s.done?setResult(item,s):s===running?.set?'En curso':s.targetSeconds?clock(s.targetSeconds*1000):'Libre'}</span>`:''}
      ${tracking.time&&!s.done&&s!==running?.set?'<span></span>':touchToggle(`data-act="toggle-set" ${a}`,s.done,label,'check','set-check')}</div>
      ${s.done&&mode==='load-reps'?restContext(state,item,s):''}${s.done&&s.rir!=null?`<small class="reserve-caption">${s.rir===4?'4+':s.rir} en reserva</small>`:adjusted?'<small class="reserve-caption">Ajustada según tu esfuerzo</small>':''}`;
    }).join('')}
    <div class="series-extras">${btn('add-set','Añadir serie','plus','button small',attrs)}${reserve}</div>
    <div class="completion-line"><progress max="${item.sets.length||1}" value="${completed}" aria-label="Series completadas"></progress><span>${completed}/${item.sets.length} series</span></div></section>`;
}
function session(s,ui) {
  const a=s.active, item=a.items.find(x=>x.id===a.selected)||a.items[0];
  const workout=`data-id="${esc(a.id)}"`;
  const series=counts(a.items).sets, done=a.items.reduce((n,x)=>n+x.sets.filter(set=>set.done).length,0);
  const def=item&&exerciseDef(item);
  return `<div class="session-head"><div>${btn('home','Entrenar','left','back-link')}<h1>${esc(a.name)}</h1></div><div class="session-tools"><span class="timer-label">${ic('timer',18)}<b data-elapsed>${clock(Date.now()-a.started)}</b></span>${btn('finish','Terminar','check','button primary',workout)}</div></div>
    <div class="session-progress">
      <div class="completion-line session-completion"><progress max="${series||1}" value="${done}" aria-label="Progreso del entrenamiento"></progress><span>${done}/${series} series</span></div>
      ${btn('discard','Cancelar entrenamiento','close','text-danger session-cancel',workout)}
    </div>
    ${carousel(a)}${item?`<section class="panel session-current">${exerciseMedia(item)}<div>
      <div class="detail-date">Ejercicio ${a.items.indexOf(item)+1} de ${a.items.length}${item.group?' · Superserie':''}</div>
      <h2>${esc(def.name)}</h2><p class="form-help">${[def.gear,def.muscle].filter(Boolean).map(esc).join(' · ')}</p></div></section>
      <div class="session-grid">${setsPanel(s,item)}<section class="panel current-exercise">${movement(item,ui.frame)}<div class="exercise-info">
      ${item.notes?`<div class="session-notes"><h3>Mis notas</h3><p>${esc(item.notes)}</p></div>`:''}
      ${actions(item,'active')}${trackingMode(item)==='load-reps'?`<details class="credits session-advice"><summary>Última sesión y objetivo</summary>${sessionGuidance(s,item)}
        ${btn('exercise-progress','Configurar equipo','gear','button small',`data-code="${esc(item.code)}" data-equipment="1"`)}</details>`:''}</div></section></div>`:`<div class="empty">${ic('train',34)}<h2>Añade tu primer ejercicio</h2>${btn('catalog','Elegir ejercicio','plus','button primary','data-context="active"')}</div>`}
    <div class="rest-dock" id="rest-dock" ${!a.restEnd||a.restEnd<=Date.now()?'hidden':''}><div class="rest-title">${ic('moon',21)}<span>Descanso<b data-rest>00:00</b></span></div>
    <button data-act="adjust-rest" data-value="-15" aria-label="Restar 15 segundos">−15 s</button><button data-act="adjust-rest" data-value="15" aria-label="Sumar 15 segundos">+15 s</button><button class="rest-skip" data-act="skip-rest" aria-label="Omitir descanso">${ic('skip',20)}</button></div>`;
}
function metrics(m,unit) {
  return `<div class="metrics">${[['timer','Duración',duration(m.ms)],['train','Volumen',num(fromKg(m.volume,unit))+' '+unit],['layers','Series',m.sets],['fire','Calorías activas',m.kcal==null?'—':num(m.kcal,0)+' kcal']].map(([icon,label,value])=>`<div>${ic(icon,18)}<small>${label}</small><strong>${value}</strong></div>`).join('')}</div>`;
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
  return `<div class="narrow"><div class="page-head"><div>${btn('back-session','Volver a la sesión','left','back-link')}<h1>Resumen de sesión</h1></div></div>
    <section class="panel summary-panel"><div class="summary-title"><span class="square-icon accent">${ic('check',22)}</span><h2>Listo para guardar</h2></div>
    <label class="field-label">Nombre del entrenamiento<input data-field="workout-name" value="${esc(a.name)}" maxlength="80"></label>${metrics(m,s.settings.unit)}
    <div class="summary-date">${ic('calendar',18)} ${fullDate(new Date(a.ended))}</div>
    ${summaryEnergy(a,m,kg,key)}
    ${sessionGains(s,a)}${photoInput(a)}${btn('save-workout','Guardar entrenamiento','check','button primary wide')}${btn('discard','Cancelar entrenamiento','close','text-danger wide',`data-id="${esc(a.id)}"`)}</section></div>`;
}
function recordPage(s,w) {
  if(w.kind==='cardio') return `<div class="narrow"><div class="page-head"><div>${btn('nav','Historial','left','back-link','data-to="historial"')}<h1>${esc(w.name)}</h1></div></div><section class="panel summary-panel"><div class="summary-date">${ic('calendar',18)}${parseDay(w.day).toLocaleDateString('es-DO',{dateStyle:'long'})}</div>${cardioDetails(w)}${btn('delete-record','Eliminar entrenamiento','trash','text-danger wide',`data-id="${w.id}"`)}</section></div>`;
  return `<div class="narrow"><div class="page-head"><div>${btn('nav','Historial','left','back-link','data-to="historial"')}<h1>${esc(w.name)}</h1></div></div><section class="panel summary-panel"><div class="summary-date">${ic('calendar',18)}${fullDate(new Date(w.ended))}</div>${metrics(w,s.settings.unit)}<p class="kcal-help">${!('activeKcal' in w)?'Estimación histórica según la duración total de la sesión.':w.activeKcal==null?'Calorías pendientes.':w.kcalSource==='manual'?'Calorías activas introducidas por ti.':'Calorías activas estimadas según los ejercicios realizados.'}</p>
    ${btn('history-food-day','Ver día en Comida','meal','button small record-food-link',`data-day="${w.day}"`)}
    ${sessionGains(s,w)}<h2>Series completadas</h2><div class="record-exercises">${grouped(w.items).map(group=>`<div class="exercise-block ${group.length>1?'super':''}">${group.length>1?'<div class="group-label">Superserie</div>':''}${group.map(x=>`<button class="record-exercise" data-act="exercise-progress" data-code="${esc(x.code)}">${exerciseMedia(x)}<div><strong>${esc(exerciseDef(x).name)}</strong><small>${trackingMode(x)==='load-reps'?loadModes[x.loadMode||'standard']:TRACKING[trackingMode(x)].label}</small>${x.sets.map((t,i)=>`<small>${i+1}. ${(TYPES[t.type]||TYPES.normal).name} · ${setResult(x,t)}</small>`).join('')}</div></button>`).join('')}</div>`).join('')}</div>${photoInput(w)}${btn("delete-record","Eliminar entrenamiento","trash","text-danger wide",`data-id="${w.id}"`)}</section></div>`;
}
export function page(s,route,arg,ui) {
  const active=route==='comida'?'comida':route==='habitos'?'habitos':route==='historial'||route==='registro'?'historial':'entrenar';
  const main=route==='comida'?foodPage(s,ui):route==='habitos'?habitsPage(s,ui):route==='historial'?historyPage(s,ui):route==='registro'?recordPage(s,s.history.find(w=>w.id===arg)):route==='resumen'?summary(s):route==='sesion'?session(s,ui):home(s,ui);
  return `<header class="app-header"><div class="header-inner"><button class="brand" data-act="home" aria-label="Tanda, inicio">${brandMark}<span>Tanda</span></button>${nav(active,false)}
   <div class="header-tools"><button class="offline-label" data-act="settings" aria-label="${offlineText(ui.offline)}">${ic('offline',16)}<span data-offline>${offlineText(ui.offline)}</span></button>${ib('settings','gear','Ajustes')}</div></div></header>
   <main id="main" class="content ${route==='sesion'?'session-page':''}">${main}</main>${nav(active,true)}`;
}
