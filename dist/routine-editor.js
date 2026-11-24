import {exerciseDef, inKg, makeSet, TRACKING, trackingMode, weightText} from './model.js';
import {btn, esc, ib, ic} from './ui.js';
import {blockDetails,blockReps,hasBlocks,normalizeBlocks} from './series-blocks.js';

const rowBlocks=row=>row.dataset.blocks?normalizeBlocks(JSON.parse(row.dataset.blocks)):null;

function patternField(key, label, unit, value, limits, tracking) {
  const enabled = !!tracking[key];
  return `<label class="plan-set-field" data-plan-field="${key}" ${enabled ? '' : 'hidden'}>
    <span>${label}</span><span class="plan-input"><input type="number" data-label="${label}" name="${key}" value="${esc(value ?? '')}" ${limits} ${enabled ? '' : 'disabled'}>${unit ? '<small>' + unit + '</small>' : ''}</span>
    </label>`;
}

function seriesRow(set, unit, mode, recorded=false) {
  const tracking = TRACKING[mode];
  const blocks=hasBlocks(set)?set.blocks:null;
  return `<div class="plan-set${blocks?' has-blocks':''}" data-plan-set="${set.id}" data-type="${set.type || 'normal'}" ${blocks?`data-blocks="${esc(JSON.stringify(blocks))}"`:''}>
    <span class="plan-set-number" aria-hidden="true"></span>
    ${patternField('reps', 'Rep.', '', set.reps, 'min="1" step="1" required', tracking)}
    ${patternField('load', 'Carga', unit, weightText(set.kg, unit), 'min="0" step="any" required', tracking)}
    ${patternField('time', recorded?'Tiempo realizado':'Objetivo', 's', set.recordedSeconds??set.targetSeconds, 'min="1" max="86400" step="1" placeholder="—"'+(recorded?' required':''), tracking)}
    ${ib('plan-remove-set', 'minus', 'Quitar serie')}
    ${blocks?`<small class="series-block-caption" ${tracking.reps?'':'hidden'}>${blockDetails(blocks)}</small>`:''}
    </div>`;
}

export function routineEditor(item, recorded=false) {
  const mode = trackingMode(item);
  const sets = item.sets.length ? item.sets : [makeSet(exerciseDef(item).reps)];
  const options = Object.entries(TRACKING).map(([key, t]) => `<option value="${key}" ${key === mode ? 'selected' : ''}>${t.label}</option>`).join('');
  const editRest = !recorded && !item.group;
  return `<form class="routine-exercise-editor" id="${recorded?'saved-exercise-editor':'routine-editor'}" data-unit="${item.unit}">
    <div class="routine-fields${editRest?'':' routine-fields-single'}"><label class="field-label">Registro<select name="tracking">${options}</select></label>
    ${editRest?`<label class="field-label"><span>Descanso <small>(s)</small></span><input type="number" name="rest" min="0" max="3600" step="1" required value="${item.rest}"></label>`:''}</div>
    <fieldset class="plan-series"><legend>${recorded?'Series realizadas':'Series'}</legend>
    ${recorded?'':btn('series-blocks','Series por bloques','layers','button small plan-blocks-action',`data-id="${esc(item.id)}" data-context="routine" ${TRACKING[mode].reps?'':'hidden'}`)}
    <div id="plan-series-list">${sets.map(set => seriesRow(set, item.unit, mode, recorded)).join('')}</div>
    ${btn('plan-add-set', 'Añadir serie', 'plus', 'button wide')}
    </fieldset>
    <label class="field-label"><span>Notas <small>(opcional)</small></span><textarea name="notes" rows="2" maxlength="500" placeholder="Ajuste del banco, agarre…">${esc(item.notes)}</textarea></label>
    <button class="button primary wide" type="submit">${ic('check')}<span>${recorded?'Añadir al entrenamiento':'Guardar configuración'}</span></button>
    </form>`;
}

