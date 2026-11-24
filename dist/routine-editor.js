import {exerciseDef, inKg, makeSet, recordedSetSeconds, TRACKING, trackingMode, weightText} from './model.js';
import {btn, esc, ib, ic} from './ui.js';
import {blockDetails,blockReps,hasBlocks,normalizeBlocks} from './series-blocks.js';

const rowBlocks=row=>row.dataset.blocks?normalizeBlocks(JSON.parse(row.dataset.blocks)):null;

export function exerciseConditionFields(item){
  return `<div class="routine-fields"><label class="field-label">Equipo usado<input name="equipment" data-exercise-condition maxlength="80" value="${esc(item.equipment??'')}" placeholder="${esc(exerciseDef(item)?.gear||'Equipo habitual')}"></label>
    <label class="field-label">Recorrido<input name="rangeOfMotion" data-exercise-condition maxlength="80" value="${esc(item.rangeOfMotion??'')}" placeholder="Ej. hasta el pecho"></label></div>`;
}

export function readExerciseConditions(form){
  return {equipment:form.elements.equipment?.value.trim()||null,rangeOfMotion:form.elements.rangeOfMotion?.value.trim()||null};
}

function patternField(key, label, value, limits, tracking) {
  const enabled = !!tracking[key];
  return `<input class="plan-entry" type="number" inputmode="${key==='load'?'decimal':'numeric'}" data-plan-field="${key}" data-label="${label}" name="${key}" value="${esc(value ?? '')}" ${limits} ${enabled?'':'hidden disabled'}>`;
}

function seriesRow(set, unit, mode, recorded=false, editing=false) {
  const tracking = TRACKING[mode];
  const blocks=hasBlocks(set)?set.blocks:null;
  const seconds=editing?recordedSetSeconds(set):(set.recordedSeconds??set.targetSeconds);
  return `<div class="plan-set" data-plan-set="${set.id}" data-type="${set.type || 'normal'}" ${blocks?`data-blocks="${esc(JSON.stringify(blocks))}"`:''}>
    <span class="plan-set-number" aria-hidden="true"></span>
    ${patternField('reps', 'Repeticiones', set.reps, 'min="1" step="1" required', tracking)}
    ${patternField('load','Carga en '+unit,weightText(set.kg,unit),'min="0" step="any"'+(editing?'':' required'),tracking)}
    ${patternField('time','Tiempo en segundos',seconds,'min="1" max="86400" step="'+(editing?'any':'1')+'" placeholder="—"'+(recorded&&!editing?' required':''),tracking)}
    ${ib('plan-remove-set', 'minus', 'Quitar serie')}
    ${blocks?`<small class="series-block-caption" ${tracking.reps?'':'hidden'}>${blockDetails(blocks)}</small>`:''}
    </div>`;
}

