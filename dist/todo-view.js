import {addDays,dayKey,parseDay,plural,weekStart} from './model.js';
import {colors} from './habits.js';
import {btn,calendarDate,cap,emptyState,esc,ib,ic,pageHeading} from './ui.js';
import {calendarState,weekCalendar} from './week-calendar.js';
import {activeTodo,listIcons,listsInOrder,matchesTodo,preferences,priorities,reminderLabels,repeatLabels,rowsForTodos,safeTaskLink,sortTodos,statuses,todoData,todoDayLabel,todoPreferences,todoRow,todosOn} from './todo-model.js';

const monthFormat=new Intl.DateTimeFormat('es-DO',{month:'long',year:'numeric'});
const dateFormat=new Intl.DateTimeFormat('es-DO',{weekday:'long',day:'numeric',month:'short'});
export const scopes={day:'Hoy',next:'Próximas',inbox:'Bandeja',all:'Todas',archive:'Archivadas'};
const listColor = list => Object.hasOwn(colors,list?.color)?colors[list.color]:'var(--muted)';

export function listMark(list) {
  const color=listColor(list);
  const icon=Object.hasOwn(listIcons,list?.icon)?list.icon:'folder';
  return `<span class="todo-list-mark" style="--list-color:${color}">${ic(icon,17)}</span>`;
}

export function allTodoTasks(state) {
  const fromHabits=state.habits.filter(habit=>habit.type==='task').map(habit=>{
    const completedOn=habit.days.filter(day=>day>=habit.start).sort()[0];
    return {id:habit.id,title:habit.name,due:habit.start,notes:habit.description,source:'habit',repeat:'none',
      log:completedOn?{once:{status:'done',completedOn}}:{}};
  });
  return [...todoData(state).tasks,...fromHabits];
}

export function todoSelection(state,ui,now=new Date()) {
  const db=todoData(state), dates=calendarState(ui,'pendientes',dayKey(now)), prefs=todoPreferences(state);
  const scope=Object.hasOwn(scopes,ui.todoScope)?ui.todoScope:'day';
  const list=db.lists.find(list=>list.id===ui.todoList);
  const all=allTodoTasks(state);
  const tasks=all.filter(task=>(!list||task.listId===list.id)&&(!ui.todoStarred||task.starred)&&
    (ui.todoPriority==null||ui.todoPriority===(task.priority??0))&&(!ui.todoPerson||task.person===ui.todoPerson)&&
    (!ui.todoTag||task.tags?.includes(ui.todoTag)));
  const rows=sortTodos(rowsForTodos(tasks,{scope,day:dates.key,today:dates.today}),prefs.sort);
  return {db,all,tasks,rows,scope,list,dates,prefs};
}

export const rowAttrs = row => `data-id="${esc(row.task.id)}" data-occurrence="${esc(row.key)}"${row.task.source==='habit'?' data-source="habit"':''}`;
export function rowMeta(row,lists,today,{showDate=true}={}) {
  const {task,progress}=row;
  const date=row.status==='done'&&progress.completedOn?progress.completedOn:row.due;
  const list=lists.find(list=>list.id===task.listId);
  const dateLabel=date&&showDate?todoDayLabel(date,today):'';
  const clock=[task.time,task.endTime].filter(Boolean).join('–');
  const steps=task.steps?.length?`${task.steps.filter(step=>progress.checked?.[step.id]).length}/${task.steps.length}`:'';
  const badge=(icon,text,cls='',label='')=>`<span class="${cls}"${label?` aria-label="${esc(label)}"`:''}>${icon?ic(icon,13):''}${esc(text)}</span>`;
  return [dateLabel||clock?badge('calendar',[dateLabel,clock].filter(Boolean).join(' · '),date&&row.status!=='done'&&date<today?'todo-late':''):'',
    list?`<span class="todo-meta-list" style="--list-color:${listColor(list)}">${esc(list.name)}</span>`:'',
    task.source==='habit'?badge('habits','Hábitos'):'',task.person?badge('person',task.person):'',
    task.repeat&&task.repeat!=='none'?badge('repeat','','','Recurrente'):'',Number.isFinite(task.reminder)?badge('bell','','','Con aviso'):'',
    steps?badge('tasks',steps,'',steps+' subtareas'):'',task.attachments?.length||task.link?badge('clip','','','Con adjunto'):''].join('');
}

