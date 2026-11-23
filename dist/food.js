import {weekCalendar} from './week-calendar.js';
import {decodeBarcode} from './barcode.js';
import {dayKey, parseDay, addDays, shortDate, num, uid} from './model.js';
import {stepsDay} from './steps.js';
import {btn, ib, esc, ic, touchToggle} from './ui.js';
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
const emptyLibrary = () => ({foods:[], meals:[], days:{}});
const emptyDay = () => ({water:null, entries:[]});
const library = s => s.food || emptyLibrary();
const diary = (s,key) => library(s).days[key] || emptyDay();
const mealTimes = {breakfast:'Desayuno',lunch:'Almuerzo',dinner:'Cena',snack:'Merienda'};
const mealTime = value => Object.hasOwn(mealTimes,value)?value:'';
function mealPicker(value){
  return `<label class="form-line">Comida del día<select name="mealTime" required>${!mealTime(value)?'<option value="">Elegir comida</option>':''}${Object.entries(mealTimes).map(([id,label])=>`<option value="${id}" ${value===id?'selected':''}>${label}</option>`).join('')}</select></label>`;
}
function dayGroups(day){
  return [...Object.entries(mealTimes),['','Sin clasificar']].map(([id,label])=>{
    const entries=day.entries.filter(e=>mealTime(e.mealTime)===id);
    if(!id&&!entries.length)return '';
    const energy=sumNutrition(entries).kcal;
    return `<section class="fd-card fd-meal-group"><div class="panel-title"><h3>${label}</h3><span>${entries.length?unit(energy,'kcal'):''}</span>${id?ib('food-add','plus','Añadir a '+label.toLowerCase(),`data-meal-time="${id}"`):''}</div>
    ${entries.slice().reverse().map(e=>`<button class="food-row" data-act="food-entry" data-id="${esc(e.id)}"><span><strong>${esc(e.name)}</strong><small>${esc(portionLabel(e))}</small></span><b>${unit(sumNutrition([e]).kcal,'kcal')}</b>${ic('right',14)}</button>`).join('')}</section>`;
  }).join('');
}
const field = (name,label,value='',attrs='') => `<label class="field-label">${esc(label)}<input name="${name}" value="${esc(value)}" ${attrs}></label>`;
const action = (key, label, icon, extra='') => btn('food-'+key,label,icon,'button',extra);
const submit = (key,label) => btn('food-'+key,label,'check','button primary wide');
const unit = (n,u) => n==null?'Sin dato':num(n,1)+' '+u;
const details = totals => `<dl class="food-facts">${nutrients.map(([id,label,u])=>`<div><dt>${label}</dt><dd>${unit(totals[id],u)}</dd></div>`).join('')}</dl>`;
export function sumNutrition(entries) {
  const total={};
  for(const [id] of nutrients){
    const known=entries.length && entries.every(e=>Number.isFinite(e.qty) && e.qty>0 &&
      Number.isFinite(e.nutrients?.[id]) && e.nutrients[id]>=0);
    const sum=known?entries.reduce((v,e)=>v+e.qty*e.nutrients[id],0):null;
    total[id]=Number.isFinite(sum)?sum:null;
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
const color = {kcal:'var(--accent)',protein:'#cc6264',carbs:'#bf8c42',fat:'#6493bf',fiber:'#57846b',sugar:'#b36483',sodium:'#8182bd'};
function arc(name,value,target,icon){
  const fraction=value!=null && Number.isFinite(target) && target>0 ? Math.min(1,Math.max(0,value/target)):0;
  return `<span class="fd-arc" aria-hidden="true" style="--arc:${fraction*360}deg;--ink:${color[name]||color.kcal}"><i>${ic(icon,20)}</i></span>`;
}
function miniCard(label,id,value,target,icon) {
  return `<div class="fd-card fd-mini"><b>${value==null?'—':num(value)}<small> g</small></b><span>${label}</span>${arc(id,value,target,icon)}<small>${target==null?'Sin meta':'de '+num(target)+' g'}</small></div>`;
}
const slideNames=['Macronutrientes','Nutrientes','Actividad y agua'];
let rememberedSlide=0;
if(typeof customElements!=='undefined'&&!customElements.get('food-carousel')){
  customElements.define('food-carousel',class extends HTMLElement{
    connectedCallback(){
      // Children are parsed before the next microtask when a new page is mounted.
      queueMicrotask(()=>{
        if(!this.isConnected)return;
        this.track=this.querySelector('.fd-track');
        this.dots=[...this.querySelectorAll('[data-slide]')];
        this.track.addEventListener('scroll',()=>this.indicate());
        this.go(rememberedSlide,false);
      });
    }
    indicate(){
      if(!this.track.clientWidth)return;
      const current=Math.max(0,Math.min(this.dots.length-1,Math.round(this.track.scrollLeft/this.track.clientWidth)));
      rememberedSlide=current;
      this.dots.forEach((dot,i)=>dot.setAttribute('aria-pressed',String(current===i)));
      [...this.track.children].forEach((p,i)=>p.inert=i!==current);
    }
    go(n,animate=true){
      if(!this.track)return;
      const smooth=animate&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.track.scrollTo({left:this.track.clientWidth*n,behavior:smooth?'smooth':'instant'});
      if(!smooth)this.indicate();
    }
  });
}
function summaryPages(s,key,day,totals,goal){
  const steps=stepsDay(s,key);
  const slides=[
    `<div class="fd-macros">${miniCard('Proteína','protein',totals.protein,goal.protein,'train')}${miniCard('Carbohidratos','carbs',totals.carbs,goal.carbs,'layers')}${miniCard('Grasas','fat',totals.fat,goal.fat,'target')}</div>`,
    `<section class="fd-card fd-nutrients"><div class="panel-title"><h2>Nutrientes</h2>${btn('profile-goals','Editar metas','edit','fd-link')}</div>
    ${[['fiber','Fibra'],['sugar','Azúcar total'],['sodium','Sodio']].map(([id,label])=>{const u=id==='sodium'?'mg':'g';const n=totals[id],t=goal[id];return `<div class="fd-nutrient">${arc(id,n,t,'target')}<span>${label}</span><b>${unit(n,u)}<small>${t==null?'Sin meta':'de '+unit(t,u)}</small></b></div>`;}).join('')}
    ${btn('food-facts','Todos los nutrientes','list','fd-link')}</section>`,
    `<div class="fd-activity"><div class="fd-card"><span class="fd-activity-symbol">${ic('train',24)}</span><h2>Pasos</h2><b>${steps==null?'—':num(steps,0)}</b><small>${steps==null?'Sin registro':'Pasos registrados'}</small>${btn('steps-open','Registrar o importar','','fd-pill',`data-day="${key}"`)}</div>
    <div class="fd-card"><span class="fd-activity-symbol" aria-hidden="true">💧</span><small class="fd-reading-label">Agua bebida registrada</small><b>${day.water==null?'Sin registro':num(day.water)+' ml'}</b>${goal.water==null?'':`<small>Meta ${num(goal.water)} ml</small>`}${btn('food-water','Registrar agua','','fd-pill')}</div></div>`
  ];
  return `<food-carousel aria-label="Nutrientes, actividad y agua"><div class="fd-pages" aria-label="Páginas del resumen">${slideNames.map((name,i)=>`<button data-act="food-slide" data-slide="${i}" aria-label="${name}" title="${name}" aria-pressed="${rememberedSlide===i}">${ic(['meal','layers','train'][i],16)}<span>${['Macros','Nutrientes','Actividad'][i]}</span></button>`).join('')}</div><div class="fd-track food-meters">${slides.map((html,i)=>`<section class="fd-slide" aria-label="${slideNames[i]}">${html}</section>`).join('')}</div></food-carousel>`;
}
function calorieOverview(day,consumed,goal,sessions,key){
  const remaining=consumed!=null&&goal.kcal!=null?goal.kcal-consumed:null;
  const hasBurn=sessions.some(w=>Number.isFinite(w.activeKcal)&&w.activeKcal>=0);
  const metric=(icon,label,n,caption,cls='')=>`<div class="${cls}"><dt>${ic(icon,15)}${label}</dt><dd><strong>${n==null?'—':num(n,0)}</strong>${n==null?'':' <small>kcal</small>'}<small class="calorie-caption">${caption}</small></dd></div>`;
  return `<section class="fd-card calorie-overview" aria-label="Calorías del día">
    <div class="panel-title"><h2>Calorías del día</h2>${btn('profile-plan','Mi plan','target','fd-pill',`data-day="${key}"`)}</div>
    <dl class="calorie-grid">
      ${metric('meal','Comidas',consumed,!day.entries.length?'Sin registro':consumed==null?'Total pendiente':'Registradas')}
      ${metric('train','Ejercicio',hasBurn?goal.knownBurn:null,!sessions.length?'Sin sesión':goal.burned==null?'Parcial o pendiente':'Calorías activas')}
      ${metric('target',remaining<0?'Sobre la meta':'Restantes',remaining==null?null:Math.abs(remaining),goal.kcal==null?'Sin meta':'Meta '+num(goal.kcal,0)+' kcal','calorie-remaining')}
    </dl>
    ${goal.kcal!=null&&hasBurn?`<p class="form-help">Meta base ${num(goal.base,0)} kcal + ${num(goal.knownBurn,0)} kcal de ejercicio${goal.burned==null?' conocidas':''}.</p>`:''}
    ${btn('food-add','Añadir comida','plus','button primary wide')}</section>`;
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
  const day=diary(s,key),totals=sumNutrition(day.entries),goal=nutritionDay(s,key),streak=foodStreak(s,key);
  const sessions=(s.history||[]).filter(w=>w.day===key);
  return `<div class="food-layout"><div class="fd-head"><h1>Alimentación</h1><div><button class="fd-pill fd-legend-trigger" data-act="food-legend" aria-label="Colores de los anillos"><i class="fd-ring fd-ring-empty"></i></button><button class="fd-pill fd-streak" data-act="food-streak" aria-label="Racha de comida de ${streak} días">${ic('fire',19)} ${streak}</button></div></div>
  ${calendar}
  ${calorieOverview(day,totals.kcal,goal,sessions,key)}
  ${summaryPages(s,key,day,totals,goal)}
  ${energyBalance(day,totals.kcal,goal,sessions)}
  <div class="fd-plan-actions">${btn('profile-measures','Peso e IMC','list','fd-pill',`data-day="${key}"`)}</div>${goal.reason&&goal.kcal!=null?`<p class="fd-reason">${esc(goal.reason)}</p>`:''}
  <section class="food-log"><div class="panel-title"><h2>Comidas del día</h2>${day.entries.length&&key<=today?touchToggle('data-act="food-complete"',!!day.complete,day.complete?'Reabrir día':'Completar día','check','day-check'):''}</div><small class="fd-day-state">${day.entries.length?(day.complete?'Diario completo':'Diario parcial'):'Sin comidas registradas'}</small>
  ${dayGroups(day)}</section>
  </div>`;
}
function foodForm(barcode='',f={}){
  return `<form id="food-editor" data-id="${esc(f.id||'')}">${labelControls()}${field('name','Nombre del alimento',f.name||'','maxlength="100" required')}
   ${basisFields(f)}<details class="credits" ${barcode?'open':''}><summary>Datos del envase (opcional)</summary>${field('pack','Número de raciones en el envase',f.pack??'','inputmode="decimal"')}${field('barcode','Código de barras',f.barcode||barcode,'inputmode="numeric" maxlength="32"')}</details>
   <h3>Valores nutricionales para esa cantidad</h3><div class="food-inputs">${nutrients.map(([id,label,u])=>field(id,label+' ('+u+')',f.nutrients?.[id]??'','inputmode="decimal" '+(id==='kcal'?'required':''))).join('')}</div>${submit('save','Guardar alimento')}</form>`;
}
function directory(s){
  const db=library(s);
  return `<label class="search-field">${ic('search')}<input type="search" id="food-search" placeholder="Buscar en mi biblioteca" aria-label="Buscar en mi biblioteca"></label>
  <div class="food-commands">${action('new','Crear alimento','plus')}${action('recipe','Crear combinación','layers')}${action('scan','Escanear código','camera')}</div>
  ${[['foods','Alimentos guardados'],['meals','Mis combinaciones']].map(([kind,title])=>`<section class="food-directory"><h3>${title}</h3>${db[kind].map(f=>`<div class="food-library-line" data-food-search="${esc(f.name+' '+(f.barcode||''))}"><button class="food-row" data-act="food-portion" data-id="${f.id}" data-kind="${kind}"><span><strong>${esc(f.name)}</strong><small>${esc(f.serving)} · ${unit(f.nutrients.kcal,'kcal')}</small></span>${ic('plus',18)}</button>${btn('food-edit-source','Editar','edit','button small',`data-kind="${kind}" data-id="${esc(f.id)}" aria-label="Editar ${esc(f.name)}"`)}</div>`).join('')||'<p class="form-help">Todavía no hay registros.</p>'}</section>`).join('')}<p id="food-no-results" class="form-help" hidden>Sin coincidencias en tu biblioteca.</p>`;
}
function portion(f,kind,time,entry=null){
  return `<form id="food-portion" data-id="${esc(f.id)}" data-kind="${kind}" data-edit="${entry?'1':''}">
   ${entry?field('entryName','Nombre',entry.name,'required maxlength="100"'):''}${mealPicker(entry?entry.mealTime:time)}
   ${portionFields(f,entry)}<details class="credits"><summary>Valores por ración</summary><p>${esc(f.serving||'1 ración')}</p>${details(f.nutrients)}</details>
   ${submit('log',entry?'Guardar cambios':'Registrar en el día')}</form>
   ${entry?btn('food-remove','Quitar de este día','trash','text-danger wide',`data-id="${esc(f.id)}"`):btn('food-edit-source',kind==='meals'?'Editar combinación':'Editar alimento','edit','button wide',`data-kind="${kind}" data-id="${esc(f.id)}"`)}`;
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
function lookup(code,api){
  const barcode=code.trim();
  if(!/^\d{6,32}$/.test(barcode)){api.toast('Introduce el código numérico del envase.');return;}
  const food=library(api.state).foods.find(f=>f.barcode===barcode);
  if(food){api.open(food.name,portion(food,'foods',api.ui.mealTime));return;}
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
    case 'food-slide':button.closest('food-carousel')?.go(Number(button.dataset.slide));return;
    case 'food-facts':{
      const values=sumNutrition(diary(api.state,key).entries), targets=nutritionDay(api.state,key);
      api.open('Nutrientes del día',`<p class="sheet-help">${shortDate(parseDay(key))} · Cantidades registradas y objetivos diarios.</p><dl class="food-facts">${nutrients.map(([id,label,u])=>`<div><dt>${label}</dt><dd>${unit(values[id],u)}${Number.isFinite(targets[id])?`<small>Objetivo de ${unit(targets[id],u)}</small>`:''}</dd></div>`).join('')}</dl>`);return;
    }
    case 'food-add': {
      api.ui.mealTime=mealTime(button.dataset.mealTime);
      api.open(mealTimes[api.ui.mealTime]||'Añadir comida',directory(api.state));
      const search=document.getElementById('food-search');
      const normal=t=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
      search.oninput=()=>{
        const query=normal(search.value);let found=0;
        for(const row of document.querySelectorAll('[data-food-search]')){row.hidden=!normal(row.dataset.foodSearch).includes(query);if(!row.hidden)found++;}
        document.getElementById('food-no-results').hidden=!query||found>0;
      };return;
    }
    case 'food-label':scanLabelIntoForm(button,nutrients);return;
    case 'food-new':api.open('Nuevo alimento',foodForm());return;
    case 'food-portion':{const f=db[kind].find(x=>x.id===button.dataset.id);if(f)api.open(f.name,portion(f,kind,api.ui.mealTime));return;}
    case 'food-edit-source':{
      const f=db[kind].find(x=>x.id===button.dataset.id);if(f)api.open(kind==='meals'?'Editar combinación':'Editar alimento',kind==='meals'?recipe(db,f):foodForm('',f));return;
    }
    case 'food-save':{
      const data=readForm('food-editor');if(!data)return;
      const editId=document.getElementById('food-editor').dataset.id, old=db.foods.find(f=>f.id===editId);
      const basis=readBasis(data,old||{});
      const name=data.get('name').trim(), barcode=data.get('barcode').trim(), pack=numberValue(data.get('pack')), values={};
      if(!name||!basis||(pack!==null&&!validate(pack,true))||(barcode&&!/^\d{6,32}$/.test(barcode))){api.toast('Revisa el nombre, la cantidad de referencia y los datos del envase.');return;}
      for(const [id,label] of nutrients){
        const n=numberValue(data.get(id));
        if((id==='kcal'||n!=null)&&!validate(n)){api.toast('Revisa el valor de '+label.toLowerCase()+'.');return;}
        values[id]=n;
      }
      const food={...old,...basis,id:editId||uid(),name,barcode,pack,nutrients:values};
      let duplicate=false;
      await changeFood(api,lib=>{
        duplicate=!!barcode&&lib.foods.some(f=>f.id!==food.id&&f.barcode===barcode);
        if(!duplicate){if(editId)lib.foods=lib.foods.map(f=>f.id===editId?food:f);else lib.foods.push(food);}
      });
      if(duplicate){api.toast('Ya hay un alimento con ese código. Búscalo en tu biblioteca.');return;}
      api.render();api.open(name,portion(food,'foods',api.ui.mealTime));return;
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
    case 'food-lookup':{const data=readForm('food-code');if(data)lookup(data.get('code'),api);return;}
    case 'food-water':api.open('Agua bebida',`<form id="food-water"><p class="sheet-help">Total de agua bebida el ${shortDate(parseDay(key))}.</p>${field('ml','Mililitros del día',diary(api.state,key).water??'','inputmode="decimal" required')}${submit('save-water','Guardar agua')}</form>`);return;
    case 'food-save-water':{
      const data=readForm('food-water');if(!data)return;
      const ml=numberValue(data.get('ml'));if(!validate(ml)){api.toast('Indica los mililitros de agua.');return;}
      await changeFood(api,lib=>{makeDay(lib,key).water=ml;});api.close();api.render();return;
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
