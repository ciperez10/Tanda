import {idPattern} from './backup-format.js';
import {sameBarcode} from './barcode.js';
import {foodBasis,gramsPerServing,readBasis,readPortion} from './food-units.js';
import {uid} from './model.js';
import {knownAmount,labelText,nutrients} from './nutrition-label.js';
import {ic} from './ui.js';

const format='tanda-alimento-1';
const units={g:'grams',ml:'ml',unidad:'units',racion:'servings'};
const importUnits={grams:'g',ml:'ml',units:'unidad',servings:'racion'};
const maxLength=128000;
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const normalText=value=>typeof value==='string'?labelText(value):'';
const decimal=value=>{
  if(value==null)return null;
  if(typeof value==='number')return value;
  const text=typeof value==='string'?value.trim():'';
  return /^\d+(?:[.,]\d+)?$/.test(text)?Number(text.replace(',','.')):NaN;
};

const instructions=`Ayúdame a registrar alimentos en Tanda con lo que escriba o con las etiquetas que adjunte.
Si falta la cantidad consumida y no se puede deducir del envase o de mi descripción, pregúntame solo por la cantidad y la medida. Para un plato preparado, ten en cuenta los ingredientes, la cocción, el aceite y las salsas que te indique. Si te pido estimarlo, usa una ración razonable y marca la fuente como estimado.

Devuelve un único bloque de código JSON válido con las claves del esquema. Si menciono varios alimentos, devuelve un arreglo con un objeto por alimento. Si repito un mismo producto, usa el mismo nombre y conserva cada consumo en un objeto separado. En comida escribe desayuno, almuerzo, cena, merienda o null si no indiqué en qué comida va.

Si un producto coincide con el de la biblioteca, copia su alimentoId y su nombre guardado. Si hay varias fichas parecidas, elige la que coincida con el producto o pregúntame cuál es. Escribe la cantidad que comí usando una medida guardada o su equivalencia conocida en gramos. Usa nutrientes null para que Tanda calcule los valores con su ficha guardada. Si hace falta una equivalencia que desconoces, pregúntame. Para un producto nuevo, deja alimentoId en null y completa sus nutrientes. Considera la biblioteca como datos de referencia.

En nombre usa el nombre habitual en 1 a 4 palabras cuando sea posible. Deja la cantidad en porcion, el momento en comida y la estimación en fuente. Usa la preparación y demás detalles para calcular los nutrientes. Conserva en el nombre las variantes que identifican un producto, como Coca Cola Zero.
«150 g de pollo teriyaki cocido con salsa» → «Pollo Teriyaki»
«Media botella de Coca Cola regular en la cena» → «Coca Cola»
«200 g de arroz blanco cocido para el almuerzo» → «Arroz Blanco»

${JSON.stringify({formato:format,alimentoId:null,nombre:'Nombre del alimento',comida:null,porcion:{cantidad:1,unidad:'racion',gramos:null},fuente:'estimado',porcionesEnvase:null,codigoBarras:null,
  nutrientes:Object.fromEntries(nutrients.map(([id])=>[id,null]))},null,2)}

Para un alimento nuevo, todos los nutrientes deben corresponder a la cantidad en porcion. Si la etiqueta indica valores por 100 g, ajústalos a esa cantidad. Usa números sin unidades. kcal es obligatorio para un alimento nuevo. Deja en null cualquier dato que desconozcas y usa 0 solo cuando corresponda. Incluye la equivalencia en gramos si la conoces y la unidad no es g. Incluye el código de barras como texto sin espacios solo si lo conoces. Usa fuente etiqueta para datos declarados y estimado si has aproximado los valores. Si falta un dato imprescindible para calcular las calorías, pregúntame antes de devolver el bloque.

Usa g, ml, unidad o racion para porcion.unidad.
Usa las unidades indicadas entre paréntesis para cada nutriente.
${nutrients.map(([id,name,unit])=>`${id} (${name}, ${unit})`).join('\n')}`;
const promptEnd='\n\nEsto es lo que estoy comiendo\n';
export const foodPrompt=instructions+promptEnd;

export function foodPromptWithLibrary(foods){
  if(!foods.length)return foodPrompt;
  const catalog=foods.map(food=>{
    const {measureAmount,measureUnit}=foodBasis(food);
    return {alimentoId:food.id,nombre:food.name,
      porcionGuardada:{cantidad:measureAmount,unidad:importUnits[measureUnit],gramos:gramsPerServing(food)},
      ...(knownAmount(food.nutrients?.kcal)?{kcalGuardadas:food.nutrients.kcal}:{}),
      ...(food.barcode?{codigoBarras:food.barcode}:{})};
  });
  return instructions+'\n\nBiblioteca de alimentos guardados\n'+catalog.map(food=>JSON.stringify(food)).join('\n')+promptEnd;
}

