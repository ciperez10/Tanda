import {orderedSlots} from './todo-drag.js';
import {dayKey,uid} from './model.js';
import {photoBlob} from './db.js';
import {journalFileIds,sameData} from './backup-merge.js';
import {colors,toggleHabit} from './habits.js';
import {btn,esc,ic} from './ui.js';
import {selectCalendarDay} from './week-calendar.js';
import {addTaskSection,addTodo,carryTodoProgress,deleteTaskSection,deleteTodo,deleteTodoList,deleteTodoSection,duplicateTaskSection,editTodos,moveTaskSection,taskSectionOf,taskSectionsFor,listIcons,moveTodo,parseTodoBatch,parseTodoText,preferences,priorities,reminderLabels,repeatLabels,safeTaskLink,searchText,setTodoStatus,setTodoStep,statuses,taskDate,taskTime,todoCalendarFile,todoData,todoGroupsInOrder,todoRow} from './todo-model.js';
import {archivedTaskSections,editorStep,rowAttrs,scopes,submit,taskSectionDestinations,taskSectionEditor,taskSectionMenu,todoCapturePreview,todoDateFilters,todoDisplay,todoEditor,todoGroup,todoListEditor,todoListManager,todoSearchRows,todoSectionEditor,todoSelection} from './todo-view.js';
import {dictateTodos,enableTodoNotifications} from './todo-device.js';

const todoForms = new WeakMap();
const confirmations = new WeakMap();
const taskById = (state,id) => todoData(state).tasks.find(task=>task.id===id);
const textValue = (form,name) => String(form.elements.namedItem(name)?.value??'').trim();
const checkedIds = (form,name) => new Set(new FormData(form).getAll(name));
const scheduleFields = ['due','time','repeat'];

function showEditor(api,task,row,listId,sectionId) {
  const {db,list,section,lists}=todoSelection(api.state,api.ui);
  if(!task&&section&&listId===undefined){
    if(!lists.length){api.open('Nueva lista',todoListEditor(undefined,db.sections,section.id));return;}
    if(lists.length===1)listId=lists[0].id;
    else {
      api.open('Elegir lista',`<div class="options">${todoGroupsInOrder(lists).map(list=>
        btn('todo-new',esc(list.name),'folder','option',`data-list="${esc(list.id)}"`)).join('')}</div>`);
      return;
    }
  }
  api.open(task?'Editar tarea':'Nueva tarea',todoEditor(task,row,db,{list:listId===undefined?list?.id:listId,section:sectionId}));
  const form=document.getElementById('todo-editor');
  todoForms.set(form,{task:task?structuredClone(task):null,row,list:form.elements.where.value});
  form.elements.newSteps.addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.shiftKey&&!event.isComposing){event.preventDefault();form.querySelector('[data-act="todo-step-add"]').click();}
  });
  // Keep the keyboard closed until a field is tapped.
}

export function todoInput(node,state) {
  if(node.form?.id==='todo-display'&&node.name==='format'&&node.checked){
    const form=node.form, group=form.elements.group;
    if(form.dataset.format==='list'&&form.dataset.group==='list'&&group.value==='list'&&node.value==='board')group.value='status';
    return;
  }
  if(node.id==='todo-query'){
    node.form.nextElementSibling.innerHTML=todoSearchRows(state,node.value);
    return;
  }
  if(node.id==='todo-capture-text'){
    const db=todoData(state), today=dayKey(new Date()), draft=todoForms.get(node.form);
    const listId=draft?.listId??null, sectionId=draft?.sectionId??null;
    todoForms.set(node.form,{raw:node.value.trim(),today,listId,sectionId});
    const tasks=parseTodoBatch(node.value,{today,lists:db.lists}).map(row=>({...row,listId:row.listId??listId}));
    const preview=node.form.querySelector('.todo-capture-preview');
    preview.innerHTML=todoCapturePreview(tasks,db,today);
    node.form.querySelector('[type="submit"]').disabled=!tasks.length;
    return;
  }
  if(node.form?.id==='todo-editor'&&node.matches('.todo-native-picker input')){
    node.dataset.empty=String(!node.value);
    if(node.name==='due'){
      const draft=todoForms.get(node.form);
      if(draft)draft.dateEdited=true;

    }
    return;
  }
  if(node.name==='photos'&&node.form?.id==='todo-editor'){
    const n=node.files.length;
    node.form.querySelector('.todo-file-count').textContent=n?(n===1?'1 imagen seleccionada':n+' imágenes seleccionadas'):'';
  }
}

