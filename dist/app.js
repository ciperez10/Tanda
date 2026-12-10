import { syncExerciseCatalog, CATALOG, ROUTINES, TRACKING, TYPES, addDays, beginSeries, clearSeriesTiming, clock, completeBlock, configureBlocks, configureTracking, currentWeight, dayKey, decimal, finishSession, inKg, makeExercise, makeRoutine, makeSet, moveBlock, parseDay, roundRest, runningSeries, setGroup, startSession, tidyGroups, toggleSet, totals, trackingMode, uid, weightText } from './model.js';
import { changeState, isStorageInterrupted, photoBlob, readPhoto, readState } from './db.js';
import { addRule, colors, markedDays, newHabit, ruleFields, toggleHabit, typeHelp } from './habits.js';
import { planFor, sheetContent } from './dialogs.js';
import { page } from './views.js';
import { blockTrackingMode, copyPlanSeriesInput, readRoutineEditor, routineSnapshot, trackingChoice, updatePlanRest, updateRoutineFields, updateRoutineRows } from './routine-editor.js';
import {modeFor} from './loads.js';

import {workoutPersonalRecords} from './trends.js';
import {exerciseRecommendation,pendingFinalReserve,recommendationChanges,recommendationKey,useForToday,recordReserve,undoReserve} from './progression.js';
import {cleanPlan,exerciseDef} from './model.js';
import { foodAction } from './food.js';
import {todoAction,todoInput,toggleTodoSubtask} from './todo-actions.js';
import {installTodoDrag} from './todo-drag.js';
import {deleteTodo,todoPreferences} from './todo-model.js';
import { cardioAction } from './cardio.js';
import { exerciseAction, filterCatalog } from './exercises.js';
import {controlMusclePicker} from './muscle-catalog.js';
import { profileAction } from './profile.js';
import { stepsAction } from './steps.js';
import { btn, esc, ib } from './ui.js';
import { release } from './version.js';
import { backupBadge, backupPanel, backupStatusText, createBackups } from './backups.js';
import {planContent,sameData} from './backup-merge.js';
import { advanceToday, navigateCalendar, selectCalendarDay } from './week-calendar.js';
import { validHistoryPeriod, validHistoryView } from './daily-history.js';
import { progressPhotos, weightComparison } from './weight.js';
import { changeBlockRows, readBlockEditor, updateBlockEditor, updateBlockTotal } from './block-editor.js';
import { canConfigureSeries, copyFirstSeriesValue, hasBlocks, normalSeries } from './series-blocks.js';
import {exerciseOrder} from './routine-order.js';
import {correctRecordedExercise,editRecordedWorkout,recordedWorkout,recordDraftItems,recordEditDraft,recordEditTime,updateRecordTimePreview} from './record-editor.js';

const app = document.getElementById('app'), sheet = document.getElementById('sheet');
const ui = { day: dayKey(new Date()), offline: 'pending', historyTab: 'sessions', historyPeriod:'week', flash: '' };
let state, modal, trigger, edits = Promise.resolve(), photoJob, toastTimer, flashTimer;
let lastDay = ui.day, channel;
try { channel = new BroadcastChannel('tanda-journal'); } catch {}
const photoURLs = new Map();

// Los elementos fijos pueden cambiar de altura cuando el texto se ajusta.
function trackLayout(scope, selectors) {
  const elements = new Map();
  const measure = (property,element) => {
    const height = element?.offsetHeight;
    if (height) scope.style.setProperty(property,`${height}px`);
    else scope.style.removeProperty(property);
  };
  const observer = typeof ResizeObserver==='function' ? new ResizeObserver(entries=>{
    for (const {target} of entries) {
      const property = elements.get(target);
      if (property) measure(property,target);
    }
  }) : null;
  return root=>{
    observer?.disconnect();
    elements.clear();
    for (const [property,selector] of Object.entries(selectors)) {
      const element = root?.querySelector(selector);
      measure(property,element);
      if (element) {
        elements.set(element,property);
        observer?.observe(element,{box:'border-box'});
      }
    }
  };
}
const measurePage = trackLayout(document.documentElement,{
  '--nav-height':'.bottom-nav','--calendar-height':'.calendar-dock','--dock-height':'#session-dock'
});
const measureSheet = trackLayout(sheet,{
  '--sheet-head-height':'.sheet-head','--sheet-toolbar-height':'.food-search-row, .exercise-filters','--sheet-footer-height':'.plan-editor-footer'
});

