import {nutritionLabel,knownAmount,nutrientInput,nutrients,nutrientById,primaryNutrients,sameBasis} from './nutrition-label.js';
import {readBasis} from './food-units.js';
import {esc} from './ui.js';

const labelDrafts=new WeakMap();
const reads=new WeakMap();
const slot=form=>form.querySelector('[data-label-review]');
const preview=form=>form.querySelector('[data-food-label-preview]');
const amount=value=>{
  const text=String(value??'').trim().replace(',','.');
  return /^\d+(?:\.\d+)?$/.test(text)&&Number.isFinite(+text)?+text:null;
};
const emptyInfo=()=>({dailyValues:{},declared:{},approximatePack:false});

export function readEditorLabel(form){
  const data=new FormData(form), draft=labelDrafts.get(form)??{};
  const basis=readBasis(data,draft);
  const values=Object.fromEntries(nutrients.map(([id])=>[id,amount(data.get(id))]));
  const pack=amount(data.get('pack')), labelInfo=emptyInfo();
  if(sameBasis(basis,draft)&&basis.grams===draft.grams){
    for(const [id] of nutrients){
      if(values[id]!== (draft.nutrients?.[id]??null))continue;
      if(Object.hasOwn(draft.labelInfo?.dailyValues??{},id))labelInfo.dailyValues[id]=draft.labelInfo.dailyValues[id];
      if(Object.hasOwn(draft.labelInfo?.declared??{},id))labelInfo.declared[id]=draft.labelInfo.declared[id];
    }
    labelInfo.approximatePack=!!draft.labelInfo?.approximatePack&&pack===draft.pack;
  }
  return {...basis,pack,nutrients:values,labelInfo};
}
function refreshPreview(form){
  const target=preview(form);
  if(slot(form).querySelector('[data-label-apply]')){
    target.replaceChildren();return;
  }
  const label=readEditorLabel(form);
  const present=Object.values(label.nutrients).some(knownAmount)||Object.keys(label.labelInfo.dailyValues).length||Object.keys(label.labelInfo.declared).length;
  target.innerHTML=present?nutritionLabel(label):'';
}
export function setupLabelEditor(form,food){
  labelDrafts.set(form,{...food,...readBasis(new FormData(form),food)});
  refreshPreview(form);
  const update=({target})=>{
    if(nutrientById.has(target.name)||['baseAmount','baseUnit','equivalentGrams','pack'].includes(target.name))refreshPreview(form);
  };
  form.addEventListener('input',update);
  form.addEventListener('change',update);
  form.addEventListener('invalid',({target})=>revealField(form,target),true);
}

export function beginLabelReview(form){
  const marker={};reads.set(form,marker);
  slot(form).replaceChildren();refreshPreview(form);
  return ()=>reads.get(form)===marker&&form.isConnected&&form.closest('dialog')?.open!==false;
}

function revealField(form,field){
  for(let node=field?.parentElement;node&&node!==form;node=node.parentElement){
    if(node.tagName==='DETAILS')node.open=true;
  }
}