export function routineEditor(item, {recorded=false, editing=false, guidance='', optionsHTML=''}={}) {
  const mode = trackingMode(item);
  const sets = item.sets.length ? item.sets : [makeSet(exerciseDef(item).reps)];
  const options = Object.entries(TRACKING).map(([key, t]) => `<option value="${key}" ${key === mode ? 'selected' : ''}>${t.label}</option>`).join('');
  const editRest = !recorded && !item.group;
  const headings=[['reps','Rep.'],['load','Carga ('+item.unit+')'],['time','Tiempo (s)']];
  return `<form class="routine-exercise-editor" id="${recorded?'saved-exercise-editor':'routine-editor'}" data-unit="${item.unit}" data-tracking="${mode}" ${editing?'data-editing':''}>
    <fieldset class="plan-series"><legend>${recorded?'Series realizadas':'Series'}</legend>
    <div class="plan-set-head" aria-hidden="true"><span>Serie</span>
      ${headings.map(([key,label])=>`<span data-plan-heading="${key}" ${TRACKING[mode][key]?'':'hidden'}>${label}</span>`).join('')}<span></span></div>
    <div id="plan-series-list">${sets.map(set=>seriesRow(set,item.unit,mode,recorded,editing)).join('')}</div>
    ${btn('plan-add-set','Añadir serie','plus','button small plan-add-series')}
    </fieldset>
    ${guidance}
    <details class="panel exercise-disclosure plan-options">
      <summary class="exercise-disclosure-label">${ic('gear',18)}<strong>${recorded?'Modo de registro':'Opciones del ejercicio'}</strong>${ic('down',16)}</summary>
      <div class="plan-options-content">
        <div class="routine-fields${editRest?'':' routine-fields-single'}"><label class="field-label">Registro<select name="tracking">${options}</select></label>
        ${editRest?`<label class="field-label">Descanso (s)<input type="number" inputmode="numeric" name="rest" min="0" max="3600" step="1" required value="${item.rest}"></label>`:''}</div>
        ${exerciseConditionFields(item)}
        ${recorded?'':btn('series-blocks','Series por bloques','layers','button small plan-blocks-action',`data-id="${esc(item.id)}" data-context="routine" ${TRACKING[mode].reps?'':'hidden'}`)}
        ${optionsHTML}
      </div>
    </details>
    <footer class="plan-editor-footer"><button class="button primary" type="submit">${ic('check')}<span>${editing?'Guardar series':recorded?'Añadir al entrenamiento':'Guardar configuración'}</span></button></footer>
    </form>`;
}

export function updateRoutineFields(form) {
  const mode=form.elements.tracking.value, tracking=TRACKING[mode];
  const editing=form.hasAttribute('data-editing');
  form.dataset.tracking=mode;
  for(const heading of form.querySelectorAll('[data-plan-heading]'))heading.hidden=!tracking[heading.dataset.planHeading];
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
    for (const input of row.querySelectorAll('[data-plan-field]')) {
      input.hidden = input.disabled = !tracking[input.dataset.planField];
      input.readOnly=input.dataset.planField==='reps'&&!!row.dataset.blocks;
      input.setAttribute('aria-label', input.dataset.label + ' de la serie ' + n);
      if (!editing&&!input.value&&input.dataset.planField==='reps')input.value='10';
      if (!editing&&!input.value&&input.dataset.planField==='load')input.value='0';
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
    rows.insertAdjacentHTML('beforeend',seriesRow(set,form.dataset.unit,form.elements.tracking.value,form.id==='saved-exercise-editor',form.hasAttribute('data-editing')));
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
  return JSON.stringify([item.code,item.unit,item.rest,item.equipment??null,item.rangeOfMotion??null,mode,sets]);
}

export function readRoutineEditor(form) {
  const {tracking: mode, rest} = form.elements;
  const tracking = TRACKING[mode.value], recorded = form.id==='saved-exercise-editor';
  const editing=form.hasAttribute('data-editing');
  const sets = [...form.querySelectorAll('[data-plan-set]')].map(row => {
    const get = name => row.querySelector('[name=' + name + ']').valueAsNumber;
    const load=get('load');
    const set = {
      id: row.dataset.planSet, type: row.dataset.type, done: recorded,
      reps: tracking.reps ? get('reps') : null,
      kg:tracking.load?(editing&&!Number.isFinite(load)?null:inKg(load,form.dataset.unit)):0
    };
    if (tracking.time && Number.isFinite(get('time'))) set[recorded?'recordedSeconds':'targetSeconds'] = get('time');
    const blocks=tracking.reps?rowBlocks(row):null;
    if(blocks){set.blocks=blocks;set.reps=blockReps(blocks);}
    return set;
  });
  if(sets.some(set=>tracking.reps&&!Number.isSafeInteger(set.reps)||!Number.isFinite(set.kg)&&!(editing&&set.kg===null)))return null;
  return {tracking: mode.value, ...(rest?{rest:rest.valueAsNumber}:{}), ...readExerciseConditions(form), sets};
}
