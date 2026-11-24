import {exerciseMedia} from './exercises.js';
import {clock,exerciseDef,grouped,roundRest} from './model.js';
import {btn,esc,ib,ic} from './ui.js';

export function orderGroups(items){
  let number=0;
  return grouped(items).map(items=>({items,label:items.length>1?'Superserie '+ ++number:''}));
}

export function openOrderButton(context){
  return btn('routine-order','Orden y superseries','list','button small routine-order-link',`data-context="${context}"`);
}

function moveControls(id,label,index,count,scope,context){
  const attrs=`data-id="${esc(id)}" data-scope="${scope}"${context?` data-context="${context}"`:''}`;
  const control=(text,icon,value,disabled)=>{
    const options=attrs+` data-value="${value}" ${disabled?'disabled':''}`;
    return context?btn('exercise-move',text,'','button small',options+` aria-label="${esc(text+' '+label)}"`):
      ib('order-move',icon,text+' '+label,options);
  };
  return `<div class="order-arrows">
    ${control('Subir','up',-1,index===0)}
    ${control('Bajar','down',1,index===count-1)}</div>`;
}

export function exerciseOrder(items,item,context){
  const blocks=grouped(items), blockIndex=blocks.findIndex(block=>block.includes(item));
  if(blockIndex<0)return '';
  const block=blocks[blockIndex], withinGroup=block.length>1;
  const index=withinGroup?block.indexOf(item):blockIndex, count=withinGroup?block.length:blocks.length;
  if(count<2)return context==='active'?'<div class="detail-date">Ejercicio 1 de 1</div>':'';
  const position=withinGroup&&context==='routine'?`${index+1} de ${count} en la superserie`:`Ejercicio ${items.indexOf(item)+1} de ${items.length}`;
  const label=exerciseDef(item).name+(withinGroup?' dentro de la superserie':'');
  return `<div class="exercise-direct-order" data-exercise-order><span class="detail-date">${position}</span>
    ${moveControls(item.id,label,index,count,withinGroup?'member':'group',context)}</div>`;
}

export function roundRestControl(members,context){
  const seconds=roundRest(members);
  const label=seconds===0?'Sin descanso entre rondas':clock(seconds*1000)+' entre rondas';
  return context?btn('group',label,'timer','button small round-rest-button',`data-id="${esc(members[0].id)}" data-context="${context}" aria-label="Editar descanso de la superserie. ${label}"`):
    `<small class="round-rest-summary">${label}</small>`;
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
    <label class="form-line round-rest-field"><span>Descanso entre rondas <small>(s)</small></span>
      <input name="roundRest" type="number" inputmode="numeric" min="0" max="3600" step="1" required value="${group?roundRest(plan.items.filter(row=>row.group===group)):90}"></label>
    <p class="form-help">Marca al menos dos ejercicios.</p>
    <div class="options">${options}</div>
    ${btn('apply-group','Guardar superserie','check','button primary wide',group?'':'disabled')}
    ${group?btn('ungroup','Separar superserie','','button wide',`data-id="${esc(item.id)}"`):''}`;
}
