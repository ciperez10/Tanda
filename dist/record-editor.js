import {exerciseMedia} from './exercises.js';
import {exerciseDef,grouped,num,plural,roundRest,totals} from './model.js';
import {hasBlocks} from './series-blocks.js';
import {btn,esc,ib,ic} from './ui.js';

const completed = item => item.sets.filter(set => set.done !== false);
export const recordedWorkout = (state,id) => state.history.find(workout => workout.id===id && workout.kind!=='cardio');

function plannedBreaks(items) {
  const groups = grouped(items.filter(item => completed(item).length));
  let seconds = 0;
  for (const [index, group] of groups.entries()) {
    const rounds = Math.max(...group.map(item => completed(item).length));
    const breaks = rounds - (index === groups.length - 1 ? 1 : 0);
    seconds += breaks * (group.length > 1 ? roundRest(group) : (group[0].rest || 0));
    for (const item of group) for (const set of completed(item)) {
      if (hasBlocks(set)) seconds += set.blocks.slice(0, -1).reduce((sum, block) => sum + block.rest, 0);
    }
  }
  return seconds * 1000;
}

export function adjustedTime(items, totalMs, restOverrideMs) {
  const rows = items.map(item => {
    const sets = completed(item);
    const manual = sets.filter(set => set.recordedSeconds > 0);
    return {id:item.id, fixedMs:manual.reduce((sum, set) => sum + set.recordedSeconds * 1000, 0), count:sets.length - manual.length};
  });
  const restMs = restOverrideMs ?? plannedBreaks(items);
  const fixedMs = rows.reduce((sum, row) => sum + row.fixedMs, 0);
  const count = rows.reduce((sum, row) => sum + row.count, 0);
  const remaining = totalMs - restMs - fixedMs;
  const fits = Number.isFinite(remaining) && remaining >= 0 && (count ? remaining > 0 : fixedMs > 0);
  return {
    restMs,
    minutes: fits ? (fixedMs + (count ? remaining : 0)) / 60000 : null,
    exercises: new Map(rows.map(row => [row.id, fits ? (row.fixedMs + (count ? remaining * row.count / count : 0)) / 60000 : null]))
  };
}

export function editRecordedWorkout(record, added, totalMs, restOverrideMs, bodyKg) {
  const ids = new Set(record.items.map(item => item.id));
  record.items.push(...added.filter(item => !ids.has(item.id)));
  const timing = adjustedTime(record.items, totalMs, restOverrideMs);
  for (const item of record.items) {
    for (const set of item.sets) if (set.done === undefined) set.done = true;
    item.estimatedMinutes = timing.exercises.get(item.id);
  }
  record.ms = totalMs;
  record.timeEdit = {restOverrideMs};
  if (bodyKg > 0) record.bodyKg = bodyKg;
  const {sets, volume, activeKcal} = totals(record, bodyKg);
  record.sets = sets;
  record.volume = volume;
  if (record.kcalSource !== 'manual') record.kcal = record.activeKcal = activeKcal;
}

const minutesValue = ms => String(Number((ms / 60000).toFixed(2)));
export function recordEditDraft(record) {
  return {
    kind:'record-editor', id:record.id, total:record.ms > 0 ? minutesValue(record.ms) : '',
    rest:record.timeEdit?.restOverrideMs == null ? '' : minutesValue(record.timeEdit.restOverrideMs), added:[]
  };
}

export function recordEditTime(form, draft) {
  draft.total = form.elements.total.value;
  draft.rest = form.elements.rest.value;
  const totalMs = Math.round(form.elements.total.valueAsNumber * 60000);
  const restMs = draft.rest === '' ? null : Math.round(form.elements.rest.valueAsNumber * 60000);
  return {totalMs, restMs};
}

export function recordEditor(record, draft) {
  const rows = [...record.items, ...draft.added];
  return `<form id="record-editor">
    <p class="sheet-help">${esc(record.name)}</p>
    <div class="record-time-fields">
      <label class="field-label">Duración total (min)<input name="total" type="number" inputmode="decimal" step="any" min="0.01" required value="${esc(draft.total)}"></label>
      <label class="field-label">Descanso total (min)<input name="rest" type="number" inputmode="decimal" step="any" min="0" placeholder="Automático" value="${esc(draft.rest)}"></label>
    </div>
    <p class="form-help">En automático, Tanda usa las pausas de la rutina y reparte el tiempo activo entre las series completadas.</p>
    <p class="form-help record-time-preview" data-record-time-preview aria-live="polite"></p>
    ${record.kcalSource==='manual'?'<p class="form-help">Tanda conserva las calorías que anotaste.</p>':''}
    <div class="panel-title record-editor-heading"><h3>Ejercicios realizados</h3>${btn('record-add-exercise','Añadir ejercicio','plus','button small')}</div>
    <div class="record-editor-items">${rows.map((item,index) => {
      const count = completed(item).length;
      return `<div class="record-editor-item">${exerciseMedia(item)}<span><strong>${esc(exerciseDef(item).name)}</strong><small>${count} ${plural(count,'serie','series')}</small></span>
        ${index >= record.items.length ? ib('record-remove-added','minus','Quitar '+exerciseDef(item).name,`data-id="${esc(item.id)}"`) : ''}</div>`;
    }).join('')}</div>
    <button class="button primary wide" type="submit">${ic('check')}<span>Guardar cambios</span></button>
  </form>`;
}

export function updateRecordTimePreview(form, record, draft) {
  const {totalMs, restMs} = recordEditTime(form, draft);
  const view = form.querySelector('[data-record-time-preview]');
  const result = adjustedTime([...record.items, ...draft.added], totalMs, restMs);
  const text = !Number.isFinite(totalMs) || totalMs <= 0 ? '' : result.minutes == null
    ? 'Indica cuánto descansaste para calcular el tiempo activo con esta duración.'
    : num(result.minutes,1)+' min activos estimados · '+num(result.restMs / 60000,1)+' min de descanso';
  if (view.textContent !== text) view.textContent = text;
}
