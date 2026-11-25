import {dayKey,uid} from './model.js';
import {photoBlob} from './db.js';
import {journalFileIds,sameData} from './backup-merge.js';
import {colors,toggleHabit} from './habits.js';
import {btn,esc,ic} from './ui.js';
import {selectCalendarDay} from './week-calendar.js';
import {addTodo,carryTodoProgress,deleteTodo,deleteTodoList,editTodos,listIcons,moveTodo,parseTodoBatch,parseTodoText,preferences,priorities,reminderLabels,repeatLabels,safeTaskLink,searchText,setTodoStatus,setTodoStep,statuses,taskDate,taskTime,todoCalendarFile,todoData,todoRow} from './todo-model.js';
import {rowAttrs,scopes,submit,todoCapturePreview,todoDisplay,todoEditor,todoGroup,todoListEditor,todoListManager,todoSearchRows,todoSelection} from './todo-view.js';
import {dictateTodos,enableTodoNotifications} from './todo-device.js';

const todoForms = new WeakMap();
const confirmations = new WeakMap();
const taskById = (state,id) => todoData(state).tasks.find(task=>task.id===id);
const textValue = (form,name) => String(form.elements.namedItem(name)?.value??'').trim();
const checkedIds = (form,name) => new Set(new FormData(form).getAll(name));
const scheduleFields = ['due','time','endTime','repeat','reminder'];

function showEditor(api,task,row) {
  const {db,dates,scope,list}=todoSelection(api.state,api.ui);
  api.open(task?'Editar tarea':'Nueva tarea',todoEditor(task,row,db,{date:scope==='day'?dates.key:null,list:list?.id}));
  const form=document.getElementById('todo-editor');
  todoForms.set(form,{task:task?structuredClone(task):null,row,date:form.elements.due.value,list:form.elements.listId.value});
  if(!task)form.elements.title.focus({preventScroll:true});
}

export function todoInput(node,state,ui) {
  if(node.form?.id==='todo-display'&&node.name==='format'&&node.checked){
    const form=node.form, group=form.elements.group;
    if(form.dataset.format==='list'&&form.dataset.group==='date'&&group.value==='date'&&node.value==='board')group.value='status';
    return;
  }
  if(node.id==='todo-query'){
    node.form.nextElementSibling.innerHTML=todoSearchRows(state,node.value);
    return;
  }
  if(node.id==='todo-capture-text'){
    const {db,dates,list,scope}=todoSelection(state,ui),today=dates.today;
    todoForms.set(node.form,{raw:node.value.trim(),dates,list,scope});
    const tasks=parseTodoBatch(node.value,{today,lists:db.lists}).map(row=>({...row,listId:row.listId??list?.id??null,due:row.due??(scope==='day'?dates.key:null)}));
    const preview=node.form.querySelector('.todo-capture-preview');
    preview.innerHTML=todoCapturePreview(tasks,db,today);
    node.form.querySelector('[type="submit"]').disabled=!tasks.length;
    return;
  }
  if(node.form?.id!=='todo-editor'||node.name!=='title'||node.form.dataset.id)return;
  const db=todoData(state),today=dayKey(new Date());
  const draft=todoForms.get(node.form);
  if(draft)draft.preview={raw:node.value.trim(),today};
  const parsed=parseTodoText(node.value,{today,lists:db.lists});
  const preview=node.form.querySelector('.todo-title-preview');
  const hasDetails=parsed.title&&parsed.title!==node.value.trim()&&(parsed.due||parsed.priority||parsed.person||parsed.listId||parsed.tags.length);
  if(preview){
    preview.hidden=!hasDetails;
    preview.innerHTML=hasDetails?todoCapturePreview([parsed],db,today):'';
  }
}

