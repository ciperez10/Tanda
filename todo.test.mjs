import test from 'node:test';
import assert from 'node:assert/strict';
import {backupFormat} from './dist/backup-format.js';
import {captureBackup,exportBackup,importBackup} from './dist/backup-files.js';
import {reconcileBackups} from './dist/backup-merge.js';
import {initialState} from './dist/model.js';
import {activeTodo,addTodo,carryTodoProgress,deleteTodo,deleteTodoList,deleteTodoSection,editTodos,matchesTodo,moveTodo,parseTodoBatch,parseTodoText,rowsForTodos,safeTaskLink,scheduledTodo,setTodoStatus,setTodoStep,sortTodos,todoCalendarFile,todoRow,todosOn} from './dist/todo-model.js';
import {dueTodoReminders} from './dist/todo-device.js';
import {allTodoTasks,todoEditor,todoListEditor,todoPage,todoSelection} from './dist/todo-view.js';
import {advanceToday,navigateCalendar} from './dist/week-calendar.js';

const today='2026-11-24', tomorrow='2026-11-25';

test('la captura lee fechas, prioridades, horarios, personas y listas de las referencias',()=>{
  const lists=editTodos(initialState()).lists;
  const rows=parseTodoBatch(`Revisar el contrato de Sara el viernes a las 13:00 p2 +Álex
Recoger ropa del tinte p1 mañana 4pm
Notas de las reuniones del equipo cada lunes +María
Revisar progreso de la campaña viernes 10:00-12:00 siguiente tarea Grabar intro del video en cinco días 11:00 am
Comprar 2 litros de leche mañana 4pm #Compras #casa`,{today,lists});
  assert.deepEqual(rows.map(({title,due,time,endTime,priority,repeat,person,listId})=>[title,due,time,endTime,priority,repeat,person,listId]),[
    ['Revisar el contrato de Sara','2026-11-27','13:00',null,2,'none','Álex',null],
    ['Recoger ropa del tinte',tomorrow,'16:00',null,1,'none','',null],
    ['Notas de las reuniones del equipo','2026-11-30',null,null,0,'weekly','María',null],
    ['Revisar progreso de la campaña','2026-11-27','10:00','12:00',0,'none','',null],
    ['Grabar intro del video','2026-11-29','11:00',null,0,'none','',null],
    ['Comprar 2 litros de leche',tomorrow,'16:00',null,0,'none','','shopping']
  ]);
  assert.deepEqual(rows.at(-1).tags,['casa']);
  assert.ok(matchesTodo(rows[0],'alex sara',lists));
  assert.ok(matchesTodo(rows.at(-1),'compras casa',lists));
  const withTime=parseTodoText('Correr a las cuatro de la mañana',{today});
  assert.equal(withTime.due,null);
  assert.equal(withTime.time,'04:00');
  assert.equal(parseTodoText('Renovar 2026-02-29',{today}).due,null);
  assert.equal(safeTaskLink('javascript:alert(1)'),'');
});

test('cada repetición conserva su propio estado, subtareas y fecha de finalización',()=>{
  const db=editTodos(initialState());
  addTodo(db,{title:'Preparar mochila',due:today,repeat:'daily',steps:[{id:'keys',title:'Llaves'}]},'bag');
  const task=db.tasks[0];
  setTodoStep(task,today,'keys',true);
  setTodoStatus(task,today,'done',today);
  assert.equal(activeTodo(task,today).key,tomorrow);
  assert.equal(activeTodo(task,today).progress.checked,undefined);
  assert.equal(rowsForTodos([task],{day:today,today})[0].status,'done');
  assert.equal(rowsForTodos([task],{day:today,today,completed:false}).length,0);
  assert.equal(rowsForTodos([task],{scope:'next',day:today,today})[0].key,tomorrow);
  assert.equal(rowsForTodos([task],{day:tomorrow,today})[0].status,'todo');
  assert.deepEqual(todosOn([task],today),{open:0,done:1});
  setTodoStatus(task,today,'todo',today);
  assert.equal(activeTodo(task,today).key,today);
  assert.equal(activeTodo(task,today).progress.checked.keys,true);
  setTodoStep(task,today,'keys',false);
  assert.deepEqual(activeTodo(task,today).progress.checked,{});
});