export function taskRow(row,lists,today) {
  const {task,status}=row, attrs=rowAttrs(row), done=status==='done';
  const meta=rowMeta(row,lists,today);
  const priority=task.priority??0;
  const title=esc(task.title), label=esc((done?'Reabrir ':'Completar ')+task.title);
  const cannotComplete=task.archived||task.source==='habit'&&row.due>today&&!done;
  const edit=task.source==='habit'?`data-act="habit-detail" data-id="${esc(task.id)}" data-day="${esc(row.progress.completedOn??(row.due>today?row.due:today))}"`:
    `data-act="todo-edit" ${attrs}`;
  return `<article class="todo-row ${done?'is-done':''} ${status==='doing'?'is-doing':''}" data-task-id="${esc(task.id)}">
    <button type="button" class="todo-check" data-act="todo-status" data-value="${done?'todo':'done'}" ${attrs} aria-label="${label}" aria-pressed="${done}" ${cannotComplete?'disabled':''}><span>${done?ic('check',15):status==='doing'?'<i></i>':''}</span></button>
    <button type="button" class="todo-task-title" ${edit}>
      <strong>${task.starred?ic('star',14):''}<span>${title}</span></strong>${meta?`<small class="todo-meta">${meta}</small>`:''}</button>
    ${task.source==='habit'?'':`<button type="button" class="todo-flag p${priority}" data-act="todo-priority" ${attrs} aria-label="Prioridad de ${title}. ${esc(priorities[priority])}" title="${esc(priorities[priority])}">${ic('flag',17)}${priority?`<span aria-hidden="true">P${priority}</span>`:''}</button>`}
  </article>`;
}

const stateGroups={todo:'Por hacer',doing:'En curso',done:'Hechas'};
export function todoGroup(row,ctx) {
  const {prefs,db,dates}=ctx;
  if(prefs.group==='list'){
    const list=db.lists.find(list=>list.id===row.task.listId);
    return {key:list?.id??'',label:list?.name??'Sin lista'};
  }
  if(prefs.group==='priority')return {key:String(row.task.priority||4),label:priorities[row.task.priority??0]};
  if(prefs.group==='status')return {key:row.status,label:stateGroups[row.status]};
  if(prefs.group==='date'){
    const key=!row.due?'9999':row.due<dates.today&&row.status!=='done'?'0000':row.due;
    return {key,label:key==='0000'?'Vencidas':todoDayLabel(row.due,dates.today)};
  }
  return {key:'',label:''};
}

function groupedRows(rows,ctx) {
  const groups=new Map();
  for(const row of rows){
    const {key,label}=todoGroup(row,ctx);
    if(!groups.has(key))groups.set(key,{key,label,rows:[]});
    groups.get(key).rows.push(row);
  }
  const entries=[...groups.values()];
  if(['date','priority'].includes(ctx.prefs.group))entries.sort((a,b)=>a.key.localeCompare(b.key));
  return entries;
}

function groupRows(rows,ctx) {
  return groupedRows(rows,ctx).map(group=>`<section class="todo-group ${group.key==='0000'?'overdue':''}">
    ${group.label?`<h2>${esc(group.label)} <span>${group.rows.length}</span></h2>`:''}
    <div class="panel todo-rows">${group.rows.map(row=>taskRow(row,ctx.db.lists,ctx.dates.today)).join('')}</div></section>`).join('');
}

function board(ctx) {
  const {db,dates,prefs,rows}=ctx;
  const visible=rows.filter(row=>row.status!=='done'||prefs.completed);
  const lanes=prefs.group==='status'?Object.entries(stateGroups).filter(([key])=>key!=='done'||prefs.completed)
    .map(([key,label])=>({key,label,rows:visible.filter(row=>row.status===key)})):groupedRows(visible,ctx);
  if(!lanes.length)return '';
  return `<div class="todo-board" role="region" aria-label="Panel de tareas" tabindex="0">${lanes.map(({key,label,rows:items})=>
    `<section class="todo-lane panel" data-status="${esc(key)}"><h2><i></i>${esc(label||'Tareas')}<span>${items.length}</span></h2>
      ${items.length?items.map(row=>taskRow(row,db.lists,dates.today)).join(''):'<p>Sin tareas</p>'}</section>`).join('')}</div>`;
}

