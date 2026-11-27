import {referenceMet,activeRate,activeMinutes} from './lift-catalog.js';
import {currentWeight,dayKey,num,plural} from './model.js';
import {CATALOG, exerciseDef, syncExerciseCatalog, tidyGroups, uid} from './model.js';
import {readPhoto, photoBlob} from './db.js';
import {btn,esc,ib,ic,thumb,photo} from './ui.js';
import {catalogMuscles,muscleLabels,musclePicker,updateMusclePicker} from './muscle-catalog.js';
import {openAliases} from './open-exercises.js';

const urls = new Map();
async function hydrate() {
  const nodes = [...document.querySelectorAll('[data-ex-media]')];
  const used = new Set(nodes.map(n=>n.dataset.exMedia));
  for(const [key,url] of urls) if(!used.has(key)){URL.revokeObjectURL(url);urls.delete(key);}
  for(const node of nodes) {
    if(node.hasAttribute('src'))continue;
    const key=node.dataset.exMedia;
    if(!urls.has(key)) {
      const data=await readPhoto(key);
      if(!node.isConnected||!data?.bytes)continue;
      if(!urls.has(key))urls.set(key,URL.createObjectURL(new Blob([data.bytes],{type:data.mime})));
    }
    if(node.isConnected)node.src=urls.get(key);
  }
}
let hydrating=false, again=false;
if(typeof document!=='undefined'){
  new MutationObserver(async()=>{
    if(hydrating){again=true;return;}
    hydrating=true;
    try {do {again=false;await hydrate();} while(again);}catch{ /* An unreadable attachment leaves its title available. */ }
    finally{hydrating=false;}
  }).observe(document.body,{subtree:true,childList:true});
  document.addEventListener('error', event => {
    const image=event.target;
    if(!image.matches?.('img[src^="./assets/exercises/open/"]'))return;
    image.alt='Foto disponible con conexión';
    image.src='./assets/tanda-logo-192.png';
  },true);
}
export function exerciseMedia(item,large=false){
  const e=exerciseDef(item);
  if(!e.media && (e.custom || e.openCatalog && !e.photoCount))return `<span class="${large?'ex-placeholder':'thumb ex-placeholder'}" aria-label="Sin imagen">${ic('train',large?52:22)}</span>`;
  if(!e.media)return thumb(item.code);
  const tag=e.media.video?'video':'img', label=esc(e.name);
  return `<${tag} class="${large?'ex-display':'thumb'}" data-ex-media="${esc(e.media.id)}" ${tag==='img'?`alt="${label}"`:`aria-label="${label}" playsinline preload="metadata" ${large?'controls':'muted'}`}>${tag==='video'?'</video>':''}`;
}
function energyInfo(code,e,state,key=dayKey(new Date())){
  const kg=currentWeight(state,key)??state.settings?.bodyKg;
  const met=referenceMet(code),rate=activeRate(code,e.rate,kg);
  const label=rate==null?(met?'Añade tu peso para estimar kcal/min':'Tasa pendiente'):num(rate,2)+' kcal activas/min';
  if(!met)return '<p class="form-help">'+(code==='treadmill' && rate==null?'El gasto varía con la velocidad y la inclinación. Puedes anotar las calorías de la máquina en el resumen.':label)+'</p>';
  const category=({2.8:'Calistenia ligera',3:'Resistencia con peso corporal, general',3.5:'Entrenamiento con resistencias variadas',3.8:'Calistenia moderada',5:'Sentadilla con carga',6.5:'Resistencia con peso corporal, intensa',6.8:'Bicicleta estática, general',7.5:'Calistenia vigorosa'})[met];
  const source=code==='stationarybike'?'bicycling':'conditioning-exercise';
  return '<p class="form-help">'+label+(e.rate!=null?' · tasa personal':' · estimación')+'. Se usa la categoría «'+category+'» ('+num(met)+' MET) y se descuenta 1 MET de reposo. <a href="https://pacompendium.com/'+source+'/" target="_blank" rel="noopener">Compendium 2024</a></p>';
}