const backups = createBackups({
  waitForEdits: () => edits,
  canRestore: () => modal?.kind==='backups' || !sheet.open && !document.activeElement?.matches('input,select,textarea'),
  onStatus: info => {
    ui.backup = info;
    const badge=app.querySelector('[data-sync-status]');
    if(badge){
      badge.textContent=backupBadge(info);
      badge.parentElement.dataset.phase=info.phase;
      badge.parentElement.setAttribute('aria-label','Sincronización · '+badge.textContent);
    }
    const summary=document.getElementById('backup-summary');
    if(summary) summary.textContent=backupStatusText(info);
    const panel=document.getElementById('backup-panel');
    if(panel&&modal?.kind==='backups') panel.outerHTML=backupPanel(info,ui.backupDownload);
  },
  onRestore: async () => {
    state=await readState();
    for(const url of photoURLs.values()) URL.revokeObjectURL(url);
    photoURLs.clear();
    render();
    try {channel?.postMessage('changed');} catch {}
  }
});
function toast(message,kind='') {
  if (sheet.open) {
    let note=sheet.querySelector('.sheet-notice');
    if (!note) {
      note=document.createElement('p');
      note.className='sheet-notice';
      note.setAttribute('role','status');
      const footer=sheet.querySelector('.plan-editor-footer');
      if(footer)footer.before(note);
      else sheet.append(note);
    }
    note.textContent=message; note.scrollIntoView({block:'nearest'}); return;
  }
  const node = document.getElementById('toast');
  node.textContent = message; node.classList.add('visible');node.classList.toggle('record-toast',kind==='record');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('visible'), 3000);
}
function saveError(err) {
  if (err?.name === 'QuotaExceededError') toast('El dispositivo está lleno. Libera espacio y vuelve a guardar.');
  else toast('No se pudo guardar el cambio. Vuelve a intentarlo.');
}
function change(edit, options) {
  const job = edits.then(() => changeState(edit,{...options,trackBackup:true})).then(result => {
    state = result;
    backups.schedule();
    // The database has committed even if this tab cannot notify another one.
    try { channel?.postMessage('changed'); } catch {}
  });
  edits = job.catch(() => {});
  return job;
}
function path() {
  let [route,arg] = location.hash.slice(1).split('/');
  if (!route) route = state.active ? state.active.ended == null ? 'sesion' : 'resumen' : 'entrenar';
  if (route === 'sesion' || route === 'resumen') route = state.active ? state.active.ended == null ? 'sesion' : 'resumen' : 'entrenar';
  if (route === 'registro' && !state.history.some(w=>w.id===arg)) route='historial';
  if (!['entrenar','sesion','resumen','habitos','historial','registro','comida','pendientes'].includes(route)) route='entrenar';
  return [route,arg];
}
function scrollToTop() {
  app.scrollTop=0;
  window.scrollTo(0,0);
}
function moveTo(route, replace = false) {
  closeSheet(false);
  if (location.hash !== '#'+route) history[replace?'replaceState':'pushState'](null,'','#'+route);
  render(); scrollToTop();
  app.querySelector('h1[tabindex="-1"]')?.focus({preventScroll:true});
}
function focusSessionControl() {
  const control=app.querySelector('#session-dock .session-dock-body:not([hidden]) .primary');
  (control?.querySelector('input')||control)?.focus({preventScroll:true});
}
function tick() {
  const a=state?.active, now=Date.now();
  const series=app.querySelector('[data-series-timer]');
  if (series) series.textContent=clock(now-Number(series.dataset.seriesTimer));
  const dock=document.getElementById('session-dock');
  if (dock && a) {
    const rest=dock.querySelector('#rest-dock'), next=dock.querySelector('#series-dock');
    const resting=!dock.hasAttribute('data-finished')&&a.restEnd>now;
    const wasResting=!rest.hidden, previous=wasResting?rest:next;
    const transfer=wasResting!==resting&&previous?.contains(document.activeElement);
    rest.hidden=!resting;
    if(resting)rest.querySelector('[data-rest]').textContent=clock(Math.ceil((a.restEnd-now)/1000)*1000);
    if(next)next.hidden=resting;
    dock.hidden=!(resting||next);
    if(transfer&&!sheet.open)focusSessionControl();
  }
  document.documentElement.classList.toggle('session-docked',!!dock&&!dock.hidden);
  const today=dayKey(new Date(now));
  if (today!==lastDay) {
    advanceToday(ui,lastDay,today);
    lastDay=today;if(state)render();
  }
}
async function attachPhotos() {
  const imgs=[...app.querySelectorAll('img[data-photo]'),...(modal?sheet.querySelectorAll('img[data-photo]'):[])];
  const ids=new Set(imgs.map(el=>el.dataset.photo));
  for (const [id,url] of photoURLs) if (!ids.has(id)) { URL.revokeObjectURL(url); photoURLs.delete(id); }
  for (const img of imgs) {
    const id=img.dataset.photo;
    if (!photoURLs.has(id)) {
      const blob=await readPhoto(id);
      if (!blob || !img.isConnected) continue;
      if (!photoURLs.has(id)) photoURLs.set(id,URL.createObjectURL(blob));
    }
    img.src=photoURLs.get(id);
  }
}
function render() {
  const openRecap=app.querySelector('.session-last[open]')?.dataset.recapId;
  syncExerciseCatalog(state);
  const [route,arg]=path();
  if(route==='pendientes')ui.todoFormat=todoPreferences(state).format;
  app.innerHTML=page(state,route,arg,ui);
  const recap=app.querySelector('.session-last');
  if(openRecap&&recap?.dataset.recapId===openRecap)recap.open=true;
  respectHaptics(app);
  tick();
  measurePage(app);
  attachPhotos().catch(()=>toast('No se pudo abrir la foto de progreso.'));
}
function repaintSheet() {
  if (!modal) return;
  const customHeader=title=>'<div class="sheet-head"><h2 id="sheet-title">'+esc(title)+'</h2>'+ib('close','close','Cerrar')+'</div>';
  const content=modal.kind==='backups'?customHeader('Sincronización y copias')+backupPanel(ui.backup,ui.backupDownload):
    modal.kind==='weight-comparison'?customHeader('Comparar fotos')+weightComparison(state,modal):
    modal.kind==='custom'?customHeader(modal.title)+modal.html:sheetContent(state,modal,ui);
  if (!content) { closeSheet(); return; }
  sheet.className=modal.kind==='habit-detail'?'detail-sheet':
    ['preview','record-exercise'].includes(modal.kind)?'exercise-plan-sheet':'';
  if (modal.kind==='habit-detail') sheet.style.setProperty('--detail-hc',colors[state.habits.find(h=>h.id===modal.id).color]);
  sheet.innerHTML=content;
  const routine=sheet.querySelector('.routine-exercise-editor');
  if(routine){
    updateRoutineFields(routine);
    if(modal.optionsOpen)routine.querySelector('.plan-options').open=true;
  }
  const blockForm=sheet.querySelector('#block-editor');
  if(blockForm)updateBlockEditor(blockForm);
  const recordForm=sheet.querySelector('#record-editor');
  if(recordForm)updateRecordTimePreview(recordForm,recordedWorkout(state,modal.id),modal);
  if(modal.catalogFilters){
    for(const [id,value] of Object.entries(modal.catalogFilters))sheet.querySelector('#'+id).value=value;
    filterCatalog(sheet,state.history);
  }
  respectHaptics(sheet);
  if(sheet.open)measureSheet(sheet);
  attachPhotos().catch(()=>toast('No se pudo abrir la foto de progreso.'));
}
function openSheet(d) {
  if (!sheet.open) trigger=document.activeElement;
  if(modal?.photoUrl)URL.revokeObjectURL(modal.photoUrl);
  modal=d; repaintSheet();
  if(modal!==d)return;
  if (!sheet.open) {
    sheet.showModal();
    document.body.classList.add('dialog-open');
    measureSheet(sheet);
  }
  sheet.scrollTop=0;
  const title=sheet.querySelector('#sheet-title');
  title?.setAttribute('tabindex','-1');
  title?.focus({preventScroll:true});
}
function closeSheet(restore=true) {
  if(modal?.photoUrl)URL.revokeObjectURL(modal.photoUrl);
  if(ui.backupDownload) {URL.revokeObjectURL(ui.backupDownload);delete ui.backupDownload;}
  modal=null;
  if(sheet.open) {
    sheet.close();
    measureSheet();
  }
  document.body.classList.remove('dialog-open');
  if(restore && trigger?.isConnected) trigger.focus({preventScroll:true});
  trigger=null;
  if(ui.backup?.phase==='wait')backups.schedule(0);
}
function dismissSheet(){
  if(modal?.returnTo)openSheet(modal.returnTo);
  else closeSheet();
}
sheet.addEventListener('cancel',e=>{e.preventDefault();dismissSheet();});
sheet.addEventListener('click',e=>{
  if(e.target!==sheet) return;
  const b=sheet.getBoundingClientRect();
  if(e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) dismissSheet();
});
function confirm(title,message,label,run,backLabel) {
  openSheet({kind:'confirm',title,message,label,run,backLabel});
}
function confirmDiscard(id, empty = false) {
  const message = (empty ? 'Esta sesión tiene 0 series completadas. ' : '')
    + 'Al cancelar se descartan los datos de esta sesión.';
  confirm('¿Cancelar el entrenamiento?',message,'Sí, cancelar',async()=>{
    await change((s,photos)=>{
      if (s.active?.id !== id) return;
      s.active = null;
      photos.delete(id);
    },{retryAfterEdit:true});
    if (state.active || state.history.some(workout=>workout.id===id)) {
      render();
      toast('Esa sesión ya se cerró.');
      return;
    }
    moveTo('entrenar',true);
    toast('Entrenamiento cancelado.');
  },'Volver');
}
async function editPlan(ctx,id,fn,options) {
  const activeId=state.active?.id;
  await change(s=>{
    const p=planFor(s,ctx);
    if(!p || ctx==='active' && (p.id!==activeId || p.ended!=null)) return;
    const x=p.items.find(v=>v.id===id);
    if(id && !x) return;
    fn(p,x,s);
  },options);
}
async function editRow(id,set,fn) {
  await editPlan('active',id,(a,x)=>{
    const row=x.sets.find(t=>t.id===set); if(row) fn(a,x,row);
  });
}
const seriesInputOrder=new WeakMap();
let seriesInputSequence=0;
async function editSeriesInput(node){
  const {field,id,set}=node.dataset, property=field==='weight'?'kg':'reps';
  const raw=decimal(node.value), valid=raw!=null&&(field==='weight'||Number.isSafeInteger(raw)&&raw>0);
  const previous=decimal(node.dataset.previousValue??node.defaultValue);
  const stamp=++seriesInputSequence;
  seriesInputOrder.set(node,stamp);
  node.setAttribute('aria-invalid',String(!valid));
  if(valid)node.dataset.previousValue=String(raw);
  let copies;
  await editRow(id,set,(a,x,t)=>{
    const converted=n=>n!=null&&field==='weight'?inKg(n,x.unit):n;
    const value=valid?converted(raw):null;
    copies=copyFirstSeriesValue(x,t,property,t[property]??converted(previous),value);
    t[property]=value;
    if(!valid&&t.done){t.done=false;clearSeriesTiming(a,t);undoReserve(a,x,t);}
  });
  if(!copies?.length)return;
  const byId=new Map(copies.map(row=>[row.id,row]));
  const item=state.active?.items.find(row=>row.id===id);
  for(const input of app.querySelectorAll('input[data-field="'+field+'"]')){
    const row=byId.get(input.dataset.set);
    if(!row||!item||input.dataset.id!==id||(seriesInputOrder.get(input)??0)>stamp)continue;
    input.value=field==='weight'?weightText(row.kg,item.unit):String(row.reps);
    input.dataset.previousValue=input.value;
    input.setAttribute('aria-invalid','false');
  }
}