function openCapture(api,initial,listId,sectionId) {
  api.open('Captura rápida',`<form id="todo-capture-form" class="todo-form"><label class="field-label">Tareas<textarea id="todo-capture-text" name="text" rows="4" maxlength="5000" placeholder="Revisar contrato el viernes a las 13:00 p2 +Álex">${esc(initial)}</textarea></label>
    <p class="form-help">Escribe una tarea por línea o di «siguiente tarea» al dictar.</p>
    ${btn('todo-dictate','Dictar','mic','button small')}<p class="todo-voice-message" role="status"></p>
    <div class="todo-capture-preview" aria-label="Vista previa"></div>${submit('todo-capture-save','Añadir tareas')}
    ${btn('todo-new','Volver a una tarea','left','back-link',listId?`data-list="${esc(listId)}"`:'data-inbox="true"')}</form>`);
  const input=document.getElementById('todo-capture-text');
  todoForms.set(input.form,{listId,sectionId});
  todoInput(input,api.state);
}

function updateStepCaption(form){
  const rows=[...form.querySelectorAll('.todo-editor-step:not([hidden])')];
  form.querySelector('.todo-step-caption').textContent=`Subtareas · ${rows.filter(el=>el.querySelector('[name=checkedStep]').checked).length}/${rows.length}`;
}
const stepTitles=value=>value.split('\n').map(title=>title.trim().slice(0,120)).filter(Boolean);
export async function toggleTodoSubtask(input,api) {
  const form=input.form, {id,occurrence}=form.dataset;
  const baseline=todoForms.get(form), stepId=input.value, checked=input.checked;
  api.pulse();
  updateStepCaption(form);
  if(!id||!baseline?.row||input.closest('[data-draft]'))return;
  await api.change(state=>{
    const task=state.todos?.tasks.find(task=>task.id===id);
    if(task)setTodoStep(task,occurrence,stepId,checked);
  });
  const task=taskById(api.state,id);
  if(!task)return;
  const progress=todoRow(task,occurrence).progress;
  baseline.row={...baseline.row,progress};
  api.render();
}

// «Guardar en» trae la lista y la sección juntas: «lista|sección».
export function whereValue(form) {
  const [listId='',sectionId='']=textValue(form,'where').split('|');
  return {listId:listId||null,sectionId:sectionId||null};
}

