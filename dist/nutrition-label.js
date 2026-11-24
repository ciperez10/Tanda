import {parseServing} from './food-units.js';
import {num} from './model.js';
import {esc} from './ui.js';

const main = [
  ['kcal','Calorías','kcal','energy-kcal'], ['protein','Proteína','g','proteins'],
  ['carbs','Carbohidratos','g','carbohydrates'], ['fat','Grasa total','g','fat']
];
const other = [
  ['saturated','Grasa saturada','g','saturated-fat'], ['trans','Grasas trans','g','trans-fat'],
  ['monounsaturated','Grasa monoinsaturada','g','monounsaturated-fat'],
  ['polyunsaturated','Grasa poliinsaturada','g','polyunsaturated-fat'],
  ['omega3','Omega 3','g','omega-3-fat'], ['omega6','Omega 6','g','omega-6-fat'],
  ['cholesterol','Colesterol','mg','cholesterol'], ['sodium','Sodio','mg','sodium'], ['salt','Sal','g','salt'],
  ['fiber','Fibra','g','fiber'], ['sugar','Azúcares totales','g','sugars'],
  ['addedSugar','Azúcares añadidos','g','added-sugars'], ['sugarAlcohol','Polialcoholes','g','polyols']
];
const vitamins = [
  ['vitD','Vitamina D','µg','vitamin-d'], ['vitA','Vitamina A','µg RAE','vitamin-a'],
  ['vitC','Vitamina C','mg','vitamin-c'], ['vitE','Vitamina E','mg','vitamin-e'],
  ['vitK','Vitamina K','µg','vitamin-k'], ['b1','Tiamina (B1)','mg','vitamin-b1'],
  ['b2','Riboflavina (B2)','mg','vitamin-b2'], ['b3','Niacina (B3)','mg','vitamin-pp'],
  ['b5','Ácido pantoténico (B5)','mg','pantothenic-acid'], ['b6','Vitamina B6','mg','vitamin-b6'],
  ['b7','Biotina (B7)','µg','biotin'], ['folate','Folato (B9)','µg DFE'],
  ['folicAcid','Ácido fólico','µg','folic-acid'], ['b12','Vitamina B12','µg','vitamin-b12'],
  ['choline','Colina','mg','choline']
];
const minerals = [
  ['calcium','Calcio','mg','calcium'], ['iron','Hierro','mg','iron'], ['potassium','Potasio','mg','potassium'],
  ['magnesium','Magnesio','mg','magnesium'], ['phosphorus','Fósforo','mg','phosphorus'],
  ['zinc','Zinc','mg','zinc'], ['iodine','Yodo','µg','iodine'], ['selenium','Selenio','µg','selenium'],
  ['copper','Cobre','mg','copper'], ['manganese','Manganeso','mg','manganese'], ['chromium','Cromo','µg','chromium'],
  ['molybdenum','Molibdeno','µg','molybdenum'], ['chloride','Cloruro','mg','chloride'], ['fluoride','Flúor','mg','fluoride']
];
export const nutrientGroups=[['Grasas, fibra y otros',other],['Vitaminas',vitamins],['Minerales',minerals]];
export const nutrients=[...main,...other,...vitamins,...minerals];
export const primaryNutrients=main;
export const nutrientById=new Map(nutrients.map(row=>[row[0],row]));
export const labelText=text=>String(text??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[µμ]/g,'u').toLowerCase().trim();
export const sameBasis=(a,b)=>!!a&&!!b&&a.measureUnit===b.measureUnit&&a.measureAmount===b.measureAmount;
export const knownAmount=value=>Number.isFinite(value)&&value>=0;
export const nutrientInput=value=>knownAmount(value)?value.toLocaleString('en-US',{useGrouping:false,maximumSignificantDigits:15}):'';
const mass={g:1,mg:.001,ug:.000001,mcg:.000001};
export function convertLabelMass(value,from,to){
  const a=mass[labelText(from)], b=mass[labelText(to).split(' ')[0]];
  return knownAmount(value)&&a&&b?finite(Number((value*a/b).toPrecision(12))):null;
}
export const amountPattern=String.raw`(?:\d+(?:[.,]\d+)*|[.,]\d+)`;
export function labelNumber(raw,language=''){
  const value=String(raw??'').trim();
  if(!/^(?:\d+(?:[.,]\d+)*|[.,]\d+)$/.test(value))return null;
  const sep=value.includes('.')&&value.includes(',')?(value.lastIndexOf('.')>value.lastIndexOf(',')?'.':','):'';
  if(sep){
    const group=sep==='.'?',':'.', [whole,fraction,...rest]=value.split(sep);
    const grouping=group==='.'?/^\d{1,3}(?:\.\d{3})*$/:/^\d{1,3}(?:,\d{3})*$/;
    return !rest.length&&grouping.test(whole)&&/^\d+$/.test(fraction)?finite(Number(whole.replaceAll(group,'')+'.'+fraction)):null;
  }
  if(/^[1-9]\d{0,2}(?:[.,]\d{3})+$/.test(value)){
    const group=language==='en'?',':language==='es'?'.':'';
    if(!group)return null;
    if(value.includes(group))return finite(Number(value.replaceAll(group,'')));
  }
  return finite(Number(value.replace(',','.')));
}
const finite=n=>Number.isFinite(n)?n:null;
const metric=String.raw`(${amountPattern})\s*(kg|ml|g|l|gramos?|grams?|mililitros?|millilit(?:er|re)s?|litros?|lit(?:er|re)s?)`;
const metricEnd=new RegExp(String.raw`\(\s*${metric}\.?\s*\)\s*$`);
const metricMeasure=new RegExp(String.raw`^${metric}\.?(?:\s*\([^()]+\))?$`);
const household=/^(?:\d|[¼½¾⅓⅔⅛⅜⅝⅞])[^;]{0,100}\b(?:fl\s*oz|oz|tazas?|cups?|tbsp|tsp|tablespoons?|teaspoons?|cucharad[ai]tas?|cucharadas?|rebanadas?|slices?|pieces?|piezas?|units?|unidades?|bars?|barras?|botellas?|bottles?|scoops?|medidas?|galletas?|cookies?|envases?|packages?|packs?|containers?|cans?|latas?|raci[oó]n|raciones?|servings?)\b/;
export function labelBasis(serving,language=''){
  const text=labelText(serving).replace(/(?<=\d)\s+(?=\d{3}(?:\s*[a-z]|[.,]))/g,'');
  const match=text.match(metricEnd)||text.match(metricMeasure);
  if(match){
    const n=labelNumber(match[1],language), u=match[2];
    return n>0?{measureAmount:n*(/^(?:kg|l)/.test(u)?1000:1),measureUnit:/^(?:ml|mil|l)/.test(u)?'ml':'grams'}:null;
  }
  if(text==='1 envase completo')return {measureAmount:1,measureUnit:'units'};
  return parseServing(text)??(household.test(text)?{measureAmount:1,measureUnit:'servings'}:null);
}

