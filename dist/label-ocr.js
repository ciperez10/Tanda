import {esc,ic} from './ui.js';
import {parseServing} from './food-units.js';

const labels = [
  ['trans', /^(?:grasas?\s+trans|trans\s+fat)/,'g'],
  ['saturated', /^(?:grasas?\s+saturadas?|saturadas?|saturated\s+fat)/,'g'],
  ['fat', /^(?:grasas?(?:\s+total(?:es)?)?|total\s+fat|fat)\b/,'g'],
  ['protein', /^(?:proteinas?|proteins?)\b/,'g'],
  ['carbs', /^(?:carbohidratos?(?:\s+total(?:es)?)?|hidratos\s+de\s+carbono|(?:total\s+)?carbohydrates?)\b/,'g'],
  ['fiber', /^(?:fibra(?:\s+(?:alimentaria|dietetica))?|dietary\s+fib(?:er|re)|fib(?:er|re))\b/,'g'],
  ['addedSugar', /^(?:azucares?\s+(?:anadidos?|agregados?)|added\s+sugars?)\b/,'g'],
  ['sugar', /^(?:azucares?(?:\s+totales?)?|azucar(?:\s+total)?|(?:total\s+)?sugars?)\b/,'g'],
  ['sodium', /^(?:sodio|sodium)\b/,'mg'], ['potassium', /^(?:potasio|potassium)\b/,'mg'],
  ['cholesterol', /^(?:colesterol|cholesterol)\b/,'mg'],
  ['vitA', /^(?:vitamina?|vit\.?)\s*a\b/,'µg RAE'],
  ['vitC', /^(?:vitamina?|vit\.?)\s*c\b/,'mg'],
  ['vitD', /^(?:vitamina?|vit\.?)\s*d\b/,'ug'],
  ['calcium', /^(?:calcio|calcium)\b/,'mg'],
  ['iron', /^(?:hierro|iron)\b/,'mg']
];
const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[µμ]/g,'u').trim();
function amount(raw) {
  if(!raw||/^[1-9]\d*[.,]\d{3}$/.test(raw))return null;
  if(!/^\d+(?:[.,]\d+)?$/.test(raw))return null;
  const n=Number(raw.replace(',','.'));
  return Number.isFinite(n)?n:null;
}
const servingPattern=/^(?:tamano\s+de\s+(?:(?:la|una)\s+)?(?:porcion|racion)|serving\s+size|porcion|racion)\s*[:=]?\s*/;
const perHundred=/\b(?:por|per)\s*100\s*(g|ml)\b/;
const perPortion=/\b(?:por|per)\s+(?:(?:una|one)\s+)?(?:porcion|racion|serving)\b/;
const packHeading=/\b(?:racion(?:es)?|porcion(?:es)?|servings?)\s+(?:por|per)\s+(?:envase|empaque|paquete|container|package)\b/;
const metricAmount=String.raw`(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l|gramos?|grams?|mililitros?|milliliters?|litros?|liters?)\.?`;
const metricInParentheses=new RegExp(String.raw`\(\s*${metricAmount}\s*\)$`);
const metricAlone=new RegExp(String.raw`^${metricAmount}$`);
export function labelBasis(serving){
  const text=normalize(serving||'');
  const metric=text.match(metricInParentheses)||text.match(metricAlone);
  if(metric){
    const n=amount(metric[1]), u=metric[2];
    const measureUnit=/^(?:ml|mil|l)/.test(u)?'ml':'grams';
    return n>0?{measureAmount:n*(/^(?:kg|l)/.test(u)?1000:1),measureUnit}:null;
  }
  return text==='1 envase completo'?{measureAmount:1,measureUnit:'units'}:parseServing(serving);
}

