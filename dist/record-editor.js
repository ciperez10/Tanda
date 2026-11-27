import {exerciseMedia} from './exercises.js';
import {exerciseDef,exercisePosition,grouped,num,plural,recordedSetSeconds,roundRest,totals,trackingMode,TRACKING,weightText} from './model.js';
import {hasBlocks,normalSeries} from './series-blocks.js';
import {recordedActiveMs} from './lift-catalog.js';
import {sameData} from './backup-merge.js';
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
    if(sets.length&&Number.isFinite(item.minutes)&&item.minutes>0)return {id:item.id,fixedMs:item.minutes*60000,count:0};
    const measured=sets.map(recordedActiveMs).filter(ms=>Number.isFinite(ms)&&ms>=1000);
    return {id:item.id,fixedMs:measured.reduce((sum,ms)=>sum+ms,0),count:sets.length-measured.length};
  });
  const restMs = restOverrideMs ?? plannedBreaks(items);
  const fixedMs = rows.reduce((sum, row) => sum + row.fixedMs, 0);
  const count = rows.reduce((sum, row) => sum + row.count, 0);
  const remaining = totalMs - restMs - fixedMs;
  const fits = Number.isFinite(remaining) && remaining >= 0 && (count ? remaining > 0 : fixedMs > 0);
  return {
    restMs,
    minutes: fits ? (fixedMs + (count ? remaining : 0)) / 60000 : null,
    exercises:new Map(rows.map(row=>[row.id,row.count?
      (fits?(row.fixedMs+remaining*row.count/count)/60000:null):row.fixedMs/60000]))
  };
}

function appendExercises(items,added){
  const ids=new Set(items.map(item=>item.id));
  for(const item of added){
    if(ids.has(item.id))continue;
    const matches=items.filter(row=>row.code===item.code);
    const positions=matches.map(row=>exercisePosition(row,items));
    const count=Math.max(0,...positions.map(position=>position.count));
    matches.forEach((row,index)=>{row.position={index:positions[index].index,count:count+1};});
    items.push({...item,position:{index:count,count:count+1}});
    ids.add(item.id);
  }
}

export function editRecordedWorkout(record, added, totalMs, restOverrideMs, bodyKg, edits=new Map()) {
  record.items=record.items.map(item=>edits.get(item.id)?.updated??item);
  appendExercises(record.items,added);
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
  const total=record.ms>0?minutesValue(record.ms):'';
  const rest=record.timeEdit?.restOverrideMs==null?'':minutesValue(record.timeEdit.restOverrideMs);
  return {
    kind:'record-editor', id:record.id, total, rest, added:[], edits:new Map(),
    initialTotal:total, initialRest:rest, originalMs:record.ms, originalRestMs:record.timeEdit?.restOverrideMs??null
  };
}

export function recordDraftItems(record,draft){
  return [...record.items.map(item=>draft.edits.get(item.id)?.updated??item),...draft.added];
}

export function correctRecordedExercise(exercise,config){
  const tracking=TRACKING[config.tracking], originalMode=trackingMode(exercise);
  const corrected={...exercise};
  if(config.tracking!==originalMode)corrected.tracking=config.tracking;
  for(const key of ['equipment','rangeOfMotion'])if(Object.hasOwn(config,key)&&config[key]!== (exercise[key]??null))corrected[key]=config[key];
  const originalSets=new Map(exercise.sets.map(set=>[set.id,set]));
  corrected.sets=config.sets.map(set=>{
    const original=originalSets.get(set.id);
    if(!original)return set;
    const updated={...original};
    if(set.type!==(original.type||'normal'))updated.type=set.type;
    if(set.reps!==(original.reps??null))updated.reps=set.reps;
    if(tracking.load?weightText(set.kg,exercise.unit)!==weightText(original.kg,exercise.unit):TRACKING[originalMode].load)updated.kg=set.kg;
    if(!sameData(set.blocks,original.blocks)){
      if(set.blocks)updated.blocks=set.blocks;
      else delete updated.blocks;
    }
    if(tracking.time&&(set.recordedSeconds??null)!==recordedSetSeconds(original)){
      if(set.recordedSeconds!=null)updated.recordedSeconds=set.recordedSeconds;
      else{
        delete updated.recordedSeconds;
        delete updated.began;
        delete updated.finished;
      }
    }
    if(!normalSeries(updated)||!normalSeries(original))delete updated.rir;
    return updated;
  });
  return corrected;
}

export function recordEditTime(form, draft) {
  draft.total = form.elements.total.value;
  draft.rest = form.elements.rest.value;
  const totalMs = Math.round(form.elements.total.valueAsNumber * 60000);
  const restMs = draft.rest === '' ? null : Math.round(form.elements.rest.valueAsNumber * 60000);
  return {totalMs, restMs};
}

export function recordEditor(record, draft) {
  const rows=recordDraftItems(record,draft);
  return `<form id="record-editor">
    <p class="sheet-help">${esc(record.name)}</p>
    <div class="record-time-fields">
      <label class="field-label">Duración total (min)<input name="total" type="number" inputmode="decimal" step="any" min="0.01" required value="${esc(draft.total)}"></label>
      <label class="field-label">Descanso total (min)<input name="rest" type="number" inputmode="decimal" step="any" min="0" placeholder="Automático" value="${esc(draft.rest)}"></label>
    </div>
    <p class="form-help">Tanda conserva el tiempo cronometrado y estima el tiempo de las demás series.</p>
    <p class="form-help record-time-preview" data-record-time-preview aria-live="polite"></p>
    ${record.kcalSource==='manual'?'<p class="form-help">Tanda conserva las calorías que anotaste.</p>':''}
    <div class="panel-title record-editor-heading"><h3>Ejercicios realizados</h3>${btn('record-add-exercise','Añadir ejercicio','plus','button small')}</div>
    <div class="record-editor-items">${rows.map((item,index) => {
      const count = completed(item).length;
      return `<div class="record-editor-item">${exerciseMedia(item)}<span><strong>${esc(exerciseDef(item).name)}</strong><small>${count} ${plural(count,'serie','series')}</small></span>
        ${ib('record-edit-exercise','edit','Editar series de '+exerciseDef(item).name,`data-id="${esc(item.id)}"`)}
        ${index >= record.items.length ? ib('record-remove-added','minus','Quitar '+exerciseDef(item).name,`data-id="${esc(item.id)}"`) : ''}</div>`;
    }).join('')}</div>
    <button class="button primary wide" type="submit">${ic('check')}<span>Guardar cambios</span></button>
  </form>`;
}

export function updateRecordTimePreview(form, record, draft) {
  const {totalMs, restMs} = recordEditTime(form, draft);
  const view = form.querySelector('[data-record-time-preview]');
  const result=adjustedTime(recordDraftItems(record,draft),totalMs,restMs);
  const text = !Number.isFinite(totalMs) || totalMs <= 0 ? '' : result.minutes == null
    ? 'Indica cuánto descansaste para calcular el tiempo activo con esta duración.'
    : num(result.minutes,1)+' min activos estimados · '+num(result.restMs / 60000,1)+' min de descanso';
  if (view.textContent !== text) view.textContent = text;
}