const topOrder=['fat','saturated','trans','monounsaturated','polyunsaturated','omega3','omega6','cholesterol',
  'sodium','salt','carbs','fiber','sugar','addedSugar','sugarAlcohol','protein'];
const bottomOrder=['vitD','calcium','iron','potassium',...vitamins.slice(1).map(([id])=>id),...minerals.slice(3).map(([id])=>id)];
const indented=new Set(['saturated','trans','monounsaturated','polyunsaturated','omega3','omega6','fiber','sugar','addedSugar','sugarAlcohol','folicAcid']);
const percent=value=>knownAmount(value)?num(value,3)+' %':typeof value==='string'&&/^<\d+(?:\.\d+)?$/.test(value)?value+' %':'';
export function nutritionLabel(food,choices=null){
  const values=food.nutrients??{}, {dailyValues={},declared={},approximatePack=false}=food.labelInfo??{};
  const choice=(id,title)=>choices?.has(id)?`<input type="checkbox" data-label-pick="${id}" aria-label="Incluir ${esc(title)}" ${choices.get(id)?'checked':''}>`:'';
  const hasDaily=nutrients.some(([id])=>percent(dailyValues[id]));
  const amount=(id,unit)=>knownAmount(values[id])?num(values[id],5)+(unit&&id!=='kcal'?' '+unit:''):
    typeof declared[id]==='string'?declared[id]:'';
  const row=id=>{
    const [,title,unit]=nutrientById.get(id);
    const value=amount(id,unit), dv=percent(dailyValues[id]);
    if(!value&&!dv)return '';
    return `<div class="nutrition-line ${indented.has(id)?'nutrition-indent':''}"><dt><label>${choice(id,title)}<b>${title}</b></label></dt>
      <dd><span>${esc(value)}</span>${hasDaily?`<strong class="nutrition-percentage">${dv?'<span class="sr">Valor diario </span>':''}${esc(dv)}</strong>`:''}</dd></div>`;
  };
  const macros=topOrder.map(row).join(''), micros=bottomOrder.map(row).join('');
  const serving=food.serving||'Por confirmar';
  const pack=food.pack>0&&knownAmount(food.pack)?`<label class="nutrition-pack">${choice('pack','porciones por envase')}<span>${approximatePack?'Aprox. ':''}${num(food.pack,3)} ${food.pack===1?'porción':'porciones'} por envase</span></label>`:'';
  return `<section class="nutrition-label" aria-label="Información nutricional">
    <h3>Información nutricional</h3>${pack}
    <div class="nutrition-serving"><label>${choice('serving','tamaño de porción')}<strong>Tamaño de porción</strong></label><b>${esc(serving)}</b></div>
    <div class="nutrition-calories"><small>Cantidad por porción</small><div><label>${choice('kcal','calorías')}<strong>Calorías</strong></label><b>${esc(amount('kcal')||'—')}</b></div></div>
    ${hasDaily?'<p class="nutrition-daily">% Valor diario*</p>':''}
    ${macros?`<dl>${macros}</dl>`:''}
    ${micros?`<dl class="nutrition-micros">${micros}</dl>`:''}
    ${hasDaily?'<small class="nutrition-note">* Porcentajes declarados en la etiqueta.</small>':''}
  </section>`;
}
