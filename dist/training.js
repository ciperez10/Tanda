import {addDays, clock, dayKey, dayNumber, duration, exerciseDef, fromKg, isBodyweightExercise, num, parseDay, plural, recordedSetSeconds, trackingMode} from './model.js';
import {btn, esc, ic} from './ui.js';
import {blockDetails,hasBlocks} from './series-blocks.js';

const normalize = text => text.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const regions = [
  ['Pecho', /pecho|pectoral/],
  ['Espalda', /espalda|dorsal|trapecio|lumbar/],
  ['Hombros', /hombro|deltoid/],
  ['Brazos', /brazo|biceps|triceps|braquial/],
  ['Abdomen', /abdomen|abdominal|oblicuo|tronco/],
  ['Piernas', /pierna|cuadriceps|isquiotibial|femoral|pantorrilla|gemelo|flexores de cadera|aductor|abductor/],
  ['Glúteos', /gluteo/],
  ['Cuerpo completo', /cuerpo completo/]
];

export function muscleGroups(muscle) {
  const name = (muscle || '').trim();
  const matches = regions.filter(([, pattern]) => pattern.test(normalize(name))).map(([label]) => label);
  return matches.length ? matches : [name || 'Sin clasificar'];
}

export function reserveChoices(attrs=''){
  return `<div class="reserve-options">${[0,1,2,3,4].map(n=>btn('record-reserve',n===4?'4+':String(n),'','button',
    `${attrs} data-value="${n}" aria-label="${n===4?'4 o más':n} en reserva"`)).join('')}</div>`;
}

export function setResult(item, set, showBlocks = true) {
  const mode = trackingMode(item);
  if (mode === 'time') {
    const seconds=recordedSetSeconds(set);
    return seconds==null?'Tiempo sin registrar':clock(seconds*1000);
  }
  const blocks=showBlocks&&hasBlocks(set)?' · '+blockDetails(set.blocks):'';
  const reps=Number.isFinite(set.reps)?num(set.reps,0)+' rep.':'Repeticiones sin registrar';
  if (mode === 'reps') return reps+blocks;
  if (mode==='load-reps'&&set.kg===0&&(item.loadMode==='assist'||item.loadMode==='added'||isBodyweightExercise(item))){
    return (item.loadMode==='assist'?'Sin asistencia':'Peso corporal')+' · '+reps+blocks;
  }
  const load=Number.isFinite(set.kg)?num(fromKg(set.kg,item.unit),2)+' '+item.unit:'Carga sin registrar';
  if (mode==='load') return load;
  const separator=Number.isFinite(set.kg)&&Number.isFinite(set.reps)?' × ':' · ';
  return load+separator+reps+blocks;
}

export function activitySummary(history, end, span) {
  const start = dayKey(addDays(parseDay(end), 1 - span));
  const sessions = history.filter(w => w.day >= start && w.day <= end);
  const stats = {start, sessions: sessions.length, ms: 0, kcal: null, pending: 0, sets: 0, reps: 0, kg: 0};
  const muscle = new Map(), equipment = new Map();
  for (const workout of sessions) {
    stats.ms += workout.ms || 0;
    if (Number.isFinite(workout.activeKcal) && workout.activeKcal >= 0) {
      stats.kcal = (stats.kcal ?? 0) + workout.activeKcal;
    } else stats.pending++;
    stats.kg += workout.volume || 0;
    for (const item of workout.items || []) {
      const sets = item.sets.filter(set => set.done !== false);
      if (!sets.length) continue;
      const def = exerciseDef(item);
      const mode = trackingMode(item);
      stats.sets += sets.length;
      if (mode === 'reps' || mode === 'load-reps') {
        stats.reps += sets.reduce((sum, set) => sum + (set.reps || 0), 0);
      }
      for (const group of muscleGroups(def?.muscle)) muscle.set(group, (muscle.get(group) || 0) + sets.length);
      const gear = def?.gear?.trim() || 'Sin clasificar';
      equipment.set(gear, (equipment.get(gear) || 0) + sets.length);
    }
  }
  const bySets = (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es');
  return {...stats, muscle: [...muscle].sort(bySets), equipment: [...equipment].sort(bySets)};
}

function seriesBreakdown(title, rows, max, note = '') {
  return `<section class="panel activity-breakdown"><h3>${title}</h3>${rows.length ? `<ul>${rows.map(([label, n]) => `<li>
    <div><span>${esc(label)}</span><strong>${num(n, 0)} ${plural(n, 'serie', 'series')}</strong></div>
    <progress aria-hidden="true" value="${n}" max="${max}"></progress></li>`).join('')}</ul>${note ? `<p class="form-help">${note}</p>` : ''}` : '<p class="form-help">Sin series registradas en este periodo.</p>'}</section>`;
}

export function activityPage(state,{start,end}) {
  const s = activitySummary(state.history,end,Math.max(0,dayNumber(end)-dayNumber(start)+1));
  const unit = state.settings.unit;
  const metrics = [
    ['train', 'Sesiones', num(s.sessions, 0)],
    ['timer', 'Tiempo total', duration(s.ms)],
    ['fire', 'Calorías activas', s.kcal == null ? '—' : num(s.kcal, 0) + ' kcal'],
    ['layers', 'Series', num(s.sets, 0)],
    ['list', 'Repeticiones', num(s.reps, 0)],
    ['target', 'Volumen', num(fromKg(s.kg, unit), 1) + ' ' + unit]
  ];
  return `<section class="activity-view" aria-label="Actividad de entrenamiento">
    <h2>Tu actividad</h2>
    ${s.sessions ? `<dl class="activity-metrics">${metrics.map(([icon, label, value]) => `<div class="panel"><dt>${ic(icon, 16)} ${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
    ${s.pending ? `<p class="form-help">${s.pending} ${plural(s.pending, 'sesión con calorías pendientes', 'sesiones con calorías pendientes')}.</p>` : ''}
    <div class="activity-groups">${seriesBreakdown('Grupos musculares', s.muscle, s.sets, 'Una serie puede contar para varios grupos.')}${seriesBreakdown('Equipo utilizado', s.equipment, s.sets)}</div>`
    : '<div class="panel empty"><h3>Aún no hay entrenamientos en este periodo</h3><p>Las sesiones que guardes aparecerán aquí.</p></div>'}</section>`;
}
