import {addDays,dayKey,parseDay,plural,weekStart} from './model.js';
import {colors} from './habits.js';
import {btn,calendarDate,cap,emptyState,esc,ib,ic,pageHeading} from './ui.js';
import {calendarState,weekCalendar} from './week-calendar.js';
import {activeTodo,listIcons,matchesTodo,preferences,priorities,reminderLabels,repeatLabels,rowsForTodos,safeTaskLink,sortTodos,statuses,todoData,todoDayLabel,todoGroupsInOrder,todoPreferences,todoRow,todosOn} from './todo-model.js';

const monthFormat=new Intl.DateTimeFormat('es-DO',{month:'long',year:'numeric'});
export const scopes={all:'Cualquier fecha',today:'Hoy',day:'Día concreto',next:'Próximas',undated:'Sin fecha'};
const listColor = list => Object.hasOwn(colors,list?.color)?colors[list.color]:'var(--muted)';

export function listMark(list) {
  const color=listColor(list);
  const icon=Object.hasOwn(listIcons,list?.icon)?list.icon:'folder';
  return `<span class="todo-list-mark" style="--list-color:${color}">${ic(icon,17)}</span>`;
}

function listGroups(db,visible=db.lists) {
  const sections=todoGroupsInOrder(db.sections), lists=todoGroupsInOrder(visible);
  const ids=new Set(sections.map(section=>section.id));
  return [...sections.map(section=>({section,lists:lists.filter(list=>list.sectionId===section.id)})),
    {section:null,lists:lists.filter(list=>!ids.has(list.sectionId))}];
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
  const scope=Object.hasOwn(scopes,ui.todoScope)?ui.todoScope:'all';
  const list=db.lists.find(list=>list.id===ui.todoList);
  const section=(db.sections??[]).find(section=>section.id===ui.todoSection), inbox=!!ui.todoInbox;
  const lists=inbox?[]:db.lists.filter(row=>(!list||row.id===list.id)&&(!section||row.sectionId===section.id));
  const ids=new Set((inbox?db.lists:lists).map(row=>row.id));
  const all=allTodoTasks(state);
  const tasks=all.filter(task=>(inbox?!ids.has(task.listId):(!list&&!section||ids.has(task.listId)))&&(!ui.todoStarred||task.starred)&&
    (ui.todoPriority==null||ui.todoPriority===(task.priority??0))&&(!ui.todoPerson||task.person===ui.todoPerson)&&
    (!ui.todoTag||task.tags?.includes(ui.todoTag)));
  const rows=sortTodos(rowsForTodos(tasks,{scope:scope==='today'?'day':scope,day:scope==='today'?dates.today:dates.key,today:dates.today}),prefs.sort);
  return {db,all,tasks,rows,scope,list,section,inbox,lists,dates,prefs};
}

export const rowAttrs = row => `data-id="${esc(row.task.id)}" data-occurrence="${esc(row.key)}"${row.task.source==='habit'?' data-source="habit"':''}`;
export function rowMeta(row,lists,today,{showDate=true,showList=true}={}) {
  const {task,progress}=row;
  const date=row.due;
  const list=lists.find(list=>list.id===task.listId);
  const dateLabel=date&&showDate?todoDayLabel(date,today):'';
  const clock=[task.time,task.endTime].filter(Boolean).join('–');
  const badge=(icon,text,cls='',label='')=>`<span class="${cls}"${label?` aria-label="${esc(label)}"`:''}>${icon?ic(icon,13):''}${esc(text)}</span>`;
  return [dateLabel||clock?badge(dateLabel?'calendar':'timer',[dateLabel,clock].filter(Boolean).join(' · '),date&&row.status!=='done'&&date<today?'todo-late':''):'',
    list&&showList?`<span class="todo-meta-list" style="--list-color:${listColor(list)}">${esc(list.name)}</span>`:'',
    task.source==='habit'?badge('habits','Hábitos'):'',task.person?badge('person',task.person):'',
    date&&task.repeat&&task.repeat!=='none'?badge('repeat','','','Recurrente'):'',date&&task.time&&Number.isFinite(task.reminder)?badge('bell','','','Con aviso'):'',
    task.attachments?.length||task.link?badge('clip','','','Con adjunto'):''].join('');
}

