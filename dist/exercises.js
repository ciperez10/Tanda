import {referenceMet,activeRate,activeMinutes,technique} from './lift-catalog.js';
import {currentWeight,dayKey,num} from './model.js';
import {CATALOG, exerciseDef, syncExerciseCatalog, tidyGroups, uid} from './model.js';
import {readPhoto, photoBlob} from './db.js';
import {btn, esc, ic, thumb, photo} from './ui.js';
import {exerciseFilters, searchAttributes} from './training.js';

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
if(typeof document!=='undefined')new MutationObserver(async()=>{
  if(hydrating){again=true;return;}
  hydrating=true;
  try {do {again=false;await hydrate();} while(again);}catch{ /* An unreadable attachment leaves its title available. */ }
  finally{hydrating=false;}
}).observe(document.body,{subtree:true,childList:true});
export function exerciseMedia(item,large=false){
  const e=exerciseDef(item);
  if(!e.media && e.custom)return `<span class="${large?'ex-placeholder':'thumb ex-placeholder'}" aria-label="Sin imagen">${ic('train',large?52:22)}</span>`;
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
function library(api){
  syncExerciseCatalog(api.state);
  const entries=Object.entries(CATALOG).filter(([,e])=>!e.hidden);
  const rows=entries.map(([code,e])=>`<button type="button" class="catalog-row" data-act="ex-edit" data-code="${esc(code)}" ${searchAttributes(e)}>${exerciseMedia({code,definition:e})}<span><strong>${esc(e.name)}</strong><small>${[e.gear,e.muscle].filter(Boolean).map(esc).join(' · ')}</small></span>${ic('edit',17)}</button>`).join('');
  api.open('Mis ejercicios',btn('ex-new','Crear ejercicio','plus','button exercise-library-create')+exerciseFilters(entries)+rows+`<p class="empty compact" id="no-matches" ${rows?'hidden':''}>No hay ejercicios que coincidan con el filtro.</p>`);
}
function editor(code,api){
  const creating=!CATALOG[code],e=CATALOG[code]||{name:'',gear:'',muscle:''};
  api.open(creating?'Crear ejercicio':'Editar ejercicio',`<div id="ex-fields">${technique[code]?`<div class="movement-photo">${e.media?exerciseMedia({code,definition:e},true):`<img src="${photo(code)}" alt="${esc(e.name)}">`}</div><p>${technique[code]}</p>`:''}<label class="field-label">Nombre<input name="name" maxlength="100" value="${esc(e.name)}" required></label>
    <label class="field-label">Equipo<input name="gear" maxlength="70" value="${esc(e.gear)}"></label><label class="field-label">Grupo muscular<input name="muscle" maxlength="70" value="${esc(e.muscle)}"></label>
    ${e.cardio?'':'<label class="field-label">Repeticiones iniciales por serie<input type="number" name="defaultReps" min="1" step="1" value="'+(e.reps??10)+'"></label>'}<label class="field-label">Calorías activas por minuto<input name="rate" inputmode="decimal" placeholder="kcal/min" value="${e.rate??''}"></label><p class="form-help">Usa una tasa personal de referencia o divide las calorías activas medidas entre los minutos de actividad.</p>
    ${energyInfo(code,e,api.state)}<label class="field-label">Foto o vídeo<input name="file" type="file" accept="image/*,video/*"></label>
    ${e.media?`<label><input type="checkbox" name="original"> ${e.custom?'Quitar archivo':'Recuperar imágenes originales'}</label>`:''}
    ${creating?'':btn('exercise-progress','Progreso y meta de fuerza','history','button wide',`data-code="${code}"`)}${btn('ex-save','Guardar ficha','check','button primary wide',`data-code="${code}"`)}${creating?'':btn('ex-delete','Eliminar del catálogo','trash','text-danger wide',`data-code="${code}"`)}</div>`);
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
    const reps=CATALOG[code]?.cardio?CATALOG[code].reps:number('defaultReps');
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
      for(const p of [s.routine,...(s.savedRoutines||[])]){p.items=p.items.filter(x=>x.code!==code);tidyGroups(p.items);}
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
