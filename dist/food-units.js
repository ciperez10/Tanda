import {num} from './model.js';
import {esc} from './ui.js';

const units={grams:'Gramos (g)',ml:'Mililitros (ml)',units:'Unidades',servings:'Raciones'};
const positive=n=>Number.isFinite(n)&&n>0;
const decimal=value=>{
  const text=String(value??'').trim().replace(',','.');
  return /^\d+(?:\.\d+)?$/.test(text)?Number(text):NaN;
};
function label(amount,unit){
  const suffix={grams:'g',ml:'ml',units:amount===1?'unidad':'unidades',servings:amount===1?'ración':'raciones'};
  return num(amount,3)+' '+suffix[unit];
}
export function parseServing(text){
  const m=/^\s*(\d+(?:[.,]\d+)?)\s*(g|gramos?|ml|mililitros?|unidades?|unidad|piezas?|raci[oó]n|raciones?)\s*$/i.exec(text||'');
  if(!m||!positive(decimal(m[1])))return null;
  const u=m[2].toLowerCase();
  return {measureAmount:decimal(m[1]),measureUnit:u.startsWith('g')?'grams':u.startsWith('m')?'ml':u.startsWith('r')?'servings':'units'};
}
function basis(f){
  if(Object.hasOwn(units,f.measureUnit)&&positive(f.measureAmount))return {measureAmount:f.measureAmount,measureUnit:f.measureUnit};
  return parseServing(f.serving)??{measureUnit:'servings',measureAmount:1};
}
export function gramsPerServing(f){
  if(positive(f.referenceGrams))return f.referenceGrams;
  // A journal snapshot stores consumed grams; library definitions store grams per serving.
  if(positive(f.grams))return positive(f.qty)?f.grams/f.qty:f.grams;
  const b=basis(f);
  return b.measureUnit==='grams'?b.measureAmount:null;
}
export function basisFields(f={}){
  const b=basis(f);
  return `<div class="food-inputs"><label class="field-label">Valores nutricionales por<input name="baseAmount" required inputmode="decimal" value="${f.serving||f.measureUnit?b.measureAmount:1}"></label><label class="field-label">Medida<select name="baseUnit">${Object.entries(units).map(([id,title])=>`<option value="${id}" ${id===b.measureUnit?'selected':''}>${title}</option>`).join('')}</select></label></div>
    <details class="credits" data-gram-equivalent ${b.measureUnit==='grams'?'hidden':''}><summary>Añadir equivalencia en gramos</summary><label class="field-label">Peso de la cantidad indicada (g)<input name="equivalentGrams" inputmode="decimal" value="${b.measureUnit==='grams'?'':gramsPerServing(f)??''}"></label></details>`;
}
export function readBasis(data,f={}){
  const measureAmount=decimal(data.get('baseAmount')),measureUnit=data.get('baseUnit');
  if(!positive(measureAmount)||!Object.hasOwn(units,measureUnit))return null;
  const equivalent=String(data.get('equivalentGrams')??'').trim();
  const grams=measureUnit==='grams'?measureAmount:equivalent?decimal(equivalent):null;
  if(grams!==null&&!positive(grams))return null;
  const old=basis(f);
  const unchanged=old.measureUnit===measureUnit && old.measureAmount===measureAmount;
  return {measureAmount,measureUnit,grams,serving:unchanged&&f.serving?f.serving:label(measureAmount,measureUnit)};
}
function factors(f){
  const b=basis(f), options={[b.measureUnit]:b.measureAmount};
  options.servings??=1;
  const mass=gramsPerServing(f);
  if(mass)options.grams=mass;
  return options;
}
function unitOptions(options,selected){
  return Object.entries(options).map(([u,n])=>`<option value="${u}" data-factor="${n}" ${u===selected?'selected':''}>${units[u]}</option>`).join('');
}
export function ingredientFields(f,qty=null){
  const options=factors(f),selected=basis(f).measureUnit, id=esc(f.id),name=esc(f.name);
  const amount=positive(qty)?Number((qty*options[selected]).toPrecision(13)):'';
  return `<div class="food-inputs" data-portion-controls><label class="field-label">${name}<input name="part-${id}" aria-label="Cantidad de ${name}" inputmode="decimal" placeholder="0" value="${amount}"></label><label class="field-label">Medida<select name="unit-${id}" aria-label="Medida de ${name}" data-prev="${selected}">${unitOptions(options,selected)}</select></label></div>`;
}
export function readIngredient(data,f){
  const input=String(data.get('part-'+f.id)??'').trim();
  if(!input)return 0;
  const amount=decimal(input);
  if(amount===0)return 0;
  const factor=factors(f)[data.get('unit-'+f.id)];
  const qty=amount/factor;
  return positive(factor)&&positive(qty)?qty:NaN;
}
export function readPortion(data,f){
  const amount=decimal(data.get('qty')),amountUnit=data.get('portionUnit'),factor=factors(f)[amountUnit];
  const qty=amount/factor;
  if(!positive(amount)||!positive(factor)||!positive(qty))return null;
  return {qty,grams:amountUnit==='grams'?amount:null,amount,amountUnit};
}
export function portionLabel(entry){
  if(positive(entry.amount)&&Object.hasOwn(units,entry.amountUnit))return label(entry.amount,entry.amountUnit);
  if(positive(entry.grams))return label(entry.grams,'grams');
  return num(entry.qty,3)+' × '+(entry.serving||'1 ración');
}
export function portionFields(f,entry=null){
  const b=basis(f),options=factors(f);
  const selected=entry&&Object.hasOwn(options,entry.amountUnit)?entry.amountUnit:entry?.grams>0?'grams':b.measureUnit;
  const amount=entry?.amountUnit===selected&&positive(entry.amount)?entry.amount:(entry?.qty??1)*options[selected];
  const energy=f.nutrients?.kcal;
  const kcal=Number.isFinite(energy)?num((entry?.qty??1)*energy,1)+' kcal':'Calorías pendientes';
  return `<div class="food-inputs" data-portion-controls><label class="field-label">Cantidad consumida<input name="qty" inputmode="decimal" required value="${esc(amount)}"></label>
    <label class="field-label">Medida<select name="portionUnit" data-prev="${selected}">${unitOptions(options,selected)}</select></label>
    <output class="sheet-help" data-portion-preview data-energy="${energy??''}" aria-live="polite">${kcal}</output></div>`;
}
if(typeof document!=='undefined'){
  const refresh=({target})=>{
    if(target.name==='baseUnit'){
      const group=target.form?.querySelector('[data-gram-equivalent]');
      if(group)group.hidden=target.value==='grams';
    }
    const controls=target.closest('[data-portion-controls]');
    if(!controls)return;
    const select=controls.querySelector('select'),field=controls.querySelector('input'),output=controls.querySelector('output');
    const factor=Number(select.selectedOptions[0].dataset.factor);
    let amount=decimal(field.value);
    if(target===select&&select.dataset.prev!==select.value){
      const old=Array.from(select.options).find(o=>o.value===select.dataset.prev);
      if(old&&positive(amount)){
        amount=Number((amount/Number(old.dataset.factor)*factor).toPrecision(13));
        field.value=String(amount);
      }
      select.dataset.prev=select.value;
    }
    if(!output)return;
    const cal=decimal(output.dataset.energy);
    output.textContent=positive(amount)&&Number.isFinite(cal)?num(amount/factor*cal,1)+' kcal':'Calorías pendientes';
  };
  document.addEventListener('input',refresh);
  document.addEventListener('change',refresh);
}