function calendarMonth(tasks,{key,today}) {
  const date=parseDay(key), month=date.getMonth(), first=new Date(date.getFullYear(),month,1,12);
  const start=weekStart(first);
  const size=7*Math.ceil(((first.getDay()+6)%7+new Date(date.getFullYear(),month+1,0,12).getDate())/7);
  return `<section class="panel todo-month" aria-label="${esc(cap(monthFormat.format(date)))}"><div class="todo-month-grid">
    ${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(label=>`<span>${label}</span>`).join('')}
    ${Array.from({length:size},(_,i)=>{
      const d=addDays(start,i), day=dayKey(d), {open,done}=todosOn(tasks,day);
      const label=[calendarDate(d,true),open?`${open} ${plural(open,'pendiente','pendientes')}`:'',done?`${done} ${plural(done,'hecha','hechas')}`:''].filter(Boolean).join(', ');
      return `<button type="button" data-act="todo-month-day" data-day="${day}" aria-pressed="${day===key}" ${day===today?'aria-current="date"':''}
        class="${d.getMonth()!==month?'outside':''}" aria-label="${esc(label)}"><b>${d.getDate()}</b>${open||done?`<i class="calendar-dot ${open?'':'calendar-dot-green'}" aria-hidden="true"></i>`:''}</button>`;
    }).join('')}</div></section>`;
}

export function todoPage(state,ui) {
  const ctx=todoSelection(state,ui), {db,dates,scope,list,prefs,rows,tasks}=ctx;
  const month=prefs.format==='calendar'?cap(monthFormat.format(parseDay(dates.key))):'';
  const calendar=weekCalendar({...dates,month,status:day=>{
    const {open,done}=todosOn(tasks,day), count=open+done;
    return {recorded:count>0,tone:!open&&done?'green':'',label:count?count+' '+plural(count,'tarea','tareas'):''};
  }});
  const heading=pageHeading('Pendientes',{actions:ib('todo-search','search','Buscar tareas')+ib('todo-display','sliders','Vista y filtros')});
  const navigation=`<div class="segmented todo-scopes" role="group" aria-label="Ver tareas">${Object.entries(scopes).filter(([id])=>id!=='archive'||scope===id)
    .map(([id,label])=>btn('todo-scope',id==='day'&&dates.key!==dates.today?'Día':label,'',scope===id?'on':'',
      `data-value="${id}" aria-pressed="${scope===id}"${id==='inbox'?' aria-label="Bandeja de entrada"':''}`)).join('')}</div>`;
  const open=rows.filter(row=>row.status!=='done'), done=rows.filter(row=>row.status==='done'), count=open.length;
  const title=scope==='day'?dates.key===dates.today?'Hoy':cap(dateFormat.format(parseDay(dates.key))):scope==='inbox'?'Bandeja de entrada':scopes[scope];
  const filtered=Boolean(ui.todoPerson||ui.todoTag||ui.todoPriority!=null);
  const summary=`<section class="panel todo-summary"><div class="todo-summary-head"><div><h2>${esc(title)}</h2>
    <p>${count} ${plural(count,'pendiente','pendientes')}${done.length?` <i></i> ${done.length} ${plural(done.length,'hecha','hechas')}`:''}</p></div>
    ${scope==='archive'?'':btn('todo-new','Añadir','plus','button primary')}</div>
    ${rows.length&&scope==='day'?`<progress max="${rows.length}" value="${done.length}" aria-label="Progreso del día"></progress>`:''}</section>`;
  const toolbar=`<div class="todo-toolbar">${btn('todo-lists',esc(list?.name??'Listas'),'folder','button small'+(list?' todo-filter-active':''))}
    ${btn('todo-star-filter','Destacadas','star','button small'+(ui.todoStarred?' todo-filter-active':''),`aria-pressed="${!!ui.todoStarred}"`)}
    ${filtered?btn('todo-display','Filtros','sliders','button small todo-filter-active'):''}</div>`;
  const blank=scope==='day'?'Sin tareas para este día':scope==='next'?'Sin próximas tareas':scope==='archive'?'Archivo vacío':'Sin tareas en esta vista';
  let contents;
  if(prefs.format==='board'&&rows.length)contents=board(ctx);
  else{
    contents=open.length?groupRows(open,ctx):'';
    if(done.length&&prefs.completed)contents+=`<details class="panel todo-completed" ${!open.length||ui.todoDoneOpen?'open':''}><summary>${ic('check',18)} <span>Completadas</span><b>${done.length}</b>${ic('down',16)}</summary>
      ${done.map(row=>taskRow(row,db.lists,dates.today)).join('')}</details>`;
  }
  return `${heading}${calendar}<div class="todo-layout">${navigation}${toolbar}${month?calendarMonth(tasks,dates):''}${summary}
    <div id="todo-alerts"></div>${contents||emptyState('tasks',blank,'')}</div>`;
}

