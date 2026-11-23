import {dayKey, parseDay, addDays, weekStart, shortDate, num, uid} from './model.js';
import {btn, ib, esc, ic} from './ui.js';
import {nutritionDay} from './profile.js';

export const nutrients = [
  ['kcal','Calorías','kcal'], ['protein','Proteína','g'], ['carbs','Carbohidratos','g'],
  ['fat','Grasa total','g'], ['saturated','Grasa saturada','g'], ['trans','Grasas trans','g'],
  ['cholesterol','Colesterol','mg'], ['sodium','Sodio','mg'], ['sugar','Azúcar','g'],
  ['fiber','Fibra','g'], ['vitA','Vitamina A','µg RAE'], ['vitC','Vitamina C','mg'],
  ['calcium','Calcio','mg'], ['iron','Hierro','mg']
];
const emptyLibrary = () => ({foods:[], meals:[], days:{}});
const emptyDay = () => ({water:0, entries:[]});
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
    total[id]=entries.some(e=>e.nutrients[id]==null)?null:entries.reduce((v,e)=>v+e.qty*e.nutrients[id],0);
  }
  return total;
}
function meter(label,n,target,u){
  const hasGoal=Number.isFinite(target)&&target>=0;
  const percent=n==null||!hasGoal?0:target===0?(n>0?100:0):Math.min(100,100*n/target);
  return `<div class="food-meter"><span>${label}</span><strong>${n==null?'Sin dato':num(n)}<small>${hasGoal?' / '+num(target):''} ${u}</small></strong>${hasGoal?`<progress value="${percent}" max="100"></progress>`:''}</div>`;
}
export function foodPage(s,ui){
  const key=ui.foodDay||dayKey(new Date()), d=parseDay(key), start=weekStart(d);
  const days=Array.from({length:7},(_,i)=>{
    const date=addDays(start,i),k=dayKey(date);
    return `<button class="calendar-day ${k===key?'selected':''}" data-act="food-day" data-day="${k}" aria-pressed="${k===key}"><span>${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'][i]}</span><b>${date.getDate()}</b></button>`;
  }).join('');
  const day=diary(s,key), totals=sumNutrition(day.entries), goal=nutritionDay(s,key);
  const remaining=goal.kcal!=null&&totals.kcal!=null?goal.kcal-totals.kcal:null;
  const summary=remaining==null?'Calorías registradas':remaining<0?'Calorías sobre la meta':'Calorías restantes';
  return `<div class="page-head"><div><div class="date-line">${ic('calendar',16)}${shortDate(d)}</div><h1>Alimentación</h1></div>${btn('food-add','Añadir comida','plus','button primary')}</div>
  <div class="food-layout"><section class="panel food-calendar"><div class="panel-title"><h2>Calendario</h2><div class="week-nav">${ib('food-prev','left','Semana anterior')}${action('today','Hoy','')}${ib('food-next','right','Semana siguiente')}</div></div><div class="calendar-strip">${days}</div></section>
  <section class="panel food-summary"><div class="panel-title"><h2>${summary}</h2>${btn('profile-open','Mi perfil','gear','button small')}</div>
  <div class="food-energy"><b>${remaining==null?(totals.kcal==null?'—':num(totals.kcal,0)):num(Math.abs(remaining),0)}</b> kcal</div>
  <p class="subtle">${goal.kcal==null?esc(goal.reason||'Completa tu perfil para estimar tu meta.'):`${unit(totals.kcal,'kcal')} registradas de ${unit(goal.kcal,'kcal')} estimadas. ${esc(goal.reason||'')}`}</p>
  <div class="food-meters">${meter('Proteína',totals.protein,goal.protein,'g')}${meter('Carbohidratos',totals.carbs,goal.carbs,'g')}${meter('Grasa total',totals.fat,goal.fat,'g')}${meter('Azúcar total',totals.sugar,goal.sugar,'g')}${meter('Agua bebida',day.water,goal.water,'ml')}${meter('Quemadas al entrenar',goal.burned,null,'kcal')}</div>
  ${action('water','Registrar agua','plus')}</section>
  <section class="panel food-log"><div class="panel-title"><h2>Comidas del día</h2><span class="subtle">${day.entries.length}</span></div>
  ${day.entries.map(e=>`<button class="food-row" data-act="food-entry" data-id="${e.id}"><span><strong>${esc(e.name)}</strong><small>${num(e.qty,3)} × ${esc(e.serving)}</small></span><b>${unit(e.qty*e.nutrients.kcal,'kcal')}</b>${ic('right',14)}</button>`).join('')||'<p class="food-empty">Aún no has registrado comidas para este día.</p>'}
  <details class="credits"><summary>Nutrientes del día</summary>${details(totals)}</details></section></div>`;
}
function foodForm(barcode=''){
  return `<form id="food-editor">${field('name','Nombre del alimento','','maxlength="100" required')}${field('serving','Tamaño de ración','','placeholder="Ej. 30 g o 1 unidad" maxlength="80" required')}
   ${field('pack','Raciones por envase','','inputmode="decimal" placeholder="Opcional"')}${field('barcode','Código de barras',barcode,'inputmode="numeric" maxlength="32"')}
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
   ${field('qty','Raciones consumidas','1','inputmode="decimal" required')}
   <details class="credits"><summary>Valores por ración</summary>${details(f.nutrients)}</details>${submit('log','Registrar en el día')}</form>`;
}
function recipe(db){
  if(!db.foods.length)return '<p class="form-help">Guarda un alimento para usarlo como ingrediente.</p>'+action('new','Crear alimento','plus');
  return `<form id="food-recipe">${field('name','Nombre de la comida','','maxlength="100" required')}${field('yield','Raciones que rinde la preparación','1','inputmode="decimal" required')}
  <h3>Ingredientes</h3><p class="form-help">Indica cuántas raciones de cada ingrediente lleva la preparación completa.</p>
  ${db.foods.map(f=>`<label class="form-line"><span>${esc(f.name)}<small class="food-serving">${esc(f.serving)}</small></span><input inputmode="decimal" name="part-${f.id}" aria-label="Raciones de ${esc(f.name)}" placeholder="0"></label>`).join('')}${submit('save-recipe','Guardar combinación')}</form>`;
}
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
    case 'food-day': case 'food-prev': case 'food-next': case 'food-today':
      api.ui.foodDay=act==='food-day'?button.dataset.day:act==='food-today'?dayKey(new Date()):dayKey(addDays(parseDay(key),act==='food-prev'?-7:7));api.render();return;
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
      const food={id:uid(),name,serving,barcode,pack,nutrients:values};
      let duplicate=false;
      await changeFood(api,lib=>{duplicate=!!barcode&&lib.foods.some(f=>f.barcode===barcode);if(!duplicate)lib.foods.push(food);});
      if(duplicate){api.toast('Ya hay un alimento con ese código. Búscalo en tu biblioteca.');return;}
      api.render();api.open(name,portion(food,'foods'));return;
    }
    case 'food-log':{
      const form=document.getElementById('food-portion'),data=readForm('food-portion');if(!data)return;
      const qty=numberValue(data.get('qty'));if(!validate(qty,true)){api.toast('Indica una cantidad de raciones mayor que cero.');return;}
      const id=form.dataset.id, group=form.dataset.kind;
      await changeFood(api,lib=>{const f=lib[group].find(x=>x.id===id);if(f)makeDay(lib,key).entries.push({id:uid(),source:id,qty,name:f.name,serving:f.serving,nutrients:{...f.nutrients}});});
      api.close();api.render();api.toast('Comida registrada.');return;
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
      const meal={id:uid(),name,yield:yieldCount,serving:'1 ración de la preparación',parts:parts.map(({id,name,qty})=>({id,name,qty})),nutrients:values};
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
    case 'food-water':api.open('Agua bebida',`<form id="food-water"><p class="sheet-help">Total de agua bebida el ${shortDate(parseDay(key))}.</p>${field('ml','Mililitros del día',diary(api.state,key).water,'inputmode="decimal" required')}${submit('save-water','Guardar agua')}</form>`);return;
    case 'food-save-water':{
      const data=readForm('food-water');if(!data)return;
      const ml=numberValue(data.get('ml'));if(!validate(ml)){api.toast('Indica los mililitros de agua.');return;}
      await changeFood(api,lib=>{makeDay(lib,key).water=ml;});api.close();api.render();return;
    }
    case 'food-entry':{
      const e=diary(api.state,key).entries.find(x=>x.id===button.dataset.id);if(!e)return;
      api.open(e.name,`<p class="sheet-help">${num(e.qty)} × ${esc(e.serving)}</p>${details(sumNutrition([e]))}${btn('food-remove','Quitar de este día','trash','text-danger wide',`data-id="${e.id}"`)}`);return;
    }
    case 'food-remove':{
      await changeFood(api,lib=>{const d=makeDay(lib,key);d.entries=d.entries.filter(x=>x.id!==button.dataset.id);});api.close();api.render();return;
    }
  }
}