export function taskRow(row,lists,today,options) {
  const {task,status}=row, attrs=rowAttrs(row), done=status==='done';
  const meta=rowMeta(row,lists,today,options);
  const priority=task.priority??0;
  const title=esc(task.title), label=esc((done?'Reabrir ':'Completar ')+task.title);
  const cannotComplete=task.source==='habit'&&row.due>today&&!done;
  const edit=task.source==='habit'?`data-act="habit-detail" data-id="${esc(task.id)}" data-day="${esc(row.progress.completedOn??(row.due>today?row.due:today))}"`:
    `data-act="todo-edit" ${attrs}`;
  return `<article class="todo-row ${done?'is-done':''} ${status==='doing'?'is-doing':''}" data-task-id="${esc(task.id)}">
    <label class="todo-check touch-toggle"><input type="checkbox" switch data-act="todo-status" data-value="${done?'todo':'done'}" ${attrs} aria-label="${label}" ${done?'checked':''} ${cannotComplete?'disabled':''}><span aria-hidden="true">${done?ic('check',15):status==='doing'?'<i></i>':''}</span></label>
    <button type="button" class="todo-task-title" ${edit} ${task.source?'':'title="Mantén pulsado para mover" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"'}>
      <strong>${task.starred?ic('star',14):''}<span>${title}</span></strong>${meta?`<small class="todo-meta">${meta}</small>`:''}</button>
    ${task.source==='habit'?'':`<button type="button" class="todo-flag p${priority}" data-act="todo-priority" ${attrs} aria-label="Prioridad de ${title}. ${esc(priorities[priority])}" title="${esc(priorities[priority])}">${ic('flag',17)}${priority?`<span aria-hidden="true">P${priority}</span>`:''}</button>`}
    ${task.steps?.length?`<details class="todo-row-steps"><summary>${ic('down',14)} Subtareas <span class="todo-step-count">${task.steps.filter(step=>row.progress.checked?.[step.id]).length}/${task.steps.length}</span></summary><ul>${task.steps.map(step=>
      `<li><label class="todo-inline-step touch-toggle"><input type="checkbox" switch data-act="todo-inline-step" ${attrs} data-step="${esc(step.id)}" ${row.progress.checked?.[step.id]?'checked':''}><span class="todo-step-dot" aria-hidden="true">${ic('check',13)}</span><span>${esc(step.title)}</span></label></li>`
    ).join('')}</ul></details>`:''}
  </article>`;
}

const stateGroups={todo:'Por hacer',doing:'En curso',done:'Hechas'};
export function todoGroup(row,ctx) {
  const {prefs,db}=ctx;
  if(prefs.group==='list'){
    const list=db.lists.find(list=>list.id===row.task.listId);
    const section=(db.sections??[]).find(section=>section.id===list?.sectionId);
    return {key:list?.id??'',label:list?[section?.name,list.name].filter(Boolean).join(' · '):'Bandeja de entrada'};
  }
  if(prefs.group==='priority')return {key:String(row.task.priority||4),label:priorities[row.task.priority??0]};
  if(prefs.group==='status')return {key:row.status,label:stateGroups[row.status]};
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
  if(ctx.prefs.group==='priority')entries.sort((a,b)=>a.key.localeCompare(b.key));
  return entries;
}

function groupRows(rows,ctx) {
  return groupedRows(rows,ctx).map(group=>`<section class="todo-group">
    ${group.label?`<h2>${esc(group.label)} <span>${group.rows.length}</span></h2>`:''}
    <div class="panel todo-rows">${group.rows.map(row=>taskRow(row,ctx.db.lists,ctx.dates.today)).join('')}</div></section>`).join('');
}

