import {ic} from './ui.js';
import {amountPattern,convertLabelMass,labelBasis,labelNumber,labelText,nutrientById,sameBasis} from './nutrition-label.js';
import {contrastFoodPhoto,cropFoodPhoto,fullPhoto,prepareFoodPhoto} from './food-photo.js';
import {labelCropControls,setupLabelCrop} from './label-crop.js';
import {beginLabelReview,renderLabelReview} from './label-review.js';

export {labelBasis};

const labels = [
  ['trans', /^(?:grasas?\s+trans|trans\s+fat)\b/],
  ['saturated', /^(?:grasas?\s+saturadas?|saturadas?|saturated\s+fat)\b/],
  ['monounsaturated', /^(?:grasas?\s+monoinsaturadas?|monounsaturated\s+fat)\b/],
  ['polyunsaturated', /^(?:grasas?\s+poliinsaturadas?|polyunsaturated\s+fat)\b/],
  ['omega3', /^omega[\s-]*3\b/], ['omega6', /^omega[\s-]*6\b/],
  ['fat', /^(?:grasas?(?:\s+total(?:es)?)?|total\s+fat|fat)\b/],
  ['protein', /^(?:proteinas?|proteins?)\b/],
  ['carbs', /^(?:carbohidratos?(?:\s+total(?:es)?)?|hidratos\s+de\s+carbono|(?:total\s+)?carbohydrates?)\b/],
  ['fiber', /^(?:fibra(?:\s+(?:alimentaria|dietetica))?|dietary\s+fib(?:er|re)|fib(?:er|re))\b/],
  ['addedSugar', /^(?:azucares?\s+(?:anadidos?|agregados?)|added\s+sugars?)\b/],
  ['sugarAlcohol', /^(?:sugar\s+alcohols?|polialcoholes?|polyols?|polioles?)\b/],
  ['sugar', /^(?:azucares?(?:\s+totales?)?|azucar(?:\s+total)?|(?:total\s+)?sugars?)\b/],
  ['sodium', /^(?:sodio|sodium)\b/], ['salt', /^(?:salt|sal)\b/],
  ['cholesterol', /^(?:colesterol|cholesterol)\b/],
  ['vitA', /^(?:vitamina?\s+|vit\.?\s*)a\b/], ['vitC', /^(?:vitamina?\s+|vit\.?\s*)c\b/],
  ['vitD', /^(?:vitamina?\s+|vit\.?\s*)d(?:[23])?\b/], ['vitE', /^(?:vitamina?\s+|vit\.?\s*)e\b/],
  ['vitK', /^(?:vitamina?\s+|vit\.?\s*)k(?:[12])?\b/],
  ['b1', /^(?:thiamin(?:e)?|tiamina|(?:vitamina?\s+|vit\.?\s*)b[\s-]*1)\b/],
  ['b2', /^(?:riboflavin(?:a)?|(?:vitamina?\s+|vit\.?\s*)b[\s-]*2)\b/],
  ['b3', /^(?:niacin(?:a)?|(?:vitamina?\s+|vit\.?\s*)(?:b[\s-]*3|pp))\b/],
  ['b5', /^(?:acido\s+pantotenico|pantothenic\s+acid|(?:vitamina?\s+|vit\.?\s*)b[\s-]*5)\b/],
  ['b6', /^(?:pyridoxine|piridoxina|(?:vitamina?\s+|vit\.?\s*)b[\s-]*6)\b/],
  ['b7', /^(?:biotin(?:a)?|(?:vitamina?\s+|vit\.?\s*)b[\s-]*7)\b/],
  ['folate', /^(?:folates?|folatos?|(?:vitamina?\s+|vit\.?\s*)b[\s-]*9)\b/],
  ['folicAcid', /^(?:acido\s+folico|folic\s+acid)\b/],
  ['b12', /^(?:cobalamin(?:a)?|(?:vitamina?\s+|vit\.?\s*)b[\s-]*12)\b/],
  ['choline', /^(?:choline|colina)\b/],
  ['calcium', /^(?:calcio|calcium)\b/], ['iron', /^(?:hierro|iron)\b/], ['potassium', /^(?:potasio|potassium)\b/],
  ['magnesium', /^(?:magnesio|magnesium)\b/], ['phosphorus', /^(?:fosforo|phosphorus)\b/],
  ['zinc', /^(?:zinc|cinc)\b/], ['iodine', /^(?:yodo|iodine|iodo)\b/], ['selenium', /^(?:selenio|selenium)\b/],
  ['copper', /^(?:cobre|copper)\b/], ['manganese', /^(?:manganeso|manganese)\b/],
  ['chromium', /^(?:cromo|chromium)\b/], ['molybdenum', /^(?:molibdeno|molybdenum)\b/],
  ['chloride', /^(?:cloruro|chloride)\b/], ['fluoride', /^(?:fluoruro|fluor|fluoride)\b/]
];
const energyLabel=/^(?:calorias?|calories|energia|energy|valor energetico|contenido energetico)\b/;
const servingPattern=/^(?:tamano\s+de\s+(?:(?:la|una)\s+)?(?:porcion|racion)|serving\s+size|porcion|racion)\s*[:=]?\s*/;
const perHundred=/\b(?:por|per)\s*100\s*(g|ml)\b/;
const perPortion=/\b(?:por|per)\s+(?:(?:una|one)\s+)?(?:porcion|racion|serving)\b/;
const packHeading=/\b(?:racion(?:es)?|porcion(?:es)?|servings?)\s+(?:por|per)\s+(?:envase|empaque|paquete|container|package)\b/;
const approx=/^(?:about|approximately|aprox(?:\.|imadamente)?|~)\s*/;
const trimRow=text=>text.replace(/^[\s|•*:;,—–-]+/,'').trim();
const knownLabel=line=>labels.find(([,pattern])=>pattern.test(line));
const comparison=String.raw`(<\s*|menos\s+de\s+|less\s+than\s+)?`;
const quantity=new RegExp('^'+comparison+'('+amountPattern+'|o)\\s*(mcg|ug|mg|g|iu|ui)(?![a-z])(?:\\s+(rae|ear|re|er|dfe|efd|ne|en)\\b)?');
const percent=new RegExp('^'+comparison+'('+amountPattern+')\\s*%');
const includes=new RegExp('^(?:includes?|incluye)\\s+('+amountPattern+'|o)\\s*g\\s+(?:de\\s+)?(?:added\\s+sugars?|azucares?\\s+(?:anadidos?|agregados?))\\b');
const cleanNumberTail=text=>labelText(text).replace(/(?<=\d)\s+(?=\d{3}(?:\s*[a-z%]|[.,]))/g,'');
const quantityLine=new RegExp('^'+comparison+amountPattern+'(?:\\s*(?:kcal|mcg|ug|mg|g)\\b)?(?:\\s+<?\\s*'+amountPattern+'\\s*%)?$');
const valueLine=line=>quantityLine.test(cleanNumberTail(line))||percent.test(labelText(line));
const amountLabelUnit=(u,q)=>({mcg:'µg',ug:'µg',iu:'UI',ui:'UI'}[u]||u)+(q?' '+q.toUpperCase():'');