export function parseNutritionLabel(text) {
  const rows=text.split(/\r?\n|[•·]|\s+\+\s+/).map(s=>s.trim()).filter(Boolean), joined=normalize(rows.join(' '));
  const found=new Map(), ambiguous=new Set();
  function offer(name,value,line) {
    if(value==null||value===''||ambiguous.has(name))return;
    const prior=found.get(name);
    if(prior&&prior.value!==value){found.delete(name);ambiguous.add(name);}
    else found.set(name,{name,value,line});
  }
  const hundred=joined.match(perHundred);
  // A serving count and a separate set of values for the whole package are different.
  const packageColumn=rows.some(row=>{
    const heading=normalize(row);
    return /\b(?:per\s+(?:package|container)|por\s+(?:envase|empaque|paquete))\b/.test(heading) && !packHeading.test(heading);
  });
  let ambiguousBasis=!!(hundred&&perPortion.test(joined)) ||
    (packageColumn && (!!hundred||perPortion.test(joined)));
  const hundredUnits=new Set([...joined.matchAll(/\b(?:por|per)\s*100\s*(g|ml)\b/g)].map(m=>m[1]));
  if(hundredUnits.size>1)ambiguousBasis=true;
  // Prepared/unprepared columns may have different serving bases even without "100 g".
  if(/\b(?:preparado|as prepared)\b/.test(joined)&&/\b(?:sin preparar|en seco|as packaged|unprepared)\b/.test(joined))ambiguousBasis=true;
  for(let i=0;i<rows.length;i++){
    let original=rows[i];
    const onlyLabel=s=>labels.some(([,pattern])=>s.replace(pattern,'').trim()==='') || /^(?:calorias?|calories|energia|energy)$/.test(s);
    const valueLine=/^\d+(?:[.,]\d+)?(?:\s*(?:g|mg|mcg|ug|kcal))?(?:\s+\d+(?:[.,]\d+)?\s*%)?$/i;
    if(onlyLabel(normalize(original)) && valueLine.test(rows[i+1]||'') &&
      !onlyLabel(normalize(rows[i-1]||'x')) && !valueLine.test(rows[i+2]||'')){
      original+=' '+rows[++i];
    }
    const line=normalize(original).replace(/^[\s|•*:—–-]+/,'');
    if(packHeading.test(line)){
      const count=line.replace(packHeading,'').trim().replace(/^(?:[:=]\s*)?(?:about\s+|aprox(?:\.|imadamente)?\s*)?/,'').trim();
      const servings=amount(count);
      if(!hundred&&!ambiguousBasis&&servings>0)offer('pack',servings,original);
      continue;
    }
    const serving=line.match(servingPattern);
    if(serving){
      const descriptor=original.slice(serving[0].length).trim()||rows[i+1]||'';
      if(/^\d/.test(descriptor)&&/\b(?:g|kg|mg|ml|l|oz|tazas?|cups?|unidades?|piezas?|pieces?|gramos?|grams?|cucharadas?|rebanadas?|slices?)\b/.test(normalize(descriptor).replace(/(\d)([a-z])/g,'$1 $2'))&&descriptor.length<=80){
        if(!hundred&&!packageColumn){
          offer('serving',descriptor,original);
          const basis=labelBasis(descriptor);
          if(basis?.measureUnit==='grams')offer('grams',basis.measureAmount,original);
        }
      }
    }
    if(ambiguousBasis||/[<>≤≥]|menos de|less than|trazas/.test(line))continue;
    if(/^(?:calorias?|calories|energia|energy|valor energetico|contenido energetico)\b/.test(line)){
      const rest=line.replace(/^(?:calorias?|calories|energia|energy|valor energetico|contenido energetico)\s*[:=]?\s*/,'');
      const kcal=[...rest.matchAll(/(\d+(?:[.,]\d+)?)\s*kcal\b/g)];
      const extras=rest.replace(/\d+(?:[.,]\d+)?\s*(?:kcal|kj|%)/g,'').replace(/[|/():\s]/g,'');
      if(kcal.length===1 && extras==='')offer('kcal',amount(kcal[0][1]),original);
      else if(/^(?:calorias?|calories)\b/.test(line)&&/^\d+(?:[.,]\d+)?$/.test(rest))offer('kcal',amount(rest),original);
      continue;
    }
    const included=line.match(/^(?:includes?|incluye)\s+(\d+(?:[.,]\d+)?|o)\s*g\s+(?:de\s+)?(?:added\s+sugars?|azucares?\s+(?:anadidos?|agregados?))(?:\s+\d+(?:[.,]\d+)?\s*%)?\s*$/);
    if(included){offer('addedSugar',amount(included[1]==='o'?'0':included[1]),original);continue;}
    for(const [id,pattern,wanted] of labels){
      const m=line.match(pattern);
      if(!m)continue;
      const remaining=line.slice(m[0].length).replace(/\d+(?:[.,]\d+)?\s*%/g,'').trim()
        .replace(/^o(?=\s*(?:mcg|ug|mg|g)\b)/,'0');
      const quantities=remaining.match(/^[:|=\s]*(\d+(?:[.,]\d+)?)\s*(mcg|ug|mg|g)\s*(rae|ear)?\s*[|*]*$/);
      if(!quantities)break;
      const n=amount(quantities[1]),u=quantities[2];
      if(n==null||id==='vitA'&&(!quantities[3]||!['mcg','ug'].includes(u)))break;
      const factor={g:1,mg:.001,ug:.000001,mcg:.000001};
      const value=id==='vitA'?n:n*factor[u]/factor[wanted];
      offer(id,Number(value.toPrecision(12)),original);
      break;
    }
  }
  if(hundred&&!ambiguousBasis){
    offer('serving','100 '+hundred[1],hundred[0]);
    if(hundred[1]==='g')offer('grams',100,hundred[0]);
  }
  if(packageColumn&&!ambiguousBasis){
    found.delete('pack');
    offer('serving','1 envase completo','Valores por envase');
  }
  return {fields:[...found.values()],ambiguousBasis};
}