const field=(name,label,attrs,value)=>`<label class="field-label">${label}<input name="${name}" ${attrs} value="${esc(value)}"></label>`;
const option=(key,label,value)=>`<option value="${esc(key)}" ${String(key)===String(value??'')?'selected':''}>${esc(label)}</option>`;
export const select=(name,label,choices,value)=>`<label class="field-label">${label}<select name="${name}">${Object.entries(choices).map(([key,label])=>option(key,label,value)).join('')}</select></label>`;
export const submit=(action,label)=>`<button type="submit" class="button primary wide" data-act="${action}">${ic('check',17)}<span>${label}</span></button>`;
const disclosure=(label,icon,body,open=false)=>`<details class="todo-editor-part" ${open?'open':''}><summary>${ic(icon,18)}<span>${label}</span>${ic('down',15)}</summary>${body}</details>`;

export function todoEditor(task,row,db,{date,list}={}) {
  const id=task?.id??'', t=task??{}, attrs=row?rowAttrs(row):'';
  const status=row?.status??'todo', repeat=t.repeat??'none', attachments=t.attachments??[];
  const steps=t.steps??[];
  const options=listsInOrder(db).filter(list=>!list.archived||list.id===t.listId);
  const selectedList=task?t.listId:list;
  const listField=`<label class="field-label">Lista<select name="listId">${option('','Sin lista',selectedList)}${options.map(item=>option(item.id,item.name,selectedList)).join('')}</select></label>`;
  const priorityField=select('priority','Prioridad',priorities,t.priority??0);
  const organize=`<div class="todo-fields">${listField}${priorityField}${field('person','Persona','maxlength="60" placeholder="Nombre"',t.person)}
    ${field('tags','Etiquetas','maxlength="200" placeholder="Separadas por comas"',t.tags?.join(', '))}</div>
    <label class="todo-choice"><input type="checkbox" name="starred" ${t.starred?'checked':''}>${ic('star',16)} Destacar tarea</label>`;
  const stepList=steps.map(step=>`<div class="todo-editor-step"><input name="checkedStep" type="checkbox" value="${esc(step.id)}" ${row?.progress.checked?.[step.id]?'checked':''} aria-label="Completar ${esc(step.title)}">
    <input name="step-${esc(step.id)}" value="${esc(step.title)}" maxlength="120" aria-label="Editar subtarea ${esc(step.title)}">${ib('todo-step-remove','close','Quitar '+step.title)}</div>`).join('');
  const stepEditor=`<div class="todo-editor-steps">${stepList}</div><label class="field-label">${steps.length?'Añadir subtareas':'Subtareas'}<textarea name="newSteps" rows="2" maxlength="2400" placeholder="Una por línea"></textarea></label>`;
  const attachmentEditor=`${attachments.map(file=>`<div class="todo-attachment"><img data-photo="${esc(file.id)}" alt="${esc(file.name)}">
    <label class="todo-choice"><input type="checkbox" name="removePhoto" value="${esc(file.id)}">Quitar imagen</label></div>`).join('')}
    <label class="field-label">Añadir imágenes<input name="photos" type="file" accept="image/*" multiple></label>
    ${field('link','Enlace','type="url" inputmode="url" maxlength="1000" placeholder="https://…"',t.link)}${safeTaskLink(t.link)?`<a class="todo-attachment-link" href="${esc(safeTaskLink(t.link))}" target="_blank" rel="noopener noreferrer">${ic('link',15)} Abrir enlace guardado</a>`:''}`;
  return `<form id="todo-editor" class="todo-form" data-id="${esc(id)}" data-occurrence="${esc(row?.key??'once')}">
    ${field('title','Tarea','maxlength="160" required placeholder="¿Qué tienes por hacer?"',t.title)}
    ${!task?`<p class="form-help">Prueba «Recoger ropa mañana 4pm p1».</p><div class="todo-title-preview" hidden></div>${btn('todo-capture','Captura rápida','mic','button small todo-capture-link')}`:''}
    <div class="todo-fields">${field('due',repeat==='none'?'Fecha':'Primera fecha','type="date"',task?t.due:date)}${field('time','Hora','type="time"',t.time)}</div>
    ${task?select('status','Estado',statuses,status):''}
    <label class="field-label">Nota<textarea name="notes" rows="2" maxlength="2000" placeholder="Detalles de la tarea">${esc(t.notes)}</textarea></label>
    ${disclosure('Organizar','folder',organize,!!t.listId||!!t.priority)}
    ${disclosure('Repetición y aviso','bell',`<div class="todo-fields">${select('repeat','Repetir',repeatLabels,repeat)}${select('reminder','Avisar',reminderLabels,t.reminder)}</div>
      ${field('endTime','Hora de fin','type="time"',t.endTime)}<p class="form-help">Para recibir el aviso con Tanda cerrada, añade la tarea al calendario del iPhone.</p>
      ${btn('todo-enable-avisos','Activar avisos en Tanda','bell','button small')}`,repeat!=='none'||t.reminder!=null||!!t.endTime)}
    ${disclosure(`<span class="todo-step-caption">${steps.length?`Subtareas · ${steps.filter(step=>row?.progress.checked?.[step.id]).length}/${steps.length}`:'Subtareas'}</span>`,'tasks',stepEditor,steps.length>0)}
    ${disclosure('Adjuntos','clip',attachmentEditor,attachments.length>0)}
    ${submit('todo-save','Guardar tarea')}
    ${task?`<div class="todo-editor-actions">
      ${task.due&&activeTodo(task,dayKey(new Date()))?.status!=='done'?btn('todo-ical','Calendario del iPhone','download','button small',attrs):''}
      ${!task.archived?btn('todo-order','Mover','replace','button small',attrs):''}
      ${btn('todo-archive',task.archived?'Recuperar tarea':'Archivar','archive','button small',attrs+` data-value="${task.archived?'restore':'archive'}"`)}</div>`:''}</form>`;
}