function openCapture(api,initial) {
  api.open('Captura rápida',`<form id="todo-capture-form" class="todo-form"><label class="field-label">Tareas<textarea id="todo-capture-text" name="text" rows="4" maxlength="5000" placeholder="Revisar contrato el viernes a las 13:00 p2 +Álex">${esc(initial)}</textarea></label>
    <p class="form-help">Escribe una tarea por línea o di «siguiente tarea» al dictar.</p>
    ${btn('todo-dictate','Dictar','mic','button small')}<p class="todo-voice-message" role="status"></p>
    <div class="todo-capture-preview" aria-label="Vista previa"></div>${submit('todo-capture-save','Añadir tareas')}
    ${btn('todo-new','Volver a una tarea','left','back-link')}</form>`);
  todoInput(document.getElementById('todo-capture-text'),api.state,api.ui);
}

export async function toggleTodoSubtask(input,api) {
  const form=input.form, {id,occurrence}=form.dataset;
  const baseline=todoForms.get(form), stepId=input.value, checked=input.checked;
  if(!id||!baseline?.row)return;
  await api.change(state=>{
    const task=state.todos?.tasks.find(task=>task.id===id);
    if(task)setTodoStep(task,occurrence,stepId,checked);
  });
  const task=taskById(api.state,id);
  if(!task)return;
  const progress=todoRow(task,occurrence).progress;
  baseline.row={...baseline.row,progress};
  if(form.isConnected){
    const count=task.steps.filter(step=>progress.checked?.[step.id]).length;
    form.querySelector('.todo-step-caption').textContent=`Subtareas · ${count}/${task.steps.length}`;
  }
  api.render();api.pulse();
}