const base=new URL('./assets/label-ocr/',import.meta.url);
let loadingEngine;
async function engine() {
  if(window.Tesseract)return window.Tesseract;
  if(!loadingEngine)loadingEngine=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=new URL('tesseract.min.js',base).href;
    script.onload=()=>resolve(window.Tesseract);
    script.onerror=()=>{loadingEngine=null;reject(new Error('No se pudo abrir el motor de lectura.'));};
    document.head.append(script);
  });
  return loadingEngine;
}
export async function prepareFoodPhoto(file,longest=2000,maxScale=2) {
  const url=URL.createObjectURL(file),img=new Image();
  try{
    img.src=url;await img.decode();
    const largest=Math.max(img.naturalWidth,img.naturalHeight);
    if(!largest)throw new Error('Imagen ilegible.');
    const scale=Math.min(maxScale,longest/largest);
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    return canvas;
  }finally{URL.revokeObjectURL(url);}
}
export async function recognizeLabel(image,onProgress) {
  const t=await engine();
  const worker=await t.createWorker(['eng','spa'],1,{
    workerPath:new URL('worker.min.js',base).href,workerBlobURL:false,
    corePath:new URL('tesseract-core-lstm.wasm.js',base).href,
    langPath:base.href.replace(/\/$/,''),gzip:false,cacheMethod:'none',
    logger:msg=>{if(msg.status==='recognizing text')onProgress?.(Math.round(msg.progress*100));}
  });
  try{
    await worker.setParameters({tessedit_pageseg_mode:'6',user_defined_dpi:'220'});
    const read=async()=>{
      const {data}=await worker.recognize(image);
      return {text:data.text,...parseNutritionLabel(data.text)};
    };
    const first=await read();
    const essentials=['kcal','protein','carbs','fat','serving'];
    const score=result=>result.fields.reduce((sum,f)=>sum+(essentials.includes(f.name)?3:1),0);
    if(first.ambiguousBasis||essentials.every(name=>first.fields.some(field=>field.name===name)))return first;
    await worker.setParameters({tessedit_pageseg_mode:'11'});
    const second=await read();
    return second.ambiguousBasis||score(second)>score(first)?second:first;
  } finally {await worker.terminate();}
}
export function labelControls(){
  return `<div id="label-tools"><p class="form-help">Encuadra la tabla completa y el tamaño de la porción. Puedes leer etiquetas en español o inglés.</p>
  <div class="food-commands"><button type="button" class="button small" data-act="food-label" data-source="camera">${ic('camera',16)} Tomar foto</button><button type="button" class="button small" data-act="food-label" data-source="library">${ic('photo',16)} Elegir imagen</button></div>
  <input data-ocr-file type="file" accept="image/*" aria-label="Imagen de la etiqueta nutricional" hidden><p data-ocr-status class="form-help" role="status"></p><div data-ocr-review></div></div>`;
}
export function scanLabelIntoForm(button,nutrientDefs) {
  const form=button.closest('#food-editor'), input=form.querySelector('[data-ocr-file]');
  const status=form.querySelector('[data-ocr-status]'), review=form.querySelector('[data-ocr-review]');
  if(button.dataset.source==='camera')input.setAttribute('capture','environment');else input.removeAttribute('capture');
  input.value='';
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    const controls=[...form.querySelectorAll('[data-act="food-label"]')];
    controls.forEach(b=>b.disabled=true);
    review.replaceChildren();status.textContent='Preparando la lectura en este dispositivo…';
    try{
      const canvas=await prepareFoodPhoto(file);
      const result=await recognizeLabel(canvas,p=>{if(status.isConnected)status.textContent='Leyendo la etiqueta… '+p+' %';});
      if(!form.isConnected)return;
      const titles=Object.fromEntries(nutrientDefs.map(([id,title,u])=>[id,title+' ('+u+')']));
      Object.assign(titles,{basis:'Valores nutricionales por',pack:'Raciones por envase'});
      status.textContent=result.ambiguousBasis?'Se detectaron varias bases de cálculo. Transcribe los nutrientes de una sola columna.':result.fields.length?'Compara las cantidades con la etiqueta y selecciona las que quieras usar.':'Sin cantidades inequívocas. Puedes probar una foto más nítida o completar los campos a mano.';
      const candidates=result.fields.filter(f=>form.elements.namedItem(f.name));
      const serving=result.fields.find(f=>f.name==='serving'), mass=result.fields.find(f=>f.name==='grams');
      let basis=serving&&labelBasis(serving.value);
      if(!basis && mass)basis={measureAmount:mass.value,measureUnit:'grams'};
      if(basis&&form.elements.baseUnit){
        const value=basis.measureUnit==='grams'?basis.measureAmount+' g':basis.measureUnit==='ml'?basis.measureAmount+' ml':serving.value;
        candidates.unshift({name:'basis',value,line:serving?.line??mass.line,basis});
      }
      if(!basis && serving)status.textContent+=' Comprueba la cantidad de referencia que aparece en la etiqueta: '+serving.value+'.';
      review.innerHTML=`<details><summary>Ver foto y texto leído</summary><img alt="Etiqueta para revisar" src="${canvas.toDataURL('image/jpeg',.78)}"><p class="form-help" style="white-space:pre-wrap">${esc(result.text)}</p></details>${candidates.map((f,i)=>`<label class="group-option"><input type="checkbox" data-ocr-choice="${i}" ${(f.basis?form.dataset.id:form.elements.namedItem(f.name).value)?'':'checked'}><span><b>${esc(titles[f.name])} · ${esc(f.value)}</b><small class="food-serving">${esc(f.line)}</small></span></label>`).join('')}${candidates.length?'<button type="button" class="button wide" data-ocr-apply>Usar valores seleccionados</button>':''}`;
      const apply=review.querySelector('[data-ocr-apply]');
      if(apply)apply.onclick=()=>{
        const selected=[...review.querySelectorAll('[data-ocr-choice]:checked')];
        if(!selected.length){status.textContent='Selecciona al menos un valor.';return;}
        for(const mark of selected){
          const f=candidates[Number(mark.dataset.ocrChoice)],target=form.elements.namedItem(f.name);
          if(f.basis){
            form.elements.baseAmount.value=f.basis.measureAmount;
            form.elements.baseUnit.value=f.basis.measureUnit;
            form.elements.equivalentGrams.value=f.basis.measureUnit!=='grams'&&mass?mass.value:'';
            form.elements.baseUnit.dispatchEvent(new Event('change',{bubbles:true}));
            continue;
          }
          target.value=f.value;target.dispatchEvent(new Event('input',{bubbles:true}));
        }
        status.textContent=selected.length+' valores trasladados al formulario. Revisa los campos y guarda el alimento.';
        review.replaceChildren();
      };
    }catch{status.textContent='No se pudo leer la etiqueta. Prueba con otra foto o introduce los valores a mano.';}
    finally{controls.forEach(b=>b.disabled=false);}
  };
  input.click();
}