const pageSize=24;
const stopWords=new Set(['de','del','el','la','los','las','en','al','con','y','a']);
const normalize = text => String(text??'').toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const searchTerms=text=>(normalize(text).match(/[\p{L}\p{N}]+/gu)||[]).filter(term=>!stopWords.has(term));
const movementAliases=[
  [/\brows?\b|\browing\b/,'remo remos'],[/\bpull[ -]?ups?\b|\bchin[ -]?ups?\b/,'dominada dominadas'],
  [/\bpulldowns?\b/,'jalón jalones'],[/\bsquats?\b/,'sentadilla sentadillas'],[/\bdeadlifts?\b/,'peso muerto'],
  [/\bpush[ -]?ups?\b/,'flexión flexiones lagartijas'],[/\bdips?\b/,'fondos'],[/\blunges?\b/,'zancada zancadas desplantes'],
  [/\blateral raises?\b/,'elevación lateral elevaciones'],[/\bfront raises?\b/,'elevación frontal elevaciones'],
  [/\btreadmill\b/,'cinta caminadora'],[/\b(?:bicycling|bike)\b/,'bicicleta'],[/\belliptical\b/,'elíptica']
];
const equipmentGroups = [
  ['Mancuernas',/\bmancuernas?\b/],
  ['Barra',/\bbarra\b(?! z\b)/],
  ['Máquina',/\bmaquina\b|\bprensa\b|\bbicicleta\b|\bcinta\b/],
  ['Polea',/\bpolea\b/],
  ['Banco',/\bbanco\b/],
  ['Peso corporal',/\bpeso corporal\b/]
];

function gearGroups(gear='') {
  const normalized=normalize(gear);
  const groups=equipmentGroups.filter(([,pattern])=>pattern.test(normalized)).map(([label])=>label);
  return groups.length ? groups : [gear || 'Equipo sin especificar'];
}

function catalogEntries(excluded) {
  return Object.entries(CATALOG).filter(([code,exercise])=>code!==excluded && !exercise.hidden);
}

const cardioExerciseCodes=new Map([['treadmill','treadmill'],['stationarybike','stationarybike'],['cycle','open-bicycling']]);
function usageByExercise(mode,history){
  const usage=new Map();
  if(mode==='edit')return usage;
  for(const workout of history){
    const codes=new Set();
    const cardioCode=cardioExerciseCodes.get(workout.cardio?.activity);
    if(workout.kind==='cardio'&&cardioCode)codes.add(cardioCode);
    for(const item of workout.items||[]){
      if(item.code&&item.sets?.some(set=>set.done!==false))codes.add(item.code);
    }
    for(const code of codes)usage.set(code,(usage.get(code)||0)+1);
  }
  return usage;
}

function catalogRows(entries, mode, usage, muscle='') {
  const edit=mode==='edit';
  const icon=edit?'edit':mode==='replace'?'replace':'plus';
  return entries.map(([code,e])=>{
    const attrs=`data-code="${esc(code)}"`;
    const {primary}=catalogMuscles(code,e);
    const main=primary.some(id=>id==='cardio'||id==='other')?e.muscle:primary.map(id=>muscleLabels[id]).join(', ');
    const secondary=muscle&&!primary.includes(muscle)?'También trabaja '+muscleLabels[muscle].toLowerCase():'';
    const count=usage.get(code)||0;
    const frequency=count?num(count,0)+' '+plural(count,'sesión','sesiones'):'';
    const meta=[frequency,e.gear,main,secondary].filter(Boolean).join(' · ');
    const row=`<button type="button" class="catalog-row" ${edit?`data-act="ex-edit" ${attrs}`:`data-act="choose-exercise" data-value="${esc(code)}"`}>
      ${exerciseMedia({code,definition:e})}<span><strong>${esc(e.name)}</strong>${meta?`<small>${esc(meta)}</small>`:''}</span>${ic(icon,17)}</button>`;
    return edit?`<div class="catalog-library-row">${row}${ib('exercise-progress','chart','Estadísticas de '+e.name,attrs)}</div>`:row;
  }).join('');
}