function editFields(form,original,db,today) {
  const raw=textValue(form,'title');
  const referenceDay=original.preview?.raw===raw?original.preview.today:today;
  const parsed=original.task?null:parseTodoText(raw,{today:referenceDay,lists:db.lists});
  const dateInput=textValue(form,'due');
  const due=(parsed?.due&&dateInput===original.date?parsed.due:dateInput)||null;
  const time=textValue(form,'time')||parsed?.time||null;
  const endTime=textValue(form,'endTime')||parsed?.endTime||null;
  const repeat=textValue(form,'repeat')==='none'&&parsed?.repeat?parsed.repeat:textValue(form,'repeat');
  const reminderInput=textValue(form,'reminder');
  const reminder=reminderInput===''?null:Number(reminderInput);
  if(due&&!taskDate(due)||time&&!taskTime(time)||!Object.hasOwn(repeatLabels,repeat))return {error:'Revisa la fecha y la hora.'};
  if((time||repeat!=='none')&&!due)return {error:'Elige una fecha para la tarea.'};
  if(endTime&&(!time||!taskTime(endTime)||endTime<=time))return {error:'La hora de fin debe ir después de la hora de inicio.'};
  if(reminder!==null&&(!Object.hasOwn(reminderLabels,reminder)||!time||!due))return {error:'Pon fecha y hora para activar el aviso.'};
  const linkValue=textValue(form,'link'), link=safeTaskLink(linkValue);
  if(linkValue&&!link)return {error:'Usa un enlace que empiece con https:// o http://.'};
  const title=parsed?.title||raw;
  if(!title)return {error:'Escribe el título de la tarea.'};
  const listValue=textValue(form,'listId');
  const listId=(parsed?.listId&&listValue===original.list?parsed.listId:listValue)||null;
  const tags=textValue(form,'tags').split(',').map(value=>value.trim().replace(/^#/, '').slice(0,32)).filter(Boolean);
  const priority=Number(textValue(form,'priority'))||parsed?.priority||0;
  return {fields:{title,notes:textValue(form,'notes'),due,time,endTime,repeat,reminder,listId,priority,
    person:textValue(form,'person')||parsed?.person||'',starred:form.elements.starred.checked,
    tags:[...new Set([...tags,...(parsed?.tags??[])])].slice(0,12),link}};
}

async function getAttachments(form,existing) {
  const files=[...(form.elements.photos.files??[])];
  const removed=checkedIds(form,'removePhoto');
  if(existing.filter(file=>!removed.has(file.id)).length+files.length>6)return {error:'Puedes añadir hasta 6 imágenes por tarea.'};
  const added=[];
  for(const file of files){
    if(file.size>15*1024*1024)return {error:'Elige imágenes de hasta 15 MB.'};
    try{
      const blob=await photoBlob(file);
      added.push({id:uid(),name:file.name.slice(0,160),bytes:await blob.arrayBuffer()});
    }catch{return {error:'Una imagen no se pudo abrir. Elige otra desde Fotos.'};}
  }
  return {added,removed};
}

async function saveTask(form,api) {
  const original=todoForms.get(form);
  if(!original||!form.reportValidity())return;
  const today=dayKey(new Date()), db=todoData(api.state), {task:prior}=original;
  const values=editFields(form,original,db,today);
  if(values.error){api.toast(values.error);return;}
  const files=await getAttachments(form,prior?.attachments??[]);
  if(files.error){api.toast(files.error);return;}
  if(!form.isConnected)return;
  const {fields}=values, key=form.dataset.occurrence, status=textValue(form,'status');
  const changedSteps=new Map((prior?.steps??[]).map(step=>[step.id,textValue(form,'step-'+step.id)]));
  const newSteps=textValue(form,'newSteps').split('\n').map(title=>title.trim().slice(0,120)).filter(Boolean).map(title=>({id:uid(),title}));
  if([...changedSteps.values()].filter(Boolean).length+newSteps.length>30){api.toast('Puedes guardar hasta 30 subtareas.');return;}
  const checked=checkedIds(form,'checkedStep');
  const id=prior?.id??uid();
  let saved=false;
  await api.change((state,photos)=>{
    const journal=editTodos(state);
    if(!prior)addTodo(journal,{...fields,steps:[],attachments:[]},id);
    const task=journal.tasks.find(task=>task.id===id);
    if(!task)return;
    let occurrence=key;
    if(prior){
      const scheduleChanged=scheduleFields.some(field=>(prior[field]??null)!==(fields[field]??null));
      const dateChanged=scheduleChanged&&(task.due!==fields.due||task.repeat!==fields.repeat);
      for(const [field,value] of Object.entries(fields)){
        if(scheduleFields.includes(field)?scheduleChanged:!sameData(prior[field],value))task[field]=value;
      }
      if(dateChanged)occurrence=carryTodoProgress(task,key,today);
      delete task.archived;
    }
    if(!journal.lists.some(list=>list.id===task.listId))task.listId=null;
    const steps=(task.steps??[]).flatMap(step=>{
      const was=prior?.steps?.find(row=>row.id===step.id), next=changedSteps.get(step.id);
      return next===undefined||next===was?.title?[step]:next?[{...step,title:next}]:[];
    });
    if(steps.length+newSteps.length>30)throw new Error('step_limit');
    task.steps=[...steps,...newSteps];
    for(const step of steps){
      if(changedSteps.has(step.id)&&checked.has(step.id)!==!!original.row?.progress.checked?.[step.id])setTodoStep(task,occurrence,step.id,checked.has(step.id));
    }
    if(prior&&status!==original.row?.status)setTodoStatus(task,occurrence,status,today);
    const attachments=(task.attachments??[]).filter(file=>!files.removed.has(file.id));
    if(attachments.length+files.added.length>6)throw new Error('attachment_limit');
    for(const file of task.attachments??[])if(files.removed.has(file.id))photos.delete(file.id);
    for(const file of files.added)photos.put(file.bytes,file.id);
    task.attachments=[...attachments,...files.added.map(({id,name})=>({id,name}))];
    saved=true;
  });
  if(!saved){api.toast('La tarea ya no está disponible.');return;}
  if(!prior)showNewTask(api,fields,today);
  api.close(false);api.render();api.pulse('success');api.toast('Tarea guardada.');
}

function showNewTask(api,task,today) {
  if(api.ui.todoScope==='inbox'&&task.listId)api.ui.todoScope='all';
  if(api.ui.todoScope==='next'&&!(task.due>today))api.ui.todoScope='all';
  if(!api.ui.todoScope||api.ui.todoScope==='day'){
    if(task.due)selectCalendarDay(api.ui,'pendientes',task.due);
    else api.ui.todoScope=task.listId?'all':'inbox';
  }
  if(api.ui.todoList!==task.listId)delete api.ui.todoList;
  if(!task.starred)delete api.ui.todoStarred;
  if(api.ui.todoPriority!==(task.priority??0))delete api.ui.todoPriority;
  if(api.ui.todoPerson!==task.person)delete api.ui.todoPerson;
  if(!task.tags?.includes(api.ui.todoTag))delete api.ui.todoTag;
}

function updateStatus(state,row,status,today) {
  if(row.task.source==='habit'){
    const habit=state.habits.find(item=>item.id===row.task.id&&item.type==='task');
    if(!habit)return false;
    const completed=habit.days.find(day=>day>=habit.start);
    if(status==='done'&&!completed)return toggleHabit(habit,state.history,today);
    if(status==='todo'&&completed){toggleHabit(habit,state.history,completed);return true;}
    return false;
  }
  const task=state.todos?.tasks.find(item=>item.id===row.task.id);
  return task&&setTodoStatus(task,row.key,status,today);
}

export async function todoAction(act,button,api) {
  const {id,value,day,occurrence='once',source}=button.dataset;
  const {state,ui}=api, db=todoData(state), today=dayKey(new Date());
  const task=taskById(state,id), row=task?todoRow(task,occurrence):null;
  const done=(message='')=>{api.close(false);api.render();if(message)api.toast(message);};
  const save=async edit=>api.change((journal,photos)=>edit(editTodos(journal),photos));
  const edit=async apply=>save(store=>{const current=store.tasks.find(item=>item.id===id);if(current)apply(current,store);});
  const context=()=>todoSelection(api.state,ui);
  const ableToComplete=row=>row.status!=='done'&&(row.task.source!=='habit'||row.due<=today);
  const showLists=()=>api.open('Listas',todoListManager(context(),ui.todoList));
  switch(act){
    case 'todo-new':showEditor(api);return;
    case 'todo-edit':if(task)showEditor(api,task,row);return;
    case 'todo-save':await saveTask(button.form,api);return;
    case 'todo-scope':
      if(!Object.hasOwn(scopes,value))return;
      ui.todoScope=value;
      if(value==='inbox')delete ui.todoList;
      done();return;
    case 'todo-month-day':
      if(!selectCalendarDay(ui,'pendientes',day))return;
      ui.todoScope='day';api.render();
      document.querySelector('.todo-month [aria-pressed="true"]')?.focus({preventScroll:true});return;
    case 'todo-lists':showLists();return;
    case 'todo-list-filter':
      ui.todoList=value;
      if(value&&ui.todoScope==='inbox')ui.todoScope='all';
      done();return;
    case 'todo-list-edit':{
      const list=db.lists.find(list=>list.id===id);
      if(id&&!list)return;
      api.open(list?'Editar lista':'Nueva lista',todoListEditor(list));return;
    }
    case 'todo-list-save':{
      const form=button.form;
      if(!form.reportValidity())return;
      const name=textValue(form,'name'), color=textValue(form,'color'), icon=textValue(form,'icon'), listId=form.dataset.id||uid();
      if(!name||!Object.hasOwn(colors,color)||!Object.hasOwn(listIcons,icon))return;
      let duplicate=false, missing=false;
      await save(store=>{
        const list=store.lists.find(list=>list.id===listId);
        missing=Boolean(form.dataset.id&&!list);
        if(missing)return;
        duplicate=store.lists.some(list=>list.id!==listId&&searchText(list.name)===searchText(name));
        if(duplicate)return;
        if(list)Object.assign(list,{name,color,icon});
        else store.lists.push({id:listId,name,color,icon,order:Math.max(0,...store.lists.map(row=>row.order??0))+1});
      });
      if(missing){done('Esta lista ya se eliminó.');return;}
      if(duplicate){api.toast('Ya tienes una lista con ese nombre.');return;}
      api.render();showLists();return;
    }
    case 'todo-list-move':
      await save(store=>moveTodo(store.lists,id,Number(value)));api.render();showLists();return;
    case 'todo-list-delete':{
      const list=db.lists.find(list=>list.id===id);
      if(!list)return;
      api.confirm('¿Eliminar esta lista?',`Se eliminará «${list.name}». Sus tareas pasarán a la Bandeja de entrada.`,'Eliminar lista',async()=>{
        let removed=false;
        await api.change(state=>{removed=deleteTodoList(state,id);},{retryAfterEdit:true});
        if(ui.todoList===id){delete ui.todoList;ui.todoScope='inbox';}
        api.render();api.toast(removed?'Lista eliminada. Sus tareas están en Bandeja.':'Esta lista ya se eliminó.');
      });return;
    }
    case 'todo-star-filter':ui.todoStarred=!ui.todoStarred;api.render();return;
    case 'todo-display':api.open('Vista y filtros',todoDisplay(context(),ui));return;
    case 'todo-display-save':{
      const form=button.form;
      const opts=Object.fromEntries(Object.entries(preferences).map(([key,choices])=>[key,Object.hasOwn(choices,textValue(form,key))?textValue(form,key):Object.keys(choices)[0]]));
      await save(store=>{store.prefs={...opts,completed:form.elements.completed.checked};});
      const p=textValue(form,'filterPriority');
      ui.todoPriority=p===''?null:Number(p);ui.todoPerson=textValue(form,'filterPerson');ui.todoTag=textValue(form,'filterTag');
      done();return;
    }
    case 'todo-search':
      api.open('Buscar tareas',`<form role="search"><label class="search-field">${ic('search',17)}<input id="todo-query" type="search" autocomplete="off" placeholder="Buscar…" aria-label="Buscar tareas"></label></form><div class="todo-search-results">${todoSearchRows(state,'')}</div>`);
      document.getElementById('todo-query').focus({preventScroll:true});return;
    case 'todo-capture':openCapture(api,button.form?.elements.title?.value);return;
    case 'todo-dictate':dictateTodos(button.form);return;
    case 'todo-step-remove':{
      const row=button.closest('.todo-editor-step');
      row.querySelector('input[type="text"], input[maxlength]').value='';row.hidden=true;return;
    }
    case 'todo-capture-save':{
      const input=textValue(button.form,'text'), preview=todoForms.get(button.form);
      const {list,dates,scope}=preview?.raw===input?preview:context();
      const parsed=parseTodoBatch(input,{today:dates.today,lists:db.lists});
      if(!parsed.length)return;
      const batch=parsed.map(task=>({task:{...task,listId:task.listId??list?.id??null,due:task.due??(scope==='day'?dates.key:null)},id:uid()}));
      await save(store=>batch.forEach(({task,id})=>addTodo(store,task,id)));
      ui.todoScope='all';delete ui.todoList;delete ui.todoStarred;delete ui.todoPriority;delete ui.todoPerson;delete ui.todoTag;
      done(batch.length===1?'Tarea añadida.':batch.length+' tareas añadidas.');api.pulse('success');return;
    }
    case 'todo-priority':
      if(!task)return;
      api.open('Prioridad',`<p class="todo-action-title">${esc(task.title)}</p><div class="options">${priorities.map((name,p)=>
        btn('todo-priority-save',name,'flag',`option todo-flag p${p}`,rowAttrs(row)+` data-value="${p}" aria-pressed="${p===(task.priority??0)}"`)).join('')}</div>
        ${btn('todo-star',task.starred?'Quitar estrella':'Destacar tarea','star','button wide',rowAttrs(row))}
        ${row.status!=='done'?btn('todo-status',row.status==='doing'?'Volver a Por hacer':'Marcar en curso','check','button wide',rowAttrs(row)+` data-value="${row.status==='doing'?'todo':'doing'}"`):''}`);return;
    case 'todo-priority-save':
      if(!task||!Object.hasOwn(priorities,value))return;
      await edit(current=>{current.priority=Number(value);});done();return;
    case 'todo-star':
      if(!task)return;
      await edit(current=>{current.starred=!task.starred;});done();return;
    case 'todo-status':{
      if(!Object.hasOwn(statuses,value)||!row&&source!=='habit')return;
      const active=row??{task:{id,source:'habit'},key:'once'};
      let changed;
      await api.change(state=>{changed=updateStatus(state,active,value,today);});
      if(!changed){done();return;}
      if(value==='done'){ui.todoDoneOpen=true;api.pulse('success');}
      done(value==='done'?'Tarea completada.':value==='doing'?'Tarea en curso.':'Tarea reabierta.');return;
    }
    case 'todo-bulk':{
      const rows=context().rows.filter(ableToComplete);
      if(!rows.length)return;
      api.open('Completar visibles',`<p class="sheet-help">${rows.length===1?'Se completará la tarea visible.':`Se completarán las ${rows.length} tareas visibles.`}</p>
        ${btn('todo-bulk-save','Completar','check','button primary wide')}`);
      confirmations.set(document.querySelector('#sheet [data-act="todo-bulk-save"]'),rows);return;
    }
    case 'todo-bulk-save':{
      const rows=confirmations.get(button);
      if(!rows)return;
      confirmations.delete(button);
      await api.change(state=>rows.forEach(row=>updateStatus(state,row,'done',today)));
      ui.todoDoneOpen=true;done('Tareas completadas.');api.pulse('success');return;
    }
    case 'todo-order':{
      if(!task)return;
      const ctx=context(), key=todoGroup(row,ctx).key;
      const peers=ctx.rows.filter(other=>other.status===row.status&&todoGroup(other,ctx).key===key&&!other.task.source);
      const ids=[...new Set(peers.map(other=>other.task.id))];
      api.open('Orden manual',`<p class="todo-action-title">${esc(task.title)}</p><div class="todo-editor-actions">
        ${btn('todo-order-save','Subir','up','button',rowAttrs(row)+' data-value="-1"'+(ids.length<2?' disabled':''))}${btn('todo-order-save','Bajar','down','button',rowAttrs(row)+' data-value="1"'+(ids.length<2?' disabled':''))}</div>`);
      for(const control of document.querySelectorAll('#sheet [data-act="todo-order-save"]'))confirmations.set(control,ids);
      return;
    }
    case 'todo-order-save':{
      if(!task)return;
      const ids=confirmations.get(button);
      if(!ids)return;
      await edit((current,store)=>{
        if(moveTodo(store.tasks,id,Number(value),ids))store.prefs={...store.prefs,sort:'manual'};
      });done();return;
    }
    case 'todo-delete':{
      const legacy=source==='habit'?state.habits.find(habit=>habit.id===id&&habit.type==='task'):null;
      const title=source==='habit'?legacy?.name:task?.title;
      if(title==null)return;
      const details=legacy?'También se quitará de Hábitos.':'Se borrarán su avance, sus subtareas y sus adjuntos.';
      api.confirm('¿Eliminar esta tarea?',`Se eliminará «${title}». ${details}`,'Eliminar tarea',async()=>{
        let removed;
        await api.change((state,photos)=>{
          removed=deleteTodo(state,id,source);
          if(!removed?.attachments?.length)return;
          const referenced=journalFileIds(state);
          for(const file of removed.attachments)if(!referenced.has(file.id))photos.delete(file.id);
        },{retryAfterEdit:true});
        api.render();api.toast(removed?'Tarea eliminada.':'Esta tarea ya se eliminó.');
      });return;
    }
    case 'todo-ical':{
      const contents=task&&todoCalendarFile(task,today);
      if(!contents)return;
      const url=URL.createObjectURL(new Blob([contents],{type:'text/calendar;charset=utf-8'})), link=document.createElement('a');
      link.href=url;link.download='tanda-tarea.ics';document.body.append(link);link.click();link.remove();
      setTimeout(()=>URL.revokeObjectURL(url),10000);return;
    }
    case 'todo-enable-avisos':await enableTodoNotifications(api.toast);return;
  }
}
