import {exerciseCatalog,exerciseMedia} from './exercises.js';
import {exerciseProgress,restContext,strengthGoalDay} from './trends.js';
import {CATALOG,exerciseDef,TYPES,TRACKING,clock,parseDay,roundRest,shortDate,trackingMode,weightText} from './model.js';
import {loadModes} from './loads.js';
import { habitDetail, habitEditor, newHabit } from './habits.js';
import { btn, esc, ib, ic } from './ui.js';
import {exerciseConditionFields,routineEditor} from './routine-editor.js';
import {offlineText,sessionExerciseList,sessionGuidance} from './views.js';
import {backupStatusText} from './backups.js';
import {blockEditor} from './block-editor.js';
import {exerciseOrder,groupEditor,routineOrder} from './routine-order.js';
import {recordEditor,recordedWorkout} from './record-editor.js';
import {canConfigureSeries} from './series-blocks.js';
import {reserveChoices} from './training.js';

export const planFor = (s, context) => context === 'active' ? s.active : s.routine;
const sheetHeader = title => `<div class="sheet-head"><h2 id="sheet-title">${esc(title)}</h2>${ib('close','close','Cerrar')}</div>`;
const option = (act, title, sub, icon, attrs='') => `<button type="button" class="option" data-act="${act}" ${attrs}><span class="option-icon">${ic(icon)}</span><span><strong>${esc(title)}</strong>${sub?`<small>${esc(sub)}</small>`:''}</span>${ic('right',16)}</button>`;
function exerciseOptions(item,attrs){
  const code=`data-code="${esc(item.code)}" data-unit="${esc(item.unit)}"`;
  const mode=item.loadMode?` data-load-mode="${esc(item.loadMode)}"`:'';
  return option('exercise-progress','Estadísticas','','chart',`${code} data-tracking="${trackingMode(item)}"${mode}`)+
    option('exercise-preferences','Preferencias de entrenamiento','','gear',code)+
    option('ex-edit','Editar ficha del ejercicio','','edit',code)+option('replace','Reemplazar ejercicio','','replace',attrs);
}
function activeExerciseSettings(plan,item,attrs){
  const def=exerciseDef(item);
  const members=item.group?plan.items.filter(x=>x.group===item.group):[];
  const grouped=members.length>1, seconds=grouped?roundRest(members):item.rest;
  const rest=grouped?option('group','Descanso entre rondas',clock(seconds*1000),'timer',`data-id="${esc(members[0].id)}" data-context="active"`):
    option('rest-config','Descanso entre series',clock(seconds*1000),'timer',attrs);
  const conditions=item.sets.every(canConfigureSeries)?option('exercise-conditions','Equipo y recorrido','','edit',attrs):'';
  return sheetHeader('Ajustes del ejercicio')+`<p class="sheet-help">${esc(def.name)}</p>
    <div class="options">${rest}${conditions}${TRACKING[trackingMode(item)].reps?option('series-blocks','Series por bloques','','layers',attrs):''}
    ${exerciseOptions(item,attrs)}</div>
    ${btn('remove-exercise','Quitar de la sesión','trash','text-danger wide',attrs)}`;
}
function exerciseStats(s,d){
  const saved=s.history.flatMap(w=>w.items||[]).find(item=>item.code===d.code);
  const def=Object.hasOwn(CATALOG,d.code)?CATALOG[d.code]:saved&&exerciseDef(saved);
  const unit=d.unit||s.active?.items.find(item=>item.code===d.code)?.unit||s.settings.unit;
  return sheetHeader(def?.name||'Estadísticas del ejercicio')+
    `${def?.muscle||def?.gear?`<p class="lift-description">${[def.muscle,def.gear].filter(Boolean).map(esc).join(' · ')}</p>`:''}
    ${exerciseProgress(s,d.code,{...d,unit})}`;
}
function exercisePreferences(s,d){
  const {code}=d, goal=s.strengthGoals?.[code], pref=s.strengthTraining?.[code]||{};
  const unit=d.unit||s.settings.unit, reached=strengthGoalDay(s,code), name=CATALOG[code]?.name;
  return sheetHeader('Preferencias de entrenamiento')+`${name?`<p class="sheet-help">${esc(name)}</p>`:''}<form>
    <label class="form-line">Objetivo<select name="focus">${[['general','Condición general'],['strength','Fuerza'],['muscle','Ganar músculo']].map(([key,label])=>`<option value="${key}" ${(pref.focus||'general')===key?'selected':''}>${label}</option>`).join('')}</select></label>
    <label class="form-line">Qué peso anotas<select name="loadMode" ${s.active?.items.some(x=>x.code===code&&x.sets.some(t=>t.done))?'disabled':''}>${Object.entries(loadModes).map(([key,label])=>`<option value="${key}" ${(pref.loadMode||'standard')===key?'selected':''}>${label}</option>`).join('')}</select></label>
    <label class="field-label">Pesos disponibles (${unit})<input name="loads" value="${(pref.loads||[]).map(v=>weightText(v,unit)).join('; ')}" placeholder="10; 12,5; 15"><small>Separa los pesos con punto y coma. La lista tiene prioridad sobre el incremento.</small></label>
    <label class="form-line">Incremento disponible (${unit})<input name="increment" type="number" step="any" min="0.01" value="${weightText(pref.incrementKg,unit)}" placeholder="Opcional"></label>
    <label class="form-line">Marca objetivo (${unit})<input name="load" type="number" step="any" min="0" value="${weightText(goal?.kg,unit)}" placeholder="Opcional"></label>
    <label class="form-line">Repeticiones de la marca<input name="reps" type="number" step="1" min="1" value="${goal?.reps??''}" placeholder="Opcional"></label>
    ${goal?`<p class="form-help">${reached?'Meta alcanzada el '+shortDate(parseDay(reached)):'Meta pendiente'}</p>`:''}
    ${btn('strength-save','Guardar preferencias','check','button primary wide',`data-code="${esc(code)}" data-unit="${esc(unit)}"`)}</form>`;
}
export function sheetContent(s,d,ui) {
  const plan=planFor(s,d.context), item=plan?.items.find(x=>x.id===d.id);
  const h=s.habits.find(x=>x.id===d.id);
  const attrs=`data-id="${d.id||''}" data-context="${d.context||'routine'}"`;
  switch(d.kind) {
    case 'routines':
      return sheetHeader('Mis rutinas')+btn('new-template','Crear rutina','plus','button primary wide',s.active?'disabled':'')+`<div class="options">${(s.savedRoutines||[]).map(r=>`<section class="template-row"><strong>${esc(r.name)}</strong><small>${r.items.length} ejercicios</small><div>${btn('start-template','Iniciar','play','button small',`data-id="${r.id}" ${s.active||!r.items.length?'disabled':''}`)}${btn('edit-template','Editar','edit','button small',`data-id="${r.id}" ${s.active?'disabled':''}`)}${ib('delete-template','trash','Eliminar '+r.name,`data-id="${r.id}"`)}</div></section>`).join('') || '<p class="form-help">Crea tu primera rutina para añadir ejercicios.</p>'}</div>${s.active?'<p class="form-help">Cierra el entrenamiento en curso para preparar o iniciar otra rutina.</p>':''}`;
    case 'catalog':
      return sheetHeader(d.replace?'Reemplazar ejercicio':'Añadir ejercicio')
        + exerciseCatalog(d.replace?'replace':'choose',d.replace?item?.code:undefined);
    case 'session-exercises':
      return plan&&plan.id===d.sessionId&&plan.ended==null?sheetHeader('Cambiar ejercicio')+sessionExerciseList(plan):'';
    case 'exercise-stats': return exerciseStats(s,d);
    case 'exercise-preferences': return exercisePreferences(s,d);
    case 'record-editor': {
      const record=recordedWorkout(s,d.id);
      return record?sheetHeader('Editar entrenamiento')+recordEditor(record,d):'';
    }
    case 'record-exercise': {
      const exercise=d.exercise;
      return sheetHeader(exerciseDef(exercise).name)+routineEditor(exercise,{recorded:true,editing:d.editing});
    }
    case 'preview': {
      if(!item) return '';
      const def=exerciseDef(item);
      const meta=[def.gear,def.muscle].filter(Boolean).join(' · ');
      const grouped=item.group&&plan.items.some(row=>row!==item&&row.group===item.group);
      const optionsHTML=exerciseOrder(plan.items,item)+`<div class="options">${exerciseOptions(item,attrs)}</div>`+
        btn('remove-exercise','Quitar de la rutina','trash','text-danger wide',attrs);
      return sheetHeader('Configurar ejercicio')+`<div class="plan-exercise-overview">${exerciseMedia(item)}<div><h3>${esc(def.name)}</h3>
      ${meta?`<p class="plan-exercise-meta">${esc(meta)}</p>`:''}
      ${grouped?`<small class="session-superset">${ic('link',14)} Superserie</small>`:''}</div></div>
      ${routineEditor({...item,...d.draft},{guidance:sessionGuidance(s,item,'routine'),optionsHTML})}`;
    }
    case 'series-blocks': {
      if(!item)return '';
      const exercise={...item,...d.returnTo?.draft};
      return TRACKING[trackingMode(exercise)].reps?sheetHeader('Series por bloques')+blockEditor(exercise,d.context):'';
    }
    case 'more':
      return item&&d.context==='active'&&plan.ended==null?activeExerciseSettings(plan,item,attrs):'';
    case 'exercise-conditions':
      if(!item||plan.ended!=null||!item.sets.every(canConfigureSeries))return '';
      return sheetHeader('Equipo y recorrido')+`<p class="sheet-help">${esc(exerciseDef(item).name)}</p><form>
        ${exerciseConditionFields(item)}${btn('save-exercise-conditions','Guardar','check','button primary wide')}</form>`;
    case 'routine-order':
      return plan?sheetHeader('Orden y superseries')+routineOrder(plan):'';
    case 'group':
      return plan?sheetHeader(item?.group?'Editar superserie':'Crear superserie')+groupEditor(plan,item):'';
    case 'reserve':
      if(!item?.sets.some(t=>t.id===d.set && t.done))return '';
      return sheetHeader('¿Cuántas más podías hacer?')+`<p class="sheet-help">${esc(exerciseDef(item).name)} · Serie ${item.sets.findIndex(t=>t.id===d.set)+1}</p>${restContext(s,item,item.sets.find(t=>t.id===d.set))}<p>Estima cuántas repeticiones más podías hacer con buena técnica.</p>${reserveChoices()}${btn('close','Omitir','','button wide')}`;
    case 'set-type':
      return sheetHeader('Tipo de serie')+`<div class="options">${Object.entries(TYPES).map(([key,t])=>`<button class="type-option" data-act="apply-type" data-value="${key}"><span class="set-type ${key}">${t.mark}</span><span><strong>${esc(t.name)}</strong><small>${esc(t.detail)}</small></span></button>`).join('')}</div>${btn('delete-set','Eliminar serie','trash','text-danger wide')}`;
    case 'rest-config':
      return sheetHeader('Descanso entre series')+`<p class="sheet-help">${esc(exerciseDef(item).name)}</p><div class="rest-picker">${ib('rest-step','minus','Reducir descanso','data-value="-15"')}<strong id="rest-value">${clock(d.seconds*1000)}</strong>${ib('rest-step','plus','Aumentar descanso','data-value="15"')}</div>
       <div class="rest-presets">${[0,60,90,120,180].map(n=>btn('rest-preset',n===0?'Sin descanso':clock(n*1000),'','button small',`data-value="${n}"`)).join('')}</div>${btn('rest-save','Guardar descanso','check','button primary wide')}`;
    case 'settings':
      return sheetHeader('Ajustes')+`<section class="settings-section settings-backup"><h3>${ic('cloud',18)} Sincronización</h3><p id="backup-summary" role="status">${esc(backupStatusText(ui.backup))}</p>${btn('backup-manage','Abrir sincronización y copias','','button wide')}</section>
      <form id="settings-form" class="settings-section"><h3>Preferencias</h3><label class="form-line">Unidad de peso<select name="unit"><option value="lbs" ${s.settings.unit==='lbs'?'selected':''}>Libras (lbs)</option><option value="kg" ${s.settings.unit==='kg'?'selected':''}>Kilogramos (kg)</option></select></label>
      <label class="form-line">Vibración<input type="checkbox" name="haptics" ${s.settings.haptics!==false?'checked':''}></label><button type="submit" class="button primary wide">${ic('check')}Guardar ajustes</button></form>
      ${btn("profile-open","Mi perfil y objetivo","target","button wide")}
      <div class="settings-section"><h3>Tanda · Versión ${release.version}</h3><p id="version-status" role="status">${esc(ui.versionStatus || '')}</p>${btn('check-version','Comprobar versión','replace','button small')}</div>
      <div class="settings-section"><h3>${ic('offline',18)} ${offlineText(ui.offline)}</h3><p>En el iPhone, abre Tanda en Safari, toca Compartir y elige Agregar a inicio.</p>
      ${ui.offline==='error'?btn('retry-offline','Reintentar descarga','replace','button small'):''}<p>Los cambios se guardan en este dispositivo y se copian a tu cuenta cuando hay conexión.</p></div>
      <details class="credits"><summary>Créditos</summary><p>Fotografías de <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener">Free Exercise DB</a>. Peso muerto rumano de <a href="https://www.dvidshub.net/video/548459/dumbbell-romanian-deadlift" target="_blank" rel="noopener">USMC / DVIDS</a>. <a href="https://repdb.co/" target="_blank" rel="noopener">Exercise data by RepDB (repdb.co)</a>.</p><p>Tipografía Barlow Condensed de Jeremy Tribby, <a href="./assets/barlow-license.txt">licencia OFL</a>.</p></details>
      ${s.active?btn('discard','Cancelar entrenamiento','close','text-danger wide',`data-id="${esc(s.active.id)}"`):''}`;
    case 'confirm':
      return sheetHeader(d.title)+`<p class="sheet-help">${esc(d.message)}</p><div class="confirm-actions">${btn('close',esc(d.backLabel || 'Cancelar'),'','button')}${btn('confirm',esc(d.label),'','button danger')}</div>`;
    case 'habit-detail': return h?habitDetail(h,s,d.day,ui.flash,d.fromTasks):'';
    case 'habit-editor': return sheetHeader(h?'Editar hábito':'Crear hábito')+habitEditor(h||newHabit(d.day),d.day);
    default: return '';
  }
}
import { release } from './version.js';