function listCards(ctx,open,restricted) {
  const {db,dates}=ctx, byList=new Map();
  const ids=new Set(db.lists.map(list=>list.id));
  for(const row of open){
    const key=ids.has(row.task.listId)?row.task.listId:'';
    if(!byList.has(key))byList.set(key,[]);
    byList.get(key).push(row);
  }
  const taskRows=rows=>rows.length?`<div class="todo-rows">${rows.map(row=>taskRow(row,db.lists,dates.today,{showList:false})).join('')}</div>`:'';
  const card=list=>{
    const key=list?.id??'', rows=byList.get(key)??[];
    const title=list?.name??'Bandeja de entrada';
    if(restricted&&!ctx.list&&!rows.length&&!ctx.rows.some(row=>(row.task.listId??'')===key))return '';
    if(ctx.list||ctx.inbox)return rows.length?`<section class="panel todo-list-card" aria-label="${esc(title)}">${taskRows(rows)}</section>`:'';
    const changeView=list?'todo-list-filter':'todo-inbox';
    return `<section class="panel todo-list-card" ${list?`data-todo-list="${esc(key)}"`:''} aria-label="${esc(title)}">
      <header><button type="button" class="todo-list-card-title" data-act="${changeView}" data-value="${esc(key)}">
      ${listMark(list)}<span>${esc(title)}</span><small aria-label="${rows.length} pendientes">${rows.length}</small></button>
      ${ib('todo-new','plus','Añadir a '+title,list?`data-list="${esc(key)}"`:'data-inbox="true"')}</header>${taskRows(rows)}</section>`;
  };
  if(ctx.inbox)return card(null);
  let contents=!ctx.list&&!ctx.section&&byList.has('')?card(null):'';
  for(const {section,lists} of listGroups(db,ctx.lists)){
    if(ctx.list&&!lists.length)continue;
    if(ctx.section&&section?.id!==ctx.section.id)continue;
    const filled=lists.filter(list=>byList.get(list.id)?.length);
    const quiet=lists.filter(list=>!byList.get(list.id)?.length).map(card).filter(Boolean);
    const cards=section?lists.map(card).join(''):filled.map(card).join('')+(quiet.length?`<details class="todo-empty-lists"><summary>Listas sin pendientes · ${quiet.length}</summary>${quiet.join('')}</details>`:'');
    if(!cards&&(!section||restricted||ctx.list))continue;
    contents+=section&&!ctx.list?`<section class="todo-section" data-todo-section="${esc(section.id)}">
      ${ctx.section?'':`<h2><button type="button" data-act="todo-section-filter" data-value="${esc(section.id)}">${ic('folder',17)} ${esc(section.name)}</button></h2>`}
      ${cards||'<p class="todo-empty-section">Sin listas</p>'}</section>`:cards;
  }
  return contents;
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
  const ctx=todoSelection(state,ui), {db,dates,scope,list,section,inbox,prefs,rows,tasks}=ctx;
  const month=prefs.format==='calendar'?cap(monthFormat.format(parseDay(dates.key))):'';
  const calendar=month||scope==='day'||scope==='today'?weekCalendar({...dates,month,status:day=>{
    const {open,done}=todosOn(tasks,day), count=open+done;
    return {recorded:count>0,tone:!open&&done?'green':'',label:count?count+' '+plural(count,'tarea','tareas'):''};
  }}):'';
  const heading=pageHeading('To Do',{actions:ib('todo-search','search','Buscar tareas')+ib('todo-display','sliders','Vista y filtros')});
  const open=rows.filter(row=>row.status!=='done'), done=rows.filter(row=>row.status==='done'), count=open.length;
  const title=list?.name??section?.name??(inbox?'Bandeja de entrada':'Todas las tareas');
  const filtered=Boolean(ui.todoPerson||ui.todoTag||ui.todoPriority!=null);
  const summary=`<section class="panel todo-summary"><div class="todo-summary-head"><div><h2>${esc(title)}</h2>
    <p>${count} ${plural(count,'pendiente','pendientes')}${done.length?` <i></i> ${done.length} ${plural(done.length,'hecha','hechas')}`:''}</p></div>
    ${btn('todo-new','Añadir','plus','button primary')}</div></section>`;
  const dateLabel=scope==='all'?'Fecha':scope==='day'?todoDayLabel(dates.key,dates.today):scopes[scope];
  const toolbar=`<div class="todo-toolbar">${btn('todo-lists','Listas','folder','button small'+(list||section||inbox?' todo-filter-active':''))}
    ${btn('todo-date-filter',esc(dateLabel),'calendar','button small'+(scope!=='all'?' todo-filter-active':''),`aria-label="${scope==='all'?'Filtrar por fecha':esc(dateLabel+' · Cambiar filtro de fecha')}"`)}
    ${btn('todo-star-filter','Destacadas','star','button small'+(ui.todoStarred?' todo-filter-active':''),`aria-pressed="${!!ui.todoStarred}"`)}
    ${filtered?btn('todo-display','Filtros','sliders','button small todo-filter-active'):''}</div>`;
  const blank=scope==='day'||scope==='today'?'Sin tareas para este día':scope==='next'?'Sin próximas tareas':'Sin tareas en esta vista';
  let contents;
  if(prefs.format==='board'&&rows.length)contents=board(ctx);
  else{
    contents=prefs.group==='list'?listCards(ctx,open,scope!=='all'||filtered||ui.todoStarred):open.length?groupRows(open,ctx):'';
    if(done.length&&prefs.completed)contents+=`<details class="panel todo-completed" ${!open.length||ui.todoDoneOpen?'open':''}><summary>${ic('check',18)} <span>Completadas</span><b>${done.length}</b>${ic('down',16)}</summary>
      ${done.map(row=>taskRow(row,db.lists,dates.today)).join('')}</details>`;
  }
  return `${heading}${calendar}<div class="todo-layout">${toolbar}${month?calendarMonth(tasks,dates):''}${summary}
    <div id="todo-alerts"></div>${contents||emptyState('tasks',blank,'')}</div>`;
}