export function parseNutritionLabel(text) {
  const rows=text.split(/\r?\n|[•·]|\s+\+\s+/).map(s=>trimRow(s.normalize('NFC'))).filter(Boolean);
  const normalized=rows.map(cleanNumberTail), joined=normalized.join(' ');
  const english=/\b(?:nutrition facts|serving size|daily value)\b/.test(joined);
  const spanish=/\b(?:informacion nutricional|tamano de (?:la )?porcion|valor diario)\b/.test(joined);
  const language=english===spanish?'':english?'en':'es';
  const readNumber=n=>labelNumber(n==='o'?'0':n,language);
  const found=new Map(), daily=new Map(), display=new Map(), ambiguous=new Set();
  function offer(map,name,value,line){
    if(value==null||value==='')return;
    const prior=map.get(name);
    if(prior&&prior.value!==value)ambiguous.add(name);
    else if(!prior)map.set(name,{name,value,line});
  }
  let approximatePack=false;
  const hundred=joined.match(perHundred);
  // Compare column headings separately from a count like "servings per container".
  const packageColumn=normalized.some(row=>/\b(?:per\s+(?:package|container)|por\s+(?:envase|empaque|paquete))\b/.test(row)&&!packHeading.test(row));
  const bases=new Set([...joined.matchAll(/\b(?:por|per)\s*100\s*(g|ml)\b/g)].map(m=>m[1]));
  const prepared=/\b(?:preparado|as prepared)\b/.test(joined)&&/\b(?:sin preparar|en seco|as packaged|unprepared)\b/.test(joined);
  const ambiguousBasis=!!(hundred&&perPortion.test(joined))||packageColumn&&(!!hundred||perPortion.test(joined))||bases.size>1||prepared;
  let servingBasis=null;

  function nutrientsOnRow(line,original){
    while(line){
      const added=line.match(includes), rule=knownLabel(line);
      if(!rule&&!added)return;
      const id=added?'addedSugar':rule[0];
      let rest=trimRow(line.slice((added||line.match(rule[1]))[0].length)).replace(/^=\s*/,'');
      const q=added?['','',added[1],'g','']:rest.match(quantity);
      if(q&&!added)rest=trimRow(rest.slice(q[0].length));
      let folic=null;
      if(id==='folate'){
        const note=rest.match(/^\(\s*([^()]+)\s*\)/);
        if(note){
          const detail=note[1].replace(/^(?:folic acid|acido folico)\s+|\s+(?:folic acid|de acido folico|acido folico)$/g,'');
          if(detail!==note[1])folic=detail.match(quantity);
          if(folic)rest=trimRow(rest.slice(note[0].length));
        }
      }
      const p=rest.match(percent);
      if(p)rest=trimRow(rest.slice(p[0].length)).replace(/^\*+\s*/,'');
      // Extra bare numbers may belong to another column.
      if(!q&&!p||/^[\d.,<]/.test(rest))return;
      if(q){
        const n=readNumber(q[2]), unit=q[3], qualifier=q[4];
        const uncertain=q[1]||id==='vitA'&&!['rae','ear'].includes(qualifier)||
          id==='folate'&&!['dfe','efd'].includes(qualifier);
        const target=nutrientById.get(id)[2];
        const value=uncertain?null:convertLabelMass(n,unit,target);
        if(n!=null&&value==null)offer(display,id,(q[1]?'<':'')+n+' '+amountLabelUnit(unit,qualifier),original);
        else offer(found,id,value,original);
      }
      if(folic)offer(found,'folicAcid',convertLabelMass(readNumber(folic[2]),folic[3],'µg'),original);
      if(p){
        const n=readNumber(p[2]);
        if(n!=null)offer(daily,id,p[1]?'<'+n:n,original);
      }
      line=rest;
    }
  }

  for(let i=0;i<rows.length;i++){
    let original=rows[i], line=normalized[i];
    const label=knownLabel(line);
    const loneLabel=(label&&trimRow(line.replace(label[1],''))==='')||line.replace(energyLabel,'').trim()==='';
    const splitPercent=quantityLine.test(normalized[i+1]||'')&&percent.test(normalized[i+2]||'')&&!valueLine(rows[i+3]);
    if(loneLabel&&valueLine(rows[i+1])&&(!valueLine(rows[i+2])||splitPercent)){
      original+=' '+rows[++i];line=cleanNumberTail(original);
    }
    if((knownLabel(line)||includes.test(line))&&percent.test(normalized[i+1]||'')&&!percent.test(normalized[i+2]||'')&&!/%/.test(line)){
      original+=' '+rows[++i];line=cleanNumberTail(original);
    }
    const packMatch=line.match(packHeading);
    if(packMatch){
      const leading=trimRow(line.slice(0,packMatch.index));
      const trailing=trimRow(line.slice(packMatch.index+packMatch[0].length)).replace(/^=\s*/,'');
      const count=readNumber(leading.replace(approx,''))>0?leading:trailing;
      const servings=readNumber(count.replace(approx,''));
      if(!hundred&&!ambiguousBasis&&servings>0){
        offer(found,'pack',servings,original);
        approximatePack||=approx.test(count);
      }
      continue;
    }
    const heading=line.match(servingPattern);
    if(heading&&!ambiguousBasis&&!hundred&&!packageColumn){
      let descriptor=original.slice(heading[0].length).trim()||rows[i+1]||'';
      const next=rows[i+(descriptor===rows[i+1]?2:1)];
      if(/^\([^()]+\)$/.test(next||'')&&!descriptor.includes('(')&&labelBasis(descriptor+' '+next,language))descriptor+=' '+next;
      const basis=descriptor.length<=100&&labelBasis(descriptor,language);
      if(basis){
        offer(found,'serving',descriptor,original);
        servingBasis=basis;
        if(basis.measureUnit==='grams')offer(found,'grams',basis.measureAmount,original);
      }
    }
    if(ambiguousBasis)continue;
    if(energyLabel.test(line)){
      const rest=trimRow(line.replace(energyLabel,'')).replace(/^=\s*/,'');
      const kcal=[...rest.matchAll(new RegExp('('+amountPattern+')\\s*kcal\\b','g'))];
      const extras=rest.replace(new RegExp(amountPattern+'\\s*(?:kcal|kj|%)','g'),'').replace(/[|/():\s]/g,'');
      if(kcal.length===1&&extras==='')offer(found,'kcal',readNumber(kcal[0][1]),original);
      else if(/^calori(?:as?|es)\b/.test(line)&&!/\b(?:kcal|kj)\b/.test(rest)){
        const n=rest.match(new RegExp('^('+amountPattern+')(?:\\s+[a-z][^\\d]*)?$'));
        if(n)offer(found,'kcal',readNumber(n[1]),original);
      }
      continue;
    }
    nutrientsOnRow(line,original);
  }
  if(hundred&&!ambiguousBasis){
    offer(found,'serving','100 '+hundred[1],hundred[0]);
    servingBasis=labelBasis('100 '+hundred[1]);
    if(hundred[1]==='g')offer(found,'grams',100,hundred[0]);
  }
  if(packageColumn&&!ambiguousBasis){
    found.delete('pack');
    offer(found,'serving','1 envase completo','Valores por envase');
    servingBasis=labelBasis('1 envase completo');
  }
  for(const id of found.keys())if(display.has(id))ambiguous.add(id);
  const withoutConflicts=map=>[...map.values()].filter(field=>!ambiguous.has(field.name));
  return {
    fields:withoutConflicts(found), dailyValues:Object.fromEntries(withoutConflicts(daily).map(f=>[f.name,f.value])),
    declared:Object.fromEntries(withoutConflicts(display).map(f=>[f.name,f.value])),
    approximatePack:approximatePack&&found.has('pack')&&!ambiguous.has('pack'),
    basis:ambiguous.has('serving')?null:servingBasis, ambiguousBasis, conflicts:[...ambiguous]
  };
}