test('editar una tarea existente respeta la fecha y la lista vacías',()=>{
  const db=editTodos(initialState());
  addTodo(db,{title:'Sin fecha fija',due:null,listId:null},'unscheduled');
  const task=db.tasks[0];
  const defaults={date:today,list:'work'};
  const editor=todoEditor(task,todoRow(task),db,defaults);
  assert.match(editor,/name="due" type="date" value=""/);
  assert.match(editor,/<textarea[^>]*name="title"[^>]*>Sin fecha fija<\/textarea>/);
  assert.match(editor,/class="todo-schedule-fields"[\s\S]*name="time" type="time" value="" data-empty="true"/);
  assert.match(editor,/name="where"><option value="\|" selected>Bandeja de entrada/);
  const newEditor=todoEditor(null,null,db,defaults);
  assert.match(newEditor,/name="due" type="date" value=""/);
  assert.match(newEditor,/<option value="work\|" selected>Trabajo/);
});

test('To Do muestra todas las listas y usa las fechas solo al filtrar',()=>{
  const state=initialState(), db=editTodos(state), now=new Date(today+'T12:00:00');
  db.prefs={group:'date'};
  db.sections=[{id:'foundation',name:'Fundación',order:1}];
  for(const list of db.lists)if(['work','shopping'].includes(list.id))list.sectionId='foundation';
  addTodo(db,{...parseTodoText('Enviar correo cada día',{today}),listId:'work'},'undated');
  addTodo(db,{title:'Comprar material',due:tomorrow,listId:'shopping'},'dated');
  addTodo(db,{title:'Leer',listId:'personal'},'unassigned-list');
  addTodo(db,{title:'Llamar a Luz',due:'2026-11-23',listId:'personal'},'earlier');

  const task=db.tasks[0];
  assert.equal(activeTodo(task,today).key,'once');
  setTodoStatus(task,'once','done',today);
  assert.deepEqual(todosOn([task],today),{open:0,done:0});
  const visible=ui=>todoSelection(state,ui,now).rows.map(row=>row.task.id);
  assert.equal(todoSelection(state,{},now).prefs.group,'list');
  assert.deepEqual(visible({}),['undated','dated','unassigned-list','earlier']);
  assert.deepEqual(visible({todoSection:'foundation'}),['undated','dated']);
  assert.deepEqual(visible({todoSection:'foundation',todoScope:'undated'}),['undated']);
  assert.deepEqual(visible({todoScope:'day',todoDay:tomorrow}),['dated']);
  assert.deepEqual(visible({todoScope:'today'}),[]);
  assert.ok(matchesTodo(db.tasks[1],'fundacion material',db.lists,db.sections));

  const page=todoPage(state,{});
  assert.match(page,/<h1[^>]*>To Do<\/h1>/);
  assert.doesNotMatch(page,/class="calendar-dock"/);
  const section=page.indexOf('data-todo-section="foundation"');
  const assigned=page.indexOf('data-todo-list="shopping"');
  const end=page.indexOf('</section></section>',assigned);
  assert.ok(section>=0&&assigned>section&&end>assigned&&page.indexOf('data-todo-list="personal"')>end);
  assert.match(todoPage(state,{todoScope:'day',todoDay:tomorrow}),/class="calendar-dock"/);
  const picked={todoScope:'day',todoDay:today}, following={todoScope:'today',todoDay:today};
  advanceToday(picked,today,tomorrow);
  advanceToday(following,today,tomorrow);
  assert.equal(picked.todoDay,today);
  assert.equal(following.todoDay,tomorrow);
});