const field=(name,label,attrs,value)=>`<label class="field-label">${label}<input name="${name}" ${attrs} value="${esc(value)}"></label>`;
const scheduleField=(name,label,type,value)=>`<label class="field-label">${label}<span class="todo-native-picker">
  <input name="${name}" type="${type}" value="${esc(value)}" data-empty="${!value}"><span aria-hidden="true">${type==='date'?'Sin fecha':'Sin hora'}</span></span></label>`;
const option=(key,label,value)=>`<option value="${esc(key)}" ${String(key)===String(value??'')?'selected':''}>${esc(label)}</option>`;
export const select=(name,label,choices,value)=>`<label class="field-label">${label}<select name="${name}">${Object.entries(choices).map(([key,label])=>option(key,label,value)).join('')}</select></label>`;
export const submit=(action,label)=>`<button type="submit" class="button primary wide" data-act="${action}">${ic('check',17)}<span>${label}</span></button>`;
const disclosure=(label,icon,body,open=false)=>`<details class="todo-editor-part" ${open?'open':''}><summary>${ic(icon,18)}<span>${label}</span>${ic('down',15)}</summary>${body}</details>`;
export function editorStep(step,checked=false,draft=false,haptic=true) {
  return `<div class="todo-editor-step"${draft?' data-draft':''}><label class="todo-editor-mark"><input name="checkedStep" type="checkbox" ${haptic?'switch':''} value="${esc(step.id)}" ${checked?'checked':''} aria-label="Completar ${esc(step.title)}"><span class="todo-step-dot" aria-hidden="true">${ic('check',13)}</span></label>
    <input name="step-${esc(step.id)}" value="${esc(step.title)}" maxlength="120" aria-label="Editar subtarea ${esc(step.title)}"><button type="button" class="todo-step-grip" aria-label="Mover ${esc(step.title)}" title="Mantén pulsado para mover" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown">≡</button>${ib('todo-step-remove','close','Quitar '+step.title)}</div>`;
}