export function todoListManager({db,all,dates},selected) {
  const count=id=>all.filter(task=>!task.archived&&(task.listId??'')===id&&activeTodo(task,dates.today)?.status!=='done').length;
  return `<div class="todo-list-manager"><button type="button" class="todo-list-entry" data-act="todo-list-filter" data-value="" aria-pressed="${!selected}">
    ${listMark()}<span>Todas las listas</span>${ic('right',15)}</button>
    ${listsInOrder(db).map(list=>`<div class="todo-list-option"><button type="button" class="todo-list-entry" data-act="todo-list-filter" data-value="${esc(list.id)}" aria-pressed="${selected===list.id}">
      ${listMark(list)}<span>${esc(list.name)}${list.archived?' <small>Archivada</small>':''}</span><b aria-label="${count(list.id)} pendientes">${count(list.id)}</b></button>
      ${ib('todo-list-edit','edit','Editar lista '+list.name,`data-id="${esc(list.id)}"`)}</div>`).join('')}</div>${btn('todo-list-edit','Crear lista','plus','button primary wide')}`;
}

export function todoListEditor(list={}) {
  const color=Object.hasOwn(colors,list.color)?list.color:'orange';
  const icon=Object.hasOwn(listIcons,list.icon)?list.icon:'folder';
  return `<form id="todo-list-editor" class="todo-form" data-id="${esc(list.id)}">
    ${field('name','Nombre','maxlength="42" required',list.name)}
    <fieldset class="todo-swatches"><legend>Color</legend>${Object.entries(colors).map(([id,value],i)=>`<label style="--list-color:${value}"><input type="radio" name="color" value="${id}" ${color===id?'checked':''} aria-label="${['Coral','Turquesa','Verde','Azul','Violeta','Rosa','Amarillo'][i]}"><span>${ic('check',16)}</span></label>`).join('')}</fieldset>
    <fieldset class="todo-swatches todo-list-icons"><legend>Icono</legend>${Object.entries(listIcons).map(([id,label])=>`<label><input type="radio" name="icon" value="${id}" ${icon===id?'checked':''} aria-label="${esc(label)}"><span>${ic(id,19)}</span></label>`).join('')}</fieldset>
    ${submit('todo-list-save','Guardar lista')}${list.id?`<div class="todo-editor-actions">${btn('todo-list-move','Subir','up','button small',`data-id="${esc(list.id)}" data-value="-1"`)}
      ${btn('todo-list-move','Bajar','down','button small',`data-id="${esc(list.id)}" data-value="1"`)}
      ${btn('todo-list-archive',list.archived?'Recuperar lista':'Archivar lista','archive','button small',`data-id="${esc(list.id)}" data-value="${list.archived?'restore':'archive'}"`)}</div>`:''}</form>`;
}