export function exerciseCatalog(mode, excluded='', history=[]) {
  const usage=usageByExercise(mode,history);
  const entries=catalogEntries(excluded).sort(([a],[b])=>(usage.get(b)||0)-(usage.get(a)||0));
  const options=values=>[...new Set(values)].sort((a,b)=>a.localeCompare(b,'es')).map(label=>'<option>'+esc(label)+'</option>').join('');
  const shown=Math.min(pageSize,entries.length);
  return `<div data-catalog-mode="${mode}" data-excluded="${esc(excluded)}" data-shown="${shown}">
    <div class="exercise-filters">
      <label class="search-field">${ic('search')}<input type="search" id="catalog-search" aria-label="Buscar ejercicio" placeholder="Ejercicio, músculo o equipo"></label>
      <input type="hidden" id="catalog-muscle" value="">
      ${btn('catalog-muscle-map','Todos los músculos','target','button small catalog-muscle-toggle','aria-controls="catalog-muscle-map" aria-expanded="false"')}
      ${btn('catalog-filters','Filtros','sliders','button small catalog-filters-toggle','aria-controls="catalog-equipment-filter" aria-expanded="false"')}
      <label id="catalog-equipment-filter" class="field-label" hidden>Equipo
        <select id="catalog-gear" aria-label="Filtrar por equipo"><option value="">Todo el equipo</option>${options(entries.flatMap(([,e])=>gearGroups(e.gear)))}</select>
      </label>
    </div>
    ${musclePicker(entries.some(([code,e])=>catalogMuscles(code,e).primary.includes('other')))}
    <p class="form-help catalog-count" role="status" data-catalog-count hidden></p>
    <div class="catalog-options" id="catalog-list">${catalogRows(entries.slice(0,shown),mode,usage)}</div>
    <p class="empty compact" id="no-matches" ${shown?'hidden':''}>No hay ejercicios que coincidan con el filtro.</p>
    ${btn('catalog-more','Mostrar más ejercicios','plus','button wide',`aria-controls="catalog-list" ${shown===entries.length?'hidden':''}`)}
    </div>`;
}

export function filterCatalog(root, history, more=false) {
  const catalog=root.querySelector('[data-catalog-mode]');
  if(!catalog)return;
  const {catalogMode,excluded,shown}=catalog.dataset;
  const query=catalog.querySelector('#catalog-search').value;
  const terms=searchTerms(query);
  const muscle=catalog.querySelector('#catalog-muscle').value, gear=catalog.querySelector('#catalog-gear').value;
  const usage=usageByExercise(catalogMode,history);
  updateMusclePicker(catalog);
  const filters=catalog.querySelector('[data-act="catalog-filters"]');
  filters.classList.toggle('on',!!gear);
  filters.querySelector('span').textContent=gear?'Filtros (1)':'Filtros';
  const phrase=terms.join(' ');
  const matched=catalogEntries(excluded).flatMap(entry=>{
    const [code,e]=entry, {primary,secondary}=catalogMuscles(code,e);
    if(muscle&&!primary.includes(muscle)&&!secondary.includes(muscle))return [];
    if(gear&&!gearGroups(e.gear).includes(gear))return [];
    const name=searchTerms(e.name).join(' '), labels=[...primary,...secondary].map(id=>muscleLabels[id]);
    const aliases=movementAliases.filter(([pattern])=>pattern.test(name)).map(([,alias])=>alias);
    const label=normalize([name,e.gear,e.muscle,e.category,e.aliases,openAliases[code],...aliases,...labels].join(' '));
    if(!terms.every(term=>label.includes(term)))return [];
    const searchRank=!phrase?0:name===phrase?0:name.startsWith(phrase)?1:terms.every(term=>name.includes(term))?2:3;
    return [{entry,count:usage.get(code)||0,searchRank,secondary:muscle&&!primary.includes(muscle)?1:0}];
  }).sort((a,b)=>b.count-a.count||a.searchRank-b.searchRank||a.secondary-b.secondary).map(row=>row.entry);
  const start=more?Number(shown):0, end=Math.min(start+pageSize,matched.length);
  const list=catalog.querySelector('#catalog-list');
  const rows=catalogRows(matched.slice(start,end),catalogMode,usage,muscle);
  if(more){
    list.insertAdjacentHTML('beforeend',rows);
    const next=list.children[start];
    (next?.querySelector('button')||next)?.focus({preventScroll:true});
    next?.scrollIntoView({block:'nearest'});
  }else list.innerHTML=rows;
  catalog.dataset.shown=end;
  const count=catalog.querySelector('[data-catalog-count]');
  count.hidden=!matched.length||!(terms.length||muscle||gear);
  count.textContent=count.hidden?'':num(matched.length,0)+' '+plural(matched.length,'ejercicio','ejercicios');
  catalog.querySelector('#no-matches').hidden=!!end;
  catalog.querySelector('[data-act="catalog-more"]').hidden=end>=matched.length;
}