export function todoEditor(task,row,db,{list}={}) {
  const id=task?.id??'', t=task??{}, attrs=row?rowAttrs(row):'';
  const status=row?.status??'todo', repeat=t.repeat??'none', attachments=t.attachments??[];
  const steps=t.steps??[];
  const selectedList=task?t.listId:list;
  const options=listGroups(db).map(({section,lists})=>{
    const rows=lists.map(item=>option(item.id,item.name,selectedList)).join('');
    return section&&rows?`<optgroup label="${esc(section.name)}">${rows}</optgroup>`:rows;
  }).join('');
  const listField=`<label class="field-label">Lista<select name="listId">${option('','Bandeja de entrada',selectedList)}${options}</select></label>`;
  const priorityField=select('priority','Prioridad',priorities,t.priority??0);
  const organize=`<div class="todo-fields">${listField}${priorityField}${field('person','Persona','maxlength="60" placeholder="Nombre"',t.person)}
    ${field('tags','Etiquetas','maxlength="200" placeholder="Separadas por comas"',t.tags?.join(', '))}</div>
    <label class="todo-choice"><input type="checkbox" name="starred" ${t.starred?'checked':''}>${ic('star',16)} Destacar tarea</label>`;
  const stepList=steps.map(step=>editorStep(step,row?.progress.checked?.[step.id])).join('');
  const stepEditor=`<div class="todo-editor-steps">${stepList}</div><div class="todo-step-add"><textarea aria-label="Nueva subtarea" name="newSteps" rows="1" maxlength="2400" placeholder="Nueva subtarea"></textarea>${btn('todo-step-add','Añadir','plus','button small')}</div>`;
  const attachmentEditor=`${attachments.map(file=>`<div class="todo-attachment"><img data-photo="${esc(file.id)}" alt="${esc(file.name)}">
    <label class="todo-choice"><input type="checkbox" name="removePhoto" value="${esc(file.id)}">Quitar imagen</label></div>`).join('')}
    <label class="field-label">Añadir imágenes<input name="photos" type="file" accept="image/*" multiple></label>
    ${field('link','Enlace','type="url" inputmode="url" maxlength="1000" placeholder="https://…"',t.link)}${safeTaskLink(t.link)?`<a class="todo-attachment-link" href="${esc(safeTaskLink(t.link))}" target="_blank" rel="noopener noreferrer">${ic('link',15)} Abrir enlace guardado</a>`:''}`;
  const dateEditor=`<div class="todo-schedule-fields">${scheduleField('due','Fecha opcional','date',t.due)}${scheduleField('time','Hora opcional','time',t.time)}</div>
    ${btn('todo-clear-date','Quitar fecha','close','back-link todo-capture-link',t.due?'':'hidden')}`;
  return `<form id="todo-editor" class="todo-form" data-id="${esc(id)}" data-occurrence="${esc(row?.key??'once')}">
    <label class="field-label">Tarea<textarea class="todo-task-name" name="title" rows="3" maxlength="160" required placeholder="¿Qué tienes por hacer?">${esc(t.title)}</textarea></label>
    ${!task?`<div class="todo-title-preview" hidden></div>${btn('todo-capture','Captura rápida','mic','button small todo-capture-link')}`:''}
    ${disclosure(`<span class="todo-step-caption">Subtareas · ${steps.filter(step=>row?.progress.checked?.[step.id]).length}/${steps.length}</span>`,'tasks',stepEditor,true)}
    ${disclosure('Fecha y hora','calendar',dateEditor,!!t.due||!!t.time)}
    ${task?select('status','Estado',statuses,status):''}
    <label class="field-label">Nota<textarea name="notes" rows="2" maxlength="2000" placeholder="Detalles de la tarea">${esc(t.notes)}</textarea></label>
    ${disclosure('Organizar','folder',organize,!!selectedList||!!t.priority)}
    ${disclosure('Repetición y aviso','bell',`<div class="todo-fields">${select('repeat','Repetir',repeatLabels,repeat)}${select('reminder','Avisar',reminderLabels,t.reminder)}</div>
      ${scheduleField('endTime','Hora de fin','time',t.endTime)}<p class="form-help">Añade una fecha para activar la repetición y una hora para recibir avisos.</p>
      ${btn('todo-enable-avisos','Activar avisos en Tanda','bell','button small')}`,repeat!=='none'||t.reminder!=null||!!t.endTime)}
    ${disclosure('Adjuntos','clip',attachmentEditor,attachments.length>0)}
    ${submit('todo-save','Guardar tarea')}
    ${task?`<div class="todo-editor-actions">
      ${task.due&&activeTodo(task,dayKey(new Date()))?.status!=='done'?btn('todo-ical','Calendario del iPhone','download','button small',attrs):''}
      ${btn('todo-order','Mover','replace','button small',attrs)}
      ${btn('todo-delete','Eliminar tarea','trash','button small text-danger',attrs)}</div>`:''}</form>`;
}

