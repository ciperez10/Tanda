import { cardioDetails } from './cardio.js';
import { exerciseMedia } from './exercises.js';
import { exerciseDef, TYPES, addDays, clock, countWeek, dayKey, duration, fromKg, fullDate, grouped, num, parseDay, plural, shortDate, totals, weekStart, weightText } from './model.js';
import { foodPage } from './food.js';
import { habitsPage } from './habits.js';
import { brandMark, btn, cap, esc, ib, ic, photo, thumb, touchToggle } from './ui.js';

export function offlineText(status) {
  return {ready:'Lista sin conexión', pending:'Preparando modo sin conexión', error:'Modo sin conexión pendiente'}[status];
}
function nav(active, mobile) {
  return `<nav class="${mobile?'bottom-nav':'top-nav'}" aria-label="${mobile?'Navegación móvil':'Navegación principal'}">${[['entrenar','train','Entrenar'],['habitos','habits','Hábitos'],['comida','meal','Comida'],['historial','history','Historial']].map(([id,icon,label])=>`<button data-act="nav" data-to="${id}" class="nav-item ${active===id?'active':''}" ${active===id?'aria-current="page"':''}>${ic(icon)}<span>${label}</span></button>`).join('')}</nav>`;
}
const dateLine = date => cap(new Intl.DateTimeFormat('es-DO', {weekday:'long', day:'numeric', month:'long'}).format(date));
const counts = items => ({count:items.length, sets:items.reduce((n,x)=>n+x.sets.length,0)});
export function itemList(items, active) {
  let index=0;
  return grouped(items).map(block=>`<div class="exercise-block ${block.length>1?'super':''}">${block.length>1?`<div class="group-label">${ic('link',14)} Superserie</div>`:''}
    ${block.map(x=>{const e=exerciseDef(x); ++index;
      return `<button class="exercise-row" data-act="${active?'jump-exercise':'preview'}" data-id="${x.id}"><span class="row-n">${String(index).padStart(2,'0')}</span>${exerciseMedia(x)}<span class="row-title"><strong>${esc(e.name)}</strong><small>${esc(e.gear)} <i>·</i> ${x.sets.length} ${plural(x.sets.length,'serie','series')}</small></span>${ic('right',17)}</button>`;}).join('')}</div>`).join('');
}
function trainingCalendar(history,key,start,today){
  const trained=new Set(history.map(w=>w.day));
  const days=Array.from({length:7},(_,i)=>{
    const date=addDays(start,i), day=dayKey(date), checked=trained.has(day);
    const label=shortDate(date)+(checked?', entrenamiento registrado':day<=today?', sin entrenamiento registrado':'');
    return `<button class="fd-date ${day===key?'selected':''} ${day>today?'future':''}" data-act="train-day" data-day="${day}" aria-pressed="${day===key}" aria-label="${esc(label)}"><small>${['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][date.getDay()]}</small><b class="fd-ring ${checked?'train-checked':'fd-ring-empty'}">${date.getDate()}${checked?`<i aria-hidden="true">${ic('check',12)}</i>`:''}</b></button>`;
  }).join('');
  return `<section class="training-calendar fd-calendar" aria-label="Calendario de entrenamientos"><div class="fd-week"><span>${shortDate(start)} – ${shortDate(addDays(start,6))}</span><div>${ib('train-prev','left','Semana anterior')}${btn('train-today','Hoy')}${ib('train-next','right','Semana siguiente')}</div></div><div class="fd-dates">${days}</div></section>`;
}
function home(s,ui) {
  const a=s.active, plan=a||s.routine, c=counts(plan.items);
  const today=dayKey(new Date()), key=ui.trainDay||today, date=parseDay(key);
  const start=ui.trainStart?parseDay(ui.trainStart):addDays(date,-5);
  const sessions=s.history.filter(w=>w.day===key);
  const top=`<div class="page-head"><div><div class="date-line">${ic('calendar',16)}${dateLine(date)}</div><h1>Mi entrenamiento</h1></div>${btn("ex-library","Ejercicios","grid","button")}</div>${trainingCalendar(s.history,key,start,today)}`;
  const records=sessions.map(w=>btn('record',esc(w.name),'history','button wide',`data-id="${esc(w.id)}"`)).join('');
  if(key!==today)return top+(records||'<p class="empty compact">Sin entrenamientos registrados para este día.</p>');
  return `${top}${records}
    <div class="training-layout"><div class="home-main"><section class="routine-hero"><div class="hero-top"><span class="hero-tag"><i></i>${a?'Sesión en curso':'Rutina actual'}</span>
      ${btn('routines','Mis rutinas','layers','hero-change')}</div><div class="hero-content"><h2>${esc(plan.name)}</h2>
      <div class="hero-meta"><span>${ic('train',17)}${c.count} ${plural(c.count,'ejercicio','ejercicios')}</span><i></i><span>${ic('layers',17)}${c.sets} ${plural(c.sets,'serie','series')}</span></div>
      ${btn(a?'resume':'start',a?'Continuar sesión':'Iniciar entrenamiento','play','button primary hero-cta',!plan.items.length&&!a?'disabled':'')}</div></section>
      ${btn('cardio-open','Registrar cardio','timer','button wide')}<section class="panel routine-list"><div class="panel-title"><h2>Orden de ejercicios</h2>${btn('catalog','Añadir','plus','button small',`data-context="${a?'active':'routine'}"`)}</div>
      ${!a&&plan.templateId?'<p class="form-help">Los cambios se guardan en esta rutina.</p>':''}${plan.items.length?btn('save-template',plan.templateId?'Guardar una copia':'Guardar como rutina','layers','button small'):''}${itemList(plan.items,!!a) || '<p class="empty compact">Añade el primer ejercicio de tu rutina.</p>'}</section></div></div>`;
}
export function movement(item, frame) {
  const e=exerciseDef(item);
  if(e.media||e.custom) return `<div class="movement-photo">${exerciseMedia(item,true)}</div>`;
  return `<div class="movement-photo"><img src="${photo(item.code,frame)}" alt="${esc(e.name)}, posición ${frame} de 2"><button class="frame-button" data-act="frame" aria-label="Ver la otra posición de ${esc(e.name)}">${ic('replace',15)} Posición ${frame}/2</button></div>`;
}
export function actions(item,ctx) {
  const attrs=`data-id="${item.id}" data-context="${ctx}"`;
  return `<div class="exercise-actions">${btn('rest-config',clock(item.rest*1000),'timer','button small',attrs)}${btn('remove-exercise','Borrar','trash','button small',attrs)}${btn('more','Más','dots','button small',attrs)}${ctx==='active'?btn('ex-time',item.minutes?num(item.minutes)+' min activos':'Tiempo activo','timer','button small',attrs):''}</div>`;
}
function carousel(a) {
  let index=0;
  return `<div class="exercise-scroll" aria-label="Orden de ejercicios">${grouped(a.items).map(group=>`<div class="sequence-group ${group.length>1?'super':''}" ${group.length>1?'role="group" aria-label="Superserie"':''}>${group.map(x=>{
    const active=x.id===a.selected, n=++index;
    return `<button class="sequence-item ${active?'selected':''}" data-act="select-exercise" data-id="${x.id}" aria-pressed="${active}" aria-label="Ejercicio ${n}, ${esc(exerciseDef(x).name)}">${exerciseMedia(x)}<span>${n}</span></button>`;
  }).join('')}</div>`).join('')}${ib('catalog','plus','Añadir ejercicio','data-context="active"')}</div>`;
}
function setsPanel(item) {
  const attrs=`data-id="${item.id}"`;
  const completed=item.sets.filter(s=>s.done).length, next=item.sets.find(s=>!s.done);
  return `<section class="panel sets-panel"><div class="panel-title"><h2>Series</h2><div class="segmented" aria-label="Unidad de peso">${['lbs','kg'].map(u=>`<button data-act="unit" ${attrs} data-value="${u}" class="${item.unit===u?'on':''}" aria-pressed="${item.unit===u}">${u}</button>`).join('')}</div></div>
    <div class="set-grid set-head"><span>Serie</span><span>Peso (${item.unit})</span><span>Repes</span><span class="sr">Completada</span></div>
    ${item.sets.map((s,i)=>{const a=`${attrs} data-set="${s.id}"`;
    return `<div class="set-grid set-row ${s.done?'checked':s===next?'next-set':''}"><button class="set-type ${s.type}" data-act="set-type" ${a} aria-label="Tipo de la serie ${i+1}, ${TYPES[s.type].name}">${s.type==='normal'?i+1:TYPES[s.type].mark}</button>
      <input class="number-box" data-field="weight" inputmode="decimal" autocomplete="off" ${a} aria-label="Peso de la serie ${i+1} en ${item.unit}" value="${weightText(s.kg,item.unit)}">
      <input class="number-box" data-field="reps" inputmode="numeric" autocomplete="off" ${a} aria-label="Repeticiones de la serie ${i+1}" value="${s.reps??''}">
      ${touchToggle(`data-act="toggle-set" ${a}`,s.done,`${s.done?'Desmarcar':'Completar'} serie ${i+1}`,'check','set-check')}</div>`;
    }).join('')}
    ${btn('add-set','Añadir serie','plus','button add-set',attrs)}<div class="completion-line"><progress max="${item.sets.length||1}" value="${completed}" aria-label="Series completadas"></progress><span>${completed}/${item.sets.length} series</span></div></section>`;
}
function session(s,ui) {
  const a=s.active, item=a.items.find(x=>x.id===a.selected)||a.items[0];
  return `<div class="session-head"><div>${btn('home','Entrenar','left','back-link')}<h1>${esc(a.name)}</h1></div><div class="session-tools"><span class="timer-label">${ic('timer',18)}<b data-elapsed>${clock(Date.now()-a.started)}</b></span>${btn('finish','Terminar','check','button primary')}</div></div>
    ${carousel(a)}${item?`<div class="session-grid"><section class="panel current-exercise">${movement(item,ui.frame)}<div class="exercise-info"><div class="detail-date">Ejercicio ${a.items.indexOf(item)+1} de ${a.items.length}${item.group?' · Superserie':''}</div><h2>${esc(exerciseDef(item).name)}</h2><p>${esc(exerciseDef(item).gear)} <i>·</i> ${esc(exerciseDef(item).muscle)}</p>${actions(item,'active')}</div></section>${setsPanel(item)}</div>`:`<div class="empty">${ic('train',34)}<h2>Añade tu primer ejercicio</h2>${btn('catalog','Elegir ejercicio','plus','button primary','data-context="active"')}</div>`}
    <div class="rest-dock" id="rest-dock" ${!a.restEnd||a.restEnd<=Date.now()?'hidden':''}><div class="rest-title">${ic('moon',21)}<span>Descanso<b data-rest>00:00</b></span></div>
    <button data-act="adjust-rest" data-value="-15" aria-label="Restar 15 segundos">−15 s</button><button data-act="adjust-rest" data-value="15" aria-label="Sumar 15 segundos">+15 s</button><button class="rest-skip" data-act="skip-rest" aria-label="Omitir descanso">${ic('skip',20)}</button></div>`;
}
function metrics(m,unit) {
  return `<div class="metrics">${[['timer','Duración',duration(m.ms)],['train','Volumen',num(fromKg(m.volume,unit))+' '+unit],['layers','Series',m.sets],['fire','Kcal est.',m.kcal==null?'—':num(m.kcal,0)]].map(([icon,label,value])=>`<div>${ic(icon,18)}<small>${label}</small><strong>${value}</strong></div>`).join('')}</div>`;
}
function photoInput(w) {
  return `<label class="progress-photo ${w.hasPhoto?'with-photo':''}">${w.hasPhoto?`<img data-photo="${w.id}" alt="Foto de progreso de ${esc(w.name)}">`:''}<span>${ic('camera',22)} ${w.hasPhoto?'Cambiar foto':'Añadir foto de progreso'}</span><input type="file" accept="image/*" data-field="photo" data-id="${w.id}" aria-label="${w.hasPhoto?'Cambiar':'Añadir'} foto de progreso"></label>`;
}
function summary(s) {
  const a=s.active, m=totals(a,s.settings.bodyKg);
  return `<div class="narrow"><div class="page-head"><div>${btn('back-session','Volver a la sesión','left','back-link')}<h1>Resumen de sesión</h1></div></div>
    <section class="panel summary-panel"><div class="summary-title"><span class="square-icon accent">${ic('check',22)}</span><h2>Entrenamiento completado</h2></div>
    <label class="field-label">Nombre del entrenamiento<input data-field="workout-name" value="${esc(a.name)}" maxlength="80"></label>${metrics(m,s.settings.unit)}
    <div class="summary-date">${ic('calendar',18)} ${fullDate(new Date(a.ended))}</div>
    <p class="kcal-help">${m.kcal==null?'Introduce los minutos activos y la tasa de cada ejercicio completado para estimar las calorías.':'Calorías activas estimadas con las tasas y los minutos que registraste.'} <button type="button" data-act="back-session">Revisar ejercicios</button></p>
    ${photoInput(a)}${btn('save-workout','Guardar entrenamiento','check','button primary wide')}${btn('discard','Descartar sesión','','text-danger wide')}</section></div>`;
}
function historyPage(s,ui) {
  const list=ui.historyTab==='photos'?s.history.filter(w=>w.hasPhoto):s.history;
  return `<div class="page-head"><div><div class="date-line">${ic('history',16)}${s.history.length} ${plural(s.history.length,'sesión guardada','sesiones guardadas')}</div><h1>Mi historial</h1></div><div class="segmented filter">${[['sessions','Sesiones'],['photos','Fotos']].map(([v,label])=>`<button data-act="history-tab" data-value="${v}" class="${ui.historyTab===v?'on':''}" aria-pressed="${ui.historyTab===v}">${label}</button>`).join('')}</div></div>
    ${list.length?`<div class="history-list ${ui.historyTab==='photos'?'photo-gallery':''}">${list.map((w,i)=>ui.historyTab==='photos'?`<button class="gallery-photo" data-act="record" data-id="${w.id}"><img data-photo="${w.id}" alt="Foto de ${esc(w.name)}"><span>${shortDate(parseDay(w.day))} · ${esc(w.name)}</span></button>`:`${i===0||w.day.slice(0,7)!==list[i-1].day.slice(0,7)?`<h2 class="history-month">${cap(parseDay(w.day).toLocaleDateString('es-DO',{month:'long',year:'numeric'}))}</h2>`:''}<button class="history-row panel" data-act="record" data-id="${w.id}"><span class="history-date"><small>${new Intl.DateTimeFormat('es-DO',{month:'short'}).format(parseDay(w.day))}</small><b>${parseDay(w.day).getDate()}</b></span><span class="row-title"><strong>${esc(w.name)}</strong><small>${duration(w.ms)} <i>·</i> ${w.kind==='cardio'?[w.cardio.km==null?'':num(w.cardio.km,3)+' km',w.activeKcal==null?'kcal pendientes':num(w.activeKcal)+' kcal'].filter(Boolean).join(' · '):`${num(fromKg(w.volume,s.settings.unit))} ${s.settings.unit} <i>·</i> ${w.sets} ${plural(w.sets,'serie','series')}`}</small></span>${w.hasPhoto?ic('photo',18):''}${ic('right',17)}</button>`).join('')}</div>`:
    `<section class="panel empty">${ic(ui.historyTab==='photos'?'camera':'history',38)}<h2>${ui.historyTab==='photos'?'Tus fotos de progreso':'Tu primera sesión empieza aquí'}</h2><p>${ui.historyTab==='photos'?'Añade una foto al terminar un entrenamiento para verla aquí.':'Al guardar un entrenamiento podrás volver a ver sus series, pesos y duración.'}</p>${btn('nav','Ir a entrenar','train','button','data-to="entrenar"')}</section>`}`;
}
function recordPage(s,w) {
  if(w.kind==='cardio') return `<div class="narrow"><div class="page-head"><div>${btn('nav','Historial','left','back-link','data-to="historial"')}<h1>${esc(w.name)}</h1></div></div><section class="panel summary-panel"><div class="summary-date">${ic('calendar',18)}${parseDay(w.day).toLocaleDateString('es-DO',{dateStyle:'long'})}</div>${cardioDetails(w)}${btn('delete-record','Eliminar entrenamiento','trash','text-danger wide',`data-id="${w.id}"`)}</section></div>`;
  return `<div class="narrow"><div class="page-head"><div>${btn('nav','Historial','left','back-link','data-to="historial"')}<h1>${esc(w.name)}</h1></div></div><section class="panel summary-panel"><div class="summary-date">${ic('calendar',18)}${fullDate(new Date(w.ended))}</div>${metrics(w,s.settings.unit)}<p class="kcal-help">${!('activeKcal' in w)?'Estimación histórica según la duración total de la sesión.':w.activeKcal==null?'Calorías pendientes por falta de tasa o tiempo.':'Calorías activas estimadas según los ejercicios realizados.'}</p>
    <h2>Series completadas</h2><div class="record-exercises">${grouped(w.items).map(group=>`<div class="exercise-block ${group.length>1?'super':''}">${group.length>1?'<div class="group-label">Superserie</div>':''}${group.map(x=>`<button class="record-exercise" data-act="exercise-progress" data-code="${x.code}">${exerciseMedia(x)}<div><strong>${esc(exerciseDef(x).name)}</strong>${x.sets.map((t,i)=>`<small>${i+1}. ${TYPES[t.type].name} · ${num(fromKg(t.kg,x.unit),2)} ${x.unit} × ${t.reps}</small>`).join('')}</div></button>`).join('')}</div>`).join('')}</div>${photoInput(w)}${btn("delete-record","Eliminar entrenamiento","trash","text-danger wide",`data-id="${w.id}"`)}</section></div>`;
}
export function page(s,route,arg,ui) {
  const active=route==='comida'?'comida':route==='habitos'?'habitos':route==='historial'||route==='registro'?'historial':'entrenar';
  const main=route==='comida'?foodPage(s,ui):route==='habitos'?habitsPage(s,ui):route==='historial'?historyPage(s,ui):route==='registro'?recordPage(s,s.history.find(w=>w.id===arg)):route==='resumen'?summary(s):route==='sesion'?session(s,ui):home(s,ui);
  return `<header class="app-header"><div class="header-inner"><button class="brand" data-act="home" aria-label="Tanda, inicio">${brandMark}<span>Tanda</span></button>${nav(active,false)}
   <div class="header-tools"><button class="offline-label" data-act="settings" aria-label="${offlineText(ui.offline)}">${ic('offline',16)}<span data-offline>${offlineText(ui.offline)}</span></button>${ib('settings','gear','Ajustes')}</div></div></header>
   <main id="main" class="content ${route==='sesion'?'session-page':''}">${main}</main>${nav(active,true)}`;
}
