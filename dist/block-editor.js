import {exerciseDef} from './model.js';
import {blockReps,canConfigureSeries,exampleBlocks,hasBlocks,normalizeBlocks} from './series-blocks.js';
import {btn,esc,ib,ic} from './ui.js';

function blockRow(block){
  return `<div class="block-row" data-block-row>
    <span data-block-number aria-hidden="true"></span>
    <input name="blockReps" type="number" inputmode="numeric" min="1" step="1" required value="${esc(block.reps)}">
    <input name="blockRest" type="number" inputmode="numeric" min="0" max="3600" step="1" required value="${esc(block.rest)}">
    ${ib('block-remove','minus','Quitar bloque')}</div>`;
}

export function blockEditor(item,context){
  const pending=item.sets.filter(canConfigureSeries), configured=pending.find(hasBlocks);
  const blocks=(configured||item.sets.find(hasBlocks))?.blocks||exampleBlocks;
  return `<form id="block-editor"><p class="sheet-help">${esc(exerciseDef(item).name)}</p>
    <label class="form-line">${context==='active'?'Series pendientes':'Series'}<input name="seriesCount" type="number" inputmode="numeric" min="1" max="1000" step="1" required value="${configured?pending.length:2}"></label>
    <div class="block-head" aria-hidden="true"><span>Bloque</span><span>Reps.</span><span>Pausa después (s)</span></div>
    <div class="block-rows">${blocks.map(blockRow).join('')}</div>
    ${btn('block-add','Añadir bloque','plus','button wide')}
    <p class="form-help block-total" aria-live="polite"></p>
    <button class="button primary wide" type="submit">${ic('check')}<span>Guardar bloques</span></button>
    ${configured?btn('block-clear','Volver a series normales','','button wide'):''}</form>`;
}

export function readBlockEditor(form){
  const blocks=normalizeBlocks([...form.querySelectorAll('[data-block-row]')].map(row=>({
    reps:row.querySelector('[name=blockReps]').valueAsNumber,
    rest:row.querySelector('[name=blockRest]').valueAsNumber
  })));
  return {blocks,count:form.elements.seriesCount.valueAsNumber};
}

export function updateBlockEditor(form){
  const rows=[...form.querySelectorAll('[data-block-row]')];
  rows.forEach((row,i)=>{
    const n=i+1, rest=row.querySelector('[name=blockRest]'), remove=row.querySelector('[data-act="block-remove"]');
    row.querySelector('[data-block-number]').textContent=n;
    row.querySelector('[name=blockReps]').setAttribute('aria-label','Repeticiones del bloque '+n);
    rest.setAttribute('aria-label','Pausa después del bloque '+n+' en segundos');
    rest.disabled=n===rows.length;
    rest.placeholder=rest.disabled?'—':'';
    if(rest.disabled)rest.value='';
    if(!rest.disabled&&rest.value==='')rest.value='0';
    remove.disabled=rows.length<=2;
    remove.setAttribute('aria-label','Quitar bloque '+n);
  });
  updateBlockTotal(form);
}

export function updateBlockTotal(form){
  const {blocks}=readBlockEditor(form), total=form.querySelector('.block-total');
  const label=blocks?blockReps(blocks)+' rep. por serie':'';
  if(total.textContent!==label)total.textContent=label;
}

export function changeBlockRows(button){
  const form=button.form, rows=form.querySelector('.block-rows');
  if(button.dataset.act==='block-add'){
    rows.insertAdjacentHTML('beforeend',blockRow({reps:rows.lastElementChild.querySelector('[name=blockReps]').value||1,rest:0}));
    updateBlockEditor(form);
    rows.lastElementChild.querySelector('input').focus();
  }else if(rows.children.length>2){
    const row=button.closest('[data-block-row]'), next=row.nextElementSibling||row.previousElementSibling;
    row.remove();updateBlockEditor(form);next.querySelector('input').focus();
  }
}