function hasPreparedChanges(state){
  const plan=state.routine;
  const original=state.savedRoutines?.find(row=>row.id===plan.templateId);
  if(!original)return plan.items.length>0||plan.name!=='Mi rutina';
  const settings=source=>planContent({items:source.items}).items.map(({minutes,definition,loadMode,unit,...item})=>item);
  return plan.name!==original.name||!sameData(settings(plan),settings(original));
}
function redrawDone() { closeSheet(false); render(); }
function notifyFlash(id) {
  ui.flash=id;
  clearTimeout(flashTimer);
  flashTimer=setTimeout(()=>{ui.flash='';document.querySelectorAll('.celebrate').forEach(el=>el.classList.remove('celebrate'));},800);
}
function respectHaptics(root){
  if(state.settings.haptics===false)for(const input of root.querySelectorAll('input[switch]'))input.removeAttribute('switch');
}
// Safari en iPhone no tiene navigator.vibrate, pero desde iOS 18 vibra al pulsar un interruptor.
// Un interruptor oculto da el toque háptico en el resto de acciones.
let hapticSwitch;
function iosTap(){
  if(!hapticSwitch){
    hapticSwitch=document.createElement('label');
    hapticSwitch.setAttribute('aria-hidden','true');
    hapticSwitch.style.cssText='position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-9px;top:0';
    const input=document.createElement('input');
    input.type='checkbox';input.setAttribute('switch','');input.tabIndex=-1;
    hapticSwitch.append(input);document.body.append(hapticSwitch);
  }
  hapticSwitch.click();
}
function pulse(kind='tap'){
  if(state.settings.haptics===false)return;
  if(typeof navigator.vibrate==='function'){
    navigator.vibrate(kind==='record'?[20,36,32]:kind==='success'?28:15);
    return;
  }
  // Un interruptor real ya vibró por sí mismo: no repetir el toque.
  if(window.event?.target?.matches?.('input[switch]'))return;
  iosTap();
  if(kind==='record')setTimeout(iosTap,90);
}
async function checkHabit(input) {
  const id=input.dataset.habitCheck, key=input.dataset.day, wanted=input.checked;
  pulse();
  await change(s=>{
    const h=s.habits.find(x=>x.id===id); if(!h) return;
    if(markedDays(h,s.history).has(key)!==wanted) toggleHabit(h,s.history,key);
  });
  const h=state.habits.find(x=>x.id===id);
  const achieved=h && (h.type==='bad'?!wanted:wanted);
  if (achieved) notifyFlash(id); else ui.flash='';
  render();
  if(modal?.kind==='habit-detail') repaintSheet();
  const scope=sheet.open?sheet:app;
  const similar=[...scope.querySelectorAll('[data-habit-check]')].find(x=>x.dataset.habitCheck===id&&x.parentElement.className===input.parentElement.className);
  similar?.focus({preventScroll:true});
}
async function chooseExercise(code,d) {
  let addedId;
  await editPlan(d.context,d.replace?d.id:null,(p,old,s)=>{
    if(d.context==='active'&&d.returnTo?.sessionId&&p.id!==d.returnTo.sessionId)return;
    const x=makeExercise(code,old?.unit||s.settings.unit,s);
    if(d.context==='active')x.loadMode=modeFor(s,x);
    if(old) {
      Object.assign(x,{id:old.id,group:old.group,rest:old.rest,roundRest:old.roundRest});
      p.items[p.items.indexOf(old)]=x;
      if(old.sets.some(t=>t.id===p.restSet)) {p.restEnd=null;p.restSet=null;}
    } else p.items.push(x);
    addedId=x.id;
    if(d.context==='active'){
      if(old||(!runningSeries(p)&&!(p.restEnd>Date.now())))p.selected=x.id;
    }
  });
  redrawDone();
  if (addedId && d.context === 'routine') openRoutineEditor(addedId);
  if(addedId&&d.context==='active'&&!d.replace){
    app.querySelector('[data-act="session-exercises"], [data-act="catalog"][data-context="active"]')?.focus({preventScroll:true});
    toast('Ejercicio añadido a la sesión.');
  }
}
function openRoutineEditor(id) {
  const item = state.routine.items.find(x => x.id === id);
  if (!item) return;
  openSheet({kind:'preview', context:'routine', id, code:item.code, unit:item.unit, snapshot:routineSnapshot(item)});
}
function routineReturnTo(form) {
  if(modal?.kind!=='preview'||form?.id!=='routine-editor')return;
  return {...modal,draft:readRoutineEditor(form)??modal.draft,optionsOpen:form.querySelector('.plan-options').open};
}
function applyRoutineConfig(plan,item,config){
  Object.assign(item,config);
  if(item.group&&Number.isInteger(config.roundRest)){
    for(const partner of plan.items)if(partner.group===item.group)partner.roundRest=config.roundRest;
  }
}
async function saveRoutineEditor(form) {
  const d = modal, submit = form.querySelector('button[type="submit"]');
  if (d?.kind !== 'preview' || submit.disabled) return;
  const config = readRoutineEditor(form);
  if (!config) { toast('Revisa las repeticiones y la carga de cada serie.'); return; }
  submit.disabled = true;
  try {
    await editPlan('routine',d.id,(plan,item) => {
      if (routineSnapshot(item) !== d.snapshot) return;
      applyRoutineConfig(plan,item,config);
    },{retryAfterEdit:true});
    const item = state.routine.items.find(x => x.id === d.id);
    const currentSnapshot = item && routineSnapshot(item);
    const sameExercise = item && item.code === d.code && item.unit === d.unit;
    if (!sameExercise || currentSnapshot !== routineSnapshot({...item,...config})) {
      if (modal !== d) return;
      if (sameExercise) {
        d.snapshot = currentSnapshot;
        submit.querySelector('span').textContent = 'Guardar mis cambios';
        toast('El ejercicio cambió mientras lo editabas. Revisa tus valores y toca «Guardar mis cambios» para aplicarlos.');
      } else {
        toast('La rutina se actualizó. Vuelve a abrir el ejercicio para ver su configuración.');
      }
      return;
    }
    d.snapshot = currentSnapshot;
    try {
      render();
      if (modal === d) closeSheet(false);
    } catch (error) {
      console.error('Tanda: error al mostrar la configuración guardada.', error);
      toast('Se guardó la configuración. Vuelve a abrir Entrenar para ver el cambio.');
      return;
    }
    toast('Ejercicio actualizado.');
  } catch (error) {
    if (!isStorageInterrupted(error)) throw error;
    toast('Se interrumpió el acceso al diario. Tus cambios siguen en la ficha. Vuelve a intentar el guardado.');
  } finally {
    submit.disabled = false;
  }
}
const pendingBlocks=item=>JSON.stringify([trackingMode(item),item.sets.filter(canConfigureSeries).map(set=>[set.id,set.blocks])]);
function openRoutineBlocks(form){
  if(!form?.reportValidity())return;
  const returnTo=routineReturnTo(form), item=state.routine.items.find(row=>row.id===returnTo?.id);
  if(!item||!returnTo.draft)return;
  openSheet({kind:'series-blocks',context:'routine',id:item.id,tracking:blockTrackingMode(item,returnTo.draft.tracking),returnTo});
}
function openActiveBlocks(item,returnTo){
  const tracking=blockTrackingMode(item);
  if(!item.sets.some(canConfigureSeries)||tracking!==trackingMode(item)&&!item.sets.every(canConfigureSeries))return;
  openSheet({kind:'series-blocks',context:'active',id:item.id,tracking,sessionId:state.active.id,pending:pendingBlocks(item),returnTo});
}
async function changeActiveTracking(mode){
  const editor=modal, active=state.active;
  const item=editor?.kind==='more'&&active?.ended==null&&active?.items.find(row=>row.id===editor.id);
  if(!item)return;
  if(mode==='blocks'){openActiveBlocks(item,editor);return;}
  await editPlan('active',item.id,(_,row)=>configureTracking(row,mode));
  render();
  if(modal===editor){repaintSheet();sheet.querySelector('[data-active-tracking]')?.focus({preventScroll:true});}
}
async function saveBlockEditor(form,clear=false){
  const d=modal, submit=form.querySelector('button[type="submit"]');
  if(d?.kind!=='series-blocks'||submit.disabled)return;
  const config=clear?null:readBlockEditor(form);
  if(config&&!config.blocks){toast('Revisa las repeticiones y las pausas de los bloques.');return;}
  let saved=false;
  submit.disabled=true;
  try{
    await editPlan(d.context,d.id,(plan,item)=>{
      const routine=d.context==='routine';
      if(d.context==='active'&&(plan.id!==d.sessionId||pendingBlocks(item)!==d.pending))return;
      if(routine&&routineSnapshot(item)!==d.returnTo.snapshot)return;
      const exercise=structuredClone({...item,...(routine?d.returnTo.draft:{})});
      if(d.tracking!==trackingMode(exercise)&&!configureTracking(exercise,d.tracking))return;
      if(clear){
        for(const set of exercise.sets.filter(canConfigureSeries))delete set.blocks;
        saved=true;
      }else saved=configureBlocks(exercise,config.blocks,config.count);
      if(saved)applyRoutineConfig(plan,item,exercise);
    });
    if(modal!==d)return;
    if(!saved){toast('La configuración cambió. Vuelve a abrir el registro por bloques.');return;}
    redrawDone();
    if(d.context==='routine')openRoutineEditor(d.id);
    toast(clear?'Series normales guardadas.':'Bloques guardados.');
  }finally{submit.disabled=false;}
}
function saveRecordedExerciseDraft(form){
  const d=modal;
  if(d?.kind!=='record-exercise')return;
  const config=readRoutineEditor(form);
  if(!config){toast('Revisa los valores de las series realizadas.');return;}
  const draft=d.returnTo;
  if(d.editing){
    const updated=correctRecordedExercise(d.exercise,config);
    if(d.original){
      if(sameData(updated,d.original))draft.edits.delete(updated.id);
      else draft.edits.set(updated.id,{original:d.original,updated});
    }else draft.added=draft.added.map(row=>row.id===updated.id?updated:row);
  }else draft.added.push({...d.exercise,...config});
  openSheet(draft);
}
function recordTimeIssue(totalMs,restMs){
  if(!Number.isSafeInteger(totalMs)||totalMs<=0)return 'Indica la duración total del entrenamiento.';
  if(restMs!=null&&(!Number.isSafeInteger(restMs)||restMs<0||restMs>=totalMs)){
    return 'El descanso debe ser menor que la duración total.';
  }
  return '';
}
async function saveRecordEditor(form){
  const d=modal, submit=form.querySelector('button[type="submit"]');
  if(d?.kind!=='record-editor'||submit.disabled)return;
  const {totalMs,restMs}=recordEditTime(form,d);
  const issue=recordTimeIssue(totalMs,restMs);
  if(issue){toast(issue);return;}
  const totalChanged=d.total!==d.initialTotal, restChanged=d.rest!==d.initialRest;
  let saved=false, conflict=false, timingIssue='';
  submit.disabled=true;
  try{
    await change(s=>{
      const workout=recordedWorkout(s,d.id);
      if(!workout)return;
      const currentRest=workout.timeEdit?.restOverrideMs??null;
      if(totalChanged&&d.originalMs!==workout.ms&&totalMs!==workout.ms||
        restChanged&&d.originalRestMs!==currentRest&&restMs!==currentRest||
        [...d.edits].some(([id,edit])=>!sameData(edit.original,workout.items.find(row=>row.id===id)))){
        conflict=true;return;
      }
      const elapsed=totalChanged?totalMs:workout.ms, rest=restChanged?restMs:currentRest;
      timingIssue=recordTimeIssue(elapsed,rest);
      if(timingIssue)return;
      if(d.added.length||d.edits.size||workout.ms!==elapsed||currentRest!==rest){
        const kg=workout.bodyKg??currentWeight(s,workout.day)??s.settings.bodyKg;
        editRecordedWorkout(workout,structuredClone(d.added),elapsed,rest,kg,structuredClone(d.edits));
      }
      saved=true;
    });
    if(modal!==d)return;
    if(conflict){toast('Se guardó otro cambio en este entrenamiento. Abre el editor de nuevo para revisarlo.');return;}
    if(timingIssue){
      const record=recordedWorkout(state,d.id);
      if(!record){toast('Este entrenamiento ya no está en el historial.');return;}
      const latest=recordEditDraft(record);
      d.originalMs=latest.originalMs;
      d.originalRestMs=latest.originalRestMs;
      d.initialTotal=latest.initialTotal;
      d.initialRest=latest.initialRest;
      if(!totalChanged)d.total=latest.total;
      if(!restChanged)d.rest=latest.rest;
      repaintSheet();
      toast('Cargué los tiempos actualizados. '+timingIssue);
      return;
    }
    if(!saved){toast('Este entrenamiento ya no está en el historial.');return;}
    redrawDone();toast('Entrenamiento actualizado.');
  }finally{submit.disabled=false;}
}
const featureAPI = {get state(){return state;},get route(){return path()[0];},ui,change,render,pulse,close:closeSheet,toast,confirm,open:(title,html)=>openSheet({kind:'custom',title,html})};
installTodoDrag(featureAPI,saveError);
function handleFood(act,button) {
  const dayInView=button.closest?.('.comida-page')?.querySelector('.fd-date.selected')?.dataset.day;
  const key=(button.closest?.('#sheet')?modal?.foodDay:dayInView) || ui.foodDay || dayKey(new Date());
  const api=Object.create(featureAPI);
  api.open=(title,html)=>openSheet({kind:'custom',title,html,foodDay:key});
  return foodAction(act,button,api,key);
}
async function handle(button) {
  const {act,id,set,value,context,day,to}=button.dataset;
  const calendar=navigateCalendar(ui,act,day);
  if(calendar){
    if(act==='history-day')ui.historyPeriod='day';
    if(calendar==='historial')ui.historyWeightLimit=8;
    if(calendar==='pendientes'){
      if(act==='todo-today')ui.todoScope='today';
      else if(act==='todo-day'||ui.todoScope==='today')ui.todoScope='day';
    }
    const focused=document.activeElement===button;
    render();
    if(act==='history-day')scrollToTop();
    if(focused){
      const control=button.classList.contains('fd-date')?app.querySelector('[data-calendar-view="'+calendar+'"] .fd-date.selected'):
        app.querySelector('[data-calendar-tools="'+calendar+'"] [data-act="'+act+'"]');
      control?.focus({preventScroll:true});
    }
    return;
  }
  const ctx=context || modal?.context || 'routine';
  const item=planFor(state,ctx)?.items.find(x=>x.id===id);
  if(act.startsWith('food-'))return handleFood(act,button);
  if(act.startsWith('todo-'))return todoAction(act,button,featureAPI);
  if(act.startsWith('cardio-'))return cardioAction(act,button,featureAPI);
  if(act.startsWith('profile-'))return profileAction(act,button,featureAPI);
  if(act.startsWith('steps-'))return stepsAction(act,button,featureAPI);
  if(act.startsWith('ex-'))return exerciseAction(act,button,featureAPI);
  switch(act) {
    case 'record-edit': {
      const workout=recordedWorkout(state,id);
      if(workout)openSheet(recordEditDraft(workout));
      return;
    }
    case 'record-add-exercise':
      if(modal?.kind==='record-editor'){
        recordEditTime(button.form,modal);
        openSheet({kind:'catalog',context:'record',returnTo:modal});
      }
      return;
    case 'record-edit-exercise': {
      const draft=modal;
      if(draft?.kind!=='record-editor')return;
      const record=recordedWorkout(state,draft.id);
      const exercise=record&&recordDraftItems(record,draft).find(row=>row.id===id);
      if(!exercise)return;
      recordEditTime(button.form,draft);
      const original=draft.edits.get(id)?.original??record.items.find(row=>row.id===id);
      openSheet({kind:'record-exercise',exercise,editing:true,original,returnTo:draft});
      return;
    }
    case 'record-remove-added':
      if(modal?.kind==='record-editor'){
        recordEditTime(button.form,modal);
        modal.added=modal.added.filter(exercise=>exercise.id!==id);
        repaintSheet();
      }
      return;
    case 'delete-record':
      confirm('Eliminar entrenamiento','Se borrarán esta sesión y su foto. Se actualizarán el gimnasio y las calorías de ese día.','Eliminar',async()=>{
        await change((s,photos)=>{s.history=s.history.filter(w=>w.id!==id);photos.delete(id);});moveTo('historial',true);toast('Entrenamiento eliminado.');
      });return;
    case 'close': dismissSheet(); return;
    case 'confirm': { const run=modal?.run; if(run){closeSheet(false);await run();} return; }
    case 'home': moveTo('entrenar'); return;
    case 'nav': moveTo(to==='entrenar' && state.active ? 'sesion' : to); return;
    case 'resume': moveTo('sesion'); return;
    case 'settings': openSheet({kind:'settings'}); await checkVersion(); return;
    case 'backup-manage': openSheet({kind:'backups'});backups.schedule(0);return;
    case 'backup-now': await backups.sync();return;
    case 'backup-export': {
      button.disabled=true;
      try {
        const file=await backups.exportFile();
        if(file&&modal?.kind==='backups'){
          if(ui.backupDownload)URL.revokeObjectURL(ui.backupDownload);
          ui.backupDownload=URL.createObjectURL(file);
          repaintSheet();
          sheet.querySelector('.backup-download')?.focus();
        }
      } finally {button.disabled=false;}
      return;
    }
    case 'backup-resolve':
      confirm('¿Combinar los diarios?','En los datos que se modificaron en ambos equipos, se dará prioridad '+(value==='device'?'a este equipo':'a los cambios de la cuenta')+'. Las dos copias quedarán disponibles para recuperar.','Combinar',async()=>{
        openSheet({kind:'backups'});await backups.resolve(value);
      });return;
    case 'backup-restore':
      confirm('¿Recuperar esta copia?','Tanda guardará tu diario actual antes de reemplazarlo con los registros y archivos de la copia elegida.','Recuperar copia',async()=>{
        openSheet({kind:'backups'});await backups.restore(id);
      });return;
    case 'check-version': await checkVersion(); return;
    case 'retry-offline': closeSheet(); await prepareOffline(); return;
    case 'exercise-progress': {
      const {code,tracking,loadMode,unit}=button.dataset;
      if(!code)return;
      const returnTo=modal?.kind==='custom'&&modal.title==='Mis ejercicios'?{...modal,
        catalogFilters:Object.fromEntries(['catalog-search','catalog-muscle','catalog-gear'].map(id=>[id,sheet.querySelector('#'+id)?.value||'']))}:
        routineReturnTo(button.form);
      openSheet({kind:'exercise-stats',code,tab:'summary',period:'month',today:dayKey(new Date()),tracking,loadMode,unit,returnTo});
      return;
    }
    case 'exercise-stats-tab':
      if(modal?.kind==='exercise-stats'&&['summary','history'].includes(value)){
        modal.tab=value;
        repaintSheet();
        sheet.scrollTop=0;
        sheet.querySelector('.lift-tabs .on')?.focus({preventScroll:true});
      }
      return;
    case 'exercise-history-more':
      if(modal?.kind==='exercise-stats'){
        modal.limit=(modal.limit||8)+8;
        const scroll=sheet.scrollTop;
        repaintSheet();sheet.scrollTop=scroll;
        (sheet.querySelector('[data-act="exercise-history-more"]')||sheet.querySelector('.lift-session:last-of-type summary'))?.focus({preventScroll:true});
      }
      return;
    case 'use-for-today': {
      let count=0;
      await editPlan('active',id,(plan,x,s)=>{if(plan.selected===id&&!runningSeries(plan))count=useForToday(s,x,button.dataset.recommendation);});
      render();toast(count===1?'1 serie pendiente actualizada.':count?count+' series pendientes actualizadas.':'No hay una sugerencia aplicable.');return;
    }
    case 'apply-recommendation': {
      const editor=modal, form=button.form;
      if(editor?.kind!=='preview'||editor.id!==id||!TRACKING[form?.dataset.tracking]?.reps)return;
      const rows=[...form.querySelectorAll('[data-plan-set]')];
      const exercise=state.routine.items.find(x=>x.id===id);
      if(!exercise||form.dataset.registration!==trackingChoice(exercise)||rows.length!==exercise.sets.length||rows.some((row,i)=>row.dataset.planSet!==exercise.sets[i].id)||
          [...form.querySelectorAll('[data-plan-field]:enabled')].some(input=>input.value!==input.defaultValue)){
        toast('Guarda la configuración antes de aplicar la sugerencia.');return;
      }
      const rest=(form.elements.rest||form.elements.roundRest)?.value, optionsOpen=form.querySelector('.plan-options').open;
      let applied=false;
      await editPlan('routine',id,(plan,x,s)=>{
        if(routineSnapshot(x)!==editor.snapshot)return false;
        const changes=recommendationChanges(x,exerciseRecommendation(s,x));
        if(!changes.length||recommendationKey(changes)!==button.dataset.recommendation)return false;
        for(const {set,target} of changes)Object.assign(set,target);
        applied=true;
      });
      const updated = state.routine.items.find(x=>x.id===id);
      render();
      if(modal!==editor)return;
      if(applied&&updated){
        editor.snapshot=routineSnapshot(updated);
        editor.draft=undefined;
        editor.optionsOpen=optionsOpen;
        const scroll=sheet.scrollTop;
        repaintSheet();
        const restInput=sheet.querySelector('[name="rest"], [name="roundRest"]'), recap=sheet.querySelector('.session-last');
        if(restInput&&rest!=null){restInput.value=rest;updatePlanRest(restInput.form);}
        if(recap){recap.open=true;recap.querySelector('summary').focus({preventScroll:true});}
        sheet.scrollTop=scroll;
      }
      toast(applied?'Sugerencia aplicada a la próxima sesión.':'La sugerencia cambió. Revisa los registros.');return;
    }
    case 'save-template': {
      const plan=state.active||state.routine;
      const template=!state.active&&state.savedRoutines?.find(row=>row.id===plan.templateId);
      openSheet({kind:'custom',title:'Guardar en Mis rutinas',planSnapshot:JSON.stringify(plan),templateSnapshot:template&&JSON.stringify(template),
        html:`<form><label class="field-label">Nombre<input name="templateName" maxlength="80" required value="${esc(plan.name)}"></label>
          <div class="options">${btn('store-template',plan.templateId?'Guardar una copia':'Guardar rutina','save','button primary wide')}
          ${template?btn('update-template','Actualizar rutina guardada','check','button wide'):''}</div></form>`});
      return;
    }
    case 'store-template':
    case 'update-template': {
      const draft=modal, form=button.form, update=act==='update-template';
      if(!draft?.planSnapshot||update&&!draft.templateSnapshot||!form.reportValidity())return;
      const name=form.elements.templateName.value.trim();
      if(!name){toast('Escribe un nombre para tu rutina.');return;}
      let saved=false;
      const controls=[...form.querySelectorAll('button')];
      for(const control of controls)control.disabled=true;
      try{
        await change(s=>{
          const plan=s.active||s.routine;
          if(!plan.items.length||JSON.stringify(plan)!==draft.planSnapshot)return;
          const original=update&&s.savedRoutines?.find(row=>row.id===plan.templateId);
          if(update&&(s.active||!original||JSON.stringify(original)!==draft.templateSnapshot))return;
          const templateId=original?.id||uid(), items=cleanPlan(plan.items);
          if(original)Object.assign(original,{name,items});
          else(s.savedRoutines??=[]).unshift({id:templateId,name,items});
          if(!s.active)Object.assign(s.routine,{name,templateId});
          saved=true;
        });
      }finally{
        for(const control of controls)control.disabled=false;
      }
      if(!saved){toast('La preparación o la rutina cambió. Vuelve a abrir Guardar rutina.');return;}
      redrawDone();toast(update?'Rutina guardada actualizada.':'Rutina guardada en Mis rutinas.');return;
    }
    case 'start-template': {
      await change(s=>{
        if(s.active)return;
        const template=s.savedRoutines?.find(r=>r.id===id);if(!template)return;
        const items=cleanPlan(template.items).filter(x=>CATALOG[x.code]&&!s.exerciseEdits?.[x.code]?.hidden);
        if(!items.length)return;
        for(const x of items)x.definition={...CATALOG[x.code],...s.exerciseEdits?.[x.code]};
        tidyGroups(items);
        const plan={name:template.name,templateId:id,items};
        if(!hasPreparedChanges(s))s.routine=plan;
        startSession(s,undefined,plan);
      });
      if(state.active){closeSheet(false);moveTo('sesion');}else toast('Los ejercicios de esta rutina se eliminaron del catálogo.');return;
    }
    case 'routines': {
      if(!state.routinesInitialized)await change(s=>{
        if(s.routinesInitialized)return;
        s.savedRoutines??=[];
        for(const [i,r] of ROUTINES.entries()){
          const base=makeRoutine(r,s.settings.unit,s),id='base-'+i;
          if(!s.active&&!s.routine.templateId && s.routine.name===r.name && s.routine.items.map(x=>x.code).join()===base.items.map(x=>x.code).join()){
            base.items=cleanPlan(s.routine.items);s.routine.templateId=id;
          }
          s.savedRoutines.push({...base,id});
        }
        s.routinesInitialized=true;
      });
      openSheet({kind:'routines'});return;
    }
    case 'new-template':
    case 'edit-template': {
      const template=state.savedRoutines?.find(r=>r.id===id);
      if(act==='edit-template'&&!template)return;
      featureAPI.open(act==='new-template'?'Crear rutina':'Editar rutina',`<form><label class="field-label">Nombre de la rutina<input name="templateName" maxlength="80" required value="${esc(template?.name||'')}"></label><p class="form-help">Prepara los ejercicios y guarda la rutina cuando termines.</p><button type="button" class="button primary wide" data-act="prepare-template" data-id="${id||''}">Preparar rutina</button></form>`);return;
    }
    case 'prepare-template': {
      const name=button.form.elements.templateName.value.trim();if(!name){toast('Escribe un nombre.');return;}
      if(state.active){toast('Termina primero la sesión en curso.');return;}
      const previous=state.routine;
      const sameRoutine=id&&previous.templateId===id;
      const prepare=async()=>{
        let ok=false;
        await change(s=>{
          if(s.active||!sameData(s.routine,previous))return;
          const original=id&&s.savedRoutines?.find(x=>x.id===id);
          if(id&&!original)return;
          if(sameRoutine)s.routine.name=name;
          else s.routine=original?{name,templateId:original.id,items:cleanPlan(original.items)}:{name,items:[]};
          ok=true;
        });
        if(!ok){toast('La preparación cambió. Vuelve a abrir la rutina.');return;}
        redrawDone();if(!state.routine.items.length)openSheet({kind:'catalog',context:'routine'});
      };
      if(!sameRoutine&&hasPreparedChanges(state))confirm('Cambiar la rutina preparada','Se sustituirá la preparación actual. Puedes cancelar y guardarla primero.','Cambiar',prepare);
      else await prepare();return;
    }
    case 'delete-template': {
      const r=state.savedRoutines?.find(r=>r.id===id);if(!r)return;
      confirm('Eliminar rutina','Se eliminará «'+r.name+'» de Mis rutinas. Las sesiones guardadas y en curso conservan sus ejercicios.','Eliminar',async()=>{
        await change(s=>{
          if(s.routine.templateId===id){
            if(hasPreparedChanges(s))delete s.routine.templateId;
            else s.routine={name:'Mi rutina',items:[]};
          }
          s.savedRoutines=s.savedRoutines.filter(r=>r.id!==id);
        });
        render();openSheet({kind:'routines'});
      });return;
    }
    case 'plan-add-set':
    case 'plan-remove-set': updateRoutineRows(button); return;
    case 'start': await change(s=>startSession(s)); moveTo('sesion'); return;
    case 'session-exercises':
      if(state.active&&state.active.ended==null)openSheet({kind:'session-exercises',context:'active',sessionId:state.active.id});
      return;
    case 'catalog':
      openSheet({kind:'catalog',context:ctx,returnTo:modal?.kind==='session-exercises'?modal:undefined});return;
    case 'catalog-more': filterCatalog(sheet,state.history,true); return;
    case 'catalog-filters':{
      const panel=sheet.querySelector('#catalog-equipment-filter');
      panel.hidden=!panel.hidden;
      button.setAttribute('aria-expanded',String(!panel.hidden));
      return;
    }
    case 'catalog-muscle-map':case 'catalog-muscle-side':case 'catalog-muscle-pick':
      if(controlMusclePicker(sheet,act,button))filterCatalog(sheet,state.history);
      return;
    case 'replace': openSheet({kind:'catalog',context:ctx,id,replace:true}); return;
    case 'choose-exercise': {
      const d=modal; if(!d||!CATALOG[value]||CATALOG[value].hidden)return;
      if(d.context==='record'&&d.returnTo?.kind==='record-editor'){
        const exercise=makeExercise(value,state.settings.unit,state);
        exercise.loadMode=modeFor(state,exercise);
        openSheet({kind:'record-exercise',exercise,returnTo:d.returnTo});
        return;
      }
      const old=planFor(state,d.context)?.items.find(x=>x.id===d.id);
      if(d.replace && old?.sets.some(t=>t.done)) {
        confirm('Reemplazar ejercicio','Se sustituirán también las series que ya marcaste de este ejercicio.','Reemplazar',()=>chooseExercise(value,d));
      } else await chooseExercise(value,d);
      return;
    }
    case 'preview': openRoutineEditor(id); return;
    case 'more': openSheet({kind:'more',id,context:ctx}); return;
    case 'routine-order':
      if(planFor(state,ctx)?.items.length>1)openSheet({kind:'routine-order',context:ctx,sessionId:state.active?.id,returnTo:modal?.kind==='session-exercises'?modal:undefined});
      return;
    case 'order-move':
    case 'exercise-move': {
      const d=modal, scope=button.dataset.scope, ordering=act==='order-move';
      if(!item||(ordering?d?.kind!=='routine-order':ctx!=='routine'||d?.kind!=='preview'||d.id!==id))return;
      let moved=false;
      await editPlan(ctx,id,(p,x)=>{
        if(x.group!==item.group||ordering&&ctx==='active'&&p.id!==d.sessionId)return;
        moved=moveBlock(p,id,Number(value),scope==='member');
      });
      if(!moved)return;
      render();
      if(modal!==d)return;
      if(ordering){
        trigger=app.querySelector(`[data-act="routine-order"][data-context="${ctx}"]`)||app.querySelector('[data-act="session-exercises"]');
        const scroll=sheet.scrollTop;
        repaintSheet();sheet.scrollTop=scroll;
      }else{
        trigger=[...app.querySelectorAll('[data-act="preview"]')].find(control=>control.dataset.id===id);
        const current=state.routine.items.find(row=>row.id===id);
        sheet.querySelector('[data-exercise-order]').outerHTML=exerciseOrder(state.routine.items,current);
      }
      const arrows=[...sheet.querySelectorAll(`[data-act="${act}"]`)].filter(control=>!control.disabled&&control.dataset.id===id&&control.dataset.scope===scope);
      const arrow=arrows.find(control=>control.dataset.value===value)||arrows[0];
      arrow?.focus({preventScroll:true});
      if(ordering)arrow?.closest('.order-row,.order-group-head')?.scrollIntoView({block:'nearest'});
      return;
    }
    case 'group': {
      const order=modal?.kind==='routine-order'?modal:undefined;
      if((!order&&!item?.group)||(id&&!item)||ctx==='active'&&state.active?.ended!=null)return;
      openSheet({kind:'group',id,context:ctx,group:item?.group,sessionId:state.active?.id,returnTo:order});return;
    }
    case 'apply-group':
    case 'ungroup': {
      const d=modal;
      if(d?.kind!=='group')return;
      const rest=sheet.querySelector('[name="roundRest"]');
      if(act==='apply-group'&&!rest.reportValidity())return;
      const seconds=rest.valueAsNumber;
      const ids=[...sheet.querySelectorAll('[name="group-item"]:checked')].map(el=>el.value);
      let saved=false;
      button.disabled=true;
      try{
        await editPlan(d.context,d.id,(p,x)=>{
          if((d.context==='active'&&p.id!==d.sessionId)||(d.id&&x.group!==d.group))return;
          if(act==='apply-group')saved=setGroup(p,d.id,ids,seconds);
          else if(x?.group){
            const group=x.group;
            for(const item of p.items)if(item.group===group)item.group=null;
            tidyGroups(p.items);
            saved=true;
          }
        });
        if(modal!==d)return;
        if(!saved){toast('La rutina se actualizó. Vuelve a abrir Orden y superseries.');return;}
        if(d.returnTo){
          render();
          trigger=app.querySelector(`[data-act="routine-order"][data-context="${d.context}"]`)||app.querySelector('[data-act="session-exercises"]');
          openSheet(d.returnTo);
        }else redrawDone();
        toast(act==='ungroup'?'Ejercicios separados.':'Superserie guardada.');
      }finally{button.disabled=false;}
      return;
    }
    case 'remove-exercise':
      if(!item)return;
      confirm('Borrar ejercicio','Se quitará '+CATALOG[item.code].name+' con sus series de esta rutina.','Borrar ejercicio',async()=>{
        await editPlan(ctx,id,(p,x)=>{
          const at=p.items.indexOf(x);tidyGroups(p.items);p.items.splice(at,1);tidyGroups(p.items);
          if(p.selected===id)p.selected=p.items[Math.min(at,p.items.length-1)]?.id||null;
          if(x.sets.some(t=>t.id===p.restSet)){p.restEnd=null;p.restSet=null;}
        });render();
      });return;
    case 'select-exercise':
    case 'jump-exercise': {
      const picker=modal?.kind==='session-exercises'?modal:null;
      await editPlan('active',id,p=>{if(!picker||p.id===picker.sessionId)p.selected=id;});
      if(act==='jump-exercise')moveTo('sesion');
      else if(picker&&modal===picker){
        closeSheet(false);render();scrollToTop();
        app.querySelector('#session-exercise')?.focus({preventScroll:true});
      }
      else {render();if(button.closest('#session-dock'))focusSessionControl();}return;
    }
    case 'unit': await editPlan('active',id,(_,x)=>{if(['kg','lbs'].includes(value)) x.unit=value;});render();return;
    case 'plan-rest-preset':{
      const rest=button.form.elements.rest||button.form.elements.roundRest;
      rest.value=value;updatePlanRest(button.form);return;
    }
    case 'series-blocks': {
      if(ctx==='routine')openRoutineBlocks(button.form);
      else if(item)openActiveBlocks(item,modal);
      return;
    }
    case 'block-add':case 'block-remove': changeBlockRows(button);return;
    case 'block-clear': await saveBlockEditor(button.form,true);return;
    case 'set-type': openSheet({kind:'set-type',context:'active',id,set});return;
    case 'apply-type':
      if(TYPES[value])await editRow(modal.id,modal.set,(a,x,t)=>{
        if(t.type!==value&&(!normalSeries(t)||value!=='normal'))undoReserve(a,x,t);
        t.type=value;
      });
      redrawDone();return;
    case 'delete-set':
      await editRow(modal.id,modal.set,(a,x,t)=>{x.sets=x.sets.filter(s=>s.id!==t.id);if(a.restSet===t.id){a.restEnd=null;a.restSet=null;}});redrawDone();return;
    case 'add-set':
      await editPlan('active',id,(_,x)=>{
        const last=x.sets.at(-1), series=makeSet(last?.reps||exerciseDef(x).reps,last?.kg||0);
        if(hasBlocks(last))series.blocks=last.blocks.map(block=>({...block}));
        if(last?.targetSeconds)series.targetSeconds=last.targetSeconds;
        x.sets.push(series);
      });render();return;
    case 'begin-set':
      await editRow(id,set,(a,x,t)=>beginSeries(a,t));render();focusSessionControl();return;
    case 'cancel-series':
      await editRow(id,set,(a,x,t)=>{if(!t.done)clearSeriesTiming(a,t);});
      render();focusSessionControl();return;
    case 'complete-series':
    case 'toggle-set': {
      let issue='', updated=false, marked=false;
      const wanted=act==='complete-series'||button.checked;
      await editRow(id,set,(a,x,t)=>{
        if(t.done===wanted)return;
        const running=runningSeries(a);
        if(wanted && running && running.set!==t) { issue='Termina o cancela la serie que está en curso.'; return; }
        if(act==='complete-series'&&hasBlocks(t)){
          updated=completeBlock(a,x,t,Number(button.dataset.block));
          if(!updated)issue='Revisa la carga y el bloque en curso.';
          marked=t.done;
          return;
        }
        if(wanted&&t.blockRun){issue='Completa los bloques con el botón inferior.';return;}
        updated=toggleSet(a,x,t);
        if(!updated){
          issue=trackingMode(x)==='time'?'Inicia el cronómetro antes de completar la serie.':'Revisa la carga y las repeticiones de la serie.';
        } else if(!t.done)undoReserve(a,x,t);
        else marked=true;
      });
      if(updated){if(marked)notifyFlash(set);pulse(marked?'success':'tap');}
      render();
      if(issue)toast(issue);
      else if(act==='complete-series')focusSessionControl();
      return;
    }
    case 'open-reserve': openSheet({kind:'reserve',context:'active',id,set});return;
    case 'record-reserve': {
      const sessionId=button.dataset.sessionId;
      const d=sessionId?{id,set}:modal;
      if(!sessionId&&d?.kind!=='reserve')return;
      let recorded=false;
      await editPlan('active',d.id,(a,x)=>{
        const t=x.sets.find(row=>row.id===d.set);
        if(sessionId&&(a.id!==sessionId||pendingFinalReserve(a)?.set!==t))return;
        if(t)recorded=recordReserve(x,t,Number(value));
      });
      if(sessionId){render();if(recorded)focusSessionControl();}
      else redrawDone();
      if(recorded){pulse('tap');toast('Esfuerzo registrado.');}
      return;
    }
    case 'rest-config':{
      if(!item)return;
      const members=item.group?planFor(state,ctx).items.filter(x=>x.group===item.group):[];
      const shared=members.length>1;
      openSheet({kind:'rest-config',context:ctx,id,group:item.group??null,shared,
        seconds:shared?roundRest(members):roundRest([item]),returnTo:modal});
      return;
    }
    case 'rest-step':
    case 'rest-preset':
      modal.seconds=Math.min(3600,Math.max(0,act==='rest-step'?modal.seconds+Number(value):Number(value)));
      sheet.querySelector('#rest-value').textContent=clock(modal.seconds*1000);return;
    case 'rest-save': {
      const d=modal;
      await editPlan(d.context,d.id,(p,x)=>{
        if((x.group??null)===d.group)applyRoutineConfig(p,x,d.shared?{roundRest:d.seconds}:{rest:d.seconds});
      });
      redrawDone();return;
    }
    case 'adjust-rest':
    case 'skip-rest':
      await editPlan('active',null,a=>{
        if(!a.restEnd || a.restEnd<=Date.now())return;
        a.restEnd=act==='skip-rest'?null:Math.max(Date.now(),a.restEnd+Number(value)*1000);
        if(!a.restEnd||a.restEnd<=Date.now())a.restSet=null;
      });tick();return;
    case 'finish': {
      const active=state.active;
      if (!active || active.id !== id) { render(); return; }
      const hasCompleted = workout => workout.items.some(item=>item.sets.some(series=>series.done));
      if (!hasCompleted(active)) { confirmDiscard(id,true); return; }
      await editPlan('active',null,a=>{
        if (!hasCompleted(a)) return;
        for (const item of a.items) for (const series of item.sets) {
          if (!series.done) clearSeriesTiming(a,series);
        }
        a.ended=Date.now();
        a.restEnd=null;
        a.restSet=null;
      },{retryAfterEdit:true});
      if (state.active?.id !== id) render();
      else if (state.active.ended == null) confirmDiscard(id,true);
      else moveTo('resumen');
      return;
    }
    case 'back-session':
      await change(s=>{const a=s.active;if(a?.ended!=null){a.pausedMs=(a.pausedMs||0)+Date.now()-a.ended;a.ended=null;}});
      moveTo('sesion',true);return;
    case 'workout-energy': {
      const a=id?state.history.find(w=>w.id===id&&w.kind!=='cardio'):state.active;
      if(a?.ended==null)return;
      const manual=id?(a.kcalSource==='manual'?a.activeKcal:null):a.manualKcal;
      const attrs=`data-id="${esc(a.id)}" data-context="${id?'record':'active'}"`;
      featureAPI.open('Calorías activas',`<p class="sheet-help">${id?esc(a.name)+' · ':''}Introduce las calorías activas de esta sesión registradas por tu reloj o aplicación.</p>
        <form><label class="field-label">Calorías activas (kcal)<input name="kcal" type="number" inputmode="numeric" min="0" step="1" required value="${Number.isFinite(manual)?manual:''}"></label>
        ${btn('workout-energy-save','Guardar calorías','check','button primary wide',attrs)}
        ${manual!=null?btn('workout-energy-reset','Usar cálculo automático','','button wide',attrs):''}</form>`);return;
    }
    case 'workout-energy-save':
    case 'workout-energy-reset': {
      const kcal=act==='workout-energy-save'?button.form.elements.kcal.valueAsNumber:null;
      if(kcal!==null&&(!button.form.reportValidity()||!Number.isSafeInteger(kcal)||kcal<0))return;
      await change(s=>{
        if(context==='record'){
          const w=s.history.find(record=>record.id===id&&record.kind!=='cardio');
          if(!w)return;
          w.activeKcal=w.kcal=kcal??totals(w,w.bodyKg??currentWeight(s,w.day)??s.settings.bodyKg).activeKcal;
          if(kcal===null)delete w.kcalSource;else w.kcalSource='manual';
          return;
        }
        if(s.active?.id!==id||s.active.ended==null)return;
        if(kcal===null)delete s.active.manualKcal;else s.active.manualKcal=kcal;
      });redrawDone();return;
    }
    case 'save-workout': {
      if(photoJob)await photoJob;
      await edits;
      const a=state.active;if(!a)return;
      await change(s=>finishSession(s,a.id));
      const saved=state.history.find(w=>w.id===a.id);
      if(saved){
        const records=workoutPersonalRecords(state,saved);
        moveTo('registro/'+a.id,true);
        pulse(records.length?'record':'success');
        if(records.length===1)toast('Récord personal · '+records[0].name+' · '+records[0].value,'record');
        else if(records.length>1)toast('Récords personales en '+records.length+' ejercicios.','record');
        else toast('Entrenamiento guardado en este dispositivo.');
      }
      return;
    }
    case 'discard': {
      if (id && state.active?.id === id) confirmDiscard(id);
      else { closeSheet(false); render(); toast('Esa sesión ya se cerró.'); }
      return;
    }
    case 'review-focus': ui.reviewFocus=value;ui.historyWeekOpen=true;render();app.querySelector('.history-week-detail .on')?.focus({preventScroll:true});return;
    case 'go-activity':
      if(day)selectCalendarDay(ui,'historial',day);
      ui.historyTab='activity';ui.historyPeriod=day&&day!==dayKey(new Date())?'day':'week';moveTo('historial');return;
    case 'history-tab':
      if(validHistoryView(value)){ui.historyTab=value;render();app.querySelector('.view-tabs .on')?.focus({preventScroll:true});}
      return;
    case 'history-page': {
      ui.historyPage=Math.max(0,Number(button.dataset.page)||0);
      render();
      const heading=app.querySelector('.history-days h2');
      heading?.scrollIntoView({block:'start'});
      heading?.focus({preventScroll:true});
      return;
    }
    case 'history-weight-more': ui.historyWeightLimit=(ui.historyWeightLimit||8)+8;render();return;
    case 'weight-history':
      if(day)selectCalendarDay(ui,'historial',day);
      ui.historyTab='weight';ui.historyPeriod='month';ui.historyWeightLimit=8;moveTo('historial');return;
    case 'history-food-day': {
      if(!selectCalendarDay(ui,'comida',day))return;
      moveTo('comida');
      if(button.dataset.complete==='meal')return handleFood('food-add',{dataset:{}});
      if(button.dataset.complete==='kcal')return handleFood('food-gaps',{dataset:{nutrient:'kcal'}});
      return;
    }
    case 'history-habit-day': selectCalendarDay(ui,'habitos',day);moveTo('habitos');return;
    case 'history-compare':
      openSheet({kind:'weight-comparison',before:button.dataset.before,after:button.dataset.after});return;
    case 'history-photo': {
      const record=progressPhotos(state).find(w=>w.id===id);
      if(!record)return;
      const blob=await readPhoto(id);
      if(!button.isConnected)return;
      if(!blob){toast('La foto aún no está disponible. Vuelve a abrirla con conexión.');return;}
      const photoUrl=URL.createObjectURL(blob);
      const title=parseDay(record.day).toLocaleDateString('es-DO',{dateStyle:'long'});
      openSheet({kind:'custom',title,photoUrl,html:`<figure class="history-photo-view"><img src="${esc(photoUrl)}" alt="Foto de progreso de ${esc(record.name)}"><figcaption>${esc(record.name)}</figcaption></figure>`});return;
    }
    case 'record': moveTo('registro/'+id);return;
    case 'habit-new': openSheet({kind:'habit-editor',day:ui.day});return;
    case 'habit-edit': openSheet({kind:'habit-editor',id,day:day||ui.day});return;
    case 'habit-detail': openSheet({kind:'habit-detail',id,day:day||ui.day,fromTasks:path()[0]==='pendientes'});return;
    case 'habit-remove':
      confirm('Eliminar hábito','Se eliminará este hábito y su registro de días.','Eliminar hábito',async()=>{
        await change(s=>{if(id!=='gym'&&!deleteTodo(s,id,'habit'))s.habits=s.habits.filter(h=>h.id!==id);});render();
      });return;
  }
}
document.addEventListener('click',e=>{
  const button=e.target.closest('button[data-act]');
  if(button?.form&&button.type==='submit'&&/^(food-|todo-|profile-weigh$)/.test(button.dataset.act))return;
  if(button&&!button.disabled&&state) handle(button).catch(saveError);
});
app.addEventListener('toggle',e=>{
  if(e.target.matches('details.history-week-detail'))ui.historyWeekOpen=e.target.open;
  if(e.target.matches('details.todo-completed'))ui.todoDoneOpen=e.target.open;
},true);
async function storeFile(input) {
  const f=input.files?.[0]; if(!f)return;
  const id=input.dataset.id;
  let blob;
  try{blob=await photoBlob(f);}catch{toast('La foto no se pudo abrir. Elige otra imagen desde Fotos.');return;}
  const bytes=await blob.arrayBuffer();
  await change((s,photos)=>{
    const w=s.active?.id===id?s.active:s.history.find(x=>x.id===id);
    if(w){photos.put(bytes,id);w.hasPhoto=true;}
  });
  const old=photoURLs.get(id);if(old){URL.revokeObjectURL(old);photoURLs.delete(id);}
  render();toast('Foto guardada.');
}
document.addEventListener('input',e=>{
  const node=e.target, {field}=node.dataset;
  if(state&&(node.id.startsWith('todo-')||node.form?.id==='todo-editor'||node.form?.id==='todo-display'))todoInput(node,state);
  if(node.form?.id==='record-editor'&&modal?.kind==='record-editor'){
    const workout=recordedWorkout(state,modal.id);
    if(workout)updateRecordTimePreview(node.form,workout,modal);
    return;
  }
  if(node.form?.id==='block-editor'){updateBlockTotal(node.form);return;}
  if(node.form?.matches('.routine-exercise-editor')){
    if(node.dataset.planField)copyPlanSeriesInput(node);
    if(node.name==='rest'||node.name==='roundRest')updatePlanRest(node.form);
    return;
  }
  if(node.id==='catalog-search') {filterCatalog(sheet,state.history);return;}
  if(node.name==='habit-name'){sheet.querySelector('#preview-name').textContent=node.value||'Mi hábito';return;}
  if(field==='workout-name') {
    const name=node.value, activeId=state.active?.id;
    change(s=>{if(s.active?.id===activeId)s.active.name=name;}).catch(saveError);return;
  }
  if(field==='weight'||field==='reps')editSeriesInput(node).catch(saveError);
});
document.addEventListener('change',e=>{
  const n=e.target;
  if(n.name==='checkedStep'&&n.form?.id==='todo-editor'){
    toggleTodoSubtask(n,featureAPI).catch(saveError);return;
  }
  if(n.form?.id==='todo-editor'&&n.matches('.todo-native-picker input')){
    todoInput(n,state);return;
  }
  if(/^lift-(?:metric|period|variant)$/.test(n.dataset.field||'')&&modal?.kind==='exercise-stats'){
    const field=n.dataset.field;
    modal[field.slice(5)]=n.value;
    if(field!=='lift-metric')modal.limit=8;
    const scroll=sheet.scrollTop;
    repaintSheet();sheet.scrollTop=scroll;
    sheet.querySelector(`[data-field="${field}"]`)?.focus({preventScroll:true});
    return;
  }
  if(n.name==='group-item'&&modal?.kind==='group'){
    sheet.querySelector('[data-act="apply-group"]').disabled=sheet.querySelectorAll('[name="group-item"]:checked').length<2;
    return;
  }
  if(n.dataset.field==='weight-compare-date'&&modal?.kind==='weight-comparison'){
    const side=n.name;
    if(side!=='before'&&side!=='after')return;
    modal[side]=n.value;
    const scroll=sheet.scrollTop;
    repaintSheet();sheet.scrollTop=scroll;
    sheet.querySelector(`select[name="${side}"]`)?.focus({preventScroll:true});
    return;
  }
  if(n.dataset.field==='history-period'){
    if(!validHistoryPeriod(n.value))return;
    ui.historyPeriod=n.value;ui.historyPage=0;ui.historyWeightLimit=8;ui.historyWeekOpen=false;
    render();app.querySelector('[data-field="history-period"]')?.focus({preventScroll:true});
    return;
  }
  if(n.dataset.field==='calendar-date'){
    const view=n.dataset.view;
    if(selectCalendarDay(ui,view,n.value)){
      if(view==='historial'){ui.historyPeriod='day';ui.historyWeightLimit=8;}
      if(view==='pendientes')ui.todoScope='day';
      render();
      if(view==='historial')scrollToTop();
      app.querySelector('[data-calendar-view="'+view+'"] .fd-date.selected')?.focus({preventScroll:true});
    }
    return;
  }
  if(n.name==='weightPhoto'&&n.form?.id==='weight-form'){
    const label=n.form.querySelector('[data-weigh-photo]');
    label.textContent=n.files.length?'Foto lista para guardar':n.form.querySelector('[name="removePhoto"]')?'Cambiar foto':'Añadir foto (opcional)';
    return;
  }
  if(n.id==='backup-import'){
    const file=n.files?.[0];
    n.value='';
    if(file)confirm('¿Recuperar el archivo?','Tanda validará el archivo y guardará tu diario actual antes de reemplazar sus registros.','Recuperar archivo',async()=>{
      openSheet({kind:'backups'});await backups.importFile(file);
    });
    return;
  }
  if(n.id==='catalog-muscle'||n.id==='catalog-gear'){filterCatalog(sheet,state.history);return;}
  if(n.hasAttribute('data-active-tracking')){changeActiveTracking(n.value).catch(saveError);return;}
  if(n.name==='tracking'&&n.form?.matches('.routine-exercise-editor')){
    if(n.value==='blocks'&&n.form.id==='routine-editor'&&n.form.dataset.registration!=='blocks'){
      n.value=n.form.dataset.registration;openRoutineBlocks(n.form);
    }else updateRoutineFields(n.form);
    return;
  }
  if(n.matches('.touch-toggle input[data-act]')){
    if(!['toggle-set','complete-series'].includes(n.dataset.act))pulse();
    handle(n).catch(err=>{saveError(err);render();});return;
  }
  if(n.matches('[data-habit-check]')){checkHabit(n).catch(err=>{saveError(err);render();if(modal)repaintSheet();});return;}
  if(n.dataset.field==='photo'){
    photoJob=storeFile(n).catch(saveError).finally(()=>{photoJob=null;});return;
  }
  const form=n.closest('#habit-form');if(!form)return;
  if(n.name==='habit-color')form.querySelector('.habit-preview').style.setProperty('--hc',colors[n.value]);
  if(n.name==='habit-icon')form.querySelector('#preview-icon').textContent=n.value;
  if(n.name==='habit-mode') {
    const today=parseDay(form.dataset.day);
    form.querySelector('#rule-fields').innerHTML=ruleFields({mode:n.value,n:n.value==='weekly'?3:1,values:[n.value==='monthdays'?today.getDate():today.getDay()]});
  }
  if(n.name==='habit-type'){
    form.querySelector('#type-help').textContent=typeHelp[n.value];
    form.querySelector('#repeat-fields').hidden=n.value==='task';
    for(const field of form.querySelectorAll('#repeat-fields input,#repeat-fields select'))field.disabled=n.value==='task';
  }
});
async function submitHabit(form) {
  const data=new FormData(form), id=form.dataset.id, key=form.dataset.day, name=String(data.get('habit-name')||'').trim();
  if(!name){toast('Escribe el nombre del hábito.');form.elements['habit-name'].focus();return;}
  const type=id==='gym'?'good':String(data.get('habit-type'));
  const start=data.get('habit-start');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(start)||dayKey(parseDay(start))!==start){toast('Elige una fecha de inicio válida.');return;}
  const mode=id==='gym'?'weekly':type==='task'?'daily':data.get('habit-mode');
  const rule={mode};
  if(['weekly','monthly','interval'].includes(mode)){
    rule.n=Number(data.get('rule-n'));
    if(!Number.isInteger(rule.n)||rule.n<1||rule.n>(mode==='weekly'?7:mode==='monthly'?31:365)){toast('Revisa la cantidad de días.');return;}
  }
  if(['weekdays','monthdays'].includes(mode)){
    rule.values=data.getAll('ruleday').map(Number);
    if(!rule.values.length){toast('Selecciona al menos un día de repetición.');return;}
  }
  const editKey=key>dayKey(new Date())?key:dayKey(new Date());
  await change(s=>{
    let h=id?s.habits.find(x=>x.id===id):newHabit(start);
    if(!h)return;
    if(id) addRule(h,rule,editKey<start?start:editKey); else{h.id=uid();h.rules=[{from:start,...rule}];s.habits.push(h);}
    Object.assign(h,{start,name,type,view:data.get('habit-view'),color:data.get('habit-color'),icon:data.get('habit-icon'),description:String(data.get('habit-description')||'').trim()});
  });
  redrawDone();toast(id?'Hábito actualizado.':'Hábito creado.');
}
async function submitSettings(form) {
  const unit=new FormData(form).get('unit');
  await change(s=>{
    if(unit!==s.settings.unit)for(const plan of [s.routine,s.active].filter(Boolean))for(const item of plan.items)item.unit=unit;
    s.settings.unit=unit;s.settings.haptics=form.elements.haptics.checked;
  });redrawDone();
}
document.addEventListener('submit',e=>{
  e.preventDefault();
  const form=e.target;
  if(form.id==='routine-editor')saveRoutineEditor(form).catch(saveError);
  if(form.id==='saved-exercise-editor')saveRecordedExerciseDraft(form);
  if(form.id==='record-editor')saveRecordEditor(form).catch(saveError);
  if(form.id==='block-editor')saveBlockEditor(form).catch(saveError);
  if(form.id==='habit-form')submitHabit(form).catch(saveError);
  if(form.id==='settings-form')submitSettings(form).catch(saveError);
  const submit=form.querySelector('button[type="submit"][data-act^="food-"],button[type="submit"][data-act^="todo-"],button[type="submit"][data-act="profile-weigh"]');
  if(submit&&!submit.disabled&&state){
    submit.disabled=true;
    handle(submit).catch(saveError).finally(()=>{submit.disabled=false;});
  }
});
async function refresh() {
  if(!state)return;await edits;
  const latest=await readState();if(!latest)return;
  state=latest;
  if(!sheet.open && !document.activeElement?.matches('input:not([type=checkbox]),select'))render();
  if(modal?.kind==='habit-detail')repaintSheet();
}
channel?.addEventListener('message',()=>{refresh().catch(saveError);backups.schedule();});
window.addEventListener('online',()=>backups.schedule(0));
window.addEventListener('offline',()=>backups.schedule(0));
window.addEventListener('pageshow',event=>{if(event.persisted)backups.schedule(0);});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();refresh().catch(saveError);backups.schedule(0);}});
window.addEventListener('hashchange',()=>{if(state){closeSheet(false);render();scrollToTop();}});
function setOffline(status) {
  ui.offline=status;
  if(modal?.kind==='settings' && !sheet.querySelector('input:focus,select:focus'))repaintSheet();
}
async function checkVersion() {
  if (ui.checkingVersion) return;
  function status(message) {
    ui.versionStatus = message;
    const label = sheet.querySelector('#version-status');
    if (label) label.textContent = message;
  }
  ui.checkingVersion = true;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  status('Comprobando…');
  try {
    const response = await fetch('./version.json', {cache:'no-store', signal:controller.signal});
    if (!response.ok) throw new Error();
    const latest = await response.json();
    if (!Number.isSafeInteger(latest?.version) || latest.version < 1 || !/^[a-f0-9]{14}$/.test(latest.revision)) throw new Error();
    if (latest.revision === release.revision) status('Tienes la última versión.');
    else {
      status(`Versión disponible: ${latest.version}. Vuelve a abrir Tanda con conexión para actualizarla.`);
      navigator.serviceWorker?.getRegistration('./').then(reg => reg?.update()).catch(() => {});
    }
  } catch {
    status('No se pudo comprobar la última versión. Reintenta cuando tengas conexión.');
  } finally {
    clearTimeout(timeout);
    ui.checkingVersion = false;
  }
}
async function prepareOffline() {
  setOffline('pending');
  let existing;
  try{
    if(!('serviceWorker' in navigator))throw new Error('Service Worker no disponible');
    existing=await navigator.serviceWorker.getRegistration('./');
    if(existing?.active)setOffline('ready');
    const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
    const watch=()=>{
      const worker=reg.installing;
      if(worker)worker.addEventListener('statechange',()=>{if(worker.state==='redundant'&&!reg.active)setOffline('error');});
    };
    watch();reg.addEventListener('updatefound',watch);
    await navigator.serviceWorker.ready;setOffline('ready');
  }catch{setOffline(existing?.active?'ready':'error');}
}
try {
  state=await readState()||await changeState(()=>{});
  render();setInterval(tick,500);prepareOffline();backups.schedule(0);
  setInterval(()=>{if(!document.hidden&&navigator.onLine!==false)backups.sync();},20000);
} catch(err) {
  app.innerHTML='<main class="empty"><h1>No se pudo abrir el diario</h1><p>Comprueba que Safari dispone de espacio para guardar datos y vuelve a abrir Tanda.</p></main>';
}