export function renderLabelReview(form,result,{image='',catalog=null,canApply=()=>true}={}){
  const area=slot(form), {fields,dailyValues={},declared={},basis,ambiguousBasis,conflicts=[]}=result;
  const fieldsByName=new Map(fields.map(f=>[f.name,f.value]));
  const values=Object.fromEntries(fields.filter(f=>nutrientById.has(f.name)).map(f=>[f.name,f.value]));
  const serving=fieldsByName.get('serving'), pack=fieldsByName.get('pack');
  const choiceIds=nutrients.map(([id])=>id).filter(id=>Object.hasOwn(values,id)||Object.hasOwn(dailyValues,id)||Object.hasOwn(declared,id));
  if(pack!=null)choiceIds.push('pack');
  if(serving&&basis)choiceIds.push('serving');
  const needsServing=!basis&&choiceIds.some(id=>nutrientById.has(id));
  const current=()=>readEditorLabel(form);
  const hasValues=data=>data.pack>0||Object.values(data.nutrients).some(knownAmount)||
    Object.keys(data.labelInfo.dailyValues).length>0||Object.keys(data.labelInfo.declared).length>0;
  const old=current(), mismatch=basis&&!sameBasis(basis,old), replace=mismatch&&hasValues(old);
  const choices=new Map(choiceIds.map(id=>{
    if(id==='serving')return [id,!replace];
    if(mismatch)return [id,true];
    if(id==='pack')return [id,old.pack==null];
    if(values[id]===old.nutrients[id]&&Object.hasOwn(dailyValues,id)&&!Object.hasOwn(old.labelInfo.dailyValues,id))return [id,true];
    return [id,!knownAmount(old.nutrients[id])&&!Object.hasOwn(old.labelInfo.dailyValues,id)&&!Object.hasOwn(old.labelInfo.declared,id)];
  }));
  const conflictNames=conflicts.map(id=>nutrientById.get(id)?.[1]??({pack:'Porciones por envase',serving:'Tamaño de porción'}[id])).filter(Boolean).join(', ');
  const source=catalog?`<div class="label-catalog"><div><strong>${esc(catalog.name||'Producto encontrado')}</strong>${catalog.brand?`<small>${esc(catalog.brand)}</small>`:''}</div>
    <a href="${esc(catalog.url)}" target="_blank" rel="noopener noreferrer">Open Food Facts</a></div>`:'';
  const message=ambiguousBasis?'Se detectaron columnas con porciones distintas. Recorta una sola columna con su encabezado.':
    !choices.size?(catalog?'El catálogo solo tiene datos generales para este producto. Puedes leer la etiqueta del envase.':
    'Recorta la tabla para volver a leerla o introduce los datos a mano.'):
    catalog?'Compara la porción y los valores con tu envase.':basis?'Revisa los valores marcados.':'Tanda no pudo leer el tamaño de la porción.';
  area.innerHTML=`${source}<p class="form-help label-status" role="status">${message}${conflictNames?' Lecturas distintas en '+esc(conflictNames)+'.':''}</p>
    ${choices.size?`<div class="label-review-actions">
      ${basis?`<label class="group-option label-change-basis" data-label-replace-row ${replace?'':'hidden'}><input type="checkbox" data-label-replace>
        <span>Reemplazar los valores del formulario por los de esta porción.</span></label>`:''}
      ${needsServing?`<label class="group-option label-change-basis"><input type="checkbox" data-label-confirm-serving>
        <span>La cantidad y medida del formulario coinciden con esta etiqueta.</span></label>`:''}
      <button type="button" class="button primary" data-label-apply>Usar datos seleccionados</button></div>
      ${nutritionLabel({serving,pack,nutrients:values,labelInfo:{dailyValues,declared,approximatePack:result.approximatePack}},choices)}`:''}
    ${image?`<details class="label-transcript"><summary>Ver foto y texto leído</summary><img alt="Área de la etiqueta leída" src="${esc(image)}"><p class="ocr-transcript form-help">${esc(result.text)}</p></details>`:''}`;
  refreshPreview(form);
  const apply=area.querySelector('[data-label-apply]');
  if(!apply)return;
  const status=area.querySelector('.label-status');
  apply.onclick=()=>{
    if(!canApply()){
      status.textContent='El código cambió. Vuelve a buscar este producto.';
      return;
    }
    const selected=[...area.querySelectorAll('[data-label-pick]:checked')].map(input=>input.dataset.labelPick);
    if(!selected.length){status.textContent='Marca los valores que quieras usar.';return;}
    const old=current(), useServing=selected.includes('serving'), changing=basis&&!sameBasis(basis,old);
    if(needsServing&&selected.some(id=>nutrientById.has(id))){
      if(!old.measureAmount){
        status.textContent='Indica una cantidad de referencia y su medida.';
        revealField(form,form.elements.baseAmount);
        form.elements.baseAmount.focus();return;
      }
      const confirmation=area.querySelector('[data-label-confirm-serving]');
      if(!confirmation.checked){status.textContent='Confirma el tamaño de porción para aplicar estos valores.';confirmation.focus();return;}
    }
    if(changing&&!useServing){status.textContent='Marca el tamaño de porción para aplicar esos valores.';return;}
    if(changing&&hasValues(old)){
      const replace=area.querySelector('[data-label-replace]');
      if(!replace.checked){
        const row=area.querySelector('[data-label-replace-row]');
        row.hidden=false;
        status.textContent='Confirma el reemplazo para cambiar la porción.';
        replace.focus();return;
      }
      for(const name of ['pack',...nutrients.map(([id])=>id)])form.elements.namedItem(name).value='';
    }
    if(useServing){
      form.elements.baseAmount.value=basis.measureAmount;
      form.elements.baseUnit.value=basis.measureUnit;
      if(changing)form.elements.equivalentGrams.value='';
    }
    const info=changing?emptyInfo():old.labelInfo;
    for(const id of selected){
      if(id==='serving')continue;
      const value=fieldsByName.get(id);
      if(id==='pack'){
        form.elements.pack.value=nutrientInput(value);
        info.approximatePack=!!result.approximatePack;continue;
      }
      if(value!=null||Object.hasOwn(declared,id)){
        form.elements.namedItem(id).value=nutrientInput(value);
        if(value!==old.nutrients[id]||changing)delete info.dailyValues[id];
        delete info.declared[id];
      }
      if(Object.hasOwn(dailyValues,id))info.dailyValues[id]=dailyValues[id];
      if(Object.hasOwn(declared,id))info.declared[id]=declared[id];
    }
    const reference=readEditorLabel(form);
    labelDrafts.set(form,{...reference,serving:useServing?serving:reference.serving,labelInfo:info});
    const pending=primaryNutrients.filter(([id])=>!knownAmount(reference.nutrients[id]));
    area.innerHTML=`${source}<p class="form-help" role="status">Valores aplicados.${pending.length?' Revisa los datos pendientes.':''}</p>
      ${pending.length?'<button type="button" class="button small" data-label-complete>Completar datos</button>':''}`;
    if(pending.length)area.querySelector('button').onclick=()=>{
      const field=form.elements.namedItem(pending[0][0]);
      revealField(form,field);
      field.focus();
    };
    if(useServing)form.elements.baseUnit.dispatchEvent(new Event('change',{bubbles:true}));
    else refreshPreview(form);
    if(catalog&&!form.elements.name.value&&catalog.name)form.elements.name.value=catalog.name;
    if(!form.elements.name.value)form.elements.name.focus({preventScroll:true});
    else form.querySelector('button[type="submit"]').focus({preventScroll:true});
  };
}