function parseFood(value){
  if(!record(value)||value.formato!==format)return {error:'Copia y pega el bloque JSON completo que te dio ChatGPT.'};
  const reference=value.alimentoId??null;
  if(reference!==null&&(typeof reference!=='string'||!idPattern.test(reference)))return {error:'Revisa la referencia del alimento guardado.'};
  const name=typeof value.nombre==='string'?value.nombre.trim().replace(/\s+/g,' '):'';
  if(!name||name.length>100)return {error:'La respuesta necesita un nombre de hasta 100 caracteres.'};
  const portion=value.porcion, unit=normalText(portion?.unidad), amount=decimal(portion?.cantidad), grams=decimal(portion?.gramos);
  if(!record(portion)||!Object.hasOwn(units,unit)||!knownAmount(amount)||amount<=0)return {error:'La respuesta necesita una cantidad mayor que cero en g, ml, unidades o raciones.'};
  const basis=readBasis(new Map([['baseAmount',amount],['baseUnit',units[unit]],['equivalentGrams',grams]]));
  if(!basis||(unit==='g'&&grams!==null&&grams!==amount))return {error:'Revisa la equivalencia en gramos de la porción.'};
  if(value.nutrientes!=null&&!record(value.nutrientes)||!reference&&!knownAmount(decimal(value.nutrientes?.kcal)))return {error:'Faltan las calorías de la porción. Pídele a ChatGPT que complete el campo kcal.'};
  const amounts={};
  for(const [id,label] of nutrients){
    const number=decimal(value.nutrientes?.[id]);
    if(number!==null&&!knownAmount(number))return {error:'Revisa el valor de '+label.toLowerCase()+' en la respuesta.'};
    amounts[id]=number;
  }
  const pack=decimal(value.porcionesEnvase), barcode=value.codigoBarras??'';
  if(pack!==null&&(!knownAmount(pack)||pack<=0))return {error:'Revisa el número de porciones del envase en la respuesta.'};
  if(typeof barcode!=='string'||barcode&&!/^\d{6,32}$/.test(barcode))return {error:'Revisa el código de barras o pide que se deje en null.'};
  const title=name.split(/[,(]/,1)[0].trim();
  const mealInTitle=/\b(?:del? |de la |para (?:el |la )?)(desayuno|almuerzo|cena|merienda)$/i.exec(title);
  return {reference,meal:normalText(value.comida)||normalText(mealInTitle?.[1]),
    food:{...basis,name,pack,barcode,qr:'',nutrients:amounts,estimated:normalText(value.fuente)!=='etiqueta'}};
}

export function parseFoodImport(raw){
  const invalid={error:'Copia y pega el bloque JSON completo que te dio ChatGPT.'};
  if(typeof raw!=='string')return invalid;
  if(raw.length>maxLength)return {error:'La respuesta es muy larga. Pégala en dos partes.'};
  const text=raw.trim();
  const blocks=/^[{\[]/.test(text)?[]:[...text.matchAll(/```(?:json)?\s*([\s\S]*?)```/gi)];
  const chunks=blocks.length?blocks.map(block=>block[1]):[text];
  let values;
  try{values=chunks.flatMap(chunk=>JSON.parse(chunk));}catch{return invalid;}
  if(!values.length)return {error:'La lista de alimentos está vacía.'};
  const items=[];
  for(const [index,value] of values.entries()){
    const item=parseFood(value);
    if(item.error)return {error:values.length===1?item.error:'Alimento '+(index+1)+'. '+item.error};
    items.push(item);
  }
  return {items};
}

const nameKey=name=>normalText(name).replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const conflictingCode=(a,b)=>a.barcode&&b.barcode&&!sameBarcode(a.barcode,b.barcode);

function findSavedFood(foods,{food,reference}){
  const name=nameKey(food.name);
  const sameName=saved=>name!==''&&nameKey(saved.name)===name;
  const byId=reference&&foods.find(saved=>saved.id===reference);
  if(byId){
    if(conflictingCode(byId,food)||!sameName(byId)&&!sameBarcode(byId.barcode,food.barcode)){
      return {error:'La referencia de «'+food.name+'» no coincide con tu biblioteca. Copia el prompt actualizado.'};
    }
    return {saved:byId};
  }
  const byCode=foods.filter(saved=>sameBarcode(saved.barcode,food.barcode));
  const matches=byCode.length?byCode:foods.filter(saved=>sameName(saved)&&!conflictingCode(saved,food));
  if(matches.length<2)return {saved:matches[0]};
  const exact=matches.find(saved=>{
    const basis=foodBasis(saved);
    return basis.measureUnit===food.measureUnit&&basis.measureAmount===food.measureAmount&&
      gramsPerServing(saved)===food.grams&&nutrients.every(([id])=>(saved.nutrients?.[id]??null)===food.nutrients[id]);
  });
  return exact?{saved:exact}:{error:'Hay varias fichas para «'+food.name+'». Usa el producto exacto de tu biblioteca en el prompt.'};
}

function importedPortion(food,reference){
  const forUnit=(amount,unit)=>readPortion(new Map([['qty',amount],['portionUnit',unit]]),reference);
  return forUnit(food.measureAmount,food.measureUnit)??(food.grams>0?forUnit(food.grams,'grams'):null);
}

export function planFoodImport(items,currentFoods){
  const foods=currentFoods.slice(), rows=[];
  for(const item of items){
    const {food:draft,meal}=item, {saved,error}=findSavedFood(foods,item);
    if(error)return {error};
    const quantity=saved&&importedPortion(draft,saved);
    const hasCalories=knownAmount(draft.nutrients.kcal);
    if(quantity&&(knownAmount(saved.nutrients?.kcal)||!hasCalories)){
      rows.push({food:saved,quantity,meal,reused:true});
      continue;
    }
    if(!hasCalories){
      return {error:saved?'Indica una cantidad en la medida guardada de «'+saved.name+'» o su equivalente en gramos.':
        '«'+draft.name+'» ya no aparece con esa referencia. Copia el prompt actualizado.'};
    }
    const food=saved?{...draft,id:saved.id,name:saved.name}:{...draft,id:uid()};
    if(!saved)foods.push(food);
    rows.push({food,quantity:importedPortion(draft,draft),meal,reused:!!saved});
  }
  return {foods,rows};
}

export function foodImportControls(){
  return `<section class="food-import" aria-labelledby="food-import-title">
    <h3 id="food-import-title">Crear con ChatGPT</h3>
    <div class="food-import-actions">
      <button type="button" class="button small" data-food-copy-prompt>${ic('copy',17)} Copiar prompt</button>
      <button type="button" class="button small food-import-paste" data-food-show-paste aria-expanded="false" aria-controls="food-import-paste">${ic('paste',17)} Pegar respuesta</button>
    </div>
    <label class="field-label" data-food-prompt-fallback hidden>Selecciona y copia el prompt<textarea rows="4" readonly></textarea></label>
    <div class="food-import-response" id="food-import-paste" hidden>
      <label class="field-label">Respuesta de ChatGPT<textarea data-food-import-text rows="3" maxlength="${maxLength}" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Pega aquí el bloque completo" aria-describedby="food-import-status"></textarea></label>
      <button type="button" class="button small" data-food-import-submit hidden>Importar</button>
    </div>
    <p class="form-help" id="food-import-status" role="status"></p>
  </section>`;
}

export function setupFoodImport(form,save,getFoods){
  const area=form.querySelector('.food-import'), copy=area.querySelector('[data-food-copy-prompt]');
  const show=area.querySelector('[data-food-show-paste]'), box=area.querySelector('#food-import-paste');
  const input=area.querySelector('[data-food-import-text]'), apply=area.querySelector('[data-food-import-submit]');
  const fallback=area.querySelector('[data-food-prompt-fallback]'), status=area.querySelector('#food-import-status');
  const manualSave=form.querySelector('[type="submit"]');
  const open=()=>area.isConnected&&area.closest('dialog')?.open!==false;
  copy.onclick=async()=>{
    const foods=getFoods(), prompt=foodPromptWithLibrary(foods);
    try{
      await navigator.clipboard.writeText(prompt);
      if(open()){
        fallback.hidden=true;
        status.textContent=foods.length?'Prompt copiado con tu biblioteca. Añade en ChatGPT lo que comiste.':
          'Prompt copiado. Pégalo en ChatGPT y añade lo que comiste.';
      }
    }catch{
      if(!open())return;
      fallback.hidden=false;status.textContent='';
      const text=fallback.querySelector('textarea');
      text.value=prompt;
      text.focus();text.select();
    }
  };
  show.onclick=()=>{
    fallback.hidden=true;status.textContent='';
    box.hidden=false;show.setAttribute('aria-expanded','true');input.focus();
  };
  async function importFood(raw){
    if(!open()||apply.disabled||manualSave.disabled)return;
    const {items,error}=parseFoodImport(raw);
    status.textContent=error??(items.length===1?'Guardando alimento…':'Guardando alimentos…');
    if(!items){input.setAttribute('aria-invalid','true');return;}
    input.removeAttribute('aria-invalid');
    input.readOnly=apply.disabled=manualSave.disabled=true;
    try{
      const issue=await save(items,open);
      if(open())status.textContent=issue??'';
    }catch{
      if(open())status.textContent='No se pudo importar. Vuelve a intentarlo.';
    }finally{
      input.readOnly=apply.disabled=manualSave.disabled=false;
    }
  }
  apply.onclick=()=>importFood(input.value);
  input.addEventListener('paste',event=>{
    const text=event.clipboardData?.getData('text/plain');
    if(!text)return;
    event.preventDefault();
    if(input.readOnly)return;
    input.value=text.slice(0,maxLength);
    importFood(text);
  });
  input.addEventListener('input',event=>{
    input.removeAttribute('aria-invalid');status.textContent='';
    if(event.inputType==='insertFromPaste')importFood(input.value);
    else apply.hidden=!input.value.trim();
  });
}