test('reprogramar una tarea transfiere el avance en curso y conserva las fechas completadas',()=>{
  const task={due:today,repeat:'daily',steps:[{id:'a',title:'Primero'},{id:'b',title:'Segundo'}]};
  setTodoStatus(task,'2026-11-23','done','2026-11-23');
  setTodoStep(task,today,'a',true);
  setTodoStatus(task,today,'doing',today);
  const moved='2026-11-28';
  setTodoStep(task,moved,'b',true);
  task.due=moved;
  assert.equal(carryTodoProgress(task,today,today),moved);
  const active=activeTodo(task,today);
  assert.equal(active.status,'doing');
  assert.deepEqual(active.progress.checked,{a:true,b:true});
  assert.equal(task.log[today],undefined);
  assert.equal(carryTodoProgress(task,'2026-11-23',today),'2026-11-23');
  assert.equal(task.log['2026-11-23'].status,'done');
  task.repeat='none';
  assert.equal(carryTodoProgress(task,moved,today),'once');
  assert.deepEqual(activeTodo(task,today).progress.checked,{a:true,b:true});
});

test('eliminar una lista mueve sus tareas a Bandeja y conserva su avance',()=>{
  const state=initialState(), db=editTodos(state);
  const list=db.lists.find(list=>list.id==='work');
  list.archived=true;
  addTodo(db,{title:'Tarea guardada',listId:list.id,due:today,repeat:'daily',archived:true,steps:[{id:'step',title:'Consultar'}]},'old');
  const task=db.tasks[0];
  setTodoStep(task,today,'step',true);
  const before=structuredClone(task);
  assert.match(todoEditor(task,todoRow(task,today),db),/Eliminar tarea/);
  assert.match(todoListEditor(list),/Eliminar lista/);
  assert.match(todoPage(state,{todoScope:'all'}),/Tarea guardada/);
  assert.doesNotMatch(todoPage(state,{todoScope:'all'}),/Archivadas/);
  assert.equal(deleteTodoList(state,list.id),true);
  assert.equal(deleteTodoList(state,list.id),false);
  assert.deepEqual(db.deletedLists,[list.id]);
  assert.deepEqual(db.tasks,[{...before,listId:null}]);
  assert.equal(rowsForTodos(db.tasks,{scope:'inbox',day:today,today})[0].task.id,task.id);
});

test('una lista eliminada no reaparece al sincronizar tareas desde un equipo sin copia común',()=>{
  const device=initialState(), account=structuredClone(device);
  deleteTodoList(device,'work');
  const db=editTodos(account);
  addTodo(db,{title:'Creada sin conexión',listId:'work',due:tomorrow,priority:1},'unsynced');
  const version=journal=>({format:backupFormat,journal,files:[]});
  const {snapshot,conflicts}=reconcileBackups(null,version(device),version(account));
  assert.deepEqual(conflicts,[]);
  assert.ok(!snapshot.journal.todos.lists.some(list=>list.id==='work'));
  assert.deepEqual(snapshot.journal.todos.deletedLists,['work']);
  assert.deepEqual(snapshot.journal.todos.tasks,[{...db.tasks[0],listId:null}]);
  const left=structuredClone(account), right=structuredClone(account);
  deleteTodoList(left,'work');
  right.todos.tasks[0].listId='personal';
  const moved=reconcileBackups(version(account),version(left),version(right));
  assert.deepEqual(moved.conflicts,[]);
  assert.equal(moved.snapshot.journal.todos.tasks[0].listId,'personal');
});

