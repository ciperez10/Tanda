import {addDays,dayKey,parseDay,plural,weekStart} from './model.js';
import {colors} from './habits.js';
import {btn,calendarDate,cap,emptyState,esc,ib,ic,pageHeading} from './ui.js';
import {calendarState,weekCalendar} from './week-calendar.js';
import {activeTodo,listIcons,matchesTodo,preferences,priorities,reminderLabels,repeatLabels,rowsForTodos,safeTaskLink,sortTodos,statuses,taskSectionOf,taskSectionsFor,todoData,todoDayLabel,todoGroupsInOrder,todoPreferences,todoRow,todosOn} from './todo-model.js';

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
  const tasks=all.filter(task=>(inbox?!ids.has(task.listId):(!list&&!section||ids.has(task.listId)))&&(!ui.todoStarred||task.starred)&&!taskSectionOf(db,task)?.archived);
  const rows=sortTodos(rowsForTodos(tasks,{scope:scope==='today'?'day':scope,day:scope==='today'?dates.today:dates.key,today:dates.today}),prefs.sort);
  return {db,all,tasks,rows,scope,list,section,inbox,lists,dates,prefs};
}

export const rowAttrs = row => `data-id="${esc(row.task.id)}" data-occurrence="${esc(row.key)}"${row.task.source==='habit'?' data-source="habit"':''}`;
export function rowMeta(row,lists,today,{showDate=true,showList=true}={}) {
  const {task,progress}=row;
  const date=row.due;
  const list=lists.find(list=>list.id===task.listId);
  const dateLabel=date&&showDate?todoDayLabel(date,today):'';
  const clock=task.time||'';
  const badge=(icon,text,cls='',label='')=>`<span class="${cls}"${label?` aria-label="${esc(label)}"`:''}>${icon?ic(icon,13):''}${esc(text)}</span>`;
  return [dateLabel||clock?badge(dateLabel?'calendar':'timer',[dateLabel,clock].filter(Boolean).join(' · '),date&&row.status!=='done'&&date<today?'todo-late':''):'',
    list&&showList?`<span class="todo-meta-list" style="--list-color:${listColor(list)}">${esc(list.name)}</span>`:'',
    task.source==='habit'?badge('habits','Hábitos'):'',task.place?badge('pin',task.place):'',
    date&&task.repeat&&task.repeat!=='none'?badge('repeat','','','Recurrente'):'',
    task.attachments?.length?badge('clip','','','Con adjunto'):''].join('');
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

const taskRowsPanel=(rows,ctx)=>rows.length?`<div class="todo-rows">${rows.map(row=>taskRow(row,ctx.db.lists,ctx.dates.today,{showList:false})).join('')}</div>`:'';
// Zonas donde se puede soltar una tarea arrastrada para cambiarla de sección.
const dropZone=(listKey,section)=>`data-drop-zone data-drop-list="${esc(listKey??'')}" data-drop-section="${esc(section?.id??'')}" data-drop-name="${esc(section?.name??'Sin sección')}"`;
const newTaskAttrs=(listKey,sectionId)=>(listKey?`data-list="${esc(listKey)}"`:'data-inbox="true"')+(sectionId?` data-section="${esc(sectionId)}"`:'');

// Secciones de tareas al estilo Todoist: cabecera plegable con su menú ⋯ y sus tareas debajo.
function taskSectionBlock(section,rows,ctx,listKey,full) {
  const collapsed=!!section.collapsed, name=esc(section.name);
  const body=collapsed?'':rows.length?taskRowsPanel(rows,ctx):
    full?`<button type="button" class="todo-tsec-add" data-act="todo-new" ${newTaskAttrs(listKey,section.id)}>${ic('plus',16)}<span>Añadir tarea</span></button>`:'';
  return `<section class="todo-tsec ${full?'panel':'is-compact'} ${collapsed?'is-collapsed':''}" data-task-section="${esc(section.id)}" ${dropZone(listKey,section)}>
    <header><button type="button" class="todo-tsec-title" data-act="todo-tsec-fold" data-id="${esc(section.id)}" aria-expanded="${!collapsed}">
      <span>${name}</span><small aria-label="${rows.length} pendientes">${rows.length}</small>${ic('down',17)}</button>
      ${ib('todo-tsec-menu','dots','Opciones de la sección '+section.name,`data-id="${esc(section.id)}"`)}</header>${body}</section>`;
}

export function sectionedRows(ctx,rows,listKey,{full=false,restricted=false}={}) {
  const {db}=ctx, bySection=new Map(), loose=[];
  for(const row of rows){
    const section=taskSectionOf(db,row.task);
    if(section)(bySection.get(section.id)??bySection.set(section.id,[]).get(section.id)).push(row);
    else loose.push(row);
  }
  const sections=taskSectionsFor(db,listKey||null).filter(section=>bySection.has(section.id)||full&&!restricted);
  const blocks=sections.map(section=>taskSectionBlock(section,bySection.get(section.id)??[],ctx,listKey,full)).join('');
  if(!full)return (loose.length&&blocks?`<div ${dropZone(listKey)}>${taskRowsPanel(loose,ctx)}</div>`:taskRowsPanel(loose,ctx))+blocks;
  const archived=taskSectionsFor(db,listKey||null,{archived:true}).length;
  const tools=restricted?'':`<div class="todo-tsec-tools">${btn('todo-tsec-edit','Añadir sección','plus','button small',`data-list="${esc(listKey)}"`)}
    ${archived?btn('todo-tsec-archived',`Archivadas · ${archived}`,'archive','button small',`data-list="${esc(listKey)}"`):''}</div>`;
  const empty=!loose.length&&!blocks&&!restricted?emptyState('tasks','Sin tareas pendientes','Añade una tarea o crea una sección para ordenarlas.'):'';
  const zone=blocks?dropZone(listKey):'';
  return (loose.length?`<section class="panel todo-list-card" ${zone}>${taskRowsPanel(loose,ctx)}</section>`:
    blocks?'':empty)+blocks+tools;
}

function listCards(ctx,open,restricted) {
  const {db}=ctx, byList=new Map();
  const ids=new Set(db.lists.map(list=>list.id));
  for(const row of open){
    const key=ids.has(row.task.listId)?row.task.listId:'';
    if(!byList.has(key))byList.set(key,[]);
    byList.get(key).push(row);
  }
  const card=list=>{
    const key=list?.id??'', rows=byList.get(key)??[];
    const title=list?.name??'Bandeja de entrada';
    if(restricted&&!ctx.list&&!rows.length&&!ctx.rows.some(row=>(row.task.listId??'')===key))return '';
    if(ctx.list||ctx.inbox)return sectionedRows(ctx,rows,key,{full:true,restricted});
    const changeView=list?'todo-list-filter':'todo-inbox';
    return `<section class="panel todo-list-card" ${list?`data-todo-list="${esc(key)}"`:''} aria-label="${esc(title)}">
      <header><button type="button" class="todo-list-card-title" data-act="${changeView}" data-value="${esc(key)}">
      ${listMark(list)}<span>${esc(title)}</span><small aria-label="${rows.length} pendientes">${rows.length}</small></button>
      ${ib('todo-new','plus','Añadir a '+title,list?`data-list="${esc(key)}"`:'data-inbox="true"')}</header>${sectionedRows(ctx,rows,key)}</section>`;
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
  if(!ctx.list&&!ctx.section&&!restricted)contents+=`<div class="todo-tsec-tools">${btn('todo-tsec-edit','Añadir sección','plus','button small','data-choose="true"')}</div>`;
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
  const heading=pageHeading('To Do',{actions:ib('todo-search','search','Buscar tareas')});
  const open=rows.filter(row=>row.status!=='done'), done=rows.filter(row=>row.status==='done'), count=open.length;
  const title=list?.name??section?.name??(inbox?'Bandeja de entrada':'Todas las tareas');
  const filtered=Boolean(ui.todoPerson||ui.todoTag||ui.todoPriority!=null);
  const listKey=list?.id??'', loose=(list||inbox)&&taskSectionsFor(db,listKey||null).length?dropZone(listKey):'';
  const summary=`<section class="panel todo-summary" ${loose}><div class="todo-summary-head"><div><h2>${esc(title)}</h2>
    <p>${count} ${plural(count,'pendiente','pendientes')}${done.length?` <i></i> ${done.length} ${plural(done.length,'hecha','hechas')}`:''}</p></div>
    ${btn('todo-new','Añadir','plus','button primary')}</div></section>`;
  const dateLabel=scope==='all'?'Fecha':scope==='day'?todoDayLabel(dates.key,dates.today):scopes[scope];
  const toolbar=`<div class="todo-toolbar">${btn('todo-lists','Listas','folder','button small'+(list||section||inbox?' todo-filter-active':''))}
    ${btn('todo-date-filter',esc(dateLabel),'calendar','button small'+(scope!=='all'?' todo-filter-active':''),`aria-label="${scope==='all'?'Filtrar por fecha':esc(dateLabel+' · Cambiar filtro de fecha')}"`)}
    ${btn('todo-star-filter','Destacadas','star','button small'+(ui.todoStarred?' todo-filter-active':''),`aria-pressed="${!!ui.todoStarred}"`)}
    <button type="button" class="button small todo-toolbar-icon${filtered?' todo-filter-active':''}" data-act="todo-display" aria-label="Vista y filtros" title="Vista y filtros">${ic('sliders',18)}</button></div>`;
  const blank=scope==='day'||scope==='today'?'Sin tareas para este día':scope==='next'?'Sin próximas tareas':'Sin tareas en esta vista';
  let contents;
  if(prefs.format==='board'&&rows.length)contents=board(ctx);
  else{
    contents=prefs.group==='list'?listCards(ctx,open,scope!=='all'||filtered||ui.todoStarred):open.length?groupRows(open,ctx):'';
    if(done.length&&prefs.completed)contents+=`<details class="panel todo-completed" ${!open.length||ui.todoDoneOpen?'open':''}><summary>${ic('check',18)} <span>Completadas</span><b>${done.length}</b>${ic('down',16)}</summary>
      ${done.map(row=>taskRow(row,db.lists,dates.today)).join('')}</details>`;
  }
  return `${heading}${calendar}<div class="todo-layout">${toolbar}${month?calendarMonth(tasks,dates):''}${summary}
    ${contents||emptyState('tasks',blank,'')}</div>`;
}

const field=(name,label,attrs,value)=>`<label class="field-label">${label}<input name="${name}" ${attrs} value="${esc(value)}"></label>`;
const scheduleField=(name,label,type,value)=>`<label class="field-label">${label}<span class="todo-native-picker">
  <input name="${name}" type="${type}" value="${esc(value)}" data-empty="${!value}"><span aria-hidden="true">${type==='date'?'Sin fecha':'Sin hora'}</span></span></label>`;
const option=(key,label,value)=>`<option value="${esc(key)}" ${String(key)===String(value??'')?'selected':''}>${esc(label)}</option>`;
export const select=(name,label,choices,value)=>`<label class="field-label">${label}<select name="${name}">${Object.entries(choices).map(([key,label])=>option(key,label,value)).join('')}</select></label>`;
export const submit=(action,label)=>`<button type="submit" class="button primary wide" data-act="${action}">${ic('check',17)}<span>${label}</span></button>`;
// Bloque del editor con su título (Dónde, Cuándo, Detalles) para separar cada parte.
const block=(title,icon,body,cls='')=>`<section class="todo-block ${cls}" aria-label="${title}">${icon?`<h3>${ic(icon,14)}${title}</h3>`:''}<div class="todo-card">${body}</div></section>`;
const disclosure=(label,icon,body,open=false)=>`<details class="todo-editor-part" ${open?'open':''}><summary>${ic(icon,18)}<span>${label}</span>${ic('down',15)}</summary>${body}</details>`;
export function editorStep(step,checked=false,draft=false,haptic=true) {
  return `<div class="todo-editor-step"${draft?' data-draft':''}><label class="todo-editor-mark"><input name="checkedStep" type="checkbox" ${haptic?'switch':''} value="${esc(step.id)}" ${checked?'checked':''} aria-label="Completar ${esc(step.title)}"><span class="todo-step-dot" aria-hidden="true">${ic('check',13)}</span></label>
    <textarea rows="1" name="step-${esc(step.id)}" maxlength="120" aria-label="Editar subtarea ${esc(step.title)}">${esc(step.title)}</textarea><button type="button" class="todo-step-grip" aria-label="Mover ${esc(step.title)}" title="Mantén pulsado para mover" aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown">≡</button>${ib('todo-step-remove','close','Quitar '+step.title)}</div>`;
}

// Un solo selector «Guardar en»: la Bandeja o una lista, y dentro, cada sección («Lista › Sección»).
export function whereOptions(db,listId,sectionId) {
  const value=`${listId??''}|${sectionId??''}`;
  const place=(list,id)=>{
    const name=list?.name??'Bandeja de entrada', key=list?.id??'';
    return option(key+'|',name,value)+taskSectionsFor(db,key||null).map(section=>option(key+'|'+section.id,name+' › '+section.name,value)).join('');
  };
  const groups=listGroups(db).map(({section,lists})=>{
    const rows=lists.map(list=>place(list)).join('');
    return section&&rows?`<optgroup label="${esc(section.name)}">${rows}</optgroup>`:rows;
  }).join('');
  return place(null)+groups;
}

export function todoEditor(task,row,db,{list,section}={}) {
  const id=task?.id??'', t=task??{}, attrs=row?rowAttrs(row):'';
  const status=row?.status??'todo', repeat=t.repeat??'none', attachments=t.attachments??[];
  const steps=t.steps??[];
  const selectedList=task?t.listId:list;
  const selectedSection=task?taskSectionOf(db,t)?.id:section;
  const whereField=`<label class="field-label todo-where">Guardar en<select name="where">${whereOptions(db,selectedList,selectedSection)}</select></label>`;
  const stepList=steps.map(step=>editorStep(step,row?.progress.checked?.[step.id])).join('');
  const stepEditor=`<div class="todo-editor-steps">${stepList}</div><div class="todo-step-add"><textarea aria-label="Nueva subtarea" name="newSteps" rows="1" maxlength="2400" placeholder="Nueva subtarea"></textarea>${btn('todo-step-add','Añadir','plus','button small')}</div>`;
  const attachmentEditor=`<div class="todo-photo-list">${attachments.map(file=>`<label class="todo-attachment"><img data-photo="${esc(file.id)}" alt="${esc(file.name)}"><span><input type="checkbox" name="removePhoto" value="${esc(file.id)}"> Quitar</span></label>`).join('')}</div>
    <label class="todo-file-pick">${ic('plus',16)} Elegir imágenes<input name="photos" type="file" accept="image/*" multiple></label><small role="status" class="todo-file-count"></small>`;
  const extras=`<details class="todo-extra"><summary aria-label="Más opciones">${ic('dots',18)}<span>Más</span></summary><div>${task?select('status','Estado',statuses,status):''}
    <label class="todo-choice"><input type="checkbox" name="starred" ${t.starred?'checked':''}>Destacar tarea</label>
    ${task?`${t.due?btn('todo-ical','Calendario del iPhone','download','button small',attrs):''}${btn('todo-order','Mover','replace','button small',attrs)}${btn('todo-delete','Eliminar tarea','trash','button small text-danger',attrs)}`:''}</div></details>`;
  return `<form id="todo-editor" class="todo-form todo-simple" data-id="${esc(id)}" data-occurrence="${esc(row?.key??'once')}">
    <div class="todo-form-body">
    ${block('Tarea','',`<textarea class="todo-task-name" name="title" rows="1" maxlength="160" required placeholder="¿Qué tienes por hacer?" aria-label="Título de la tarea">${esc(t.title)}</textarea>
      ${disclosure(`<span class="todo-step-caption">${steps.length?'Subtareas · '+steps.filter(step=>row?.progress.checked?.[step.id]).length+'/'+steps.length:'Subtareas'}</span>`,'list',stepEditor)}`,'todo-title-box')}
    ${block('Dónde','folder',whereField)}
    ${block('Cuándo','calendar',`<div class="todo-schedule-fields" role="group" aria-label="Fecha y hora">${scheduleField('due','Fecha','date',t.due)}${scheduleField('time','Hora','time',t.time)}</div>
      ${select('repeat','Repetir',repeatLabels,repeat)}`)}
    ${block('Detalles','pin',`${field('place','Lugar','maxlength="160" placeholder="Opcional"',t.place)}
      ${disclosure(attachments.length?'Adjuntos · '+attachments.length:'Adjuntos','clip',attachmentEditor)}`)}
    </div><div class="todo-save-bar">${extras}${submit('todo-save',task?'Guardar cambios':'Crear tarea')}</div></form>`;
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
      ${ib('todo-section-edit','edit','Editar carpeta '+group.name,`data-id="${esc(group.id)}"`)}</div>
      <div class="todo-list-manager-children">${rows}</div></section>`:rows;
  }).join('');
  return `<div class="todo-list-manager"><button type="button" class="todo-list-entry" data-act="todo-list-filter" data-value="" aria-pressed="${!list&&!section&&!inbox}">
    ${listMark()}<span>Todas las listas</span>${ic('right',15)}</button>
    <button type="button" class="todo-list-entry" data-act="todo-inbox" aria-pressed="${inbox}">
    ${listMark({icon:'tasks'})}<span>Bandeja de entrada</span><b aria-label="${count('')} pendientes">${count('')}</b></button>${groups}</div>
    <div class="todo-manager-actions">${btn('todo-list-edit','Crear lista','plus','button primary')}${btn('todo-section-edit','Crear carpeta','folder','button')}</div>`;
}

export function todoListEditor(list={},sections=[],sectionId=null) {
  const color=Object.hasOwn(colors,list.color)?list.color:'orange';
  const icon=Object.hasOwn(listIcons,list.icon)?list.icon:'folder';
  return `<form id="todo-list-editor" class="todo-form" data-id="${esc(list.id)}">
    ${field('name','Nombre','maxlength="42" required',list.name)}
    ${select('sectionId','Carpeta',Object.fromEntries([['','Sin carpeta'],...todoGroupsInOrder(sections).map(row=>[row.id,row.name])]),list.id?list.sectionId:sectionId)}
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
    ${field('name','Nombre de la carpeta','maxlength="42" required placeholder="Fundación"',section.name)}
    ${choices?`<fieldset class="todo-section-choices"><legend>Listas de esta carpeta</legend>${choices}</fieldset>`:''}
    ${submit('todo-section-save','Guardar carpeta')}
    ${id?`<div class="todo-editor-actions">${btn('todo-section-move','Subir','up','button small',attrs+' data-value="-1"')}
      ${btn('todo-section-move','Bajar','down','button small',attrs+' data-value="1"')}
      ${btn('todo-section-delete','Eliminar carpeta','trash','button small text-danger',attrs)}</div>`:''}</form>`;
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
    ${submit('todo-display-save','Aplicar')}
    ${ctx.rows.some(row=>row.status!=='done'&&(row.task.source!=='habit'||row.due<=ctx.dates.today))?`<div class="todo-editor-actions">${btn('todo-bulk','Completar visibles','check','button small')}</div>`:''}</form>`;
}

export function todoSearchRows(state,query,today=dayKey(new Date())) {
  if(!query.trim())return '<p class="form-help">Busca por título, subtarea, lista o lugar.</p>';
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

export function taskSectionEditor(section,listKey,db) {
  const lists=db&&!section?`<label class="field-label">¿En qué lista va?<select name="listId">${option('','Bandeja de entrada',listKey??'')}${todoGroupsInOrder(db.lists).map(list=>option(list.id,list.name,listKey)).join('')}</select></label>`:'';
  return `<form id="todo-tsec-editor" class="todo-form" data-id="${esc(section?.id)}" data-list="${esc(section?section.listId??'':listKey??'')}">
    ${field('name','Nombre de la sección','maxlength="42" required placeholder="Eventos" autocomplete="off"',section?.name)}${lists}
    ${submit('todo-tsec-save',section?'Guardar sección':'Añadir sección')}</form>`;
}

export function taskSectionMenu(section,db) {
  const attrs=`data-id="${esc(section.id)}"`, peers=taskSectionsFor(db,section.listId??null,{archived:!!section.archived});
  const at=peers.findIndex(row=>row.id===section.id);
  const item=(act,label,icon,extra='',cls='option')=>`<button type="button" class="${cls}" data-act="${act}" ${extra}><span class="option-icon">${ic(icon,19)}</span><strong>${label}</strong></button>`;
  const add=section.archived?'':item('todo-new','Añadir tarea','plus',newTaskAttrs(section.listId??'',section.id));
  return `<p class="todo-action-title">${esc(section.name)}</p><div class="options todo-tsec-menu">${add}
    ${item('todo-tsec-edit','Editar sección','edit',attrs)}
    <div class="todo-tsec-order"><span class="option-icon">${ic('list',19)}</span><strong>Reordenar sección</strong>
      ${ib('todo-tsec-move','up','Subir sección',attrs+' data-value="-1"'+(at<1?' disabled':''))}${ib('todo-tsec-move','down','Bajar sección',attrs+' data-value="1"'+(at<0||at>=peers.length-1?' disabled':''))}</div>
    ${item('todo-tsec-moveto','Mover a…','replace',attrs)}
    ${item('todo-tsec-dup','Duplicar sección','copy',attrs)}
    ${item('todo-tsec-archive',section.archived?'Restaurar sección':'Archivar sección','archive',attrs)}
    ${item('todo-tsec-delete','Eliminar sección','trash',attrs,'option text-danger')}</div>`;
}

export function taskSectionDestinations(section,db) {
  const here=section.listId??'';
  const entry=(id,list)=>`<button type="button" class="option" data-act="todo-tsec-moveto-save" data-id="${esc(section.id)}" data-value="${esc(id)}" ${id===here?'aria-current="true" disabled':''}>
    ${list?listMark(list):listMark({icon:'tasks'})}<strong>${esc(list?.name??'Bandeja de entrada')}</strong>${id===here?'<small>Aquí</small>':''}</button>`;
  return `<p class="sheet-help">La sección se moverá con todas sus tareas.</p><div class="options">${entry('',null)}${todoGroupsInOrder(db.lists).map(list=>entry(list.id,list)).join('')}</div>`;
}

export function archivedTaskSections(db,listKey) {
  const rows=taskSectionsFor(db,listKey||null,{archived:true});
  if(!rows.length)return '<p class="form-help">No hay secciones archivadas.</p>';
  return `<p class="sheet-help">Sus tareas no aparecen hasta que restauras la sección.</p><div class="options">${rows.map(section=>{
    const count=db.tasks.filter(task=>taskSectionOf(db,task)?.id===section.id).length;
    return `<div class="todo-tsec-archived-row"><span class="option-icon">${ic('archive',19)}</span><strong>${esc(section.name)}<small>${count} ${plural(count,'tarea','tareas')}</small></strong>
      ${btn('todo-tsec-archive','Restaurar','undo','button small',`data-id="${esc(section.id)}"`)}${ib('todo-tsec-menu','dots','Opciones de '+section.name,`data-id="${esc(section.id)}"`)}</div>`;
  }).join('')}</div>`;
}
