import {addDays, clock, dayKey, duration, exerciseDef, fromKg, num, parseDay, plural, shortDate, trackingMode} from './model.js';
import {esc, ic} from './ui.js';

const ranges = [7, 14, 28, 90];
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

export function exerciseFilters(entries) {
  const groups = [...new Set(entries.flatMap(([, def]) => muscleGroups(def.muscle)))];
  const options = groups.sort((a, b) => a.localeCompare(b, 'es')).map(name => '<option>' + esc(name) + '</option>').join('');
  return `<div class="exercise-filters">
    <label class="search-field">${ic('search')}<input type="search" id="catalog-search" aria-label="Buscar ejercicio" placeholder="Ejercicio, músculo o equipo"></label>
    <select id="catalog-muscle" aria-label="Filtrar por grupo muscular"><option value="">Todos los músculos</option>${options}</select>
    </div>`;
}

export function searchAttributes(def) {
  return `data-catalog-name="${esc([def.name, def.gear, def.muscle, def.aliases, ...muscleGroups(def.muscle)].join(' '))}" data-catalog-groups="${esc(JSON.stringify(muscleGroups(def.muscle)))}"`;
}

export function filterCatalog(root) {
  const terms = normalize(root.querySelector('#catalog-search').value).match(/[\p{L}\p{N}]+/gu) || [];
  const group = root.querySelector('#catalog-muscle').value;
  let matches = 0;
  for (const row of root.querySelectorAll('[data-catalog-name]')) {
    const name = normalize(row.dataset.catalogName);
    row.hidden = !terms.every(term => name.includes(term)) || !!group && !JSON.parse(row.dataset.catalogGroups).includes(group);
    if (!row.hidden) matches++;
  }
  root.querySelector('#no-matches').hidden = matches > 0;
}

export function setResult(item, set) {
  const mode = trackingMode(item);
  if (mode === 'time') return Number.isFinite(set.began) && Number.isFinite(set.finished)
    ? clock(set.finished - set.began) : 'Tiempo sin registrar';
  if (mode === 'reps') return num(set.reps, 0) + ' rep.';
  const load = Number.isFinite(set.kg) ? num(fromKg(set.kg, item.unit), 2) + ' ' + item.unit : 'Sin carga';
  return mode === 'load' ? load : load + ' × ' + set.reps;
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

export function activityPage(state, span = 7) {
  const today = dayKey(new Date());
  const s = activitySummary(state.history, today, span);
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
    <div class="panel-title activity-heading"><div><h2>Tu actividad</h2><p class="form-help">${shortDate(parseDay(s.start))} – ${shortDate(parseDay(today))}</p></div>
    <div class="segmented activity-ranges" aria-label="Periodo">${ranges.map(n => `<button data-act="activity-range" data-value="${n}" class="${span === n ? 'on' : ''}" aria-pressed="${span === n}">${n} días</button>`).join('')}</div></div>
    ${s.sessions ? `<dl class="activity-metrics">${metrics.map(([icon, label, value]) => `<div class="panel"><dt>${ic(icon, 16)} ${label}</dt><dd>${value}</dd></div>`).join('')}</dl>
    ${s.pending ? `<p class="form-help">${s.pending} ${plural(s.pending, 'sesión con calorías pendientes', 'sesiones con calorías pendientes')}.</p>` : ''}
    <div class="activity-groups">${seriesBreakdown('Grupos musculares', s.muscle, s.sets, 'Una serie puede contar para varios grupos.')}${seriesBreakdown('Equipo utilizado', s.equipment, s.sets)}</div>`
    : '<div class="panel empty"><h3>Aún no hay entrenamientos en este periodo</h3><p>Las sesiones que guardes aparecerán aquí.</p></div>'}</section>`;
}