test('las secciones se sincronizan y sus listas y tareas sobreviven a la eliminación',async()=>{
  const state=initialState(), db=editTodos(state);
  addTodo(db,{title:'Revisar donaciones',listId:'work'},'keep-task');
  const version=journal=>({format:backupFormat,journal,files:[]});
  const base=version(state), device=structuredClone(base), account=structuredClone(base);
  device.journal.todos.sections=[{id:'foundation',name:'Fundación',order:1}];
  account.journal.todos.sections=[{id:'home',name:'Casa',order:1}];
  device.journal.todos.lists.find(list=>list.id==='work').sectionId='foundation';
  account.journal.todos.lists.find(list=>list.id==='personal').sectionId='home';
  const grouped=reconcileBackups(base,device,account);
  assert.deepEqual(grouped.conflicts,[]);
  assert.deepEqual(grouped.snapshot.journal.todos.sections.map(section=>section.id).sort(),['foundation','home']);
  const {snapshot,chunks}=await captureBackup({journal:grouped.snapshot.journal,files:[]});
  const restored=await importBackup(exportBackup({snapshot,chunks}));
  assert.deepEqual(restored.journal,snapshot.journal);

  const left=structuredClone(snapshot), right=structuredClone(snapshot);
  assert.equal(deleteTodoSection(left.journal,'foundation'),true);
  assert.equal(deleteTodoSection(left.journal,'foundation'),false);
  right.journal.todos.lists.find(list=>list.id==='work').name='Equipo';
  right.journal.todos.lists.find(list=>list.id==='shopping').sectionId='foundation';
  right.journal.todos.lists.find(list=>list.id==='wishes').sectionId='home';
  const result=reconcileBackups(snapshot,left,right);
  const merged=result.snapshot.journal.todos, list=id=>merged.lists.find(row=>row.id===id);
  assert.deepEqual(result.conflicts,[]);
  assert.deepEqual(merged.sections.map(section=>section.id),['home']);
  assert.deepEqual(merged.deletedSections,['foundation']);
  assert.equal(list('work').name,'Equipo');
  assert.equal(list('work').sectionId,null);
  assert.equal(list('shopping').sectionId,null);
  assert.equal(list('wishes').sectionId,'home');
  assert.deepEqual(merged.tasks,db.tasks);
});

test('borrar tareas se sincroniza frente a ediciones antiguas y conserva adjuntos compartidos',async()=>{
  const initial=initialState(), db=editTodos(initial);
  initial.habits.push({id:'old-task',name:'Tarea de Hábitos',type:'task',start:today,days:[today]});
  initial.weightPhotos={[today]:'shared-photo'};
  addTodo(db,{title:'Borrar',attachments:[{id:'task-photo',name:'foto.jpg'},{id:'shared-photo',name:'otra.jpg'}]},'to-delete');
  addTodo(db,{title:'Conservar'},'keep');
  const bytes=new Uint8Array([255,216,255,217]).buffer;
  const {snapshot:base,chunks}=await captureBackup({journal:initial,files:[['task-photo',bytes],['shared-photo',bytes]]});
  const device=structuredClone(base), account=structuredClone(base);
  assert.equal(deleteTodo(device.journal,'to-delete').title,'Borrar');
  assert.equal(deleteTodo(device.journal,'old-task','habit').name,'Tarea de Hábitos');
  account.journal.todos.tasks[0].notes='Cambio sin conexión';
  account.journal.habits.at(-1).days.push(tomorrow);
  const {snapshot,conflicts}=reconcileBackups(base,device,account);
  assert.deepEqual(conflicts,[]);
  assert.deepEqual(snapshot.journal.todos.tasks.map(task=>task.id),['keep']);
  assert.deepEqual(snapshot.journal.todos.deletedTasks,['old-task','to-delete']);
  assert.ok(snapshot.journal.habits.every(habit=>habit.id!=='old-task'));
  assert.deepEqual(snapshot.files.map(file=>file.id),['shared-photo']);
  const restored=await importBackup(exportBackup({snapshot,chunks}));
  assert.deepEqual(restored.journal,snapshot.journal);
  const recovered=reconcileBackups(snapshot,snapshot,base).snapshot;
  assert.deepEqual(recovered.journal.todos.tasks.map(task=>task.id),['to-delete','keep']);
  assert.equal(recovered.journal.todos.deletedTasks,undefined);
});