export function editFields(form) {
  const title=textValue(form,'title'), due=textValue(form,'due')||null, time=textValue(form,'time')||null;
  const repeat=textValue(form,'repeat');
  if(!title)return {error:'Escribe el título de la tarea.'};
  if(due&&!taskDate(due)||time&&!taskTime(time)||!Object.hasOwn(repeatLabels,repeat))return {error:'Revisa la fecha y la hora.'};
  if(!due&&repeat!=='none')return {error:'Elige la fecha en la que empieza la repetición.'};
  return {fields:{title,due,time,repeat,place:textValue(form,'place'),...whereValue(form),starred:form.elements.starred.checked}};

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
  const today=dayKey(new Date()), {task:prior}=original;
  const values=editFields(form);
  if(values.error){api.toast(values.error);return;}
  const files=await getAttachments(form,prior?.attachments??[]);
  if(files.error){api.toast(files.error);return;}
  if(!form.isConnected)return;
  const {fields}=values, key=form.dataset.occurrence, status=textValue(form,'status');
  const changedSteps=new Map((prior?.steps??[]).map(step=>[step.id,textValue(form,'step-'+step.id)]));
  const newSteps=[...form.querySelectorAll('.todo-editor-step[data-draft]:not([hidden])')].map(el=>{
    const id=el.querySelector('[name=checkedStep]').value;
    return {id,title:textValue(form,'step-'+id)};
  }).filter(step=>step.title).concat(stepTitles(textValue(form,'newSteps')).map(title=>({id:uid(),title})));
  if([...changedSteps.values()].filter(Boolean).length+newSteps.length>30){api.toast('Puedes guardar hasta 30 subtareas.');return;}
  const checked=checkedIds(form,'checkedStep');
  const id=prior?.id??uid();
  let saved=false;
  await api.change((state,photos)=>{
    const journal=editTodos(state);
    if(!prior)addTodo(journal,{...fields,steps:[],attachments:[]},id);
    const task=journal.tasks.find(task=>task.id===id);
    if(!task)return;
    let occurrence=prior?key:carryTodoProgress(task,key,today);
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
    if(!task.sectionId||!taskSectionOf(journal,task))delete task.sectionId;
    const steps=(task.steps??[]).flatMap(step=>{
      const was=prior?.steps?.find(row=>row.id===step.id), next=changedSteps.get(step.id);
      return next===undefined||next===was?.title?[step]:next?[{...step,title:next}]:[];
    });
    if(steps.length+newSteps.length>30)throw new Error('step_limit');
    task.steps=[...steps,...newSteps];
    if(form.querySelector('.todo-editor-steps')?.dataset.reordered){
      const ids=[...form.querySelectorAll('.todo-editor-step:not([hidden]) [name=checkedStep]')].map(el=>el.value);
      task.steps=orderedSlots(task.steps,ids);
    }
    for(const step of newSteps)if(checked.has(step.id))setTodoStep(task,occurrence,step.id,true);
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
  const visible=prior||todoSelection(api.state,api.ui).rows.some(row=>row.task.id===id);
  api.close(false);api.render();api.pulse('success');api.toast(visible?'Tarea guardada.':'Tarea guardada. Revisa los filtros para verla.');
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
  const showLists=()=>api.open('Listas',todoListManager(context()));
  const taskSection=db.taskSections?.find(row=>row.id===id);
  const sectionMenu=()=>{
    const current=todoData(api.state), section=current.taskSections?.find(row=>row.id===id);
    if(section)api.open(section.archived?'Sección archivada':'Sección',taskSectionMenu(section,current));
  };
  // Toque háptico al abrir menús y hojas (los interruptores ya vibran solos en iPhone).
  if(button.type!=='checkbox'&&/^todo-(?:tsec-(?!save)|new$|lists$|display$|date-filter$|star-filter$|priority$|delete$|list-delete$|section-delete$|search$|order$)/.test(act))api.pulse();
  switch(act){
    case 'todo-new':showEditor(api,null,null,button.dataset.inbox?null:button.dataset.list,button.dataset.section);return;
    case 'todo-edit':if(task)showEditor(api,task,row);return;
    case 'todo-save':await saveTask(button.form,api);return;
    case 'todo-date-filter':api.open('Filtrar por fecha',todoDateFilters(context()));return;
    case 'todo-scope':
      if(!Object.hasOwn(scopes,value))return;
      if(value==='today')selectCalendarDay(ui,'pendientes',today);
      ui.todoScope=value;
      done();return;
    case 'todo-filter-day':
      if(!selectCalendarDay(ui,'pendientes',textValue(button.form,'day')))return;
      ui.todoScope='day';
      done();return;
    case 'todo-month-day':
      if(!selectCalendarDay(ui,'pendientes',day))return;
      ui.todoScope='day';api.render();
      document.querySelector('.todo-month [aria-pressed="true"]')?.focus({preventScroll:true});return;
    case 'todo-lists':showLists();return;
    case 'todo-list-filter':
      ui.todoList=value;
      delete ui.todoSection;delete ui.todoInbox;
      done();return;
    case 'todo-inbox':
      ui.todoInbox=true;
      delete ui.todoList;delete ui.todoSection;
      done();return;
    case 'todo-section-filter':
      if(!db.sections?.some(section=>section.id===value))return;
      ui.todoSection=value;
      delete ui.todoList;delete ui.todoInbox;
      done();return;
    case 'todo-list-edit':{
      const list=db.lists.find(list=>list.id===id);
      if(id&&!list)return;
      api.open(list?'Editar lista':'Nueva lista',todoListEditor(list,db.sections,ui.todoSection));return;
    }
    case 'todo-list-save':{
      const form=button.form;
      if(!form.reportValidity())return;
      const name=textValue(form,'name'), color=textValue(form,'color'), icon=textValue(form,'icon'), listId=form.dataset.id||uid();
      const section=textValue(form,'sectionId'), priorSection=[...form.elements.sectionId.options].find(option=>option.defaultSelected)?.value??'';
      if(!name||!Object.hasOwn(colors,color)||!Object.hasOwn(listIcons,icon))return;
      let duplicate=false, missing=false;
      await save(store=>{
        const list=store.lists.find(list=>list.id===listId);
        missing=Boolean(form.dataset.id&&!list);
        if(missing)return;
        duplicate=store.lists.some(list=>list.id!==listId&&searchText(list.name)===searchText(name));
        if(duplicate)return;
        const sectionId=store.sections?.some(row=>row.id===section)?section:null;
        if(list){
          Object.assign(list,{name,color,icon});
          if(section!==priorSection)list.sectionId=sectionId;
        }else store.lists.push({id:listId,name,color,icon,sectionId,order:Math.max(0,...store.lists.map(row=>row.order??0))+1});
      });
      if(missing){done('Esta lista ya se eliminó.');return;}
      if(duplicate){api.toast('Ya tienes una lista con ese nombre.');return;}
      api.render();showLists();return;
    }
    case 'todo-list-move':
      await save(store=>{
        const list=store.lists.find(row=>row.id===id);
        if(list)moveTodo(store.lists,id,Number(value),store.lists.filter(row=>(row.sectionId??null)===(list.sectionId??null)).map(row=>row.id));
      });api.render();showLists();return;
    case 'todo-list-delete':{
      const list=db.lists.find(list=>list.id===id);
      if(!list)return;
      api.confirm('¿Eliminar esta lista?',`Se eliminará «${list.name}». Sus tareas pasarán a la Bandeja de entrada.`,'Eliminar lista',async()=>{
        let removed=false;
        await api.change(state=>{removed=deleteTodoList(state,id);},{retryAfterEdit:true});
        if(ui.todoList===id){delete ui.todoList;ui.todoInbox=true;}
        api.render();api.toast(removed?'Lista eliminada. Sus tareas están en Bandeja.':'Esta lista ya se eliminó.');
      });return;
    }
    case 'todo-section-edit':{
      const section=db.sections?.find(row=>row.id===id);
      if(id&&!section)return;
      api.open(section?'Editar carpeta':'Nueva carpeta',todoSectionEditor(section,db));return;
    }
    case 'todo-section-save':{
      const form=button.form, name=textValue(form,'name'), sectionId=form.dataset.id||uid();
      if(!form.reportValidity()||!name)return;
      const changes=[...form.querySelectorAll('input[name="list"]')].filter(input=>input.checked!==input.defaultChecked)
        .map(input=>[input.value,input.checked]);
      let missing=false, duplicate=false;
      await save(store=>{
        const sections=store.sections??=[];
        const section=sections.find(row=>row.id===sectionId);
        missing=Boolean(form.dataset.id&&!section);
        duplicate=sections.some(row=>row.id!==sectionId&&searchText(row.name)===searchText(name));
        if(missing||duplicate)return;
        if(section)section.name=name;
        else sections.push({id:sectionId,name,order:Math.max(0,...sections.map(row=>row.order??0))+1});
        for(const [listId,checked] of changes){
          const list=store.lists.find(row=>row.id===listId);
          if(list&&(checked||list.sectionId===sectionId))list.sectionId=checked?sectionId:null;
        }
      });
      if(missing){done('Esta carpeta ya se eliminó.');return;}
      if(duplicate){api.toast('Ya tienes una carpeta con ese nombre.');return;}
      api.render();showLists();return;
    }
    case 'todo-section-move':
      await save(store=>moveTodo(store.sections??[],id,Number(value)));api.render();showLists();return;
    case 'todo-section-delete':{
      const section=db.sections?.find(row=>row.id===id);
      if(!section)return;
      api.confirm('¿Eliminar esta carpeta?',`Se eliminará «${section.name}». Sus listas quedarán sin carpeta.`,'Eliminar carpeta',async()=>{
        let removed=false;
        await api.change(state=>{removed=deleteTodoSection(state,id);},{retryAfterEdit:true});
        if(ui.todoSection===id)delete ui.todoSection;
        api.render();api.toast(removed?'Carpeta eliminada.':'Esta carpeta ya se eliminó.');
      });return;
    }
    case 'todo-tsec-fold':
      await save(store=>{
        const section=store.taskSections?.find(row=>row.id===id);
        if(section?.collapsed)delete section.collapsed;else if(section)section.collapsed=true;
      });
      api.render();{
        const header=[...document.querySelectorAll('[data-act="todo-tsec-fold"]')].find(el=>el.dataset.id===id);
        header?.closest('.todo-tsec').classList.add('is-opening');
        header?.focus({preventScroll:true});
      }return;
    case 'todo-tsec-menu':sectionMenu();return;
    case 'todo-tsec-edit':
      if(id&&!taskSection)return;
      api.open(taskSection?'Editar sección':'Nueva sección',taskSectionEditor(taskSection,button.dataset.list??'',button.dataset.choose?db:null));
      document.querySelector('#todo-tsec-editor [name="name"]')?.focus({preventScroll:true});return;
    case 'todo-tsec-save':{
      const form=button.form, name=textValue(form,'name'), sectionId=form.dataset.id;
      if(!form.reportValidity()||!name)return;
      let missing=false;
      await save(store=>{
        if(!sectionId){addTaskSection(store,{name,listId:(form.elements.listId?form.elements.listId.value:form.dataset.list)||null});return;}
        const section=store.taskSections?.find(row=>row.id===sectionId);
        missing=!section;
        if(section)section.name=name;
      });
      const chosen=form.elements.listId;
      if(chosen&&!sectionId){
        // Creada desde «Todas»: abrir esa lista para ver la sección nueva.
        delete ui.todoSection;
        if(chosen.value){ui.todoList=chosen.value;delete ui.todoInbox;}else{ui.todoInbox=true;delete ui.todoList;}
      }
      done(missing?'Esta sección ya se eliminó.':sectionId?'Sección guardada.':'Sección añadida.');api.pulse('success');return;
    }
    case 'todo-tsec-move':
      await save(store=>{
        const section=store.taskSections?.find(row=>row.id===id);
        if(section)moveTodo(store.taskSections,id,Number(value),taskSectionsFor(store,section.listId??null,{archived:!!section.archived}).map(row=>row.id));
      });
      api.render();sectionMenu();
      document.querySelector(`#sheet [data-act="todo-tsec-move"][data-value="${Number(value)}"]:not(:disabled)`)?.focus({preventScroll:true});return;
    case 'todo-tsec-moveto':
      if(taskSection)api.open('Mover sección a…',taskSectionDestinations(taskSection,db));return;
    case 'todo-tsec-moveto-save':{
      let moved=false;
      await save(store=>{moved=moveTaskSection(store,id,value||null);});
      done(moved?'Sección movida con sus tareas.':'');return;
    }
    case 'todo-tsec-dup':{
      let copy=null;
      await save(store=>{copy=duplicateTaskSection(store,id);});
      done(copy?'Sección duplicada.':'Esta sección ya se eliminó.');if(copy)api.pulse('success');return;
    }
    case 'todo-tsec-archive':{
      let archived=null;
      await save(store=>{
        const section=store.taskSections?.find(row=>row.id===id);
        if(!section)return;
        archived=!section.archived;
        if(archived)section.archived=true;else delete section.archived;
        const peers=taskSectionsFor(store,section.listId??null,{archived});
        section.order=peers.reduce((last,row)=>row.id===id?last:Math.max(last,row.order??0),-1)+1;
      });
      done(archived===null?'Esta sección ya se eliminó.':archived?'Sección archivada. La encontrarás en «Archivadas».':'Sección restaurada.');return;
    }
    case 'todo-tsec-archived':api.open('Secciones archivadas',archivedTaskSections(db,button.dataset.list??''));return;
    case 'todo-tsec-delete':{
      if(!taskSection)return;
      const count=db.tasks.filter(task=>taskSectionOf(db,task)?.id===id).length;
      const tasks=count?` También se borrarán ${count===1?'su tarea':`sus ${count} tareas`}.`:'';
      api.confirm('¿Eliminar esta sección?',`Se eliminará «${taskSection.name}».${tasks}`,'Eliminar sección',async()=>{
        let removed=null;
        await api.change((state,photos)=>{
          removed=deleteTaskSection(state,id);
          const referenced=journalFileIds(state);
          for(const task of removed?.tasks??[])for(const file of task.attachments??[])if(!referenced.has(file.id))photos.delete(file.id);
        },{retryAfterEdit:true});
        api.render();api.toast(removed?'Sección eliminada.':'Esta sección ya se eliminó.');
      });return;
    }
    case 'todo-star-filter':ui.todoStarred=!ui.todoStarred;api.render();return;
    case 'todo-display':api.open('Vista y filtros',todoDisplay(context(),ui));return;
    case 'todo-display-save':{
      const form=button.form;
      const opts=Object.fromEntries(Object.entries(preferences).map(([key,choices])=>[key,Object.hasOwn(choices,textValue(form,key))?textValue(form,key):Object.keys(choices)[0]]));
      await save(store=>{store.prefs={...opts,completed:form.elements.completed.checked};});
      done();return;
    }
    case 'todo-search':
      api.open('Buscar tareas',`<form role="search"><label class="search-field">${ic('search',17)}<input id="todo-query" type="search" autocomplete="off" placeholder="Buscar…" aria-label="Buscar tareas"></label></form><div class="todo-search-results">${todoSearchRows(state,'')}</div>`);
      document.getElementById('todo-query').focus({preventScroll:true});return;
    case 'todo-clear-date':{
      const input=button.form?.elements.due;
      if(!input)return;
      input.value='';todoInput(input,state);
      button.closest('details')?.querySelector('summary')?.focus({preventScroll:true});return;
    }
    case 'todo-capture':{const {listId,sectionId}=whereValue(button.form);openCapture(api,button.form?.elements.title?.value,listId,sectionId);return;}
    case 'todo-dictate':dictateTodos(button.form);return;
    case 'todo-inline-step':{
      const step=button.dataset.step,wanted=button.checked;
      try{await edit(current=>setTodoStep(current,occurrence,step,wanted));}
      catch(error){button.checked=!wanted;throw error;}
      const current=taskById(api.state,id);
      if(!current)return;
      const checked=todoRow(current,occurrence).progress.checked??{};
      for(const input of document.querySelectorAll('input[data-act="todo-inline-step"]')){
        if(input.dataset.id!==id||input.dataset.occurrence!==occurrence)continue;
        input.checked=!!checked[input.dataset.step];
        input.closest('details').querySelector('.todo-step-count').textContent=current.steps.filter(s=>checked[s.id]).length+'/'+current.steps.length;
      }
      return;
    }
    case 'todo-step-add':{
      const form=button.form, input=form.elements.newSteps, titles=stepTitles(input.value);
      if(form.querySelectorAll('.todo-editor-step:not([hidden])').length+titles.length>30){api.toast('Puedes guardar hasta 30 subtareas.');return;}
      const list=form.querySelector('.todo-editor-steps');
      for(const title of titles)list.insertAdjacentHTML('beforeend',editorStep({id:uid(),title},false,true,state.settings.haptics!==false));
      input.value='';input.focus();updateStepCaption(form);return;
    }
    case 'todo-step-remove':{
      const row=button.closest('.todo-editor-step');
      row.querySelector('[maxlength]').value='';row.hidden=true;updateStepCaption(button.form);button.form.elements.newSteps.focus();return;
    }
    case 'todo-capture-save':{
      const input=textValue(button.form,'text'), preview=todoForms.get(button.form);
      const parsed=parseTodoBatch(input,{today:preview?.raw===input?preview.today:today,lists:db.lists});
      if(!parsed.length)return;
      const batch=parsed.map(task=>{
        const listId=task.listId??preview?.listId??null;
        return {task:{...task,listId,...(preview?.sectionId&&listId===(preview.listId??null)?{sectionId:preview.sectionId}:{})},id:uid()};
      });
      await save(store=>batch.forEach(({task,id})=>addTodo(store,task,id)));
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
      if(value==='done'){ui.todoDoneOpen=true;if(button.type!=='checkbox')api.pulse('success');}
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
