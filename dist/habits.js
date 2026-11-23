import { addDays, dayKey, dayNumber, parseDay, plural, shortDate, weekStart } from './model.js';
import { btn, cap, esc, ib, ic } from './ui.js';

export const colors = { orange:'#ff916a', aqua:'#50d6da', mint:'#79d3a9', blue:'#93afff', violet:'#c2a1ff', rose:'#f5a1bd', yellow:'#edc261' };
export const icons = ['🏋️','💧','🧘','☀️','📚','🥗','🚶','🦷','🌙','🌿','🎯','📝','🚫','🧴','🎨','❤️'];
const weekNames = ['Do','Lu','Ma','Mi','Ju','Vi','Sá'];
export const ruleNames = { daily:'Cada día', weekdays:'Días concretos de la semana', monthdays:'Días concretos del mes', weekly:'Días a elección por semana', monthly:'Días a elección por mes', interval:'Cada N días' };
export const typeNames = {good:'Bueno', bad:'Malo', track:'Rastreo', task:'Tarea'};
export const viewNames = {simple:'Predeterminada', circles:'Círculos', grid:'Cuadrícula', bars:'Barras', line:'Línea', off:'Desactivada'};
export const typeHelp = {good:'Marca el día cuando cumplas el hábito.', bad:'El día cuenta como logrado mientras evites el hábito. Registra si ocurrió.', track:'Registra los días en que ocurre, sin una meta.', task:'Se completa una vez. Puedes anularla desde las tareas terminadas.'};
export function ruleAt(h, key) {
  return h.rules.filter(r => r.from <= key).at(-1) || h.rules[0];
}
export function ruleLabel(h, key) {
  if (h.type === 'task') return 'Una sola vez';
  const r = ruleAt(h,key);
  if (r.mode === 'weekdays') return (r.values || []).map(i => weekNames[i]).join(' · ');
  if (r.mode === 'monthdays') return 'Cada mes, ' + (r.values || []).join(', ');
  if (r.mode === 'weekly' || r.mode === 'monthly') return r.n + ' ' + plural(r.n,'día','días') + (r.mode === 'weekly' ? ' por semana' : ' por mes');
  if (r.mode === 'interval') return r.n === 1 ? 'Cada día' : 'Cada ' + r.n + ' días';
  return 'Cada día';
}
export function due(h, key) {
  if (key < h.start) return false;
  if (h.type === 'task') return true;
  const r = ruleAt(h, key), d = parseDay(key);
  if (r.mode === 'weekdays') return r.values.includes(d.getDay());
  if (r.mode === 'monthdays') return r.values.includes(d.getDate());
  if (r.mode === 'interval') {
    const anchor=r===h.rules[0] || r.from<h.start ? h.start : r.from;
    return (dayNumber(key) - dayNumber(anchor)) % r.n === 0;
  }
  return true;
}
export function markedDays(h, history) {
  if (h.id !== 'gym') return new Set(h.days);
  const omit = new Set(h.omitted || []);
  return new Set([...h.days, ...history.map(w => w.day)].filter(k => !omit.has(k)));
}
export function succeeded(h, marked, key) {
  if (key > dayKey(new Date()) || !due(h, key)) return false;
  return h.type === 'bad' ? !marked.has(key) : marked.has(key);
}
export function toggleHabit(h, history, key) {
  if (!due(h, key) || key > dayKey(new Date())) return false;
  const was = markedDays(h, history).has(key);
  h.days = h.days.filter(k => k !== key);
  if (h.id === 'gym') {
    h.omitted = (h.omitted || []).filter(k => k !== key);
    if (was && history.some(w => w.day === key)) h.omitted.push(key);
  }
  if (!was) {
    if (h.type === 'task') h.days = [];
    h.days.push(key);
  }
  return !was;
}
export function habitStreak(h, marked, key) {
  const today = dayKey(new Date()), until = key < today ? key : today;
  if (h.id === 'gym') {
    let last = -Infinity, run = 0, best = 0;
    for (const k of [...marked].filter(d => d >= h.start && d <= until).sort()) {
      const n = dayNumber(k); run = n - last <= 3 ? run + 1 : 1; best = Math.max(best, run); last = n;
    }
    return { current: dayNumber(until) - last <= 3 ? run : 0, best };
  }
  let run = 0, best = 0;
  for (let d = parseDay(h.start); dayKey(d) <= until; d = addDays(d, 1)) {
    const k = dayKey(d);
    if (!due(h,k)) continue;
    if (succeeded(h, marked, k)) { run++; best = Math.max(best, run); }
    else if (k < today || h.type === 'bad' && marked.has(k)) run = 0;
  }
  return { current: run, best };
}
export function goalCount(h, marked, key) {
  const r = ruleAt(h, key);
  if (!['monthly','weekly'].includes(r.mode) || ['task','track'].includes(h.type)) return '';
  const d = parseDay(key);
  const start = r.mode === 'weekly' ? weekStart(d) : new Date(d.getFullYear(), d.getMonth(), 1, 12);
  const length = r.mode === 'weekly' ? 7 : new Date(d.getFullYear(),d.getMonth()+1,0).getDate();
  let count = 0;
  for (let i=0;i<length;i++) { const k=dayKey(addDays(start,i)); if(k <= key && succeeded(h,marked,k)) count++; }
  return `${count} de ${r.n} días ${r.mode === 'weekly' ? 'esta semana' : 'este mes'}`;
}
export function addRule(h, rule, key) {
  const prior = ruleAt(h,key);
  const {from: ignored, ...old} = prior;
  if (JSON.stringify(old) === JSON.stringify(rule)) return;
  h.rules = [...h.rules.filter(r => r.from !== key), {from:key,...rule}].sort((a,b) => a.from.localeCompare(b.from));
}
function hSwitch(h, key, checked, label, content, cls) {
  return `<label class="habit-toggle ${cls}"><input type="checkbox" switch data-habit-check="${h.id}" data-day="${key}" aria-label="${esc(label + ' · ' + h.name)}" ${checked ? 'checked' : ''} ${key > dayKey(new Date()) ? 'disabled' : ''}><span aria-hidden="true">${content}</span></label>`;
}
function actionLabel(h, logged) {
  if (h.type === 'bad') return logged ? 'Anular incidencia' : 'Registrar que ocurrió';
  if (h.type === 'track') return logged ? 'Anular registro' : 'Registrar';
  return logged ? 'Anular' : 'Completar';
}
function progressView(h, marked, key) {
  if (h.view === 'simple' || h.view === 'off') return '';
  const isGrid = h.view === 'grid', n = isGrid ? 182 : 7;
  const first = isGrid ? addDays(weekStart(parseDay(key)),-25*7) : addDays(parseDay(key),-6);
  const data = Array.from({length:n},(_,i) => { const d = addDays(first,i), k=dayKey(d); return {d, ok:k<=key && succeeded(h,marked,k)}; });
  const days = data.map(x => `<span title="${shortDate(x.d)}" class="${x.ok ? 'yes' : ''}">${h.view === 'circles' && x.ok ? ic('check',12) : ''}</span>`).join('');
  const count = data.filter(x => x.ok).length;
  const label = `${count} días logrados, del ${shortDate(first)} al ${shortDate(data[n-1].d)}`;
  if (h.view === 'line') {
    const points = data.map((x,i) => (i*16+2)+','+(x.ok?4:20)).join(' ');
    return `<div class="habit-chart" role="img" aria-label="${label}"><svg viewBox="0 0 100 24" preserveAspectRatio="none"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/></svg></div>`;
  }
  const graph = `<div class="habit-graphic ${h.view}" role="img" aria-label="${label}">${days}</div>`;
  if (isGrid) {
    const months=[...new Set(data.map(x=>x.d.toLocaleDateString('es-DO',{month:'short'})))];
    return graph+'<div class="graph-months" aria-hidden="true">'+months.map(m=>`<small>${esc(m)}</small>`).join('')+'</div>';
  }
  const names=data.map(x=>`<small>${weekNames[x.d.getDay()]}</small>`).join('');
  return `<div class="graph-days" aria-hidden="true">${names}</div>`+graph;
}
export function habitCard(h, history, key, flash) {
  const marked = markedDays(h,history), logged = marked.has(key), ok = succeeded(h,marked,key);
  const st = habitStreak(h, marked, key);
  return `<article data-hcard="${h.id}" class="habit-card ${ok ? 'achieved' : ''} ${flash === h.id ? 'celebrate' : ''}" style="--hc:${colors[h.color]}">
    <div class="habit-line"><button type="button" class="habit-open" data-act="habit-detail" data-id="${h.id}" data-day="${key}">
    <span class="habit-emoji" aria-hidden="true">${esc(h.icon)}</span><span><strong>${esc(h.name)}</strong><small>${esc(ruleLabel(h,key))}</small></span></button>
    ${st.current ? `<span class="mini-streak" aria-label="Racha de ${st.current} días">${ic('fire',16)} ${st.current}</span>` : ''}
    ${hSwitch(h,key,logged,actionLabel(h,logged),ic(logged ? h.type === 'bad' ? 'undo' : 'check' : 'plus',26),'quick-check')}</div>
    ${progressView(h,marked,key)}</article>`;
}
export function habitsPage(state, ui) {
  const key = ui.day, today = dayKey(new Date()), start = weekStart(parseDay(key));
  const stamp = cap(new Intl.DateTimeFormat('es-DO',{month:'long',year:'numeric'}).format(start));
  const days = Array.from({length:7},(_,i) => {
    const d=addDays(start,i), k=dayKey(d);
    return `<button data-act="select-day" data-day="${k}" class="calendar-day ${k===key?'selected':''} ${k===today?'today':''}" aria-pressed="${k===key}" aria-label="${shortDate(d)}"><span>${weekNames[d.getDay()]}</span><b>${d.getDate()}</b></button>`;
  }).join('');
  const scheduled = state.habits.filter(h => due(h,key));
  const oldTasks = scheduled.filter(h => h.type==='task' && h.days.some(d => d >= h.start && d <= key));
  const visible = scheduled.filter(h=>!oldTasks.includes(h));
  const done = h => succeeded(h,markedDays(h,state.history),key);
  const goals = visible.filter(h => h.type !== 'track');
  visible.sort((a,b)=>Number(done(a))-Number(done(b)));
  const dateName = key===today ? 'Hoy' : cap(new Intl.DateTimeFormat('es-DO',{weekday:'long',day:'numeric',month:'long'}).format(parseDay(key)));
  return `<div class="page-head"><div><div class="date-line">${ic('calendar',16)} ${stamp}</div><h1>Mis hábitos</h1></div>${btn('habit-new','Crear hábito','plus','button primary')}</div>
   <div class="habit-layout"><section class="panel habit-calendar"><div class="panel-title"><h2>Calendario</h2><div class="week-nav">${ib('prev-week','left','Semana anterior')}${btn('today','Hoy','','button small')}${ib('next-week','right','Semana siguiente')}</div></div><div class="calendar-strip">${days}</div>
   <label class="jump-date">Elegir fecha<input type="date" data-field="calendar-date" value="${key}" aria-label="Elegir fecha"></label></section>
   <section><div class="subhead"><h2>${esc(dateName)}</h2><span class="subtle">${goals.length ? goals.filter(done).length+' de '+goals.length+' logrados' : ''}</span></div>${goals.length?`<progress class="habit-progress" max="${goals.length}" value="${goals.filter(done).length}" aria-label="Hábitos logrados"></progress>`:''}<div class="habit-list">
   ${visible.map(h=>habitCard(h,state.history,key,ui.flash)).join('') || '<div class="empty compact">No hay hábitos programados para este día.</div>'}</div>
   ${oldTasks.length ? `<details class="past-tasks"><summary>Tareas terminadas (${oldTasks.length})</summary>${oldTasks.map(h=>habitCard(h,state.history,h.days.find(d=>d>=h.start && d<=key),ui.flash)).join('')}</details>` : ''}</section></div>`;
}
export function habitDetail(h, state, key, flash) {
  const m = markedDays(h,state.history), logged=m.has(key), ok=succeeded(h,m,key), st=habitStreak(h,m,key);
  const act = actionLabel(h,logged);
  const expl = h.id==='gym' ? 'La racha admite hasta dos días de descanso entre entrenamientos.' : typeHelp[h.type];
  return `<div class="habit-detail ${flash===h.id?'celebrate':''}" style="--hc:${colors[h.color]}"><div class="detail-top">${ib('close','close','Cerrar')}${ib('habit-edit','edit','Editar hábito',`data-id="${h.id}" data-day="${key}"`)}</div>
    <div class="detail-date">${shortDate(parseDay(key))} · ${esc(ruleLabel(h,key))}</div><h2 id="sheet-title">${esc(h.icon)} ${esc(h.name)}</h2>
    ${h.description ? `<p>${esc(h.description)}</p>` : ''}<div class="habit-ring-area"><div class="ring-flame">${ic('fire',22)} ${st.current}</div>
    ${hSwitch(h,key,logged,act,ic(h.type==='bad' ? (logged?'close':'check') : (logged?'check':'plus'),78),'big-ring '+(ok?'full':''))}
    ${flash===h.id ? '<div class="confetti" aria-hidden="true">'+Array.from({length:12},(_,i)=>`<i style="--i:${i}"></i>`).join('')+'</div>':''}</div>
    <b class="goal-count">${esc(h.type==='track' ? (logged?'Día registrado':'Sin registro') : goalCount(h,m,key) || (logged && h.type==='bad' ? 'Incidencia registrada' : ok ? 'Día logrado' : 'Pendiente'))}</b>
    <div class="habit-stats"><span>Racha <b>${st.current} ${plural(st.current,'día','días')}</b></span><span>Mejor racha <b>${st.best} ${plural(st.best,'día','días')}</b></span></div>
    ${hSwitch(h,key,logged,act,ic(logged?'undo':'check')+' '+esc(act),'habit-complete')}<small class="detail-help">${esc(expl)}</small></div>`;
}
export function newHabit(key) {
  return {id:'',name:'', description:'',type:'good',view:'simple',color:'aqua',icon:'💧',start:key,days:[],rules:[{from:key,mode:'daily'}]};
}
const selectOptions = (options,value) => Object.entries(options).map(([v,name])=>`<option value="${v}" ${value===v?'selected':''}>${esc(name)}</option>`).join('');
export function ruleFields(rule) {
  if (['weekdays','monthdays'].includes(rule.mode)) {
    const vals = rule.mode==='weekdays' ? [1,2,3,4,5,6,0] : Array.from({length:31},(_,i)=>i+1);
    return `<div class="choice-days">${vals.map(v=>`<label><input type="checkbox" name="ruleday" value="${v}" ${(rule.values||[]).includes(v)?'checked':''}><span>${rule.mode==='weekdays'?weekNames[v]:v}</span></label>`).join('')}</div>`;
  }
  if (['weekly','monthly','interval'].includes(rule.mode)) {
    const max=rule.mode==='weekly'?7:rule.mode==='monthly'?31:365;
    return `<label class="form-line">${rule.mode==='interval'?'Intervalo en días':'Cantidad de días'}<input type="number" name="rule-n" min="1" max="${max}" step="1" value="${rule.n||1}" required></label>`;
  }
  return '';
}
export function habitEditor(h,key) {
  const gym=h.id==='gym', rule=ruleAt(h,key);
  return `<form id="habit-form" data-id="${h.id}" data-day="${key}"><div class="habit-preview" style="--hc:${colors[h.color]}"><span id="preview-icon">${esc(h.icon)}</span><strong id="preview-name">${esc(h.name || 'Mi hábito')}</strong></div>
  <label class="field-label">Nombre<input name="habit-name" maxlength="100" required value="${esc(h.name)}" placeholder="Ej. Hacer estiramientos"></label>
  <label class="form-line">Fecha de inicio<input type="date" name="habit-start" required value="${esc(h.start)}"></label>
  <div class="field-label"><span id="color-label">Color</span><div class="swatches" role="group" aria-labelledby="color-label">${Object.entries(colors).map(([v,hex],i)=>`<label style="--hc:${hex}"><input type="radio" name="habit-color" aria-label="${['Coral','Turquesa','Menta','Azul','Violeta','Rosa','Amarillo'][i]}" value="${v}" ${h.color===v?'checked':''}><span>${ic('check',16)}</span></label>`).join('')}</div></div>
  <div class="field-label"><span id="icon-label">Icono</span><div class="emoji-options" role="group" aria-labelledby="icon-label">${icons.map(v=>`<label><input type="radio" name="habit-icon" aria-label="${esc(v)}" value="${v}" ${h.icon===v?'checked':''}><span>${v}</span></label>`).join('')}</div></div>
  <label class="form-line">Vista de progreso<select name="habit-view">${selectOptions(viewNames,h.view)}</select></label>
  ${gym?'':`<label class="form-line">Tipo<select name="habit-type">${selectOptions(typeNames,h.type)}</select></label><p class="form-help" id="type-help">${esc(typeHelp[h.type])}</p>`}
  <div id="repeat-fields" ${h.type==='task'?'hidden':''}><label class="field-label">Repetición<select name="habit-mode" ${gym?'disabled':''}>${selectOptions(gym?{weekly:ruleNames.weekly}:ruleNames,rule.mode)}</select></label><div id="rule-fields">${ruleFields(rule)}</div></div>
  <label class="field-label">Descripción opcional<input name="habit-description" maxlength="180" value="${esc(h.description||'')}"></label>
  <button class="button primary wide" type="submit">${ic('check')}${h.id?'Guardar cambios':'Crear hábito'}</button>
  ${h.id&&!gym ? btn('habit-remove','Eliminar hábito','trash','text-danger wide',`data-id="${h.id}"`):''}</form>`;
}
