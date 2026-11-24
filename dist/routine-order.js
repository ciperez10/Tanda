import {exerciseMedia} from './exercises.js';
import {exerciseDef,grouped} from './model.js';
import {btn,esc,ib,ic} from './ui.js';

export function orderGroups(items){
  let number=0;
  return grouped(items).map(items=>({items,label:items.length>1?'Superserie '+ ++number:''}));
}

export function openOrderButton(context){
  return btn('routine-order','Orden y superseries','list','button small routine-order-link',`data-context="${context}"`);
}

function moveControls(id,label,index,count,scope){
  const attrs=`data-id="${esc(id)}" data-scope="${scope}"`;
  return `<div class="order-arrows">
    ${ib('order-move','up','Subir '+label,attrs+` data-value="-1" ${index===0?'disabled':''}`)}
    ${ib('order-move','down','Bajar '+label,attrs+` data-value="1" ${index===count-1?'disabled':''}`)}</div>`;
}

export function routineOrder(plan){
  const groups=orderGroups(plan.items);
  const row=(item,number,controls)=>`<div class="order-row"><span class="order-number" aria-label="Posición ${number}">${number}</span>
    <strong>${esc(exerciseDef(item).name)}</strong>${controls}</div>`;
  let position=0;
  return `<p class="sheet-help">Usa las flechas para mover un ejercicio o una superserie completa.</p>
    ${btn('group','Crear superserie','link','button primary wide',plan.items.length<2?'disabled':'')}
    <div class="order-list">${groups.map(({items,label},index)=>{
      const first=items[0], controls=moveControls(first.id,label||exerciseDef(first).name,index,groups.length,'group');
      if(!label)return row(first,++position,controls);
      return `<section class="exercise-block super order-superset">
        <div class="order-group-head"><h3 class="group-label">${ic('link',16)} ${label}</h3>${controls}</div>
        ${items.map((item,index)=>row(item,++position,moveControls(item.id,exerciseDef(item).name+' dentro de '+label,index,items.length,'member'))).join('')}
        ${btn('group','Editar superserie','edit','button small order-edit',`data-id="${esc(first.id)}" aria-label="Editar ${label}"`)}</section>`;
    }).join('')}</div>`;
}

export function groupEditor(plan,item){
  const byItem=new Map(orderGroups(plan.items).flatMap(({items,label})=>items.map(row=>[row.id,label])));
  const group=item?.group;
  const options=plan.items.map(row=>{
    const checked=group&&row.group===group, previous=byItem.get(row.id);
    return `<label class="group-option">${exerciseMedia(row)}<span><strong>${esc(exerciseDef(row).name)}</strong>${previous&&!checked?`<small>${previous}</small>`:''}</span>
      <input type="checkbox" name="group-item" value="${esc(row.id)}" ${checked?'checked':''}></label>`;
  }).join('');
  return `<p class="sheet-help">Haz una serie de cada ejercicio seguido, en el orden de la lista. Descansa al terminar la ronda.</p>
    <p class="form-help">Marca al menos dos ejercicios.</p>
    <div class="options">${options}</div>
    ${btn('apply-group','Guardar superserie','check','button primary wide',group?'':'disabled')}
    ${group?btn('ungroup','Separar superserie','','button wide',`data-id="${esc(item.id)}"`):''}`;
}