export function todoListManager({db,all,dates,list,section,inbox}) {
  const count=id=>all.filter(task=>(task.listId??'')===id&&activeTodo(task,dates.today)?.status!=='done').length;
  const entry=row=>`<div class="todo-list-option"><button type="button" class="todo-list-entry" data-act="todo-list-filter" data-value="${esc(row.id)}" aria-pressed="${list?.id===row.id}">
      ${listMark(row)}<span>${esc(row.name)}</span><b aria-label="${count(row.id)} pendientes">${count(row.id)}</b></button>
      ${ib('todo-list-edit','edit','Editar lista '+row.name,`data-id="${esc(row.id)}"`)}</div>`;
  const groups=listGroups(db).map(({section:group,lists})=>{
    const rows=lists.map(entry).join('');
    return group?`<section class="todo-list-manager-group" data-todo-section="${esc(group.id)}"><div class="todo-list-option">
      <button type="button" class="todo-list-entry" data-act="todo-section-filter" data-value="${esc(group.id)}" aria-pressed="${section?.id===group.id}">
        ${listMark()}<span>${esc(group.name)}</span><b aria-label="${lists.length} listas">${lists.length}</b></button>
      ${ib('todo-section-edit','edit','Editar sección '+group.name,`data-id="${esc(group.id)}"`)}</div>
      <div class="todo-list-manager-children">${rows}</div></section>`:rows;
  }).join('');
  return `<div class="todo-list-manager"><button type="button" class="todo-list-entry" data-act="todo-list-filter" data-value="" aria-pressed="${!list&&!section&&!inbox}">
    ${listMark()}<span>Todas las listas</span>${ic('right',15)}</button>
    <button type="button" class="todo-list-entry" data-act="todo-inbox" aria-pressed="${inbox}">
    ${listMark({icon:'tasks'})}<span>Bandeja de entrada</span><b aria-label="${count('')} pendientes">${count('')}</b></button>${groups}</div>
    <div class="todo-manager-actions">${btn('todo-list-edit','Crear lista','plus','button primary')}${btn('todo-section-edit','Crear sección','folder','button')}</div>`;
}

export function todoListEditor(list={},sections=[],sectionId=null) {
  const color=Object.hasOwn(colors,list.color)?list.color:'orange';
  const icon=Object.hasOwn(listIcons,list.icon)?list.icon:'folder';
  return `<form id="todo-list-editor" class="todo-form" data-id="${esc(list.id)}">
    ${field('name','Nombre','maxlength="42" required',list.name)}
    ${select('sectionId','Sección',Object.fromEntries([['','Sin sección'],...todoGroupsInOrder(sections).map(row=>[row.id,row.name])]),list.id?list.sectionId:sectionId)}
    <fieldset class="todo-swatches"><legend>Color</legend>${Object.entries(colors).map(([id,value],i)=>`<label style="--list-color:${value}"><input type="radio" name="color" value="${id}" ${color===id?'checked':''} aria-label="${['Coral','Turquesa','Verde','Azul','Violeta','Rosa','Amarillo'][i]}"><span>${ic('check',16)}</span></label>`).join('')}</fieldset>
    <fieldset class="todo-swatches todo-list-icons"><legend>Icono</legend>${Object.entries(listIcons).map(([id,label])=>`<label><input type="radio" name="icon" value="${id}" ${icon===id?'checked':''} aria-label="${esc(label)}"><span>${ic(id,19)}</span></label>`).join('')}</fieldset>
    ${submit('todo-list-save','Guardar lista')}${list.id?`<div class="todo-editor-actions">${btn('todo-list-move','Subir','up','button small',`data-id="${esc(list.id)}" data-value="-1"`)}
      ${btn('todo-list-move','Bajar','down','button small',`data-id="${esc(list.id)}" data-value="1"`)}
      ${btn('todo-list-delete','Eliminar lista','trash','button small text-danger',`data-id="${esc(list.id)}"`)}</div>`:''}</form>`;
}

