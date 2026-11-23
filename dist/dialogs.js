import { exerciseMedia } from './exercises.js';
import { exerciseRecommendation } from './progression.js';
import { latestPerformance,restContext } from './trends.js';
import { exerciseDef, CATALOG, TYPES, clock, grouped, plural, fromKg, num } from './model.js';
import { habitDetail, habitEditor, newHabit } from './habits.js';
import { btn, esc, ib, ic } from './ui.js';
import {exerciseFilters, searchAttributes} from './training.js';
import {routineEditor} from './routine-editor.js';
import {movement, offlineText} from './views.js';
import {technique} from './lift-catalog.js';

export const planFor = (s, context) => context === 'active' ? s.active : s.routine;
const sheetHeader = title => `<div class="sheet-head"><h2 id="sheet-title">${esc(title)}</h2>${ib('close','close','Cerrar')}</div>`;
const option = (act, title, sub, icon, attrs='') => `<button type="button" class="option" data-act="${act}" ${attrs}><span class="option-icon">${ic(icon)}</span><span><strong>${esc(title)}</strong>${sub?`<small>${esc(sub)}</small>`:''}</span>${ic('right',16)}</button>`;
export function sheetContent(s,d,ui) {
  const plan=planFor(s,d.context), item=plan?.items.find(x=>x.id===d.id);
  const h=s.habits.find(x=>x.id===d.id);
  const attrs=`data-id="${d.id||''}" data-context="${d.context||'routine'}"`;
  switch(d.kind) {
    case 'routines':
      return sheetHeader('Mis rutinas')+btn('new-template','Crear rutina','plus','button primary wide',s.active?'disabled':'')+`<div class="options">${(s.savedRoutines||[]).map(r=>`<section class="template-row"><strong>${esc(r.name)}</strong><small>${r.items.length} ejercicios</small><div>${btn('start-template','Iniciar','play','button small',`data-id="${r.id}" ${s.active||!r.items.length?'disabled':''}`)}${btn('edit-template','Editar','edit','button small',`data-id="${r.id}" ${s.active?'disabled':''}`)}${ib('delete-template','trash','Eliminar '+r.name,`data-id="${r.id}"`)}</div></section>`).join('') || '<p class="form-help">Crea tu primera rutina para añadir ejercicios.</p>'}</div>${s.active?'<p class="form-help">Cierra el entrenamiento en curso para preparar o iniciar otra rutina.</p>':''}`;
    case 'catalog': {
      const entries = Object.entries(CATALOG).filter(([code, def]) => !def.hidden && (!d.replace || code !== item?.code));
      return sheetHeader(d.replace?'Reemplazar ejercicio':'Añadir ejercicio') + exerciseFilters(entries) + `<div class="catalog-options">
       ${entries.map(([code,def])=>`<button class="catalog-row" data-act="choose-exercise" data-value="${esc(code)}" ${searchAttributes(def)}>${exerciseMedia({code,definition:def})}<span><strong>${esc(def.name)}</strong><small>${[def.gear,def.muscle].filter(Boolean).map(esc).join(' · ')}</small></span>${ic(d.replace?'replace':'plus',18)}</button>`).join('')}
       <p class="empty compact" id="no-matches" ${entries.length?'hidden':''}>No hay ejercicios que coincidan con el filtro.</p></div>`;
    }
    case 'preview': {
      if(!item) return '';
      const def=exerciseDef(item),rec=exerciseRecommendation(s,item);
      return sheetHeader('Configurar ejercicio')+`<div class="plan-exercise-overview">${exerciseMedia(item)}<div><h3>${esc(def.name)}</h3><p class="form-help">${[def.gear,def.muscle].filter(Boolean).map(esc).join(' · ')}</p></div></div>
      ${routineEditor(item)}
      <details class="credits plan-advice"><summary>Ver técnica</summary>${movement(item,1)}${technique[item.code]?`<p class="form-help">${esc(technique[item.code])}</p>`:''}</details>
      <div class="exercise-actions plan-exercise-actions">${btn('exercise-progress','Progreso','history','button small',`data-code="${esc(item.code)}"`)}
      ${btn('more','Más','dots','button small',attrs)}${btn('remove-exercise','Quitar','trash','button small',attrs)}</div>
      <details class="credits plan-advice"><summary>Última sesión y sugerencia</summary>
      ${latestPerformance(s,item)}
      ${rec.applicable?`<strong class="lift-prescription">${rec.sets} × ${rec.reps} rep.${rec.kg>0?' · '+num(fromKg(rec.kg,item.unit),2)+' '+item.unit:' · peso corporal'}</strong>`:''}
      <p class="form-help">${esc(rec.reason)}</p>${rec.applicable?btn('apply-recommendation','Aplicar a mi rutina','check','button wide',attrs):''}
      <p class="form-help">La sugerencia compara las series normales y el equipo que configuraste. <a href="https://pubmed.ncbi.nlm.nih.gov/41843416/" target="_blank" rel="noopener">Guía de fuerza del ACSM</a></p></details>`;
    }
    case 'more': {
      if(!item) return '';
      const blocks=grouped(plan.items), b=blocks.findIndex(g=>g.some(x=>x.id===d.id));
      return sheetHeader(exerciseDef(item).name)+`<div class="options">${option('exercise-progress','Progreso del ejercicio','','history',`data-code="${item.code}"`)}${option('ex-edit','Editar ficha del ejercicio','','edit',`data-code="${item.code}"`)}${option('replace','Reemplazar ejercicio','','replace',attrs)}${option('group',item.group?'Editar superserie':'Crear superserie','Agrupa los ejercicios para alternarlos.','link',attrs)}
      ${item.group?option('ungroup','Separar superserie','','layers',attrs):''}${b>0?option('move','Subir en el orden','','up',attrs+' data-value="-1"'):''}${b<blocks.length-1?option('move','Bajar en el orden','','down',attrs+' data-value="1"'):''}</div>`;
    }
    case 'group':
      return sheetHeader('Elegir superserie')+`<p class="sheet-help">Elige los ejercicios que harás juntos, en el orden de la rutina.</p>
       <div class="options">${plan.items.map(x=>`<label class="group-option">${exerciseMedia(x)}<span>${esc(exerciseDef(x).name)}</span><input type="checkbox" name="group-item" value="${x.id}" ${x.id===item.id||item.group&&x.group===item.group?'checked':''} ${x.id===item.id?'disabled':''}></label>`).join('')}</div>${btn('apply-group','Guardar superserie','link','button primary wide',attrs)}`;
    case 'reserve':
      if(!item?.sets.some(t=>t.id===d.set && t.done))return '';
      return sheetHeader('¿Cuántas más podías hacer?')+`<p class="sheet-help">${esc(exerciseDef(item).name)} · Serie ${item.sets.findIndex(t=>t.id===d.set)+1}</p>${restContext(s,item,item.sets.find(t=>t.id===d.set))}<p>Cuenta las repeticiones que sentías que aún podías hacer con buena técnica.</p><div class="reserve-options">${[0,1,2,3,4].map(n=>btn('record-reserve',n===4?'4+':String(n),'','button',`data-value="${n}" aria-label="${n===4?'4 o más':n} en reserva"`)).join('')}</div>${btn('close','Omitir','','button wide')}`;
    case 'set-type':
      return sheetHeader('Tipo de serie')+`<div class="options">${Object.entries(TYPES).map(([key,t])=>`<button class="type-option" data-act="apply-type" data-value="${key}"><span class="set-type ${key}">${t.mark}</span><span><strong>${esc(t.name)}</strong><small>${esc(t.detail)}</small></span></button>`).join('')}</div>${btn('delete-set','Eliminar serie','trash','text-danger wide')}`;
    case 'rest-config':
      return sheetHeader('Descanso entre series')+`<p class="sheet-help">${esc(exerciseDef(item).name)}</p><div class="rest-picker">${ib('rest-step','minus','Reducir descanso','data-value="-15"')}<strong id="rest-value">${clock(d.seconds*1000)}</strong>${ib('rest-step','plus','Aumentar descanso','data-value="15"')}</div>
       <div class="rest-presets">${[0,60,90,120,180].map(n=>btn('rest-preset',n===0?'Sin descanso':clock(n*1000),'','button small',`data-value="${n}"`)).join('')}</div>${btn('rest-save','Guardar descanso','check','button primary wide')}`;
    case 'settings':
      return sheetHeader('Ajustes')+`<form id="settings-form"><label class="form-line">Unidad de peso<select name="unit"><option value="lbs" ${s.settings.unit==='lbs'?'selected':''}>Libras (lbs)</option><option value="kg" ${s.settings.unit==='kg'?'selected':''}>Kilogramos (kg)</option></select></label>
      ${btn("profile-open","Mi perfil y objetivo","target","button wide")}
      <label class="form-line">Vibración<input type="checkbox" name="haptics" ${s.settings.haptics!==false?'checked':''}></label><button type="submit" class="button primary wide">${ic('check')}Guardar ajustes</button></form>
      <div class="settings-section"><h3>Tanda · Versión ${release.version}</h3><p id="version-status" role="status">${esc(ui.versionStatus || '')}</p>${btn('check-version','Comprobar versión','replace','button small')}</div>
      <div class="settings-section"><h3>${ic('offline',18)} ${offlineText(ui.offline)}</h3><p>En el iPhone, abre Tanda en Safari, toca Compartir y elige Agregar a inicio. Abre la app desde su icono con conexión hasta que indique «Lista sin conexión».</p>
      ${ui.offline==='error'?btn('retry-offline','Reintentar descarga','replace','button small'):''}<p>Los entrenamientos, las fotos y los hábitos se guardan en este dispositivo.</p></div>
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