export function todoDisplay(ctx,ui) {
  const {prefs,all,scope}=ctx;
  const unique=values=>Object.fromEntries([...new Set(values.filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')).map(x=>[x,x]));
  const fields=Object.entries(preferences).filter(([key])=>key!=='format').map(([key,values])=>select(key,key==='sort'?'Ordenar':'Agrupar',values,prefs[key])).join('');
  return `<form id="todo-display" class="todo-form" data-format="${prefs.format}" data-group="${prefs.group}"><fieldset class="todo-format"><legend>Formato</legend>${Object.entries(preferences.format).map(([id,label])=>
    `<label><input type="radio" name="format" value="${id}" ${prefs.format===id?'checked':''}><span>${ic(({list:'list',board:'grid',calendar:'calendar'})[id],20)}${label}</span></label>`).join('')}</fieldset>
    <label class="todo-choice"><input type="checkbox" name="completed" ${prefs.completed?'checked':''}>Mostrar completadas</label>
    <div class="todo-fields">${fields}</div>
    ${select('filterPriority','Filtrar por prioridad',{'':'Cualquiera',...priorities},ui.todoPriority)}
    <div class="todo-fields">${select('filterPerson','Persona',{'':'Cualquiera',...unique(all.map(task=>task.person))},ui.todoPerson)}
    ${select('filterTag','Etiqueta',{'':'Cualquiera',...unique(all.flatMap(task=>task.tags??[]))},ui.todoTag)}</div>
    ${submit('todo-display-save','Aplicar')}
    <div class="todo-editor-actions">${btn('todo-scope',scope==='archive'?'Volver a Hoy':'Ver archivo','archive','button small',`data-value="${scope==='archive'?'day':'archive'}"`)}
    ${ctx.rows.some(row=>row.status!=='done'&&!row.task.archived)?btn('todo-bulk','Completar visibles','check','button small'):''}</div></form>`;
}

export function todoSearchRows(state,query,today=dayKey(new Date())) {
  if(!query.trim())return '<p class="form-help">Busca por título, lista, persona o etiqueta.</p>';
  const db=todoData(state);
  const matches=allTodoTasks(state).filter(task=>!task.archived&&matchesTodo(task,query,db.lists));
  const rows=matches.map(task=>activeTodo(task,today)??todoRow(task));
  return rows.length?`<div class="todo-rows panel">${sortTodos(rows,'smart').map(row=>taskRow(row,db.lists,today)).join('')}</div>`:
    '<p class="form-help">No hay coincidencias.</p>';
}

export function todoCapturePreview(tasks,db,today) {
  return tasks.map(task=>`<div class="todo-capture-item"><strong>${esc(task.title)}</strong><small class="todo-meta">
    ${rowMeta(todoRow(task),db.lists,today)}${task.priority?`<span class="todo-capture-priority">${esc(priorities[task.priority])}</span>`:''}</small></div>`).join('');
}
