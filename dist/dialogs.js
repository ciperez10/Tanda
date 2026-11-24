import {exerciseCatalog, exerciseInstructions, exerciseMedia} from './exercises.js';
import { exerciseRecommendation } from './progression.js';
import {exerciseProgress,latestPerformance,restContext} from './trends.js';
import {CATALOG,exerciseDef,TYPES,TRACKING,clock,fromKg,num,roundRest,runningSeries,trackingMode,weightText} from './model.js';
import {loadModes} from './loads.js';
import { habitDetail, habitEditor, newHabit } from './habits.js';
import { btn, esc, ib, ic } from './ui.js';
import {routineEditor} from './routine-editor.js';
import {movement, offlineText, sessionExerciseList} from './views.js';
import {backupStatusText} from './backups.js';
import {blockEditor} from './block-editor.js';
import {hasBlocks,normalSeries} from './series-blocks.js';
import {exerciseOrder,groupEditor,routineOrder} from './routine-order.js';
import {recordEditor,recordedWorkout} from './record-editor.js';

export const planFor = (s, context) => context === 'active' ? s.active : s.routine;
const sheetHeader = title => `<div class="sheet-head"><h2 id="sheet-title">${esc(title)}</h2>${ib('close','close','Cerrar')}</div>`;
const option = (act, title, sub, icon, attrs='') => `<button type="button" class="option" data-act="${act}" ${attrs}><span class="option-icon">${ic(icon)}</span><span><strong>${esc(title)}</strong>${sub?`<small>${esc(sub)}</small>`:''}</span>${ic('right',16)}</button>`;
function activeExerciseSettings(plan,item,attrs,ui){
  const def=exerciseDef(item);
  const members=item.group?plan.items.filter(x=>x.group===item.group):[];
  const grouped=members.length>1, seconds=grouped?roundRest(members):item.rest;
  const rest=grouped?option('group','Descanso entre rondas',clock(seconds*1000),'timer',`data-id="${esc(members[0].id)}" data-context="active"`):
    option('rest-config','Descanso entre series',clock(seconds*1000),'timer',attrs);
  const last=plan.items.flatMap(x=>x.sets.filter(set=>set.done).map(set=>({item:x,set})))
    .sort((a,b)=>(b.set.finished||0)-(a.set.finished||0))[0];
  const reserve=last&&trackingMode(last.item)==='load-reps'&&last.set.rir==null&&!hasBlocks(last.set)&&!runningSeries(plan)?
    option('open-reserve','Anotar esfuerzo',exerciseDef(last.item).name,'edit',`data-id="${esc(last.item.id)}" data-set="${esc(last.set.id)}"`):'';
  return sheetHeader('Ajustes del ejercicio')+`<p class="sheet-help">${esc(def.name)}</p>
    <div class="options">${rest}${TRACKING[trackingMode(item)].reps?option('series-blocks','Series por bloques','','layers',attrs):''}${reserve}
    ${option('exercise-progress','Progreso y equipo','','history',`data-code="${esc(item.code)}" data-equipment="1"`)}
    ${option('ex-edit','Editar ficha del ejercicio','','edit',`data-code="${esc(item.code)}"`)}
    ${option('replace','Reemplazar ejercicio','','replace',attrs)}</div>
    <details class="credits"><summary>${def.openCatalog?'Técnica (inglés)':'Ver técnica'}</summary>${movement(item,ui.frame)}${exerciseInstructions(item.code)}</details>
    ${item.notes?`<details class="credits session-notes"><summary>Mis notas</summary><p>${esc(item.notes)}</p></details>`:''}
    ${btn('remove-exercise','Quitar de la sesión','trash','text-danger wide',attrs)}`;
}
function exerciseStats(s,d,ui){
  const code=d.code, goal=s.strengthGoals?.[code], pref=s.strengthTraining?.[code]||{};
  const active=s.active?.items.find(item=>item.code===code), routine=s.routine.items.find(item=>item.code===code);
  const def=CATALOG[code]||s.history.flatMap(w=>w.items||[]).find(item=>item.code===code)?.definition;
  const unit=d.unit||active?.unit||s.settings.unit;
  const attrs=`data-code="${esc(code)}"`;
  const guide=d.tab==='guide'?`<section class="lift-card lift-guide">
    ${def?movement({code,definition:def},ui.frame)+exerciseInstructions(code):''}
    <h3>Cómo registrar este ejercicio</h3><p>${TRACKING[trackingMode(active||routine||{code})].label}. Elige en Objetivo y equipo cómo anotas la carga para comparar tus sesiones.</p>
    ${def&&!def.hidden?btn('ex-edit','Editar ficha','edit','button small',attrs):''}
    ${routine?btn('preview','Ver en mi rutina','train','button small',`data-id="${esc(routine.id)}"`):''}</section>`:'';
  const equipment=d.tab==='summary'?`<details class="credits lift-equipment" ${d.equipment?'open':''}><summary>Objetivo y equipo</summary><form>
    <label class="form-line">Objetivo<select name="focus">${[['general','Condición general'],['strength','Fuerza'],['muscle','Ganar músculo']].map(([key,label])=>`<option value="${key}" ${(pref.focus||'general')===key?'selected':''}>${label}</option>`).join('')}</select></label>
    <label class="form-line">Qué peso anotas<select name="loadMode" ${s.active?.items.some(x=>x.code===code&&x.sets.some(t=>t.done))?'disabled':''}>${Object.entries(loadModes).map(([key,label])=>`<option value="${key}" ${(pref.loadMode||'standard')===key?'selected':''}>${label}</option>`).join('')}</select></label>
    <label class="field-label">Pesos disponibles (${unit})<input name="loads" value="${(pref.loads||[]).map(v=>weightText(v,unit)).join('; ')}" placeholder="10; 12,5; 15"><small>Separa los pesos con punto y coma. La lista tiene prioridad sobre el incremento.</small></label>
    <label class="form-line">Incremento disponible (${unit})<input name="increment" type="number" step="any" min="0.01" value="${weightText(pref.incrementKg,unit)}" placeholder="Opcional"></label>
    <label class="form-line">Carga objetivo (${unit})<input name="load" type="number" step="any" min="0" value="${weightText(goal?.kg,unit)}" placeholder="Opcional"></label>
    <label class="form-line">Repeticiones objetivo<input name="reps" type="number" step="1" min="1" value="${goal?.reps??''}" placeholder="Opcional"></label>
    <button type="button" class="button wide" data-act="strength-save" ${attrs} data-unit="${unit}">Guardar preferencias</button></form></details>`:'';
  return sheetHeader(def?.name||'Progreso del ejercicio')+
    `${def?.muscle||def?.gear?`<p class="lift-description">${[def.muscle,def.gear].filter(Boolean).map(esc).join(' · ')}</p>`:''}
    ${exerciseProgress(s,code,{...d,unit,guide})}${equipment}`;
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
    case 'exercise-stats': return exerciseStats(s,d,ui);
    case 'record-editor': {
      const record=recordedWorkout(s,d.id);
      return record?sheetHeader('Editar entrenamiento')+recordEditor(record,d):'';
    }
    case 'record-exercise': {
      const exercise=d.exercise;
      return sheetHeader(exerciseDef(exercise).name)+routineEditor(exercise,true);
    }
    case 'preview': {
      if(!item) return '';
      const def=exerciseDef(item),rec=exerciseRecommendation(s,item);
      return sheetHeader('Configurar ejercicio')+`<div class="plan-exercise-overview">${exerciseMedia(item)}<div><h3>${esc(def.name)}</h3><p class="form-help">${[def.gear,def.muscle].filter(Boolean).map(esc).join(' · ')}</p></div>
      ${ib('exercise-progress','chart','Estadísticas del ejercicio',`data-code="${esc(item.code)}" data-tracking="${trackingMode(item)}"`)}</div>
      ${exerciseOrder(plan.items,item)}
      ${routineEditor({...item,...d.draft})}
      <details class="credits plan-advice"><summary>${def.openCatalog?'Técnica (inglés)':'Ver técnica'}</summary>${movement(item,1)}${exerciseInstructions(item.code)}</details>
      <div class="exercise-actions plan-exercise-actions">${btn('more','Más','dots','button small',attrs)}${btn('remove-exercise','Quitar','trash','button small',attrs)}</div>
      ${item.sets.some(hasBlocks)&&!item.sets.some(normalSeries)?'':`<details class="credits plan-advice"><summary>Última sesión y sugerencia</summary>
      ${latestPerformance(s,item)}
      ${rec.applicable?`<strong class="lift-prescription">${rec.sets} × ${rec.reps} rep.${rec.kg>0?' · '+num(fromKg(rec.kg,item.unit),2)+' '+item.unit:' · peso corporal'}</strong>`:''}
      <p class="form-help">${esc(rec.reason)}</p>${rec.applicable?btn('apply-recommendation','Aplicar a mi rutina','check','button wide',attrs):''}
      <p class="form-help">La sugerencia compara las series normales y el equipo que configuraste. <a href="https://pubmed.ncbi.nlm.nih.gov/41843416/" target="_blank" rel="noopener">Guía de fuerza del ACSM</a></p></details>`}`;
    }
    case 'series-blocks': {
      if(!item)return '';
      const exercise={...item,...d.returnTo?.draft};
      return TRACKING[trackingMode(exercise)].reps?sheetHeader('Series por bloques')+blockEditor(exercise,d.context):'';
    }
    case 'more':
      if(item&&d.context==='active')return plan.ended==null?activeExerciseSettings(plan,item,attrs,ui):'';
      return item?sheetHeader(exerciseDef(item).name)+`<div class="options">${option('exercise-progress','Progreso del ejercicio','','history',`data-code="${item.code}"`)}${option('ex-edit','Editar ficha del ejercicio','','edit',`data-code="${item.code}"`)}${option('replace','Reemplazar ejercicio','','replace',attrs)}</div>`:'';
    case 'routine-order':
      return plan?sheetHeader('Orden y superseries')+routineOrder(plan):'';
    case 'group':
      return plan?sheetHeader(item?.group?'Editar superserie':'Crear superserie')+groupEditor(plan,item):'';
    case 'reserve':
      if(!item?.sets.some(t=>t.id===d.set && t.done))return '';
      return sheetHeader('¿Cuántas más podías hacer?')+`<p class="sheet-help">${esc(exerciseDef(item).name)} · Serie ${item.sets.findIndex(t=>t.id===d.set)+1}</p>${restContext(s,item,item.sets.find(t=>t.id===d.set))}<p>Cuenta las repeticiones que sentías que aún podías hacer con buena técnica.</p><div class="reserve-options">${[0,1,2,3,4].map(n=>btn('record-reserve',n===4?'4+':String(n),'','button',`data-value="${n}" aria-label="${n===4?'4 o más':n} en reserva"`)).join('')}</div>${btn('close','Omitir','','button wide')}`;
    case 'set-type':
      return sheetHeader('Tipo de serie')+`<div class="options">${Object.entries(TYPES).map(([key,t])=>`<button class="type-option" data-act="apply-type" data-value="${key}"><span class="set-type ${key}">${t.mark}</span><span><strong>${esc(t.name)}</strong><small>${esc(t.detail)}</small></span></button>`).join('')}</div>${btn('delete-set','Eliminar serie','trash','text-danger wide')}`;
    case 'rest-config':
      return sheetHeader('Descanso entre series')+`<p class="sheet-help">${esc(exerciseDef(item).name)}</p><div class="rest-picker">${ib('rest-step','minus','Reducir descanso','data-value="-15"')}<strong id="rest-value">${clock(d.seconds*1000)}</strong>${ib('rest-step','plus','Aumentar descanso','data-value="15"')}</div>
       <div class="rest-presets">${[0,60,90,120,180].map(n=>btn('rest-preset',n===0?'Sin descanso':clock(n*1000),'','button small',`data-value="${n}"`)).join('')}</div>${btn('rest-save','Guardar descanso','check','button primary wide')}`;
    case 'settings':
      return sheetHeader('Ajustes')+`<section class="settings-section settings-backup"><h3>${ic('cloud',18)} Copias de seguridad</h3><p id="backup-summary" role="status">${esc(backupStatusText(ui.backup))}</p>${btn('backup-manage','Gestionar copias','','button wide')}</section>
      <form id="settings-form" class="settings-section"><h3>Preferencias</h3><label class="form-line">Unidad de peso<select name="unit"><option value="lbs" ${s.settings.unit==='lbs'?'selected':''}>Libras (lbs)</option><option value="kg" ${s.settings.unit==='kg'?'selected':''}>Kilogramos (kg)</option></select></label>
      <label class="form-line">Vibración<input type="checkbox" name="haptics" ${s.settings.haptics!==false?'checked':''}></label><button type="submit" class="button primary wide">${ic('check')}Guardar ajustes</button></form>
      ${btn("profile-open","Mi perfil y objetivo","target","button wide")}
      <div class="settings-section"><h3>Tanda · Versión ${release.version}</h3><p id="version-status" role="status">${esc(ui.versionStatus || '')}</p>${btn('check-version','Comprobar versión','replace','button small')}</div>
      <div class="settings-section"><h3>${ic('offline',18)} ${offlineText(ui.offline)}</h3><p>En el iPhone, abre Tanda en Safari, toca Compartir y elige Agregar a inicio. Abre la app desde su icono con conexión hasta que indique «Lista sin conexión».</p>
      ${ui.offline==='error'?btn('retry-offline','Reintentar descarga','replace','button small'):''}<p>Los cambios se guardan en este dispositivo y se copian a tu cuenta cuando hay conexión.</p></div>
      <details class="credits"><summary>Créditos</summary><p>Fotografías de <a href="https://github.com/yuhonas/free-exercise-db" target="_blank" rel="noopener">Free Exercise DB</a>. Peso muerto rumano de <a href="https://www.dvidshub.net/video/548459/dumbbell-romanian-deadlift" target="_blank" rel="noopener">USMC / DVIDS</a>. <a href="https://repdb.co/" target="_blank" rel="noopener">Exercise data by RepDB (repdb.co)</a>.</p><p>Tipografía Barlow Condensed de Jeremy Tribby, <a href="./assets/barlow-license.txt">licencia OFL</a>.</p></details>
      ${s.active?btn('discard','Cancelar entrenamiento','close','text-danger wide',`data-id="${esc(s.active.id)}"`):''}`;
    case 'confirm':
      return sheetHeader(d.title)+`<p class="sheet-help">${esc(d.message)}</p><div class="confirm-actions">${btn('close',esc(d.backLabel || 'Cancelar'),'','button')}${btn('confirm',esc(d.label),'','button danger')}</div>`;
    case 'habit-detail': return h?habitDetail(h,s,d.day,ui.flash):'';
    case 'habit-editor': return sheetHeader(h?'Editar hábito':'Crear hábito')+habitEditor(h||newHabit(d.day),d.day);
    default: return '';
  }
}
import { release } from './version.js';