test('la agenda salta fines de semana, ajusta fin de mes y navega en la vista mensual',()=>{
  assert.equal(scheduledTodo({due:'2026-01-31',repeat:'monthly'},'2026-02-01'),'2026-02-28');
  assert.equal(scheduledTodo({due:'2026-01-31',repeat:'monthly'},'2026-03-01',-1),'2026-02-28');
  assert.equal(scheduledTodo({due:'2026-11-27',repeat:'weekdays'},'2026-11-28'),'2026-11-30');
  assert.equal(scheduledTodo({due:'2026-11-27',repeat:'weekdays'},'2026-11-29',-1),'2026-11-27');
  const ui={todoFormat:'calendar',todoDay:'2026-01-31'};
  assert.equal(navigateCalendar(ui,'todo-next',undefined,today),'pendientes');
  assert.equal(ui.todoDay,'2026-02-28');
  const s=initialState();editTodos(s).prefs={format:'calendar'};
  const html=todoPage(s,ui);
  assert.match(html,/Febrero de 2026/);
  assert.match(html,/aria-pressed="true"[^>]*\s*class="" aria-label="Sábado, 28 de febrero de 2026"/);
});

test('el orden manual respeta el filtro y conserva las tareas de Hábitos',()=>{
  const state=initialState(), db=editTodos(state);
  state.habits.push({id:'old-task',name:'Llevar recibo',type:'task',start:'2026-11-23',days:['2026-11-24']});
  for(const id of ['a','b','c'])addTodo(db,{title:id,due:today,listId:id==='b'?'work':null},id);
  assert.equal(moveTodo(db.tasks,'c',-1,['a','c']),true);
  const rows=sortTodos(rowsForTodos(allTodoTasks(state),{scope:'all',day:today,today}),'manual');
  assert.deepEqual(rows.filter(row=>!row.task.source).map(row=>row.task.id),['c','b','a']);
  assert.equal(rows.find(row=>row.task.id==='old-task').status,'done');
  assert.ok(rowsForTodos(db.tasks,{scope:'inbox',day:today,today}).every(row=>row.task.id!=='b'));
});

test('el calendario exporta tareas recurrentes sin avisos y conserva la hora local',()=>{
  const task={id:'payment',title:'Pagar, revisar; confirmar',notes:'Línea 1\nLínea 2',due:'2026-01-31',repeat:'monthly',time:'12:30',endTime:'13:00',reminder:15};
  const file=todoCalendarFile(task,'2026-02-28',new Date('2026-02-28T12:00:00Z'));
  assert.match(file,/DTSTART:20260228T123000\r\nDTEND:20260228T130000/);
  assert.match(file,/RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1/);
  assert.match(file,/SUMMARY:Pagar\\, revisar\\; confirmar/);
  assert.doesNotMatch(file,/VALARM|TRIGGER/);
  assert.match(file,/DESCRIPTION:Línea 1\\nLínea 2/);
  const state=initialState();editTodos(state).tasks.push({...task,log:{}});
  assert.equal(dueTodoReminders(state,new Date('2026-02-28T12:10:00')).length,0);
  assert.equal(dueTodoReminders(state,new Date('2026-02-28T12:16:00')).length,1);
  state.todos.tasks[0].archived=true;
  assert.equal(dueTodoReminders(state,new Date('2026-02-28T12:16:00')).length,0);
  delete state.todos.tasks[0].archived;
  setTodoStatus(state.todos.tasks[0],'2026-02-28','done','2026-02-28');
  assert.equal(dueTodoReminders(state,new Date('2026-02-28T12:16:00')).length,0);
});

