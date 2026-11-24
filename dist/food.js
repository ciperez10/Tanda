import {weekCalendar} from './week-calendar.js';
import {decodeBarcode} from './barcode.js';
import {dayKey, parseDay, addDays, shortDate, num, uid} from './model.js';
import {stepsDay} from './steps.js';
import {btn, calendarDate, ib, esc, ic, pageHeading, touchToggle} from './ui.js';
import {nutritionDay} from './profile.js';
import {labelControls,scanLabelIntoForm} from './label-ocr.js';
import {basisFields,readBasis,portionFields,readPortion,portionLabel,gramsPerServing,ingredientFields,readIngredient} from './food-units.js';
export {gramsPerServing};

export const nutrients = [
  ['kcal','Calorías','kcal'], ['protein','Proteína','g'], ['carbs','Carbohidratos','g'],
  ['fat','Grasa total','g'], ['saturated','Grasa saturada','g'], ['trans','Grasas trans','g'],
  ['cholesterol','Colesterol','mg'], ['sodium','Sodio','mg'], ['sugar','Azúcar','g'],
  ['fiber','Fibra','g'], ['vitA','Vitamina A','µg RAE'], ['vitC','Vitamina C','mg'],
  ['calcium','Calcio','mg'], ['iron','Hierro','mg']
];
const essentials = nutrients.slice(0,4);
const macros = essentials.slice(1);
const waterSizes = [250,500];
const emptyLibrary = () => ({foods:[], meals:[], days:{}});
const emptyDay = () => ({water:null, entries:[]});
const library = s => s.food || emptyLibrary();
const diary = (s,key) => library(s).days[key] || emptyDay();
const mealTimes = {breakfast:'Desayuno',lunch:'Almuerzo',dinner:'Cena',snack:'Merienda'};
const mealTime = value => Object.hasOwn(mealTimes,value)?value:'';
function mealPicker(value){
  return `<label class="form-line">Comida del día<select name="mealTime" required>${!mealTime(value)?'<option value="">Elegir comida</option>':''}${Object.entries(mealTimes).map(([id,label])=>`<option value="${id}" ${value===id?'selected':''}>${label}</option>`).join('')}</select></label>`;
}
function defaultMeal(key,now=new Date()){
  if(key!==dayKey(now))return 'breakfast';
  const hour=now.getHours();
  if(hour<11)return 'breakfast';
  if(hour<15)return 'lunch';
  if(hour<18)return 'snack';
  return 'dinner';
}
function dayGroups(day){
  return [...Object.entries(mealTimes),['','Sin clasificar']].map(([id,label])=>{
    const entries=day.entries.filter(e=>mealTime(e.mealTime)===id);
    if(!id&&!entries.length)return '';
    const energy=nutritionReading(entries,'kcal');
    const caption=energy.missing?(energy.value==null?'Calorías pendientes':unit(energy.value,'kcal')+' · parcial'):unit(energy.value,'kcal');
    return `<section class="fd-card fd-meal-group"><div class="panel-title"><h3>${label}${entries.length?`<small>${caption}</small>`:''}</h3>${id?ib('food-add','plus','Añadir a '+label.toLowerCase(),`data-meal-time="${id}"`):''}</div>
    ${entries.slice().reverse().map(e=>`<button type="button" class="food-row" data-act="food-entry" data-id="${esc(e.id)}"><span><strong>${esc(e.name)}</strong><small>${esc(portionLabel(e))}</small></span><b>${unit(nutrientAmount(e,'kcal'),'kcal')}</b>${ic('right',14)}</button>`).join('')}</section>`;
  }).join('');
}
const field = (name,label,value='',attrs='') => `<label class="field-label">${esc(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const action = (key, label, icon, extra='') => btn('food-'+key,label,icon,'button',extra);
const submit = (key,label) => `<button type="submit" class="button primary wide" data-act="food-${key}">${ic('check')}<span>${label}</span></button>`;
const unit = (n,u) => n==null?'Sin dato':num(n,1)+' '+u;
const details = totals => `<dl class="food-facts">${nutrients.map(([id,label,u])=>`<div><dt>${label}</dt><dd>${unit(totals[id],u)}</dd></div>`).join('')}</dl>`;
function nutrientAmount(entry,id) {
  const n=entry.nutrients?.[id];
  if(!Number.isFinite(n)||n<0||!Number.isFinite(entry.qty)||entry.qty<=0)return null;
  const scaled=entry.qty*n;
  return Number.isFinite(scaled)?scaled:null;
}
function nutritionReading(entries,id) {
  let value=0, missing=0;
  for(const entry of entries){
    const n=nutrientAmount(entry,id);
    if(n==null)missing++;
    else value+=n;
  }
  return {value:entries.length&&missing===entries.length||!Number.isFinite(value)?null:value,missing};
}
export function sumNutrition(entries) {
  const total={};
  for(const [id] of nutrients){
    const reading=nutritionReading(entries,id);
    total[id]=entries.length&&!reading.missing?reading.value:null;
  }
  return total;
}
const ringInfo = {
  partial:['Parcial','Hay comidas registradas. Falta confirmar el día para incluirlo en la media.'],
  green:['Verde','Hasta 100 kcal por encima de tu objetivo, incluidos los días por debajo de la meta.'],
  yellow:['Amarillo','Más de 100 y hasta 200 kcal por encima de tu objetivo.'],
  red:['Rojo','Más de 200 kcal por encima de tu objetivo.'],
  empty:['Punteado','No se registraron comidas ese día.'],
  unknown:['Gris continuo','Hay comidas registradas y falta una meta o un total de calorías para compararlas.']
};
export function foodRing(entries,goal) {
  if(!entries.length)return 'empty';
  const consumed=sumNutrition(entries).kcal;
  if(!Number.isFinite(consumed)||!Number.isFinite(goal))return 'unknown';
  const excess=consumed-goal;
  return excess<=100?'green':excess<=200?'yellow':'red';
}
function foodStreak(s,key) {
  const today=dayKey(new Date());
  let date=parseDay(key>today?today:key);
  if(dayKey(date)===today&&!diary(s,today).entries.length)date=addDays(date,-1);
  let days=0;
  while(diary(s,dayKey(date)).entries.length){days++;date=addDays(date,-1);}
  return days;
}
function ringLegend(){
  return `<p class="sheet-help">El anillo compara lo que registraste con la meta de calorías vigente para esa fecha.</p><ul class="fd-legend">${Object.entries(ringInfo).map(([key,[name,help]])=>`<li><i class="fd-ring fd-ring-${key}"></i><span><strong>${name}</strong><small>${help}</small></span></li>`).join('')}</ul>`;
}
function progress(value,target,label,u) {
  if(!Number.isFinite(value)||!Number.isFinite(target)||target<=0)return '';
  return `<progress class="fd-progress" max="100" value="${Math.min(100,100*value/target)}" aria-label="${label}" aria-valuetext="${unit(value,u)} de ${unit(target,u)}"></progress>`;
}
function goalDelta(value,target) {
  return Number.isFinite(value)&&Number.isFinite(target)?Number((target-value).toFixed(1)):null;
}
function goalMessage(delta,u) {
  if(delta===0)return 'Meta alcanzada';
  return delta>0?'Faltan '+unit(delta,u):unit(-delta,u)+' sobre la meta';
}
function calorieOverview(reading,goal,sessions,key){
  const consumed=reading.missing?null:reading.value;
  const remaining=goalDelta(consumed,goal.kcal);
  const hasBurn=sessions.some(w=>Number.isFinite(w.activeKcal)&&w.activeKcal>=0);
  const metric=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const headline=remaining!=null?`<p class="fd-energy-value"><strong>${num(Math.abs(remaining))}</strong> <span>kcal</span></p>
    <p class="fd-energy-status">${remaining===0?'Meta alcanzada':remaining<0?'Sobre tu meta':'Restantes de tu meta'}</p>`:
    `<p class="fd-energy-pending">${reading.missing?'Total de calorías pendiente':'Configura tu meta de calorías'}</p>`;
  const logged=reading.value==null?'Pendientes':unit(reading.value,'kcal')+(reading.missing?' · parcial':'');
  const exercise=hasBurn?unit(goal.knownBurn,'kcal')+(goal.burned==null?' · parcial':''):sessions.length?'Pendientes':'Sin sesión';
  return `<section class="fd-card calorie-overview" aria-labelledby="food-energy-title">
    <div class="panel-title"><h2 id="food-energy-title">Calorías del día</h2>${btn('profile-plan','Mi plan','target','fd-pill',`data-day="${key}"`)}</div>
    <div class="fd-energy-main" data-calorie-status="${remaining===0?'reached':remaining<0?'over':'normal'}">${headline}</div>
    ${progress(consumed,goal.kcal,'Calorías registradas','kcal')}
    <dl class="calorie-grid">${metric('Consumidas',logged)}${metric('Meta diaria',goal.kcal==null?'Sin meta':unit(goal.kcal,'kcal'))}${metric('Ejercicio',exercise)}</dl>
    ${reading.missing?btn('food-gaps','Completar calorías','edit','fd-link fd-gap-link','data-nutrient="kcal"'):''}
    ${btn('food-add','Añadir comida','plus','button primary wide')}</section>`;
}
function macroOverview(readings,goal,key,missing) {
  const rows=macros.map(([id,name,u])=>{
    const {value,missing}=readings[id], target=goal[id];
    const delta=goalDelta(value,target);
    const status=missing?'Faltan datos':delta==null?'Sin meta':goalMessage(delta,u);
    return `<div class="fd-macro" data-macro="${id}">
      <div class="fd-macro-line"><span>${id==='fat'?'Grasas':name}</span>
      <span>${value==null?'<small>Sin datos</small>':`<b>${unit(value,u)}</b>`}${target!=null?`<small> / ${unit(target,u)}</small>`:''}</span></div>
      ${missing?'':progress(value,target,name,u)}
      <p class="fd-macro-status">${missing&&value!=null?'Parcial · ':''}${status}</p></div>`;
  }).join('');
  return `<section class="fd-card fd-macros" aria-labelledby="food-macros-title">
    <div class="panel-title"><h2 id="food-macros-title">Macros</h2>${btn('profile-goals',key===dayKey(new Date())?'Editar metas':'Metas de hoy','edit','fd-link')}</div>
    <div class="fd-macro-list">${rows}</div>
    ${missing?`<div class="fd-macro-footer"><p>${missing} ${missing===1?'alimento con macros pendientes':'alimentos con macros pendientes'}</p>${btn('food-gaps','Completar macros','','fd-link','data-nutrient="macros"')}</div>`:''}</section>`;
}
function waterCard(day,goal,key,today){
  const water=day.water??null, target=goal.water>0?goal.water:null;
  const delta=goalDelta(water??0,target);
  const last=day.waterLast?.after===water?day.waterLast:null;
  return `<section class="fd-card fd-water" aria-labelledby="food-water-title">
    <div class="panel-title"><h2 id="food-water-title">${ic('water',20)}Agua</h2>${btn('food-water-total','Editar total','edit','fd-link')}</div>
    <div class="fd-water-reading">
      <p><strong data-water-total>${water==null?'Sin registro':num(water)}</strong>${water==null?'':' <span>ml</span>'}</p>
      <div class="fd-water-target">${target!=null?`<b>${delta<=0?'Meta alcanzada':goalMessage(delta,'ml')}</b>`:''}
      ${key!==today&&target!=null?`<small>Meta ${unit(target,'ml')}</small>`:btn('profile-goals',key!==today?'Meta de hoy':target!=null?'Meta '+unit(target,'ml'):'Fijar meta','','fd-link','data-focus="water"')}</div>
    </div>
    ${progress(water??0,target,'Agua registrada','ml')}
    <div class="fd-water-actions">
      ${waterSizes.map(ml=>btn('food-water-add','+'+ml+' ml','','fd-water-button',`data-ml="${ml}" data-day="${key}"`)).join('')}
      ${btn('food-water','Otra cantidad','','fd-water-button fd-water-custom')}</div>
    ${last?`<div class="fd-water-last"><span>Último registro · +${unit(last.ml,'ml')}</span>${btn('food-water-undo','Deshacer','undo','fd-link',`data-day="${key}" data-id="${esc(last.id)}"`)}</div>`:''}</section>`;
}
function energyBalance(day,consumed,goal,sessions){
  const total=goal.maintenance!=null && goal.burned!=null ? goal.maintenance+goal.burned : null;
  const diff=total!=null && day.entries.length && consumed!=null ? Math.round(total-consumed) : null;
  const row=(label,n)=>`<div><dt>${label}</dt><dd>${Number.isFinite(n)?num(Math.round(n),0)+' kcal':'Pendiente'}</dd></div>`;
  return `<details class="fd-card fd-balance"><summary>Ver balance y gasto total del día</summary><dl>
    ${row('Gasto sin ejercicio',goal.maintenance)}
    ${goal.rest!=null?`<div class="fd-rest"><dt>De los cuales, en reposo</dt><dd>${num(Math.round(goal.rest),0)} kcal</dd></div>`:''}
    ${row('Ejercicio registrado'+(goal.burned==null?' · parcial':''),goal.knownBurn)}
    ${row('Gasto total estimado · 24 h',total)}
    ${row('Comida registrada',consumed)}
    </dl><strong>${diff==null?(day.entries.length?'Balance pendiente':'Sin comidas registradas'):diff===0?'Gasto e ingesta iguales':num(Math.abs(diff),0)+' kcal '+(diff>0?'por debajo del gasto':'por encima del gasto')}</strong>
    ${diff!=null&&!day.complete?'<small>Provisional · diario de comida abierto</small>':''}
    ${sessions.length?`<details class="credits"><summary>Ver calorías por entrenamiento</summary>${sessions.map(w=>{
      const known=Number.isFinite(w.activeKcal)&&w.activeKcal>=0;
      const method=!known?'Calorías activas pendientes':w.kcalSource==='manual'||w.cardio?.manual!=null?'Valor introducido':w.kind==='cardio'?'Estimación por actividad (MET)':'Estimación según tiempo activo';
      return `<button class="food-row" data-act="record" data-id="${esc(w.id)}"><span><strong>${esc(w.name)}</strong><small>${method}</small></span><b>${known?num(w.activeKcal,0)+' kcal':'—'}</b>${ic('right',14)}</button>`;
    }).join('')}</details>`:''}</details>`;
}
export function foodPage(s,ui){
  const today=dayKey(new Date()), key=ui.foodDay||today, d=parseDay(key);
  const start=ui.foodStart?parseDay(ui.foodStart):addDays(d,-5);
  const calendar=weekCalendar({key,start,today,label:'Calendario de comidas',actions:['food-prev','food-today','food-next','food-day'],status:k=>{
    const record=diary(s,k), h=record.entries.length&&!record.complete?'partial':foodRing(record.entries,nutritionDay(s,k).kcal);
    return {ring:'fd-ring-'+h,label:ringInfo[h][1]};
  }});
  const day=diary(s,key),goal=nutritionDay(s,key),streak=foodStreak(s,key);
  const readings=Object.fromEntries(essentials.map(([id])=>[id,nutritionReading(day.entries,id)]));
  const missing=day.entries.filter(e=>macros.some(([id])=>nutrientAmount(e,id)==null)).length;
  const sessions=(s.history||[]).filter(w=>w.day===key);
  const steps=stepsDay(s,key);
  const actions=ib('food-legend','info','Colores del calendario')+btn('food-streak',num(streak,0),'fire','fd-pill fd-streak',`aria-label="Racha de comida de ${streak} días"`);
  return `<div class="food-layout">${pageHeading('Comida',{label:calendarDate(d),actions})}
  ${calendar}
  ${calorieOverview(readings.kcal,goal,sessions,key)}
  <div class="fd-overview-grid">${waterCard(day,goal,key,today)}${macroOverview(readings,goal,key,missing)}</div>
  <section class="food-log" aria-labelledby="food-log-title"><div class="panel-title"><div><h2 id="food-log-title">Comidas del día</h2><small class="fd-day-state">${day.entries.length?(day.complete?'Diario completo':'Diario parcial'):'Sin comidas registradas'}</small></div>${day.entries.length&&key<=today?touchToggle('data-act="food-complete"',!!day.complete,day.complete?'Reabrir día':'Completar día','check','day-check'):''}</div>
    <div class="fd-meal-grid">${dayGroups(day)}</div></section>
  <div class="fd-more">
    ${energyBalance(day,readings.kcal.missing||!day.entries.length?null:readings.kcal.value,goal,sessions)}
    <details class="fd-card fd-balance"><summary>Nutrientes, pasos y peso</summary>
      <div class="fd-extra-actions">
      ${btn('food-facts','Todos los nutrientes','layers','button')}
      ${btn('steps-open',steps==null?'Registrar pasos':num(steps,0)+' pasos','train','button',`data-day="${key}"`)}
      ${btn('profile-measures','Peso e IMC','list','button',`data-day="${key}"`)}</div>
      ${goal.reason?`<p class="form-help">${esc(goal.reason)}</p>`:''}
    </details>
  </div>
  </div>`;
}
function nutritionFields(definitions,values={},requireEnergy=false){
  return `<div class="food-inputs">${definitions.map(([id,label,u])=>field(id,label+' ('+u+')',values?.[id]??'',
    'inputmode="decimal" '+(id==='kcal'&&requireEnergy?'required':''))).join('')}</div>`;
}
function foodForm(barcode='',f={}){
  return `<form id="food-editor" data-id="${esc(f.id||'')}">
   <details class="credits food-label-tools"><summary>${ic('camera',16)} Leer etiqueta con una foto</summary>${labelControls()}</details>
   ${field('name','Nombre del alimento',f.name||'','maxlength="100" required')}
   ${basisFields(f)}
   <h3>Valores para esa cantidad</h3>${nutritionFields(essentials,f.nutrients,true)}
   <details class="credits"><summary>Más nutrientes</summary>${nutritionFields(nutrients.slice(4),f.nutrients)}</details>
   <details class="credits" ${barcode?'open':''}><summary>Datos del envase</summary>${field('pack','Número de raciones en el envase',f.pack??'','inputmode="decimal"')}${field('barcode','Código de barras',f.barcode||barcode,'inputmode="numeric" maxlength="32"')}</details>
   ${submit('save',f.id?'Guardar alimento':'Guardar y elegir porción')}</form>`;
}
function quickFoodForm(time){
  return `<form id="food-quick-form">
    ${mealPicker(time)}
    ${field('name','Nombre de lo que comiste','','maxlength="100" required')}
    <p class="form-help">Introduce los valores de la cantidad que comiste. Los macros son opcionales.</p>
    ${nutritionFields(essentials,{},true)}
    ${submit('quick-save','Registrar comida')}</form>`;
}
function recentFoods(s,key){
  const days=library(s).days, recent=new Map();
  for(const date of Object.keys(days).filter(day=>day<=key).sort().reverse()){
    for(const entry of days[date].entries.slice().reverse()){
      if(entry.source&&!recent.has(entry.source))recent.set(entry.source,entry);
    }
  }
  return recent;
}
function libraryRows(items,kind,recent){
  const order=new Map([...recent.keys()].map((id,i)=>[id,i]));
  return [...items].sort((a,b)=>(order.get(a.id)??Infinity)-(order.get(b.id)??Infinity)||a.name.localeCompare(b.name,'es'))
    .map(f=>`<div class="food-library-line" data-food-search="${esc(f.name+' '+(f.barcode||''))}">
      <button type="button" class="food-row" data-act="food-portion" data-id="${esc(f.id)}" data-kind="${kind}"><span><strong>${esc(f.name)}</strong><small>${esc(f.serving||'1 ración')} · ${unit(f.nutrients?.kcal,'kcal')}</small></span>${ic('plus',18)}</button>
      ${ib('food-edit-source','edit','Editar '+f.name,`data-kind="${kind}" data-id="${esc(f.id)}"`)}
      </div>`).join('');
}
function openDirectory(api,key,time){
  const day=shortDate(parseDay(key)), db=library(api.state), recent=recentFoods(api.state,key);
  api.ui.mealTime=mealTime(time)||defaultMeal(key);
  const options=Object.entries(mealTimes).map(([id,label])=>`<label><input type="radio" name="food-meal-choice" value="${id}" ${id===api.ui.mealTime?'checked':''}><span>${label}</span></label>`).join('');
  const groups=[['foods','Alimentos guardados'],['meals','Mis combinaciones']].filter(([kind])=>db[kind].length);
  api.open('Añadir comida',`<div class="food-picker">
    <fieldset class="food-meal-picker"><legend>Registrar en <small>${day}</small></legend><div>${options}</div></fieldset>
    <div class="food-search-row"><label class="search-field">${ic('search')}<input type="search" id="food-search" placeholder="Buscar alimento" aria-label="Buscar en mi biblioteca"></label>
    ${ib('food-scan','camera','Escanear código de barras')}</div>
    <div class="food-commands food-picker-tools">
      ${action('new','Crear alimento','plus')}${action('quick','Registro rápido','play')}${action('recipe','Combinación','layers')}
    </div>
    ${groups.map(([kind,title])=>`<section class="food-directory" data-food-section><h3>${title}</h3>${libraryRows(db[kind],kind,recent)}</section>`).join('')}
    ${groups.length?'':'<p class="food-picker-empty">Crea un alimento para reutilizarlo o usa Registro rápido para anotarlo una vez.</p>'}
    <p id="food-no-results" class="food-picker-empty" role="status" hidden>Sin coincidencias en tu biblioteca.</p></div>`);
  const picker=document.querySelector('.food-picker');
  const search=picker.querySelector('#food-search');
  const normal=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
  picker.querySelector('.food-meal-picker').onchange=event=>{api.ui.mealTime=mealTime(event.target.value);};
  search.oninput=()=>{
    const query=normal(search.value);
    let found=false;
    for(const section of picker.querySelectorAll('[data-food-section]')){
      let matches=0;
      for(const row of section.querySelectorAll('[data-food-search]')){
        row.hidden=!normal(row.dataset.foodSearch).includes(query);
        if(!row.hidden)matches++;
      }
      section.hidden=matches===0;
      if(matches)found=true;
    }
    picker.querySelector('#food-no-results').hidden=!query||found||!groups.length;
  };
}
function portion(f,kind,time,entry=null,recent=null){
  const editSource=!entry?btn('food-edit-source',kind==='meals'?'Editar combinación':'Editar alimento','edit','button',
    `data-kind="${kind}" data-id="${esc(f.id)}"`):'';
  return `<form id="food-portion" data-id="${esc(f.id)}" data-kind="${kind}" data-edit="${entry?'1':''}">
   ${entry?field('entryName','Nombre',entry.name,'required maxlength="100"'):''}${mealPicker(entry?entry.mealTime:time)}
   ${portionFields(f,entry,recent)}<details class="credits"><summary>Valores de referencia</summary><p>${esc(f.serving||'1 ración')}</p>${details(f.nutrients||{})}${editSource}</details>
   ${submit('log',entry?'Guardar cambios':'Registrar en el día')}</form>
   <div class="food-portion-tools">${entry?
   btn('food-entry-nutrients','Editar calorías y macros','edit','button wide',`data-id="${esc(f.id)}"`)+
   btn('food-remove','Quitar de este día','trash','text-danger wide',`data-id="${esc(f.id)}"`):
   btn('food-add','Volver a la biblioteca','','button wide',`data-meal-time="${mealTime(time)}"`)}</div>`;
}
function recipe(db,existing={}){
  if(!db.foods.length)return '<p class="form-help">Guarda un alimento para usarlo como ingrediente.</p>'+action('new','Crear alimento','plus');
  const servings=existing.yield??1, measure=existing.measureUnit||(existing.grams>0?'grams':'servings');
  const total=servings*(existing.measureAmount??(measure==='grams'?existing.grams:1));
  return `<form id="food-recipe" data-id="${esc(existing.id||'')}">${field('name','Nombre de la comida',existing.name||'','maxlength="100" required')}
  <div class="food-inputs">${field('recipeTotal','Cantidad final preparada',Number(total.toPrecision(12)),'inputmode="decimal" required')}
  <label class="field-label">Medida<select name="recipeUnit">${Object.entries({servings:'Raciones',grams:'Gramos (g)',ml:'Mililitros (ml)',units:'Unidades'}).map(([id,name])=>`<option value="${id}" ${id===measure?'selected':''}>${name}</option>`).join('')}</select></label></div>
  <div data-recipe-servings ${measure==='servings'?'hidden':''}>${field('yield','Raciones en que divides la preparación',servings,'inputmode="decimal"')}</div><h3>Ingredientes</h3>
  ${db.foods.map(f=>ingredientFields(f,existing.parts?.find(p=>p.id===f.id)?.qty)).join('')}${submit('save-recipe','Guardar combinación')}</form>`;
}
if(typeof document!=='undefined')document.addEventListener('change',({target})=>{
  if(target.name==='recipeUnit'&&target.form?.id==='food-recipe'){
    target.form.querySelector('[data-recipe-servings]').hidden=target.value==='servings';
  }
});
const numberValue=v=> { const str=String(v??'').trim().replace(',','.'); if(!str)return null; return /^\d+(?:\.\d+)?$/.test(str)&&Number.isFinite(+str)?+str:NaN; };
function readForm(id){const form=document.getElementById(id);if(!form?.reportValidity())return null;return new FormData(form);}
function validate(n,positive=false){return n!=null&&Number.isFinite(n)&&(positive?n>0:n>=0);}
async function changeFood(api,edit){
  await api.change(s=>{s.food??=emptyLibrary();edit(s.food);});
}
function makeDay(db,k){return db.days[k]??=(emptyDay());}
function readNutrients(data,definitions,requireEnergy,api){
  const values={};
  for(const [id,name] of definitions){
    const n=numberValue(data.get(id));
    if((id==='kcal'&&requireEnergy||n!=null)&&!validate(n)){
      api.toast('Revisa el valor de '+name.toLowerCase()+'.');
      return null;
    }
    values[id]=n;
  }
  return values;
}
function showNutritionGaps(api,key,nutrient){
  const isEnergy=nutrient==='kcal', fields=isEnergy?[essentials[0]]:macros;
  const rows=diary(api.state,key).entries.map(e=>{
    const missing=fields.filter(([id])=>nutrientAmount(e,id)==null);
    if(!missing.length)return '';
    const label=mealTimes[mealTime(e.mealTime)]||'Sin clasificar';
    return `<button type="button" class="food-row" data-act="food-entry-nutrients" data-id="${esc(e.id)}" data-back="${isEnergy?'kcal':'macros'}">
      <span><strong>${esc(e.name)}</strong><small>${label} · ${missing.map(([,name])=>name).join(', ')}</small></span>${ic('edit',17)}</button>`;
  }).filter(Boolean);
  if(!rows.length)return false;
  api.open(isEnergy?'Completar calorías':'Completar macros',`<p class="sheet-help">Elige un alimento del ${shortDate(parseDay(key))} para añadir los valores que faltan.</p><div class="food-gaps">${rows.join('')}</div>`);
  return true;
}
function entryNutritionForm(entry,back){
  return `<form id="food-entry-nutrients" data-id="${esc(entry.id)}" data-back="${esc(back||'')}">
    <h3>${esc(entry.name)}</h3>
    <p class="sheet-help">Introduce los valores por ${esc(entry.serving||'1 ración')}. Tanda los ajusta a la porción de este registro.</p>
    ${nutritionFields(essentials,entry.nutrients)}
    <p class="form-help">Deja en blanco los valores que desconoces.</p>
    ${submit('entry-nutrients-save','Guardar en el diario')}</form>`;
}
function openWater(api,key,total){
  const day=diary(api.state,key);
  api.open(total?'Editar total de agua':'Añadir agua',
    `<form id="food-water" data-day="${key}" data-mode="${total?'total':'add'}">
    <p class="sheet-help">${shortDate(parseDay(key))}${day.water==null?'':' · '+unit(day.water,'ml')+' registrados'}</p>
    ${field('ml',total?'Total del día (ml)':'Cantidad que bebiste (ml)',total?day.water??'':'','inputmode="decimal" required')}
    ${submit('save-water',total?'Guardar total':'Añadir agua')}</form>`);
}
async function updateWater(api,key,mode,ml,id) {
  let madeChange=false;
  await changeFood(api,lib=>{
    const current=lib.days[key];
    if(mode==='undo'){
      if(!id||current?.waterLast?.id!==id||current.waterLast.after!==current.water)return;
      current.water=current.waterLast.before;
      delete current.waterLast;
    }else if(mode==='total'){
      const day=makeDay(lib,key);
      day.water=ml;
      delete day.waterLast;
    }else{
      const before=current?.water??null, value=(before??0)+ml;
      if(!Number.isFinite(value))return;
      const day=makeDay(lib,key);
      day.water=value;
      day.waterLast={id:uid(),before,ml,after:value};
    }
    madeChange=true;
  });
  return madeChange;
}
let decoderLoading;
async function scanImage(file){
  if(!window.ZXing){
    if(!decoderLoading)decoderLoading=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='./assets/scanner/zxing.min.js';
      script.onload=resolve;script.onerror=()=>{decoderLoading=null;reject(new Error('No se pudo abrir el lector.'));};document.head.append(script);
    });
    await decoderLoading;
  }
  const url=URL.createObjectURL(file);
  try{
    const image=new Image();image.src=url;await image.decode();
    const scale=Math.min(1,2400/Math.max(image.naturalWidth,image.naturalHeight));
    const canvas=document.createElement('canvas');
    const w=canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    const h=canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(image,0,0,w,h);
    const rgba=ctx.getImageData(0,0,w,h).data,gray=new Uint8ClampedArray(w*h);
    for(let i=0;i<gray.length;i++)gray[i]=(rgba[i*4]+2*rgba[i*4+1]+rgba[i*4+2])/4;
    return decodeBarcode(window.ZXing,gray,w,h);
  }finally{URL.revokeObjectURL(url);}
}
function lookup(code,api,key){
  const barcode=code.trim();
  if(!/^\d{6,32}$/.test(barcode)){api.toast('Introduce el código numérico del envase.');return;}
  const food=library(api.state).foods.find(f=>f.barcode===barcode);
  if(food){api.open(food.name,portion(food,'foods',api.ui.mealTime,null,recentFoods(api.state,key).get(food.id)));return;}
  api.open('Alimento nuevo',`<p class="sheet-help">El código ${esc(barcode)} aún no está en tu biblioteca. Añade los valores de la etiqueta.</p>`+foodForm(barcode));
}
export async function foodAction(act,button,api){
  const key=api.ui.foodDay||dayKey(new Date()),db=library(api.state);
  const kind=button.dataset.kind==='meals'?'meals':'foods';
  switch(act){
    case 'food-day': case 'food-prev': case 'food-next': case 'food-today':{
      const start=api.ui.foodStart?parseDay(api.ui.foodStart):addDays(parseDay(key),-5), offset=act==='food-prev'?-7:7;
      api.ui.foodDay=act==='food-day'?button.dataset.day:act==='food-today'?dayKey(new Date()):dayKey(addDays(parseDay(key),offset));
      api.ui.foodStart=dayKey(act==='food-today'?addDays(new Date(),-5):act==='food-day'?start:addDays(start,offset));
      api.render();return;
    }
    case 'food-complete':{
      const complete=button.checked;
      await changeFood(api,lib=>{const d=makeDay(lib,key);if(key<=dayKey(new Date())&&d.entries.length)d.complete=complete;});
      api.render();return;
    }
    case 'food-legend':api.open('Colores de los anillos',ringLegend());return;
    case 'food-streak':{
      const n=foodStreak(api.state,key);
      api.open('Racha de alimentación',`<p class="sheet-help">${n} ${n===1?'día consecutivo':'días consecutivos'} con comidas registradas. Cada fecha con al menos una comida suma un día. Si hoy todavía no has registrado comidas, la racha de ayer sigue activa hasta terminar el día.</p>`);return;
    }
    case 'food-facts':{
      const values=sumNutrition(diary(api.state,key).entries), targets=nutritionDay(api.state,key);
      api.open('Nutrientes del día',`<p class="sheet-help">${shortDate(parseDay(key))} · Cantidades registradas y objetivos diarios.</p><dl class="food-facts">${nutrients.map(([id,label,u])=>`<div><dt>${label}</dt><dd>${unit(values[id],u)}${Number.isFinite(targets[id])?`<small>Objetivo de ${unit(targets[id],u)}</small>`:''}</dd></div>`).join('')}</dl>`);return;
    }
    case 'food-add':openDirectory(api,key,button.dataset.mealTime);return;
    case 'food-gaps':showNutritionGaps(api,key,button.dataset.nutrient);return;
    case 'food-entry-nutrients':{
      const e=diary(api.state,key).entries.find(e=>e.id===button.dataset.id);
      if(e)api.open('Calorías y macros',entryNutritionForm(e,button.dataset.back));
      return;
    }
    case 'food-entry-nutrients-save':{
      const form=document.getElementById('food-entry-nutrients'), data=readForm('food-entry-nutrients');
      if(!data)return;
      const values=readNutrients(data,essentials,false,api);
      if(!values)return;
      const {id,back}=form.dataset;
      const edited=essentials.filter(([id])=>numberValue(form.elements[id].defaultValue)!==values[id]);
      let found=false;
      await changeFood(api,lib=>{
        const day=lib.days[key], entry=day?.entries.find(e=>e.id===id);
        if(!entry)return;
        found=true;
        if(!edited.length)return;
        entry.nutrients??={};
        for(const [id] of edited)entry.nutrients[id]=values[id];
        day.complete=false;
      });
      api.render();
      if(back&&showNutritionGaps(api,key,back))return;
      api.close();api.toast(found?'Valores del diario guardados.':'Este alimento ya no está en el diario.');return;
    }
    case 'food-label':scanLabelIntoForm(button,nutrients);return;
    case 'food-new':api.open('Nuevo alimento',foodForm());return;
    case 'food-quick':api.open('Registro rápido',quickFoodForm(api.ui.mealTime));return;
    case 'food-quick-save':{
      const data=readForm('food-quick-form');if(!data)return;
      const name=data.get('name').trim(), time=mealTime(data.get('mealTime'));
      if(!name||!time){api.toast('Indica el alimento y la comida del día.');return;}
      const values=readNutrients(data,essentials,true,api);if(!values)return;
      await changeFood(api,lib=>{
        const day=makeDay(lib,key);
        day.entries.push({id:uid(),name,mealTime:time,qty:1,serving:'1 ración',measureUnit:'servings',measureAmount:1,
          amount:1,amountUnit:'servings',nutrients:values});
        day.complete=false;
      });
      api.close();api.render();api.pulse();api.toast('Comida registrada.');return;
    }
    case 'food-portion':{
      const f=db[kind].find(x=>x.id===button.dataset.id);
      if(f)api.open(f.name,portion(f,kind,api.ui.mealTime,null,recentFoods(api.state,key).get(f.id)));
      return;
    }
    case 'food-edit-source':{
      const f=db[kind].find(x=>x.id===button.dataset.id);if(f)api.open(kind==='meals'?'Editar combinación':'Editar alimento',kind==='meals'?recipe(db,f):foodForm('',f));return;
    }
    case 'food-save':{
      const data=readForm('food-editor');if(!data)return;
      const editId=document.getElementById('food-editor').dataset.id, old=db.foods.find(f=>f.id===editId);
      const basis=readBasis(data,old||{});
      const name=data.get('name').trim(), barcode=data.get('barcode').trim(), pack=numberValue(data.get('pack'));
      if(!name||!basis||(pack!==null&&!validate(pack,true))||(barcode&&!/^\d{6,32}$/.test(barcode))){api.toast('Revisa el nombre, la cantidad de referencia y los datos del envase.');return;}
      const values=readNutrients(data,nutrients,true,api);if(!values)return;
      const food={...old,...basis,id:editId||uid(),name,barcode,pack,nutrients:values};
      let duplicate=false;
      await changeFood(api,lib=>{
        duplicate=!!barcode&&lib.foods.some(f=>f.id!==food.id&&f.barcode===barcode);
        if(!duplicate){if(editId)lib.foods=lib.foods.map(f=>f.id===editId?food:f);else lib.foods.push(food);}
      });
      if(duplicate){api.toast('Ya hay un alimento con ese código. Búscalo en tu biblioteca.');return;}
      api.render();api.open(name,portion(food,'foods',api.ui.mealTime,null,recentFoods(api.state,key).get(food.id)));return;
    }
    case 'food-log':{
      const form=document.getElementById('food-portion'),data=readForm('food-portion');if(!data)return;
      const id=form.dataset.id, group=form.dataset.kind,editing=form.dataset.edit==='1',time=mealTime(data.get('mealTime'));
      const source=editing?diary(api.state,key).entries.find(e=>e.id===id):db[group].find(f=>f.id===id);
      if(!source)return;
      const quantity=readPortion(data,source),name=editing?String(data.get('entryName')||'').trim():source.name;
      if(!time||!quantity||!name){api.toast('Revisa la comida, el nombre y la cantidad.');return;}
      const updated={...quantity,mealTime:time,name};
      await changeFood(api,lib=>{
        const day=makeDay(lib,key);
        if(editing){
          const entry=day.entries.find(e=>e.id===id);if(!entry)return;
          const referenceGrams=gramsPerServing(entry);
          Object.assign(entry,updated,{referenceGrams});
        }else{
          day.entries.push({...updated,id:uid(),source:id,serving:source.serving,measureUnit:source.measureUnit,measureAmount:source.measureAmount,referenceGrams:gramsPerServing(source),nutrients:{...source.nutrients}});
        }
        day.complete=false;
      });
      api.close();api.render();api.pulse();api.toast(editing?'Comida actualizada.':'Comida registrada.');return;
    }
    case 'food-recipe':api.open('Nueva combinación',recipe(db));return;
    case 'food-save-recipe':{
      const data=readForm('food-recipe');if(!data)return;
      const total=numberValue(data.get('recipeTotal')),measureUnit=data.get('recipeUnit');
      const yieldCount=measureUnit==='servings'?total:numberValue(data.get('yield'))??1,name=data.get('name').trim(),parts=[];
      if(!name||!['servings','grams','ml','units'].includes(measureUnit)||!validate(total,true)||!validate(yieldCount,true)){api.toast('Revisa el nombre y la cantidad final de la preparación.');return;}
      for(const f of db.foods){
        const qty=readIngredient(data,f);
        if(qty===null||qty===0)continue;
        if(!validate(qty,true)){api.toast('Revisa la cantidad de '+f.name+'.');return;}
        parts.push({id:f.id,name:f.name,qty,nutrients:f.nutrients});
      }
      if(!parts.length){api.toast('Añade al menos un ingrediente.');return;}
      const values=sumNutrition(parts);
      for(const [id] of nutrients)if(values[id]!=null)values[id]/=yieldCount;
      const editId=document.getElementById('food-recipe').dataset.id;
      const measureAmount=total/yieldCount, serving=measureUnit==='servings'?'1 ración de la preparación':portionLabel({amount:measureAmount,amountUnit:measureUnit});
      const meal={id:editId||uid(),measureUnit,measureAmount,grams:measureUnit==='grams'?measureAmount:null,name,yield:yieldCount,serving,parts:parts.map(({id,name,qty})=>({id,name,qty})),nutrients:values};
      await changeFood(api,lib=>{if(editId)lib.meals=lib.meals.map(m=>m.id===editId?meal:m);else lib.meals.push(meal);});api.render();api.open(name,portion(meal,'meals',api.ui.mealTime));return;
    }
    case 'food-scan':{
      api.open('Escanear alimento',`<p class="sheet-help">Fotografía el código de barras completo y enfocado. Se buscará en tus alimentos guardados.</p><label class="progress-photo"><span>${ic('camera')} Fotografiar código</span><input id="food-scan-file" type="file" accept="image/*" capture="environment"></label><label class="progress-photo"><span>${ic('photo')} Elegir foto guardada</span><input id="food-scan-gallery" type="file" accept="image/*"></label><p id="food-scan-result" role="status" class="form-help"></p><form id="food-code">${field('code','Escribir código de barras','','inputmode="numeric" required')}${submit('lookup','Buscar código')}</form>`);
      const input=document.getElementById('food-scan-file'),result=document.getElementById('food-scan-result');
      const gallery=document.getElementById('food-scan-gallery'),digits=document.querySelector('#food-code [name="code"]');
      input.onchange=gallery.onchange=async event=>{
        const picker=event.currentTarget,file=picker.files[0];
        if(!file)return;digits.value='';input.disabled=gallery.disabled=true;result.textContent='Leyendo código…';
        try{const code=await scanImage(file);if(result.isConnected){digits.value=code;result.textContent='Compara estos números con el envase y toca Buscar código.';}}
        catch{result.textContent='No se pudo leer. Prueba otra foto o escribe los números del código.';}
        picker.value='';input.disabled=gallery.disabled=false;
      };return;
    }
    case 'food-lookup':{const data=readForm('food-code');if(data)lookup(data.get('code'),api,key);return;}
    case 'food-water':case 'food-water-total':openWater(api,key,act==='food-water-total');return;
    case 'food-water-add':case 'food-water-undo':{
      const {day,id}=button.dataset, ml=Number(button.dataset.ml);
      const undo=act==='food-water-undo', hadFocus=document.activeElement===button;
      if(!day||!undo&&!waterSizes.includes(ml))return;
      const changed=await updateWater(api,day,undo?'undo':'add',ml,id);
      api.render();
      if(hadFocus&&day===(api.ui.foodDay||dayKey(new Date()))){
        document.querySelector(undo?'[data-act="food-water-add"]':`[data-act="food-water-add"][data-ml="${ml}"]`)?.focus({preventScroll:true});
      }
      if(changed)api.pulse();
      api.toast(undo?(changed?'Agua deshecha.':'Ese registro de agua ya cambió.'):changed?'Añadiste '+unit(ml,'ml')+' de agua.':'Revisa el total de agua.');
      return;
    }
    case 'food-save-water':{
      const data=readForm('food-water');if(!data)return;
      const {day,mode}=document.getElementById('food-water').dataset;
      const ml=numberValue(data.get('ml'));
      if(!validate(ml,mode==='add')){api.toast('Indica una cantidad válida en mililitros.');return;}
      if(!await updateWater(api,day,mode,ml)){api.toast('Revisa el total de agua.');return;}
      api.close();api.render();api.pulse();api.toast(mode==='add'?'Añadiste '+unit(ml,'ml')+' de agua.':'Total de agua actualizado.');return;
    }
    case 'food-entry':{
      const e=diary(api.state,key).entries.find(x=>x.id===button.dataset.id);if(!e)return;
      const kind=['meals','foods'].find(k=>db[k].some(f=>f.id===e.source));
      const edit=kind?btn('food-edit-source',kind==='meals'?'Editar combinación guardada':'Editar alimento guardado','edit','button wide',`data-kind="${kind}" data-id="${esc(e.source)}"`):'';
      api.open('Editar comida',portion(e,'entries',e.mealTime,e)+edit);return;
    }
    case 'food-remove':{
      await changeFood(api,lib=>{const d=makeDay(lib,key);d.complete=false;d.entries=d.entries.filter(x=>x.id!==button.dataset.id);});api.close();api.render();return;
    }
  }
}