function library(api){
  syncExerciseCatalog(api.state);
  api.open('Mis ejercicios',btn('ex-new','Crear ejercicio','plus','button exercise-library-create')+exerciseCatalog('edit'));
}
function editor(code,api){
  const creating=!CATALOG[code],e=CATALOG[code]||{name:'',gear:'',muscle:''};
  const image=creating||e.custom&&!e.media?'':e.media||e.openCatalog&&!e.photoCount?exerciseMedia({code,definition:e},true):`<img src="${photo(code)}" alt="${esc(e.name)}">`;
  const attrs=`data-code="${esc(code)}"`;
  api.open(creating?'Crear ejercicio':'Editar ejercicio',`<div id="ex-fields">${image?`<div class="movement-photo">${image}</div>`:''}<label class="field-label">Nombre<input name="name" maxlength="100" value="${esc(e.name)}" required></label>
    <label class="field-label">Equipo<input name="gear" maxlength="70" value="${esc(e.gear)}"></label><label class="field-label">Grupo muscular<input name="muscle" maxlength="70" value="${esc(e.muscle)}"></label>
    ${(e.cardio||e.timed)?'':'<label class="field-label">Repeticiones iniciales por serie<input type="number" name="defaultReps" min="1" step="1" value="'+(e.reps??10)+'"></label>'}<label class="field-label">Calorías activas por minuto<input name="rate" inputmode="decimal" placeholder="kcal/min" value="${e.rate??''}"></label><p class="form-help">Usa una tasa personal de referencia o divide las calorías activas medidas entre los minutos de actividad.</p>
    ${energyInfo(code,e,api.state)}<label class="field-label">Foto o vídeo<input name="file" type="file" accept="image/*,video/*"></label>
    ${e.media?`<label><input type="checkbox" name="original"> ${e.custom?'Quitar archivo':'Recuperar imágenes originales'}</label>`:''}
    ${creating?'':`<div class="exercise-actions">${btn('exercise-progress','Estadísticas','chart','button small',attrs)}</div>`}
    ${btn('ex-save','Guardar ficha','check','button primary wide',attrs)}${creating?'':btn('ex-delete','Eliminar del catálogo','trash','text-danger wide',attrs)}</div>`);
}
function pruneMedia(s,store,id){
  if(!id)return;
  const definitions=[...Object.values(s.exerciseEdits||{}),...[s.routine,s.active,...s.history,...(s.savedRoutines||[])].filter(Boolean).flatMap(w=>w.items.map(x=>x.definition))];
  if(!definitions.some(d=>d?.media?.id===id))store.delete(id);
}
function value(name){return document.querySelector('#ex-fields [name="'+name+'"]').value.trim();}
function number(name){const v=value(name).replace(',','.');return v===''?null:/^\d+(\.\d+)?$/.test(v)&&Number.isFinite(Number(v))?Number(v):NaN;}
export async function exerciseAction(act,button,api){
  const code=button.dataset.code, id=button.dataset.id;
  if(act==='ex-library'){library(api);return;}
  if(act==='ex-new'){editor('personal-'+uid(),api);return;}
  if(act==='ex-edit'){if(CATALOG[code]&&!CATALOG[code].hidden)editor(code,api);else api.toast('Este ejercicio ya no está en el catálogo.');return;}
  if(act==='ex-save'){
    const name=value('name'), gear=value('gear'), muscle=value('muscle'),rate=number('rate');
    const current=CATALOG[code];
    const reps=(current?.cardio||current?.timed)?current.reps:number('defaultReps');
    if(!Number.isSafeInteger(reps)||reps<1){api.toast('Indica las repeticiones iniciales por serie.');return;}
    if(!name||Number.isNaN(rate)){api.toast('Escribe el nombre y una tasa válida o deja la tasa vacía.');return;}
    const file=document.querySelector('#ex-fields [name=file]').files[0], original=document.querySelector('#ex-fields [name=original]')?.checked;
    let media,bytes,mime;
    if(file){
      try{
        const extension=file.name.split('.').pop().toLowerCase();
        const videoType=file.type.startsWith('video/')?file.type:({mov:'video/quicktime',mp4:'video/mp4',m4v:'video/mp4',webm:'video/webm',ogv:'video/ogg'})[extension];
        const video=!!videoType, blob=video?file:await photoBlob(file);
        media={id:'exercise-'+uid(),video};bytes=await blob.arrayBuffer();mime=videoType||blob.type;
      }catch{api.toast('Selecciona una foto o un vídeo compatible.');return;}
    }
    await api.change((s,store)=>{
      s.exerciseEdits??={};const old=s.exerciseEdits[code]||{};
      if(old.hidden)return;
      const updated={...(code.startsWith('personal-')?{custom:true}:{}),...old,name,gear,muscle,reps,rate,media:media||(original?null:old.media)||null};
      if(media)store.put({bytes,mime},media.id);
      s.exerciseEdits[code]=updated;
      for(const p of [s.routine,s.active,...(s.savedRoutines||[])].filter(Boolean))for(const x of p.items)if(x.code===code)x.definition={...exerciseDef(x),...updated};
      pruneMedia(s,store,old.media?.id);
    });
    api.close();api.render();api.toast('Ficha guardada.');return;
  }
  if(act==='ex-delete'){
    api.open('Eliminar ejercicio',`<p class="sheet-help">Se quitará ${esc(CATALOG[code].name)} del catálogo y de las rutinas preparadas y guardadas. Las sesiones en curso y guardadas conservan sus series y su ficha.</p>${btn('ex-delete-confirm','Eliminar ejercicio','trash','button danger wide',`data-code="${code}"`)}`);return;
  }
  if(act==='ex-delete-confirm'){
    await api.change((s,store)=>{
      s.exerciseEdits??={};const old=s.exerciseEdits[code]?.media?.id;
      s.exerciseEdits[code]={hidden:true};
      for(const p of [s.routine,...(s.savedRoutines||[])]){
        tidyGroups(p.items);p.items=p.items.filter(x=>x.code!==code);tidyGroups(p.items);
      }
      pruneMedia(s,store,old);
    });
    api.close();api.render();api.toast('Ejercicio eliminado del catálogo.');return;
  }
  if(act==='ex-time'){
    const workout=api.state.active, x=workout?.items.find(i=>i.id===id);if(!x)return;
    const key=dayKey(new Date(workout.ended??Date.now())), measured=activeMinutes(x);
    api.open('Gasto de este ejercicio',`<div id="ex-fields"><p class="sheet-help">${esc(exerciseDef(x).name)}</p>${energyInfo(x.code,exerciseDef(x),api.state,key)}${!x.minutes&&measured?`<p>Tiempo cronometrado · ${num(measured,2)} min</p>`:''}<label class="field-label">Minutos activos realizados<input name="minutes" inputmode="decimal" value="${x.minutes??''}"></label><label class="field-label">Tasa personal de esta sesión (kcal activas/min)<input name="rate" inputmode="decimal" value="${exerciseDef(x).rate??''}"></label><p class="form-help">Cuenta el tiempo de movimiento de todas las series completadas de este ejercicio.</p>${btn('ex-time-save','Guardar','check','button primary wide',`data-id="${id}" data-workout="${workout.id}"`)}</div>`);return;
  }
  if(act==='ex-time-save'){
    const minutes=number('minutes'),rate=number('rate');
    if(Number.isNaN(minutes)||Number.isNaN(rate)||minutes===0){api.toast('Comprueba los minutos y la tasa introducidos.');return;}
    await api.change(s=>{
      if(s.active?.id!==button.dataset.workout)return;
      const x=s.active.items.find(i=>i.id===id);
      if(x){x.minutes=minutes;x.definition={...exerciseDef(x),rate};}
    });
    api.close();api.render();return;
  }
}