test('la sincronización conserva cambios independientes en listas, recurrencias, subtareas y archivos',async()=>{
  const state=initialState(), db=editTodos(state);
  addTodo(db,{title:'Preparar reunión',due:today,repeat:'daily',listId:'work',steps:[{id:'step-a',title:'Enviar agenda'},{id:'step-b',title:'Revisar sala'}],attachments:[]},'meeting');
  const base={format:backupFormat,journal:state,files:[]};
  const device=structuredClone(base), account=structuredClone(base);
  const first=device.journal.todos.tasks[0], second=account.journal.todos.tasks[0];
  first.notes='Temperatura de la sala';
  first.attachments=[{id:'meeting-photo',name:'sala.jpg'}];
  setTodoStep(first,today,'step-a',true);
  setTodoStatus(first,today,'done',today);
  setTodoStep(second,today,'step-b',true);
  setTodoStatus(second,tomorrow,'doing',today);
  addTodo(account.journal.todos,{title:'Compra',due:tomorrow},'shopping-task');
  device.journal.todos.lists.push({id:'new-list',name:'Seguimiento',order:6});
  const local=await captureBackup({journal:device.journal,files:[['meeting-photo',new Uint8Array([255,216,255,217]).buffer]]});
  device.files=local.snapshot.files;
  const {snapshot,conflicts}=reconcileBackups(base,device,account);
  assert.deepEqual(conflicts,[]);
  const meeting=snapshot.journal.todos.tasks.find(task=>task.id==='meeting');
  assert.deepEqual(meeting.log[today],{status:'done',completedOn:today,checked:{'step-a':true,'step-b':true}});
  assert.equal(meeting.log[tomorrow].status,'doing');
  assert.equal(meeting.notes,first.notes);
  assert.deepEqual(meeting.attachments,first.attachments);
  assert.deepEqual(snapshot.files,local.snapshot.files);
  assert.equal(snapshot.journal.todos.tasks.length,2);
  assert.ok(snapshot.journal.todos.lists.some(list=>list.name==='Seguimiento'));
  const restored=await importBackup(exportBackup({snapshot,chunks:local.chunks}));
  assert.deepEqual(restored.journal,snapshot.journal);
});

test('las subtareas se despliegan en la bandeja y se añaden al principio del editor',()=>{
  const state=initialState(),db=editTodos(state);
  addTodo(db,{title:'Preparar reunión',steps:[{id:'a',title:'Leer <agenda>'}]},'reunion');
  const task=db.tasks[0];
  setTodoStep(task,'once','a',true);
  const page=todoPage(state,{}),editor=todoEditor(task,todoRow(task),db);
  assert.match(page,/<details class="todo-row-steps">/);
  assert.match(page,/class="todo-step-count">1\/1/);
  assert.match(page,/type="checkbox" switch data-act="todo-inline-step"[^>]+data-occurrence="once"[^>]+checked/);
  assert.match(page,/Leer &lt;agenda&gt;/);
  assert.match(editor,/name="checkedStep" type="checkbox" switch/);
  assert.ok(editor.includes('data-act="todo-step-add"')&&editor.indexOf('todo-step-add')<editor.indexOf('Fecha y hora'));
  setTodoStep(task,'once','a',false);
  assert.match(todoPage(state,{}),/class="todo-step-count">0\/1/);
  assert.equal(todoRow(task,'once').status,'todo');
});

test('crear y editar comparten los campos simples y el lugar se busca y exporta',()=>{
  const state=initialState(), db=editTodos(state);
  addTodo(db,{title:'Reunión',place:'Salón <Norte>',due:today,link:'https://ejemplo.org',priority:1,person:'Luis',attachments:[]},'place');
  const task=db.tasks[0];
  for(const editor of [todoEditor(null,null,db),todoEditor(task,todoRow(task),db)]){
    for(const name of ['title','newSteps','due','time','repeat','place','photos'])assert.ok(editor.includes('name="'+name+'"'));
    assert.doesNotMatch(editor,/name="(?:priority|tags|person|reminder|endTime|link|notes)"/);
  }
  assert.ok(matchesTodo(task,'salon',db.lists));
  assert.match(todoCalendarFile(task,today),/LOCATION:Salón <Norte>/);
  assert.doesNotMatch(todoPage(state,{}),/data-act="todo-priority"|Luis|ejemplo\.org/);
});
