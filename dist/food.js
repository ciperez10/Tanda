import {calendarState,weekCalendar} from './week-calendar.js';
import {isGTIN,maxQRLength,productCode,sameBarcode,scanCodePhoto} from './barcode.js';
import {codeCameraControls,setupCodeCamera} from './barcode-live.js';
import {dayKey, parseDay, addDays, plural, shortDate, num, uid} from './model.js';
import {btn, ib, esc, ic, pageHeading, touchToggle} from './ui.js';
import {nutritionDay} from './profile.js';
import {dayBalanceReading,energyDifference,estimatedExpenditure} from './day-energy.js';
import {labelControls,scanLabelIntoForm} from './label-ocr.js';
import {beginLabelReview,readEditorLabel,renderLabelReview,setupLabelEditor} from './label-review.js';
import {nutritionLabel,nutrientById,nutrientGroups,nutrientInput,nutrients,primaryNutrients as essentials} from './nutrition-label.js';
import {lookupProduct} from './open-food-facts.js';
import {foodImportControls,setupFoodImport} from './food-import.js';
import {basisFields,readBasis,portionFields,readPortion,portionLabel,gramsPerServing,ingredientFields,readIngredient} from './food-units.js';
import {waterLog,waterTotal} from './water-log.js';
export {gramsPerServing,nutrients};
const macros = essentials.slice(1).map(([id,name,u])=>[id,id==='fat'?'Grasas':name,u]);
const featuredNutrients = ['fiber','sugar','sodium'];
const waterSizes = [250,500];
const emptyLibrary = () => ({foods:[], meals:[], days:{}});
const emptyDay = () => ({water:null, entries:[]});
const library = s => s.food || emptyLibrary();
const diary = (s,key) => library(s).days[key] || emptyDay();
const mealTimes = {breakfast:'Desayuno',lunch:'Almuerzo',dinner:'Cena',snack:'Merienda'};
const mealIcons = {breakfast:'sunrise',lunch:'sun',dinner:'moon',snack:'cup'};
const mealTime = value => Object.hasOwn(mealTimes,value)?value:'';
const importedMealTime = (meal,fallback) => mealTime(meal)||Object.keys(mealTimes).find(id=>mealTimes[id].toLowerCase()===meal)||fallback;
function mealSelect(value){
  return `<select name="mealTime" required>${!mealTime(value)?'<option value="">Elegir comida</option>':''}${Object.entries(mealTimes).map(([id,label])=>`<option value="${id}" ${value===id?'selected':''}>${label}</option>`).join('')}</select>`;
}
function mealPicker(value){
  return `<label class="form-line">Comida del día${mealSelect(value)}</label>`;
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
  const groups=[...Object.entries(mealTimes),['','Sin clasificar']].map(([id,label])=>
    ({id,label,entries:day.entries.filter(e=>mealTime(e.mealTime)===id)}));
  const logged=groups.filter(group=>group.entries.length).map(({id,label,entries})=>{
    const {value,missing}=nutritionReading(entries,'kcal');
    const total=entries.length>1?`<small class="fd-meal-total">${value==null?'Calorías pendientes':unit(value,'kcal')+(missing?' · parcial':'')}</small>`:'';
    const titleId='food-meal-'+(id||'other');
    return `<section class="fd-card fd-meal-group" data-meal="${id||'other'}" aria-labelledby="${titleId}">
      <header class="fd-meal-head"><span class="fd-meal-symbol">${ic(mealIcons[id]||'meal',19)}</span>
        <div class="fd-meal-title"><h3 id="${titleId}">${label}</h3>${total}</div>
        ${id?ib('food-add','plus','Añadir alimento · '+label,`data-meal-time="${id}"`):''}
      </header>
      <div class="fd-meal-items">${entries.slice().reverse().map(e=>`<button type="button" class="food-row" data-act="food-entry" data-id="${esc(e.id)}"><span><strong>${esc(e.name)}</strong><small>${esc(portionLabel(e))}</small></span><b>${unit(nutrientAmount(e,'kcal'),'kcal')}</b>${ic('right',14)}</button>`).join('')}</div>
    </section>`;
  }).join('');
  const shortcuts=groups.filter(({id,entries})=>id&&!entries.length).map(({id,label})=>
    btn('food-add',label,'plus','fd-meal-shortcut',`data-meal-time="${id}" aria-label="Añadir alimento · ${label}"`)).join('');
  return `${logged?`<div class="fd-meal-list">${logged}</div>`:''}
    ${shortcuts?`<div class="fd-meal-shortcuts">${shortcuts}</div>`:''}`;
}
const field = (name,label,value='',attrs='') => `<label class="field-label">${esc(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const action = (key, label, icon, extra='') => btn('food-'+key,label,icon,'button',extra);
const submit = (key,label) => `<button type="submit" class="button primary wide" data-act="food-${key}">${ic('check')}<span>${label}</span></button>`;
const unit = (n,u,digits=1) => n==null?'Sin dato':num(n,digits)+' '+u;
function nutrientAmount(entry,id) {
  const n=entry.nutrients?.[id];
  if(!Number.isFinite(n)||n<0||!Number.isFinite(entry.qty)||entry.qty<=0)return null;
  const scaled=entry.qty*n;
  return Number.isFinite(scaled)?scaled:null;
}
export function nutritionReading(entries,id) {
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
const calendarInfo = {
  partial:['Azul','Hay comidas registradas. Falta confirmar el día para incluirlo en la media.'],
  green:['Verde','Hasta 100 kcal por encima de tu objetivo, incluidos los días por debajo de la meta.'],
  yellow:['Amarillo','Más de 100 y hasta 200 kcal por encima de tu objetivo.'],
  red:['Rojo','Más de 200 kcal por encima de tu objetivo.'],
  empty:['Sin punto','Todavía no hay registros de comida ni agua.'],
  unknown:['Gris','Hay agua o comidas registradas, con datos pendientes para comparar con la meta.']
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
function foodCalendarLegend(){
  return `<p class="sheet-help">El punto marca un día con registros. Su color indica el estado del diario y de la meta de calorías.</p><ul class="fd-legend">${Object.entries(calendarInfo).map(([key,[name,help]])=>`<li><i class="calendar-dot calendar-dot-${key}" aria-hidden="true"></i><span><strong>${name}</strong><small>${help}</small></span></li>`).join('')}</ul>`;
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
function calorieOverview(reading,goal,key,day){
  const consumed=reading.missing?null:reading.value;
  const remaining=goalDelta(consumed,goal.kcal);
  const hasFood=day.entries.length>0;
  const amount=(label,value)=>`<p class="fd-energy-value"><span class="fd-energy-prefix">${label}</span>
    <strong>${num(value)}</strong> <span class="fd-energy-unit">kcal</span></p>`;
  let headline, caption='';
  if(consumed==null){
    headline='<p class="fd-energy-pending">Faltan calorías por registrar</p>';
    if(reading.value!=null)caption=unit(reading.value,'kcal')+' registradas';
  }else if(remaining!=null){
    headline=remaining===0?'<p class="fd-energy-pending">Meta alcanzada</p>':
      amount(remaining<0?'Sobre tu meta':'Te quedan',Math.abs(remaining));
    caption=`${num(consumed)} de ${num(goal.kcal)} kcal consumidas`;
  }else{
    headline=hasFood?amount('Consumidas',consumed):'<p class="fd-energy-pending">Sin comidas registradas</p>';
  }
  return `<section class="fd-card calorie-overview" aria-labelledby="food-energy-title">
    <div class="panel-title"><h2 id="food-energy-title">Calorías del día</h2>${btn('profile-plan','Mi plan','target','fd-pill',`data-day="${key}"`)}</div>
    <div class="fd-energy-main" data-calorie-status="${remaining===0?'reached':remaining<0?'over':'normal'}">${headline}
      ${progress(consumed,goal.kcal,'Calorías registradas','kcal')}${caption?`<p class="fd-energy-caption">${caption}</p>`:''}</div>
    ${reading.missing?btn('food-gaps','Completar calorías','edit','fd-link fd-gap-link','data-nutrient="kcal"'):''}
    ${btn('food-add','Añadir comida','plus','button primary wide')}
    ${hasFood?energyBalance(day,consumed,goal):''}</section>`;
}
function macroOverview(readings,goal,incomplete) {
  const rows=macros.map(([id,name,u])=>{
    const {value,missing}=readings[id], target=goal[id];
    const delta=goalDelta(value,target);
    const status=missing?(value==null?'Sin dato':unit(value,u)+' · parcial'):delta==null?unit(value,u):goalMessage(delta,u);
    return `<div class="fd-macro" data-macro="${id}">
      <strong>${name}</strong><span>${status}</span>
      ${missing?'':progress(value,target,name,u)}</div>`;
  }).join('');
  return `<section class="fd-card fd-macros" aria-labelledby="food-macros-title">
    <div class="panel-title"><h2 id="food-macros-title">Macros</h2>${btn('food-macro-details','Detalle','list','fd-link','aria-label="Detalle de macros"')}</div>
    <div class="fd-macro-list">${rows}</div>
    ${incomplete?btn('food-gaps','Completar macros','edit','fd-link fd-macro-complete','data-nutrient="macros"'):''}</section>`;
}
function nutrientOverview(entries,goal){
  const row=([id,name,u])=>{
    const reading=nutritionReading(entries,id), value=entries.length?reading.value:null;
    const target=Number.isFinite(goal[id])?goal[id]:null;
    if(value==null&&target==null)return '';
    const notes=[value!=null&&reading.missing?'Parcial':'',target!=null?'Meta '+unit(target,u,3):''];
    const status=notes.filter(Boolean).join(' · ');
    return `<div data-nutrient="${id}"><dt>${name}</dt><dd><strong>${unit(value,u,3)}</strong>${status?`<small>${status}</small>`:''}</dd></div>`;
  };
  const featured=featuredNutrients.map(id=>row(nutrientById.get(id))).join('');
  const groups=nutrientGroups.map(([title,definitions],index)=>{
    const rows=definitions.filter(([id])=>!featuredNutrients.includes(id)).map(row).join('');
    return rows?`<details class="fd-nutrient-group"><summary><span>${index===0?'Grasas y otros':title}</span>${ic('down',16)}</summary><dl>${rows}</dl></details>`:'';
  }).join('');
  if(!featured&&!groups)return '';
  return `<section class="fd-card fd-nutrients" aria-labelledby="food-nutrients-title">
    <h2 id="food-nutrients-title">Nutrientes</h2>
    ${featured?`<dl class="fd-nutrient-featured">${featured}</dl>`:''}${groups}</section>`;
}
function waterCard(day,goal,key){
  const water=day.water??null, target=goal.water>0?goal.water:null;
  const last=day.waterLast?.after===water?day.waterLast:null;
  return `<section class="fd-card fd-water" aria-labelledby="food-water-title">
    <div class="panel-title"><h2 id="food-water-title">${ic('water',20)}Agua</h2><p class="fd-water-reading">
      <strong data-water-total>${water==null?'Sin registro':num(water)}</strong>${water==null?'':target?' <span>de '+unit(target,'ml')+'</span>':' <span>ml</span>'}</p>
      <div class="fd-water-tools">
      ${last?ib('food-water-undo','undo','Deshacer último registro',`data-day="${key}" data-id="${esc(last.id)}"`):''}
      ${ib('food-water-options','dots','Opciones de agua')}</div></div>
    ${progress(water??0,target,'Agua registrada','ml')}
    <div class="fd-water-actions">
      ${waterSizes.map(ml=>btn('food-water-add','+'+ml+' ml','','fd-water-button',`data-ml="${ml}" data-day="${key}"`)).join('')}
      ${btn('food-water','Otra cantidad','','fd-water-button fd-water-custom')}</div></section>`;
}
function energyBalance(day,consumed,goal){
  const total=estimatedExpenditure(goal), reading=dayBalanceReading(energyDifference(consumed,total));
  const label=reading.tone==='deficit'?'Déficit del día':reading.tone==='surplus'?'Superávit del día':'Balance del día';
  const note=reading.tone==='pending'?'':day.complete?'Estimado':'Provisional';
  const row=(label,value)=>`<div><dt>${label}</dt><dd>${value}</dd></div>`;
  const pending=consumed==null?'Completa las calorías de tus comidas.':goal.maintenance==null?
    goal.maintenanceIssue||'Completa tu perfil en Mi plan.':'Quedan ejercicios con calorías pendientes.';
  return `<details class="fd-energy-balance"><summary><span>${label}${note?`<small>${note}</small>`:''}</span>
    <strong>${reading.amount}</strong>${ic('down',16)}</summary>
    ${reading.tone==='pending'?`<p class="fd-balance-help">${esc(pending)}</p>`:`<dl>
    ${row('Gasto total estimado',unit(Math.round(total),'kcal'))}
    ${row('Comida registrada',unit(consumed,'kcal'))}
    ${goal.burned>0?row('Ejercicio incluido',unit(goal.burned,'kcal')):''}</dl>`}</details>`;
}
export function foodPage(s,ui){
  const dates=calendarState(ui,'comida'), {key,today}=dates;
  const calendar=weekCalendar({...dates,status:k=>{
    const record=diary(s,k);
    const h=record.entries.length?(record.complete?foodRing(record.entries,nutritionDay(s,k).kcal):'partial'):
      record.water!=null?'unknown':'empty';
    return {recorded:h!=='empty',tone:h,label:calendarInfo[h][1]};
  }});
  const day=diary(s,key),goal=nutritionDay(s,key),streak=foodStreak(s,key);
  const readings=Object.fromEntries(essentials.map(([id])=>[id,nutritionReading(day.entries,id)]));
  const incomplete=macros.some(([id])=>readings[id].missing>0);
  const actions=ib('food-legend','info','Colores del calendario')+btn('food-streak',num(streak,0),'fire','fd-pill fd-streak',`aria-label="Racha de comida de ${streak} ${plural(streak,'día','días')}"`);
  return `<div class="food-layout">${pageHeading('Comida',{actions})}
  ${calendar}
  ${calorieOverview(readings.kcal,goal,key,day)}
  ${waterCard(day,goal,key)}
  <section class="food-log" aria-labelledby="food-log-title"><div class="panel-title"><h2 id="food-log-title">Comidas del día</h2>${day.entries.length&&key<=today?touchToggle('data-act="food-complete"',!!day.complete,day.complete?'Reabrir día':'Completar día','check','day-check'):''}</div>
    ${dayGroups(day)}</section>
  ${day.entries.length?macroOverview(readings,goal,incomplete):''}
  ${nutrientOverview(day.entries,goal)}
  </div>`;
}
function nutritionFields(definitions,values={},requireEnergy=false){
  return `<div class="food-inputs">${definitions.map(([id,label,u])=>field(id,label+' ('+u+')',nutrientInput(values?.[id]),
    'inputmode="decimal" '+(id==='kcal'&&requireEnergy?'required':''))).join('')}</div>`;
}
function foodForm(f={},showLabel=false){
  return `<form id="food-editor" data-id="${esc(f.id||'')}">
   ${!f.id&&!showLabel?foodImportControls():''}
   ${field('name','Nombre del alimento',f.name||'','maxlength="100" required')}
   <div class="food-catalog-tools" data-product-tools ${isGTIN(f.barcode)?'':'hidden'}>${btn('food-lookup-product','Consultar Open Food Facts','search','button small')}
     <p class="form-help" role="status" data-product-status></p></div>
   <details class="credits food-label-tools" ${showLabel?'open':''}><summary>${ic('camera',16)} Leer tabla nutricional</summary>${labelControls()}</details>
   <div data-label-review></div><div data-food-label-preview></div>
   <details class="credits food-value-editor" data-food-values ${f.nutrients||showLabel?'':'open'}><summary>Editar datos nutricionales</summary>
   ${basisFields(f)}
   ${nutritionFields(essentials,f.nutrients,true)}
   ${nutrientGroups.map(([title,group])=>`<details class="credits"><summary>${title}</summary>${nutritionFields(group,f.nutrients)}</details>`).join('')}</details>
   <details class="credits"><summary>Datos del envase</summary>${field('pack','Número de raciones en el envase',f.pack??'','inputmode="decimal"')}${field('barcode','Código de barras',f.barcode||'','inputmode="numeric" maxlength="32"')}
   ${f.qr?field('qr','Código QR asociado',f.qr,`maxlength="${maxQRLength}"`):''}</details>
   ${submit('save',f.id?'Guardar alimento':'Guardar y elegir porción')}</form>`;
}
function openFoodEditor(api,f={},title='Nuevo alimento',showLabel=false){
  api.open(title,foodForm(f,showLabel));
  const form=document.getElementById('food-editor');
  setupLabelEditor(form,f);
  form.elements.barcode.addEventListener('input',()=>{
    form.querySelector('[data-product-tools]').hidden=!isGTIN(form.elements.barcode.value.trim());
    form.querySelector('[data-product-status]').textContent='';
  });
  return form;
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
    .map(f=>`<div class="food-library-line" data-food-search="${esc([f.name,f.barcode,f.qr].filter(Boolean).join(' '))}">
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
    ${btn('food-scan','Escanear','camera','button small food-scan-button')}</div>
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
   ${portionFields(f,entry,recent)}<details class="credits"><summary>Etiqueta nutricional</summary>${nutritionLabel(f)}${editSource}</details>
   ${submit('log',entry?'Guardar cambios':'Registrar en el día')}</form>
   <div class="food-portion-tools">${entry?
   btn('food-entry-nutrients','Editar calorías y macros','edit','button wide',`data-id="${esc(f.id)}"`)+
   btn('food-remove','Quitar de este día','trash','text-danger wide',`data-id="${esc(f.id)}"`):
   btn('food-add','Volver a la biblioteca','','button wide',`data-meal-time="${mealTime(time)}"`)}</div>`;
}
const foodBatches = new WeakMap();
function foodBatchForm(rows,key){
  return `<form id="food-batch" class="food-batch">
    <p class="sheet-help">${shortDate(parseDay(key))} · ${rows.length} alimentos. Revisa en qué comida va cada uno.</p>
    <div class="food-batch-items">${rows.map(({food,time})=>`<div class="food-batch-item">
      <h3>${esc(food.name)}</h3><div class="food-batch-line">
        <small>${esc(food.serving)} · ${unit(food.nutrients.kcal,'kcal')}${food.estimated?' est.':''}</small>
        <label><span class="sr">Comida de ${esc(food.name)}</span>${mealSelect(time)}</label>
      </div></div>`).join('')}</div>
    <div class="food-batch-footer">${submit('batch-log','Registrar '+rows.length+' alimentos')}</div>
  </form>`;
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
function sameImportedFood(saved,food){
  return saved.name.localeCompare(food.name,'es',{sensitivity:'accent'})===0&&
    (!food.barcode||sameBarcode(saved.barcode,food.barcode))&&
    saved.measureAmount===food.measureAmount&&saved.measureUnit===food.measureUnit&&gramsPerServing(saved)===food.grams&&
    (saved.pack??null)===food.pack&&nutrients.every(([id])=>(saved.nutrients?.[id]??null)===food.nutrients[id]);
}
function storeLibraryFood(lib,food,{editId,reuse=false,reuseCode=false}={}){
  const exact=reuse&&lib.foods.find(item=>sameImportedFood(item,food));
  if(exact)return {saved:exact};
  const withCode=lib.foods.find(item=>item.id!==food.id&&
    (sameBarcode(item.barcode,food.barcode)||food.qr&&item.qr===food.qr));
  if(withCode)return reuseCode?{saved:withCode}:{duplicate:true};
  if(editId){
    const index=lib.foods.findIndex(item=>item.id===editId);
    if(index<0)return {};
    lib.foods[index]=food;
  }else lib.foods.push(food);
  return {saved:food};
}
async function saveLibraryFood(api,food,options){
  let result;
  await changeFood(api,lib=>{result=storeLibraryFood(lib,food,options);});
  return result;
}
async function openFoodBatch(api,items,key,fallback,open){
  const times=items.map(({meal})=>importedMealTime(meal,''));
  const defaultTime=new Set(times.filter(Boolean)).size>1?'':fallback;
  const rows=items.map(({food},index)=>({food:{...food,id:uid()},id:uid(),time:times[index]||defaultTime}));
  await changeFood(api,lib=>{
    for(const row of rows)row.source=storeLibraryFood(lib,row.food,{reuse:true,reuseCode:true}).saved.id;
  });
  if(!open())return;
  api.render();api.open('Registrar alimentos',foodBatchForm(rows,key));
  foodBatches.set(document.getElementById('food-batch'),rows);
}
const duplicateFoodMessage='Ya hay un alimento con ese código. Búscalo en tu biblioteca.';
function makeDay(db,k){return db.days[k]??=(emptyDay());}
function portionEntry(food,fields,id=uid(),source=food.id){
  return {...fields,id,source,serving:food.serving,measureUnit:food.measureUnit,measureAmount:food.measureAmount,
    referenceGrams:gramsPerServing(food),nutrients:{...food.nutrients},...(food.pack?{pack:food.pack}:{}),
    ...(food.labelInfo?{labelInfo:structuredClone(food.labelInfo)}:{}),...(food.estimated?{estimated:true}:{})};
}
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
      const log=waterLog(current);
      current.waterLog={...log,drinks:log.drinks.filter(drink=>drink.id!==id)};
      current.water=waterTotal(current.waterLog);
      delete current.waterLast;
    }else if(mode==='total'){
      const day=makeDay(lib,key);
      day.water=ml;
      day.waterLog={base:ml,drinks:[],reset:uid()};
      delete day.waterLast;
    }else{
      const before=current?.water??null, value=(before??0)+ml;
      if(!Number.isFinite(value))return;
      const day=makeDay(lib,key);
      const log=waterLog(day), drink={id:uid(),ml};
      day.water=value;
      day.waterLog={...log,drinks:[...log.drinks,drink]};
      day.waterLast={...drink,before,after:value};
    }
    madeChange=true;
  });
  return madeChange;
}
function openScanner(api){
  api.open('Escanear alimento',`<div class="food-scan-options">
    <section class="food-scan-card"><h3>${ic('list',18)} Tabla nutricional</h3>
      <p class="form-help">Lee la porción, las calorías y los nutrientes de la etiqueta.</p>
      <div class="food-commands">${btn('food-scan-label','Tomar foto','camera','button small','data-source="camera"')}
      ${btn('food-scan-label','Elegir imagen','photo','button small','data-source="library"')}</div></section>
    <section class="food-scan-card"><h3>${ic('grid',18)} Código de barras o QR</h3>
      <p class="form-help">Busca el código en tu biblioteca y en Open Food Facts.</p>
      ${codeCameraControls()}
      <div class="food-commands"><label class="progress-photo"><span>${ic('camera',18)} Foto del código</span><input id="food-scan-file" type="file" accept="image/*" capture="environment"></label>
      <label class="progress-photo"><span>${ic('photo',18)} Imagen del código</span><input id="food-scan-gallery" type="file" accept="image/*"></label></div>
      <p id="food-scan-result" role="status" class="form-help"></p>
      <form id="food-code">${field('code','Número del código o enlace QR','','autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="'+maxQRLength+'" required')}
      ${submit('lookup','Buscar producto')}</form></section></div>`);
  const camera=document.getElementById('food-scan-file'), gallery=document.getElementById('food-scan-gallery');
  const status=document.getElementById('food-scan-result'), code=document.querySelector('#food-code [name="code"]');
  const search=code.form.querySelector('[type="submit"]'), root=status.closest('.food-scan-card');
  function fillCode(value){
    const id=productCode(value,true);
    if(!id)throw new Error('Código ilegible');
    code.value=code.dataset.scanned=id.barcode||id.qr;
    status.textContent=id.barcode?'Código de producto leído. Toca Buscar producto.':'QR leído. Puedes vincularlo al alimento para encontrarlo en el próximo escaneo.';
  }
  const stop=setupCodeCamera(root,status,value=>{fillCode(value);search.focus({preventScroll:true});});
  for(const picker of [camera,gallery])picker.addEventListener('click',stop);
  const start=root.querySelector('[data-code-start]');
  camera.onchange=gallery.onchange=async event=>{
    const picker=event.currentTarget, file=picker.files[0];
    if(!file)return;
    stop();
    code.value='';delete code.dataset.scanned;
    camera.disabled=gallery.disabled=search.disabled=start.disabled=true;status.textContent='Leyendo código…';
    try{
      const decoded=await scanCodePhoto(file);
      if(root.isConnected&&root.closest('dialog')?.open!==false)fillCode(decoded);
    }catch{status.textContent='No se pudo leer. Prueba otra imagen o escribe el número del envase.';}
    finally{picker.value='';camera.disabled=gallery.disabled=search.disabled=start.disabled=false;}
  };
}
async function lookup(field,api,key){
  const id=productCode(field.value,field.value===field.dataset.scanned);
  if(!id){api.toast('Escanea el código o introduce el número o enlace del envase.');return;}
  const food=library(api.state).foods.find(f=>sameBarcode(f.barcode,id.barcode)||(id.qr&&f.qr===id.qr));
  if(food){api.open(food.name,portion(food,'foods',api.ui.mealTime,null,recentFoods(api.state,key).get(food.id)));return;}
  const form=openFoodEditor(api,id,'Alimento nuevo',true);
  if(isGTIN(id.barcode))await fillProduct(form.querySelector('[data-act="food-lookup-product"]'));
}
async function fillProduct(button){
  const form=button.form, {barcode,name}=form.elements, code=barcode.value.trim(), before=name.value;
  if(!isGTIN(code)||button.disabled)return;
  const status=form.querySelector('[data-product-status]'), latest=beginLabelReview(form);
  const sameCode=()=>barcode.value.trim()===code;
  button.disabled=true;status.textContent='Buscando en Open Food Facts…';
  try{
    const result=await lookupProduct(code);
    if(!latest()||!sameCode())return;
    if(!result){status.textContent='Sin coincidencias. Puedes leer la tabla del envase.';return;}
    if(!before&&name.value===before&&result.name)name.value=result.name;
    status.textContent='';
    renderLabelReview(form,result,{catalog:result,canApply:sameCode});
  }catch{if(latest()&&sameCode())status.textContent='El catálogo está fuera de alcance. Puedes leer la tabla del envase.';}
  finally{
    button.disabled=false;
    if(!latest()&&status.textContent==='Buscando en Open Food Facts…')status.textContent='';
  }
}
export async function foodAction(act,button,api,key=api.ui.foodDay||dayKey(new Date())){
  const db=library(api.state);
  const kind=button.dataset.kind==='meals'?'meals':'foods';
  const savedForDay=label=>api.toast(key===(api.ui.foodDay||dayKey(new Date()))?label+'.':label+' · '+shortDate(parseDay(key))+'.');
  switch(act){
    case 'food-complete':{
      const complete=button.checked;
      await changeFood(api,lib=>{const d=makeDay(lib,key);if(key<=dayKey(new Date())&&d.entries.length)d.complete=complete;});
      api.render();return;
    }
    case 'food-legend':api.open('Colores del calendario',foodCalendarLegend());return;
    case 'food-streak':{
      const n=foodStreak(api.state,key);
      api.open('Racha de alimentación',`<p class="sheet-help">${n} ${n===1?'día consecutivo':'días consecutivos'} con comidas registradas. Cada fecha con al menos una comida suma un día. Si hoy todavía no has registrado comidas, la racha de ayer sigue activa hasta terminar el día.</p>`);return;
    }
    case 'food-macro-details':{
      const {entries}=diary(api.state,key), target=nutritionDay(api.state,key);
      const rows=macros.map(([id,label,u])=>{
        const {value,missing}=nutritionReading(entries,id);
        return `<div><dt>${label}</dt><dd>${unit(value,u)}${value!=null&&missing?' · parcial':''}
          ${target[id]!=null?`<small>Meta ${unit(target[id],u)}</small>`:''}</dd></div>`;
      }).join('');
      api.open('Macros',`<p class="sheet-help">${shortDate(parseDay(key))}</p><dl class="fd-macro-details">${rows}</dl>`);
      return;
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
        for(const [id] of edited){
          entry.nutrients[id]=values[id];
          if(entry.labelInfo?.dailyValues)delete entry.labelInfo.dailyValues[id];
          if(entry.labelInfo?.declared)delete entry.labelInfo.declared[id];
        }
        day.complete=false;
      });
      api.render();
      if(back&&showNutritionGaps(api,key,back))return;
      api.close();
      if(found)savedForDay('Valores del diario guardados');else api.toast('Este alimento ya no está en el diario.');
      return;
    }
    case 'food-label':scanLabelIntoForm(button);return;
    case 'food-scan-label':{
      const source=button.dataset.source==='camera'?'camera':'library';
      const form=openFoodEditor(api,{},'Alimento nuevo',true);
      scanLabelIntoForm(form.querySelector(`[data-act="food-label"][data-source="${source}"]`));
      return;
    }
    case 'food-lookup-product':await fillProduct(button);return;
    case 'food-new':{
      const form=openFoodEditor(api), time=mealTime(api.ui.mealTime)||defaultMeal(key);
      setupFoodImport(form,async(items,open)=>{
        if(items.length>1){await openFoodBatch(api,items,key,time,open);return;}
        const {food:draft,meal}=items[0];
        const food={...draft,id:uid()};
        const {saved,duplicate}=await saveLibraryFood(api,food,{reuse:true});
        if(duplicate)return duplicateFoodMessage;
        if(!open())return;
        const notice=saved.id===food.id?'Guardado en tu biblioteca.':'Este alimento ya estaba en tu biblioteca.';
        api.render();api.open(saved.name,`<p class="form-help food-import-saved" role="status">${notice}</p>`+portion(saved,'foods',importedMealTime(meal,time)));
      });
      return;
    }
    case 'food-batch-log':{
      const rows=foodBatches.get(button.form), data=readForm('food-batch');
      if(!rows||!data)return;
      const times=data.getAll('mealTime').map(mealTime);
      if(times.length!==rows.length||times.some(time=>!time)){
        api.toast('Elige la comida de cada alimento.');return;
      }
      const entries=rows.map(({food,id,source},index)=>portionEntry(food,{
        name:food.name,mealTime:times[index],qty:1,amount:food.measureAmount,amountUnit:food.measureUnit,
        grams:food.measureUnit==='grams'?food.measureAmount:null
      },id,source));
      await changeFood(api,lib=>{
        const day=makeDay(lib,key), known=new Set(day.entries.map(entry=>entry.id));
        day.entries.push(...entries.filter(entry=>!known.has(entry.id)));
        day.complete=false;
      });
      api.close();api.render();api.pulse();savedForDay(entries.length+' alimentos registrados');return;
    }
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
      api.close();api.render();api.pulse();savedForDay('Comida registrada');return;
    }
    case 'food-portion':{
      const f=db[kind].find(x=>x.id===button.dataset.id);
      if(f)api.open(f.name,portion(f,kind,api.ui.mealTime,null,recentFoods(api.state,key).get(f.id)));
      return;
    }
    case 'food-edit-source':{
      const f=db[kind].find(x=>x.id===button.dataset.id);if(!f)return;
      if(kind==='meals')api.open('Editar combinación',recipe(db,f));else openFoodEditor(api,f,'Editar alimento');return;
    }
    case 'food-save':{
      const data=readForm('food-editor');if(!data)return;
      const form=document.getElementById('food-editor'), editId=form.dataset.id, old=db.foods.find(f=>f.id===editId);
      const basis=readBasis(data,old||{});
      const name=data.get('name').trim(), barcode=data.get('barcode').trim(), qr=String(data.get('qr')??'').trim(), pack=numberValue(data.get('pack'));
      if(!name||!basis||(pack!==null&&!validate(pack,true))||(barcode&&!/^\d{6,32}$/.test(barcode))||(qr&&productCode(qr,true)?.qr!==qr)){api.toast('Revisa el nombre, la cantidad de referencia y los datos del envase.');return;}
      const values=readNutrients(data,nutrients,true,api);if(!values)return;
      const label=readEditorLabel(form), {dailyValues,declared,approximatePack}=label.labelInfo;
      const food={...old,...basis,serving:label.serving||basis.serving,id:editId||uid(),name,barcode,qr,pack,nutrients:values};
      if(Object.keys(dailyValues).length||Object.keys(declared).length||approximatePack)food.labelInfo=label.labelInfo;
      else delete food.labelInfo;
      const {saved,duplicate}=await saveLibraryFood(api,food,{editId});
      if(duplicate){api.toast(duplicateFoodMessage);return;}
      if(!saved){api.toast('Este alimento ya no está guardado.');return;}
      api.render();api.open(name,portion(saved,'foods',api.ui.mealTime,null,recentFoods(api.state,key).get(saved.id)));return;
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
        }else day.entries.push(portionEntry(source,updated));
        day.complete=false;
      });
      api.close();api.render();api.pulse();savedForDay(editing?'Comida actualizada':'Comida registrada');return;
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
    case 'food-scan':openScanner(api);return;
    case 'food-lookup':if(readForm('food-code'))await lookup(button.form.elements.code,api,key);return;
    case 'food-water':case 'food-water-total':openWater(api,key,act==='food-water-total');return;
    case 'food-water-options':{
      const today=dayKey(new Date()), target=nutritionDay(api.state,today).water;
      const label=key!==today?'Meta de agua de hoy':target>0?'Cambiar meta de agua':'Fijar meta de agua';
      api.open('Opciones de agua',`<div class="fd-water-menu">
        ${btn('food-water-total','Editar total de agua','edit','button')}
        ${btn('profile-goals',label,'target','button','data-focus="water"')}</div>`);
      return;
    }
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