export function updateRoutineFields(form) {
  const tracking = TRACKING[form.elements.tracking.value];
  const blocksButton = form.querySelector('.plan-blocks-action');
  if(blocksButton)blocksButton.hidden=!tracking.reps;
  const rows = [...form.querySelectorAll('[data-plan-set]')];
  rows.forEach((row, i) => {
    const n = i + 1;
    row.querySelector('.plan-set-number').textContent = n;
    const remove = row.querySelector('[data-act="plan-remove-set"]');
    remove.disabled = rows.length === 1;
    remove.setAttribute('aria-label', 'Quitar serie ' + n);
    const caption=row.querySelector('.series-block-caption');
    if(caption)caption.hidden=!tracking.reps;
    for (const label of row.querySelectorAll('[data-plan-field]')) {
      const input = label.querySelector('input');
      label.hidden = input.disabled = !tracking[label.dataset.planField];
      input.readOnly=label.dataset.planField==='reps'&&!!row.dataset.blocks;
      input.setAttribute('aria-label', (label.dataset.planField === 'reps' ? 'Repeticiones' : input.dataset.label) + ' de la serie ' + n);
      if (!input.value && label.dataset.planField === 'reps') input.value = '10';
      if (!input.value && label.dataset.planField === 'load') input.value = '0';
    }
  });
}

export function updateRoutineRows(button) {
  const form = button.form;
  const rows = form.querySelector('#plan-series-list');
  if (button.dataset.act === 'plan-add-set') {
    if (rows.children.length >= 1000) return;
    const last = rows.lastElementChild;
    const set = makeSet(last.querySelector('[name=reps]').value || 10, inKg(last.querySelector('[name=load]').valueAsNumber || 0, form.dataset.unit));
    const blocks=rowBlocks(last);
    if(blocks){set.blocks=blocks;set.reps=blockReps(blocks);}
    set.targetSeconds = last.querySelector('[name=time]').value;
    rows.insertAdjacentHTML('beforeend', seriesRow(set, form.dataset.unit, form.elements.tracking.value, form.id==='saved-exercise-editor'));
    updateRoutineFields(form);
    rows.lastElementChild.querySelector('input:not(:disabled)').focus();
  } else if (rows.children.length > 1) {
    const row = button.closest('[data-plan-set]');
    const neighbour = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    updateRoutineFields(form);
    neighbour.querySelector('input:not(:disabled)').focus();
  }
}

export function routineSnapshot(item) {
  const mode = trackingMode(item), tracking = TRACKING[mode];
  const sets = item.sets.map(set => [
    set.id, set.type || 'normal',
    tracking.reps ? set.reps : null,
    tracking.load ? set.kg : null,
    tracking.time ? set.targetSeconds : null,
    tracking.reps&&hasBlocks(set)?set.blocks:null
  ]);
  return JSON.stringify([item.code, item.unit, item.rest, item.notes || '', mode, sets]);
}

export function readRoutineEditor(form) {
  const {tracking: mode, rest, notes} = form.elements;
  const tracking = TRACKING[mode.value], recorded = form.id==='saved-exercise-editor';
  const sets = [...form.querySelectorAll('[data-plan-set]')].map(row => {
    const get = name => row.querySelector('[name=' + name + ']').valueAsNumber;
    const set = {
      id: row.dataset.planSet, type: row.dataset.type, done: recorded,
      reps: tracking.reps ? get('reps') : null,
      kg: tracking.load ? inKg(get('load'), form.dataset.unit) : 0
    };
    if (tracking.time && Number.isFinite(get('time'))) set[recorded?'recordedSeconds':'targetSeconds'] = get('time');
    const blocks=tracking.reps?rowBlocks(row):null;
    if(blocks){set.blocks=blocks;set.reps=blockReps(blocks);}
    return set;
  });
  if (sets.some(set => tracking.reps && !Number.isSafeInteger(set.reps) || !Number.isFinite(set.kg))) return null;
  return {tracking: mode.value, ...(rest?{rest:rest.valueAsNumber}:{}), notes: notes.value.trim(), sets};
}
