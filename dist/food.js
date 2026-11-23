import {dayKey, parseDay, addDays, shortDate, num, uid} from './model.js';
import {stepsDay} from './steps.js';
import {btn, ib, esc, ic, touchToggle} from './ui.js';
import {nutritionDay} from './profile.js';
import {labelControls,scanLabelIntoForm} from './label-ocr.js';

export const nutrients = [
  ['kcal','Calorías','kcal'], ['protein','Proteína','g'], ['carbs','Carbohidratos','g'],
  ['fat','Grasa total','g'], ['saturated','Grasa saturada','g'], ['trans','Grasas trans','g'],
  ['cholesterol','Colesterol','mg'], ['sodium','Sodio','mg'], ['sugar','Azúcar','g'],
  ['fiber','Fibra','g'], ['vitA','Vitamina A','µg RAE'], ['vitC','Vitamina C','mg'],
  ['calcium','Calcio','mg'], ['iron','Hierro','mg']
];
const emptyLibrary = () => ({foods:[], meals:[], days:{}});
export function gramsPerServing(f) {
  if(f.grams>0)return f.grams;
  const m=/^\s*(\d+(?:[.,]\d+)?)\s*(?:g|gramos?)\s*$/i.exec(f.serving||'');
  return m?Number(m[1].replace(',','.')):null;
}
const emptyDay = () => ({water:null, entries:[]});
const library = s => s.food || emptyLibrary();
const diary = (s,key) => library(s).days[key] || emptyDay();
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
const slideNames=['Energía y macros','Nutrientes','Actividad y agua'];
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
  const remaining=goal.kcal!=null&&totals.kcal!=null?goal.kcal-totals.kcal:null;
  const steps=stepsDay(s,key), sessions=(s.history||[]).filter(w=>w.day===key).length;
  const slides=[
    `<div class="fd-energy-content fd-card"><div><h2>Meta de comida del día</h2><div class="food-energy"><b>${goal.kcal==null?'—':num(goal.kcal,0)}</b> kcal</div><small>${remaining==null?(goal.kcal==null?'Consulta tu plan':'Sin total de comida registrado'):num(Math.abs(remaining),0)+' kcal '+(remaining<0?'por encima de la meta':'disponibles')}</small></div>${arc('kcal',totals.kcal,goal.kcal,'fire')}</div>
    <div class="fd-macros">${miniCard('Proteína','protein',totals.protein,goal.protein,'train')}${miniCard('Carbohidratos','carbs',totals.carbs,goal.carbs,'layers')}${miniCard('Grasas','fat',totals.fat,goal.fat,'target')}</div>`,
    `<section class="fd-card fd-nutrients"><div class="panel-title"><h2>Nutrientes</h2>${btn('profile-goals','Editar metas','edit','fd-link')}</div>
    ${[['fiber','Fibra'],['sugar','Azúcar total'],['sodium','Sodio']].map(([id,label])=>{const u=id==='sodium'?'mg':'g';const n=totals[id],t=goal[id];return `<div class="fd-nutrient">${arc(id,n,t,'target')}<span>${label}</span><b>${unit(n,u)}<small>${t==null?'Sin meta':'de '+unit(t,u)}</small></b></div>`;}).join('')}
    ${btn('food-facts','Todos los nutrientes','list','fd-link')}</section>`,
    `<div class="fd-activity"><div class="fd-card"><span class="fd-activity-symbol">${ic('train',24)}</span><h2>Pasos</h2><b>${steps==null?'—':num(steps,0)}</b><small>${steps==null?'Sin registro':'pasos registrados'}</small>${btn('steps-open','Registrar o importar','','fd-pill',`data-day="${key}"`)}</div>
    <div class="fd-card"><span class="fd-activity-symbol burn">${ic('fire',24)}</span><h2>Calorías quemadas</h2><b>${goal.burned==null?'—':num(goal.burned,0)}<small> kcal</small></b><small>${sessions} ${sessions===1?'entrenamiento':'entrenamientos'}${goal.burned==null?' · Estimación incompleta':''}</small></div></div>
    <div class="fd-card fd-water"><span aria-hidden="true">💧</span><div><small>Agua bebida registrada</small><b>${day.water==null?'Sin registro':num(day.water)+' ml'}</b>${goal.water==null?'':`<small>de ${num(goal.water)} ml</small>`}</div>${btn('food-water','Registrar agua','','fd-pill')}</div>`
  ];
  return `<food-carousel aria-label="Resumen diario"><div class="fd-track food-meters">${slides.map((html,i)=>`<section class="fd-slide" aria-label="${slideNames[i]}">${html}</section>`).join('')}</div><div class="fd-pages" aria-label="Páginas del resumen">${slideNames.map((name,i)=>`<button data-act="food-slide" data-slide="${i}" aria-label="${name}" title="${name}" aria-pressed="${rememberedSlide===i}">${ic(['fire','layers','train'][i],16)}<span>${['Energía','Nutrientes','Actividad'][i]}</span></button>`).join('')}</div></food-carousel>`;
}
function energyBalance(day,consumed,goal,sessions){
  const total=goal.maintenance!=null && goal.burned!=null ? goal.maintenance+goal.burned : null;
  const diff=total!=null && day.entries.length && consumed!=null ? Math.round(total-consumed) : null;
  const row=(label,n)=>`<div><dt>${label}</dt><dd>${Number.isFinite(n)?num(Math.round(n),0)+' kcal':'Pendiente'}</dd></div>`;
  return `<section class="fd-card fd-balance"><h2>Balance del día</h2><dl>
    ${row('Gasto sin ejercicio',goal.maintenance)}
    ${goal.rest!=null?`<div class="fd-rest"><dt>De los cuales, en reposo</dt><dd>${num(Math.round(goal.rest),0)} kcal</dd></div>`:''}
    ${row('Ejercicio registrado'+(goal.burned==null?' · parcial':''),goal.knownBurn)}
    ${row('Gasto total estimado · 24 h',total)}
    ${row('Comida registrada',consumed)}
    </dl><strong>${diff==null?(day.entries.length?'Balance pendiente':'Sin comidas registradas'):diff===0?'Gasto e ingesta iguales':num(Math.abs(diff),0)+' kcal '+(diff>0?'por debajo del gasto':'por encima del gasto')}</strong>
    ${diff!=null&&!day.complete?'<small>Provisional · diario de comida abierto</small>':''}
    ${sessions.length?`<details class="credits"><summary>Ver calorías por entrenamiento</summary>${sessions.map(w=>{
      const known=Number.isFinite(w.activeKcal)&&w.activeKcal>=0;
      const method=!known?'Calorías activas pendientes':w.kind!=='cardio'?'Tiempo activo × tasa personal':w.cardio.manual!=null?'Valor introducido':'Estimación por actividad (MET)';
      return `<button class="food-row" data-act="record" data-id="${esc(w.id)}"><span><strong>${esc(w.name)}</strong><small>${method}</small></span><b>${known?num(w.activeKcal,0)+' kcal':'—'}</b>${ic('right',14)}</button>`;
    }).join('')}</details>`:''}</section>`;
}
export function foodPage(s,ui){
  const today=dayKey(new Date()), key=ui.foodDay||today, d=parseDay(key);
  const start=ui.foodStart?parseDay(ui.foodStart):addDays(d,-5),end=addDays(start,6);
  const days=Array.from({length:7},(_,i)=>{
    const date=addDays(start,i),k=dayKey(date),record=diary(s,k),h=record.entries.length&&!record.complete?'partial':foodRing(record.entries,nutritionDay(s,k).kcal);
    return `<button class="fd-date ${k===key?'selected':''} ${k>today?'future':''}" data-act="food-day" data-day="${k}" aria-label="${shortDate(date)}, ${ringInfo[h][1]}" aria-pressed="${k===key}"><small>${['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][date.getDay()]}</small><b class="fd-ring fd-ring-${h}">${date.getDate()}</b></button>`;
  }).join('');
  const day=diary(s,key),totals=sumNutrition(day.entries),goal=nutritionDay(s,key),streak=foodStreak(s,key);
  return `<div class="food-layout"><div class="fd-head"><h1>Alimentación</h1><div><button class="fd-pill fd-legend-trigger" data-act="food-legend" aria-label="Colores de los anillos"><i class="fd-ring fd-ring-empty"></i></button><button class="fd-pill fd-streak" data-act="food-streak" aria-label="Racha de comida de ${streak} días">${ic('fire',19)} ${streak}</button></div></div>
  <section class="fd-calendar" aria-label="Calendario de comidas"><div class="fd-week"><span>${shortDate(start)} – ${shortDate(end)}</span><div>${ib('food-prev','left','Semana anterior')}${action('today','Hoy','')}${ib('food-next','right','Semana siguiente')}</div></div><div class="fd-dates">${days}</div></section>
  ${summaryPages(s,key,day,totals,goal)}
  ${energyBalance(day,totals.kcal,goal,(s.history||[]).filter(w=>w.day===key))}
  <div class="fd-plan-actions">${btn('profile-measures','Peso e IMC','list','fd-pill',`data-day="${key}"`)}${btn('profile-plan','Mi plan','target','fd-pill',`data-day="${key}"`)}</div>${goal.reason?`<p class="fd-reason">${esc(goal.reason)}</p>`:''}
  <section class="food-log"><div class="panel-title"><strong>${day.entries.length?(day.complete?'Diario completo':'Diario parcial'):'Sin comidas registradas'}</strong>${day.entries.length&&key<=today?touchToggle('data-act="food-complete"',!!day.complete,day.complete?'Reabrir día':'Completar día','check','day-check'):''}</div><div class="panel-title"><h2>Comidas del día</h2>${btn('food-add','Añadir comida','plus','button primary small fd-add')}</div>
  ${day.entries.length ? `<div class="fd-card fd-entries">${day.entries.slice().reverse().map(e=>`<button class="food-row" data-act="food-entry" data-id="${e.id}"><span class="fd-utensil">${ic('meal',21)}</span><span><strong>${esc(e.name)}</strong><small>${e.grams!=null?num(e.grams,2)+' g':num(e.qty,3)+' × '+esc(e.serving)}</small></span><b>${unit(sumNutrition([e]).kcal,'kcal')}</b>${ic('right',14)}</button>`).join('')}</div>`:`<div class="fd-empty"><div aria-hidden="true"><span>🥗</span><i></i></div></div>`}</section>
  </div>`;
}
function foodForm(barcode=''){
  return `<form id="food-editor">${labelControls()}${field('name','Nombre del alimento','','maxlength="100" required')}${field('serving','Tamaño de ración','','placeholder="Ej. 30 g o 1 unidad" maxlength="80" required')}
   ${field('grams','Gramos por ración (si se conocen)','','inputmode="decimal"')}${field('pack','Raciones por envase','','inputmode="decimal" placeholder="Opcional"')}${field('barcode','Código de barras',barcode,'inputmode="numeric" maxlength="32"')}
   <h3>Valores por ración</h3><p class="form-help">Copia los valores de la etiqueta. Deja en blanco los nutrientes que desconozcas.</p><div class="food-inputs">${nutrients.map(([id,label,u])=>field(id,label+' ('+u+')','','inputmode="decimal" '+(id==='kcal'?'required':''))).join('')}</div>${submit('save','Guardar alimento')}</form>`;
}
function directory(s){
  const db=library(s);
  return `<label class="search-field">${ic('search')}<input type="search" id="food-search" placeholder="Buscar en mi biblioteca" aria-label="Buscar en mi biblioteca"></label>
  <div class="food-commands">${action('new','Crear alimento','plus')}${action('recipe','Crear combinación','layers')}${action('scan','Escanear código','camera')}</div>
  ${[['foods','Alimentos guardados'],['meals','Mis combinaciones']].map(([kind,title])=>`<section class="food-directory"><h3>${title}</h3>${db[kind].map(f=>`<button class="food-row" data-food-search="${esc(f.name+' '+(f.barcode||''))}" data-act="food-portion" data-id="${f.id}" data-kind="${kind}"><span><strong>${esc(f.name)}</strong><small>${esc(f.serving)} · ${unit(f.nutrients.kcal,'kcal')}</small></span>${ic('plus',18)}</button>`).join('')||'<p class="form-help">Todavía no hay registros.</p>'}</section>`).join('')}<p id="food-no-results" class="form-help" hidden>Sin coincidencias en tu biblioteca.</p>`;
}
function portion(f,kind){
  return `<form id="food-portion" data-id="${f.id}" data-kind="${kind}"><p>${esc(f.serving)} · ${unit(f.nutrients.kcal,'kcal')} por ración</p>
   ${f.pack!=null?`<p class="form-help">${num(f.pack)} raciones por envase</p>`:''}
   ${f.parts?`<p class="form-help">${f.parts.map(p=>esc(p.name)+' × '+num(p.qty)).join(', ')} · Rinde ${num(f.yield)} raciones.</p>`:''}
   ${!gramsPerServing(f)?field('referenceGrams','Peso de una ración para usar gramos (g)','','inputmode="decimal" placeholder="Opcional, según etiqueta o báscula"'):''}
   <label class="form-line">Registrar en<select name="portionUnit"><option value="servings">Raciones</option><option value="grams">Gramos</option></select></label>${gramsPerServing(f)>0?`<p class="form-help">1 ración = ${num(gramsPerServing(f),2)} g</p>`:''}${field('qty','Cantidad consumida','1','inputmode="decimal" required')}
   <output class="sheet-help" data-portion-preview data-energy="${f.nutrients.kcal??''}" data-mass="${gramsPerServing(f)??''}" aria-live="polite">${unit(f.nutrients.kcal,'kcal')}</output><details class="credits"><summary>Valores por ración</summary>${details(f.nutrients)}</details>${submit('log','Registrar en el día')}</form>`;
}
function recipe(db){
  if(!db.foods.length)return '<p class="form-help">Guarda un alimento para usarlo como ingrediente.</p>'+action('new','Crear alimento','plus');
  return `<form id="food-recipe">${field('name','Nombre de la comida','','maxlength="100" required')}${field('yield','Raciones que rinde la preparación','1','inputmode="decimal" required')}
  ${field('cooked','Peso final de toda la receta (g)','','inputmode="decimal" placeholder="Opcional"')}<h3>Ingredientes</h3><p class="form-help">Indica cuántas raciones de cada ingrediente lleva la preparación completa.</p>
  ${db.foods.map(f=>`<label class="form-line"><span>${esc(f.name)}<small class="food-serving">${esc(f.serving)}</small></span><input inputmode="decimal" name="part-${f.id}" aria-label="Raciones de ${esc(f.name)}" placeholder="0"></label>`).join('')}${submit('save-recipe','Guardar combinación')}</form>`;
}
const numberValue=v=> { const str=String(v??'').trim().replace(',','.'); if(!str)return null; return /^\d+(?:\.\d+)?$/.test(str)&&Number.isFinite(+str)?+str:NaN; };
if(typeof document!=='undefined'){
  const previewPortion=event=>{
    const form=event.target.closest('#food-portion');
    if(!form)return;
    const output=form.querySelector('[data-portion-preview]'),amount=numberValue(form.elements.qty.value);
    const grams=form.elements.portionUnit.value==='grams',basis=numberValue(output.dataset.mass)||numberValue(form.elements.referenceGrams?.value);
    const energy=numberValue(output.dataset.energy);
    output.textContent=validate(amount,true)&&energy!=null&&(!grams||validate(basis,true))?'Esta cantidad: '+unit(energy*(grams?amount/basis:amount),'kcal'):'Indica una cantidad y su peso de referencia.';
  };
  document.addEventListener('input',previewPortion);
  document.addEventListener('change',previewPortion);
}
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
    const reader=new window.ZXing.BrowserMultiFormatReader();
    const result=await reader.decodeFromImageUrl(url);
    return result.getText();
  }finally{URL.revokeObjectURL(url);}
}
function lookup(code,api){
  const barcode=code.trim();
  if(!/^\d{6,32}$/.test(barcode)){api.toast('Introduce el código numérico del envase.');return;}
  const food=library(api.state).foods.find(f=>f.barcode===barcode);
  if(food){api.open(food.name,portion(food,'foods'));return;}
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
      api.open('Añadir comida',directory(api.state));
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
    case 'food-portion':{const f=db[kind].find(x=>x.id===button.dataset.id);if(f)api.open(f.name,portion(f,kind));return;}
    case 'food-save':{
      const data=readForm('food-editor');if(!data)return;
      const name=data.get('name').trim(), serving=data.get('serving').trim(), barcode=data.get('barcode').trim(), pack=numberValue(data.get('pack')), values={};
      if(!name||!serving||(pack!==null&&!validate(pack,true))||(barcode&&!/^\d{6,32}$/.test(barcode))){api.toast('Revisa el nombre, la ración y los datos del envase.');return;}
      for(const [id,label] of nutrients){
        const n=numberValue(data.get(id));
        if((id==='kcal'||n!=null)&&!validate(n)){api.toast('Revisa el valor de '+label.toLowerCase()+'.');return;}
        values[id]=n;
      }
      const grams=numberValue(data.get('grams'));
      if(grams!==null&&!validate(grams,true)){api.toast('Revisa los gramos por ración.');return;}
      const food={id:uid(),grams,name,serving,barcode,pack,nutrients:values};
      let duplicate=false;
      await changeFood(api,lib=>{duplicate=!!barcode&&lib.foods.some(f=>f.barcode===barcode);if(!duplicate)lib.foods.push(food);});
      if(duplicate){api.toast('Ya hay un alimento con ese código. Búscalo en tu biblioteca.');return;}
      api.render();api.open(name,portion(food,'foods'));return;
    }
    case 'food-log':{
      const form=document.getElementById('food-portion'),data=readForm('food-portion');if(!data)return;
      const amount=numberValue(data.get('qty'));if(!validate(amount,true)){api.toast('Indica una cantidad mayor que cero.');return;}
      const id=form.dataset.id, group=form.dataset.kind;
      const basis=numberValue(data.get('referenceGrams'));
      if((basis!=null&&!validate(basis,true))||(data.get('portionUnit')==='grams'&&!gramsPerServing(db[group].find(x=>x.id===id)||{})&&!validate(basis,true))){api.toast('Indica cuántos gramos pesa una ración.');return;}
      await changeFood(api,lib=>{const f=lib[group].find(x=>x.id===id);if(!f)return;
        if(basis!=null)f.grams=basis;
        const grams=data.get('portionUnit')==='grams'?amount:null;
        const qty=grams==null?amount:grams/gramsPerServing(f);
        if(!validate(qty,true))return;
        const day=makeDay(lib,key);day.complete=false;
        day.entries.push({id:uid(),source:id,qty,grams,name:f.name,serving:f.serving,nutrients:{...f.nutrients}});});
      api.close();api.render();api.pulse();api.toast('Comida registrada.');return;
    }
    case 'food-recipe':api.open('Nueva combinación',recipe(db));return;
    case 'food-save-recipe':{
      const data=readForm('food-recipe');if(!data)return;
      const yieldCount=numberValue(data.get('yield')),name=data.get('name').trim(),parts=[];
      if(!name||!validate(yieldCount,true)){api.toast('Indica un nombre y cuántas raciones rinde.');return;}
      for(const f of db.foods){
        const qty=numberValue(data.get('part-'+f.id));
        if(qty===null||qty===0)continue;
        if(!validate(qty,true)){api.toast('Revisa las raciones de '+f.name+'.');return;}
        parts.push({id:f.id,name:f.name,qty,nutrients:f.nutrients});
      }
      if(!parts.length){api.toast('Añade al menos un ingrediente.');return;}
      const values=sumNutrition(parts);
      for(const [id] of nutrients)if(values[id]!=null)values[id]/=yieldCount;
      const cooked=numberValue(data.get('cooked'));
      if(cooked!=null&&!validate(cooked,true)){api.toast('Revisa el peso final en gramos.');return;}
      const meal={id:uid(),grams:cooked==null?null:cooked/yieldCount,name,yield:yieldCount,serving:'1 ración de la preparación',parts:parts.map(({id,name,qty})=>({id,name,qty})),nutrients:values};
      await changeFood(api,lib=>lib.meals.push(meal));api.render();api.open(name,portion(meal,'meals'));return;
    }
    case 'food-scan':{
      api.open('Escanear alimento',`<p class="sheet-help">Fotografía el código de barras completo y enfocado. Se buscará en tus alimentos guardados.</p><label class="progress-photo"><span>${ic('camera')} Fotografiar código</span><input id="food-scan-file" type="file" accept="image/*" capture="environment"></label><p id="food-scan-result" role="status" class="form-help"></p><form id="food-code">${field('code','Escribir código de barras','','inputmode="numeric" required')}${submit('lookup','Buscar código')}</form>`);
      const input=document.getElementById('food-scan-file'),result=document.getElementById('food-scan-result');
      input.onchange=async()=>{
        if(!input.files[0])return;result.textContent='Leyendo código…';
        try{const code=await scanImage(input.files[0]);if(result.isConnected&&result.closest('dialog')?.open)lookup(code,api);}
        catch{result.textContent='No se pudo leer. Prueba otra foto o escribe los números del código.';}
        input.value='';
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
      api.open(e.name,`<p class="sheet-help">${e.grams!=null?num(e.grams,2)+' g · ':''}${num(e.qty,3)} × ${esc(e.serving)}</p>${details(sumNutrition([e]))}${btn('food-remove','Quitar de este día','trash','text-danger wide',`data-id="${e.id}"`)}`);return;
    }
    case 'food-remove':{
      await changeFood(api,lib=>{const d=makeDay(lib,key);d.complete=false;d.entries=d.entries.filter(x=>x.id!==button.dataset.id);});api.close();api.render();return;
    }
  }
}
