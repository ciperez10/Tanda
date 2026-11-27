import {exerciseDef, inKg, isBodyweightExercise, makeSet, recordedSetSeconds, TRACKING, trackingMode, weightText} from './model.js';
import {btn, esc, ib, ic} from './ui.js';
import {blockDetails,blockReps,canConfigureSeries,hasBlocks,normalizeBlocks} from './series-blocks.js';

const rowBlocks=row=>row.dataset.blocks?normalizeBlocks(JSON.parse(row.dataset.blocks)):null;

export function trackingChoice(item,active=false){
  const pending=active?item.sets.filter(canConfigureSeries):item.sets;
  return (pending.length?pending:item.sets).some(hasBlocks)?'blocks':trackingMode(item);
}

export function blockTrackingMode(item,mode=trackingMode(item)){
  if(TRACKING[mode].reps)return mode;
  return !TRACKING[mode].load&&isBodyweightExercise(item)?'reps':'load-reps';
}

export function exerciseTrackingField(item,{active=false,allowBlocks=true}={}){
  const mode=trackingMode(item), selected=trackingChoice(item,active);
  const fixed=active&&!item.sets.every(canConfigureSeries);
  const pending=item.sets.some(canConfigureSeries);
  const options=Object.entries(TRACKING).map(([key,t])=>[key,t.label,fixed&&key!==mode]);
  if(allowBlocks||selected==='blocks')options.push(['blocks','Por bloques',fixed&&!TRACKING[mode].reps]);
  return `<label class="field-label exercise-registration">Registro<select name="tracking" ${active?'data-active-tracking':''} ${active&&!pending?'disabled':''}>
    ${options.map(([key,label,disabled])=>`<option value="${key}" ${selected===key?'selected':''} ${disabled?'disabled':''}>${label}</option>`).join('')}</select></label>`;
}

const restPresets=[[0,'0 s'],[30,'30 s'],[60,'1 min'],[90,'1:30'],[120,'2 min']];
function restFields(item,roundSeconds){
  const shared=roundSeconds!=null, rest=shared?roundSeconds:item.rest??90;
  return `<div class="plan-rest"><label class="field-label">${shared?'Descanso por ronda (s)':'Descanso (s)'}
    <input type="number" inputmode="numeric" name="${shared?'roundRest':'rest'}" min="0" max="3600" step="1" required value="${rest}"></label>
    <div class="plan-rest-choices" role="group" aria-label="Descansos habituales">${restPresets.map(([seconds,label])=>
      btn('plan-rest-preset',label,'','button small',`data-value="${seconds}" aria-pressed="${rest===seconds}"`)).join('')}</div></div>`;
}