const essentials=['kcal','protein','carbs','fat'];
export function combineLabelReads(first,second){
  if(first.ambiguousBasis)return first;
  if(second.ambiguousBasis)return second;
  const {basis:a}=first, {basis:b}=second;
  const score=result=>result.fields.reduce((n,field)=>n+(essentials.includes(field.name)?4:1),0)+Object.keys(result.dailyValues).length;
  const preferred=a&&!b?first:b&&!a?second:score(second)>score(first)?second:first;
  const extra=preferred===first?second:first;
  if(!a&&!b)return preferred;
  if(a&&b&&!sameBasis(a,b))return {...preferred,fields:[],dailyValues:{},declared:{},basis:null,ambiguousBasis:true};
  if(!a||!b){
    const reference=new Map(preferred.fields.map(field=>[field.name,field.value]));
    const shared=extra.fields.filter(field=>essentials.includes(field.name)&&reference.has(field.name));
    if(shared.length<2||shared.some(field=>reference.get(field.name)!==field.value))return preferred;
  }
  const conflicts=new Set([...first.conflicts,...second.conflicts]);
  const fields=new Map(preferred.fields.map(field=>[field.name,field]));
  for(const field of extra.fields){
    const existing=fields.get(field.name);
    if(!existing||field.name==='serving'&&field.value.length>existing.value.length)fields.set(field.name,field);
    else if(field.name!=='serving'&&existing.value!==field.value)conflicts.add(field.name);
  }
  const exact=[...fields.values()];
  const declared={...extra.declared,...preferred.declared}, dailyValues={...extra.dailyValues,...preferred.dailyValues};
  for(const id of Object.keys(declared)){
    if(fields.has(id)||Object.hasOwn(extra.declared,id)&&Object.hasOwn(preferred.declared,id)&&extra.declared[id]!==preferred.declared[id])conflicts.add(id);
  }
  for(const id of conflicts){delete declared[id];delete dailyValues[id];}
  for(const id of Object.keys(dailyValues)){
    if(Object.hasOwn(extra.dailyValues,id)&&Object.hasOwn(preferred.dailyValues,id)&&extra.dailyValues[id]!==preferred.dailyValues[id])delete dailyValues[id];
  }
  return {...preferred,fields:exact.filter(field=>!conflicts.has(field.name)),declared,dailyValues,
    approximatePack:fields.has('pack')&&!conflicts.has('pack')&&(first.approximatePack||second.approximatePack),conflicts:[...conflicts]};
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
export async function recognizeLabel(image,onProgress) {
  const t=await engine();
  let pass=1;
  const worker=await t.createWorker(['eng','spa'],1,{
    workerPath:new URL('worker.min.js',base).href,workerBlobURL:false,
    corePath:new URL('tesseract-core-lstm.wasm.js',base).href,
    langPath:base.href.replace(/\/$/,''),gzip:false,cacheMethod:'none',
    logger:msg=>{if(msg.status==='recognizing text')onProgress?.(Math.round(msg.progress*100),pass);}
  });
  try{
    await worker.setParameters({tessedit_pageseg_mode:'6',user_defined_dpi:'220'});
    const read=async picture=>{
      const {data}=await worker.recognize(picture);
      return {text:data.text,...parseNutritionLabel(data.text)};
    };
    const first=await read(image);
    if(first.ambiguousBasis)return first;
    pass=2;onProgress?.(0,pass);
    try{
      await worker.setParameters({tessedit_pageseg_mode:'11'});
      return combineLabelReads(first,await read(contrastFoodPhoto(image)));
    }catch{return first;}
  } finally {await worker.terminate();}
}
export function labelControls(){
  return `<div id="label-tools"><p class="form-help">Encuadra la tabla completa y el tamaño de la porción. Puedes leer etiquetas en español o inglés.</p>
  <div class="food-commands"><button type="button" class="button small" data-act="food-label" data-source="camera">${ic('camera',16)} Tomar foto</button><button type="button" class="button small" data-act="food-label" data-source="library">${ic('photo',16)} Elegir imagen</button></div>
  <input data-ocr-file type="file" accept="image/*" aria-label="Imagen de la etiqueta nutricional" hidden>
  ${labelCropControls()}<p data-ocr-status class="form-help" role="status"></p></div>`;
}

export function scanLabelIntoForm(button) {
  const form=button.closest('#food-editor'), input=form.querySelector('[data-ocr-file]');
  const status=form.querySelector('[data-ocr-status]'), adjust=form.querySelector('[data-ocr-adjust]');
  const controls=[input,...form.querySelectorAll('[data-act="food-label"],[data-ocr-adjust] button,[data-ocr-adjust] select')];
  const busy=value=>controls.forEach(control=>control.disabled=value);
  async function read(canvas,latest=beginLabelReview(form)){
    busy(true);status.textContent='Preparando la lectura en este dispositivo…';
    try{
      const result=await recognizeLabel(canvas,(progress,pass)=>{
        if(latest())status.textContent=(pass===1?'Leyendo la etiqueta… ':'Probando con más contraste… ')+progress+' %';
      });
      if(latest()){
        const image=cropFoodPhoto(canvas,fullPhoto,960,1).toDataURL('image/jpeg',.8);
        renderLabelReview(form,result,{image});
        status.textContent='';
        if(!result.ambiguousBasis&&result.fields.length)adjust.open=false;
      }
    }catch{if(latest())status.textContent='Puedes volver a leer esta foto o completar los valores a mano.';}
    finally{busy(false);if(!latest())status.textContent='';}
  }
  if(button.dataset.source==='camera')input.setAttribute('capture','environment');else input.removeAttribute('capture');
  input.value='';
  input.onchange=async()=>{
    const file=input.files[0];if(!file)return;
    input.value='';busy(true);const latest=beginLabelReview(form);
    adjust.hidden=true;adjust.open=false;status.textContent='Abriendo la foto…';
    try{
      const canvas=await prepareFoodPhoto(file,2400);
      if(!latest())return;
      setupLabelCrop(adjust,canvas,read);
      await read(cropFoodPhoto(canvas,fullPhoto,2000,1),latest);
    }catch{if(latest())status.textContent='Prueba otra imagen o introduce los valores a mano.';}
    finally{busy(false);}
  };
  input.click();
}