export function todoSectionEditor(section={},db) {
  const id=section.id, attrs=`data-id="${esc(id)}"`;
  const choices=todoGroupsInOrder(db.lists).map(list=>{
    const current=list.sectionId&&list.sectionId!==id?(db.sections??[]).find(row=>row.id===list.sectionId):null;
    return `<label class="todo-section-list">${listMark(list)}<span>${esc(list.name)}${current?`<small>${esc(current.name)}</small>`:''}</span>
      <input type="checkbox" name="list" value="${esc(list.id)}" ${id&&list.sectionId===id?'checked':''}></label>`;
  }).join('');
  return `<form id="todo-section-editor" class="todo-form" ${attrs}>
    ${field('name','Nombre de la sección','maxlength="42" required placeholder="Fundación"',section.name)}
    ${choices?`<fieldset class="todo-section-choices"><legend>Listas de esta sección</legend>${choices}</fieldset>`:''}
    ${submit('todo-section-save','Guardar sección')}
    ${id?`<div class="todo-editor-actions">${btn('todo-section-move','Subir','up','button small',attrs+' data-value="-1"')}
      ${btn('todo-section-move','Bajar','down','button small',attrs+' data-value="1"')}
      ${btn('todo-section-delete','Eliminar sección','trash','button small text-danger',attrs)}</div>`:''}</form>`;
}

export function todoDateFilters({dates,scope}) {
  const options=['all','today','next','undated'].map(key=>btn('todo-scope',scopes[key],'','button'+(scope===key?' todo-filter-active':''),
    `data-value="${key}" aria-pressed="${scope===key}"`)).join('');
  return `<div class="todo-date-options">${options}</div><form id="todo-date-form" class="todo-form">
    ${field('day','Fecha concreta','type="date" required',dates.key)}${submit('todo-filter-day','Ver fecha')}</form>`;
}

export function todoDisplay(ctx,ui) {
  const {prefs,all}=ctx;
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
    ${ctx.rows.some(row=>row.status!=='done'&&(row.task.source!=='habit'||row.due<=ctx.dates.today))?`<div class="todo-editor-actions">${btn('todo-bulk','Completar visibles','check','button small')}</div>`:''}</form>`;
}

export function todoSearchRows(state,query,today=dayKey(new Date())) {
  if(!query.trim())return '<p class="form-help">Busca por título, lista, persona o etiqueta.</p>';
  const db=todoData(state);
  const matches=allTodoTasks(state).filter(task=>matchesTodo(task,query,db.lists,db.sections));
  const rows=matches.map(task=>activeTodo(task,today)??todoRow(task));
  return rows.length?`<div class="todo-rows panel">${sortTodos(rows,'smart').map(row=>taskRow(row,db.lists,today)).join('')}</div>`:
    '<p class="form-help">No hay coincidencias.</p>';
}

export function todoCapturePreview(tasks,db,today) {
  return tasks.map(task=>`<div class="todo-capture-item"><strong>${esc(task.title)}</strong><small class="todo-meta">
    ${rowMeta(todoRow(task),db.lists,today)}${task.priority?`<span class="todo-capture-priority">${esc(priorities[task.priority])}</span>`:''}</small></div>`).join('');
}