export function updatePlanRest(form){
  const rest=form.elements.rest||form.elements.roundRest;
  for(const button of form.querySelectorAll('[data-act="plan-rest-preset"]'))button.setAttribute('aria-pressed',String(rest.valueAsNumber===Number(button.dataset.value)));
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

export function routineEditor(item, {recorded=false, editing=false, guidance='', optionsHTML='',roundSeconds}={}) {
  const mode = trackingMode(item);
  const sets = item.sets.length ? item.sets : [makeSet(exerciseDef(item).reps)];
  const choice=trackingChoice(item);
  const headings=[['reps','Rep.'],['load','Carga ('+item.unit+')'],['time','Tiempo (s)']];
  return `<form class="routine-exercise-editor" id="${recorded?'saved-exercise-editor':'routine-editor'}" data-unit="${item.unit}" data-tracking="${mode}" data-registration="${choice}" ${editing?'data-editing':''}>
    <div class="plan-setup">${exerciseTrackingField(item,{allowBlocks:!recorded})}
    ${recorded?'':btn('series-blocks','Editar bloques','layers','button small plan-blocks-action',`data-id="${esc(item.id)}" data-context="routine" ${choice==='blocks'?'':'hidden'}`)+restFields(item,roundSeconds)}</div>
    <fieldset class="plan-series"><legend>${recorded?'Series realizadas':'Series'}</legend>
    <div class="plan-set-head" aria-hidden="true"><span>Serie</span>
      ${headings.map(([key,label])=>`<span data-plan-heading="${key}" ${TRACKING[mode][key]?'':'hidden'}>${label}</span>`).join('')}<span></span></div>
    <div id="plan-series-list">${sets.map(set=>seriesRow(set,item.unit,mode,recorded,editing)).join('')}</div>
    ${btn('plan-add-set','Añadir serie','plus','button small plan-add-series')}
    </fieldset>
    ${guidance}
    ${optionsHTML?`<details class="panel exercise-disclosure plan-options">
      <summary class="exercise-disclosure-label">${ic('gear',18)}<strong>Más opciones</strong>${ic('down',16)}</summary>
      <div class="plan-options-content">${optionsHTML}</div></details>`:''}
    <footer class="plan-editor-footer"><button class="button primary" type="submit">${ic('check')}<span>${editing?'Guardar series':recorded?'Añadir al entrenamiento':'Guardar configuración'}</span></button></footer>
    </form>`;
}

export function updateRoutineFields(form) {
  const choice=form.elements.tracking.value;
  const mode=choice==='blocks'?form.dataset.tracking:choice, tracking=TRACKING[mode];
  const clear=choice!=='blocks'&&form.dataset.registration==='blocks';
  const editing=form.hasAttribute('data-editing');
  form.dataset.tracking=mode;
  form.dataset.registration=choice;
  for(const heading of form.querySelectorAll('[data-plan-heading]'))heading.hidden=!tracking[heading.dataset.planHeading];
  const blocksButton = form.querySelector('.plan-blocks-action');
  if(blocksButton)blocksButton.hidden=choice!=='blocks';
  const rows = [...form.querySelectorAll('[data-plan-set]')];
  rows.forEach((row, i) => {
    const n = i + 1;
    row.querySelector('.plan-set-number').textContent = n;
    const remove = row.querySelector('[data-act="plan-remove-set"]');
    remove.disabled = rows.length === 1;
    remove.setAttribute('aria-label', 'Quitar serie ' + n);
    if(clear){delete row.dataset.blocks;row.querySelector('.series-block-caption')?.remove();}
    const caption=row.querySelector('.series-block-caption');
    if(caption)caption.hidden=!tracking.reps;
    for (const input of row.querySelectorAll('[data-plan-field]')) {
      input.hidden = input.disabled = !tracking[input.dataset.planField];
      input.readOnly=input.dataset.planField==='reps'&&!!row.dataset.blocks;
      input.setAttribute('aria-label', input.dataset.label + ' de la serie ' + n);
      if(!editing&&!input.value&&input.dataset.planField!=='time'){
        input.value=input.dataset.planField==='reps'?'10':'0';
        input.dataset.previousValue=input.value;
      }
    }
  });
  updatePlanRest(form);
}

export function copyPlanSeriesInput(input){
  const form=input.form, field=input.dataset.planField;
  if(!field||field==='time'||form.hasAttribute('data-editing')||input.readOnly||!input.validity.valid||!Number.isFinite(input.valueAsNumber))return;
  const row=input.closest('[data-plan-set]'), list=row.parentElement;
  if(row!==list.firstElementChild)return;
  const previous=input.dataset.previousValue??input.defaultValue;
  input.dataset.previousValue=input.value;
  for(const other of [...list.children].slice(1)){
    if(other.dataset.type!==row.dataset.type||Boolean(other.dataset.blocks)!==Boolean(row.dataset.blocks))continue;
    const target=other.querySelector(`[data-plan-field="${field}"]`);
    if(!target.readOnly&&(!target.value||previous!==''&&target.valueAsNumber===Number(previous)))target.value=input.value;
  }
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
    rows.insertAdjacentHTML('beforeend',seriesRow(set,form.dataset.unit,form.dataset.tracking,form.id==='saved-exercise-editor',form.hasAttribute('data-editing')));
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
  return JSON.stringify([item.code,item.unit,item.rest,item.group??null,item.roundRest??null,mode,sets]);
}

export function readRoutineEditor(form) {
  const {rest,roundRest} = form.elements;
  const mode=form.dataset.tracking, tracking = TRACKING[mode], recorded = form.id==='saved-exercise-editor';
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
  return {tracking: mode, ...(rest?{rest:rest.valueAsNumber}:{}), ...(roundRest?{roundRest:roundRest.valueAsNumber}:{}), sets};
}
