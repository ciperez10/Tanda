import test from 'node:test';
import assert from 'node:assert/strict';
import {backupFormat} from './dist/backup-format.js';
import {captureBackup,exportBackup,importBackup} from './dist/backup-files.js';
import {reconcileBackups} from './dist/backup-merge.js';
import {initialState} from './dist/model.js';
import {addTaskSection,addTodo,deleteTaskSection,deleteTodoList,duplicateTaskSection,editTodos,moveTaskSection,taskSectionOf,taskSectionsFor} from './dist/todo-model.js';
import {sectionedRows,taskSectionMenu,todoEditor,todoPage,todoSelection} from './dist/todo-view.js';

function inboxWithEvents() {
  const state=initialState(), db=editTodos(state);
  addTodo(db,{title:'Limpiar el teléfono'},'phone');
  const events=addTaskSection(db,{name:'Eventos'},'events');
  addTodo(db,{title:'Apoyar la liga de voleibol',sectionId:'events'},'volley');
  addTodo(db,{title:'Visita a la plaza de la cultura',sectionId:'events'},'plaza');
  return {state,db,events};
}

test('las secciones agrupan tareas dentro de la Bandeja y de cada lista',()=>{
  const {state,db}=inboxWithEvents();
  addTaskSection(db,{name:'Oficina',listId:'work'},'office');
  addTodo(db,{title:'Llamar',listId:'work',sectionId:'office'},'call');
  addTodo(db,{title:'Sección ajena',listId:'work',sectionId:'events'},'wrong');
  assert.equal(taskSectionOf(db,db.tasks.find(task=>task.id==='call')).id,'office');
  assert.equal(db.tasks.find(task=>task.id==='wrong').sectionId,undefined);
  assert.deepEqual(taskSectionsFor(db,null).map(section=>section.id),['events']);
  const html=todoPage(state,{todoInbox:true});
  assert.match(html,/data-task-section="events"/);
  assert.match(html,/Opciones de la sección Eventos/);
  assert.match(html,/Añadir sección/);
  assert.ok(html.indexOf('Limpiar el teléfono')<html.indexOf('data-task-section="events"'));
  assert.ok(html.indexOf('data-task-section="events"')<html.indexOf('Apoyar la liga'));
  const editor=todoEditor(null,null,db,{list:null,section:'events'});
  assert.match(editor,/<option value="\|events" selected>Bandeja de entrada › Eventos<\/option>/);
});

test('plegar, archivar y reordenar secciones cambia lo que se muestra',()=>{
  const {state,db,events}=inboxWithEvents();
  addTaskSection(db,{name:'Ideas'},'ideas');
  events.collapsed=true;
  let html=todoPage(state,{todoInbox:true});
  assert.match(html,/aria-expanded="false"/);
  assert.doesNotMatch(html,/Apoyar la liga/);
  events.archived=true;
  html=todoPage(state,{todoInbox:true});
  assert.doesNotMatch(html,/data-task-section="events"/);
  assert.match(html,/Archivadas · 1/);
  assert.equal(todoSelection(state,{}).rows.some(row=>row.task.id==='volley'),false);
  const menu=taskSectionMenu(db.taskSections.find(row=>row.id==='ideas'),db);
  for(const label of ['Añadir tarea','Editar sección','Reordenar sección','Mover a…','Duplicar sección','Archivar sección','Eliminar sección'])assert.ok(menu.includes(label),label);
});

test('mover, duplicar y eliminar una sección arrastra sus tareas',()=>{
  const {state,db}=inboxWithEvents();
  assert.equal(moveTaskSection(db,'events','personal'),true);
  assert.deepEqual(db.tasks.filter(task=>task.listId==='personal').map(task=>task.id).sort(),['plaza','volley']);
  const copy=duplicateTaskSection(db,'events',1);
  assert.equal(copy.name,'Eventos (copia)');
  assert.deepEqual(taskSectionsFor(db,'personal').map(section=>section.name),['Eventos','Eventos (copia)']);
  assert.equal(db.tasks.filter(task=>task.sectionId===copy.id).length,2);
  const removed=deleteTaskSection(state,'events');
  assert.deepEqual(removed.tasks.map(task=>task.id).sort(),['plaza','volley']);
  assert.deepEqual(db.deletedTaskSections,['events']);
  assert.ok(db.deletedTasks.includes('volley'));
  assert.equal(deleteTodoList(state,'personal'),true);
  assert.deepEqual(db.taskSections,[]);
  assert.ok(db.tasks.every(task=>task.sectionId===undefined));
});

test('las secciones de tareas se sincronizan y se validan en las copias',async()=>{
  const {state}=inboxWithEvents();
  const version=journal=>({format:backupFormat,journal,files:[]});
  const {snapshot,chunks}=await captureBackup({journal:state,files:[]});
  assert.deepEqual((await importBackup(exportBackup({snapshot,chunks}))).journal.todos.taskSections,state.todos.taskSections);
  const base=version(state), left=structuredClone(base), right=structuredClone(base);
  deleteTaskSection(left.journal,'events');
  addTaskSection(right.journal.todos,{name:'Compras'},'buy');
  right.journal.todos.taskSections.find(section=>section.id==='events').collapsed=true;
  addTodo(right.journal.todos,{title:'Nueva en eventos',sectionId:'events'},'late');
  const result=reconcileBackups(base,left,right);
  const merged=result.snapshot.journal.todos;
  assert.deepEqual(merged.taskSections.map(section=>section.id),['buy']);
  assert.deepEqual(merged.deletedTaskSections,['events']);
  assert.equal(merged.tasks.find(task=>task.id==='late').sectionId,undefined);
  assert.equal(merged.tasks.some(task=>task.id==='volley'),false);
});
