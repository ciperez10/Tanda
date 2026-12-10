import {addDays,dayKey,dayNumber,parseDay,shortDate,uid} from './model.js';

const starterLists = [
  {id:'work',name:'Trabajo',icon:'briefcase',color:'blue',order:0},
  {id:'personal',name:'Personal',icon:'person',color:'mint',order:1},
  {id:'shopping',name:'Compras',icon:'basket',color:'orange',order:2},
  {id:'wishes',name:'Deseos',icon:'heart',color:'violet',order:3}
];
export const listIcons = {folder:'Carpeta',briefcase:'Trabajo',person:'Personal',basket:'Compras',heart:'Corazón',star:'Estrella',train:'Ejercicio',meal:'Comida'};
export const repeatLabels = {none:'Una vez',daily:'Cada día',weekdays:'De lunes a viernes',weekly:'Cada semana',monthly:'Cada mes'};
export const statuses = {todo:'Por hacer',doing:'En curso',done:'Hecha'};
export const preferences = {
  format:{list:'Lista',board:'Panel',calendar:'Calendario'},
  sort:{smart:'Inteligente',date:'Fecha',name:'Nombre',manual:'Manual'},
  group:{list:'Listas y carpetas',status:'Estado',none:'Sin agrupar'}
};
const defaults = {format:'list',sort:'smart',group:'list',completed:true};
export const priorities = ['Sin prioridad','P1 · Alta','P2 · Media','P3 · Baja'];
export const reminderLabels = {'':'Sin aviso',0:'A la hora de la tarea',5:'5 min antes',15:'15 min antes',30:'30 min antes',60:'1 h antes',1440:'1 día antes'};
export const taskDate = text => typeof text==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(text)&&dayKey(parseDay(text))===text;
export const taskTime = text => typeof text==='string'&&/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text);
export const shiftTaskDay = (day,amount) => dayKey(addDays(parseDay(day),amount));
export const searchText = text => String(text??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLocaleLowerCase('es').trim();
export function safeTaskLink(text) {
  try {
    const parsed=new URL(text);
    return ['https:','http:'].includes(parsed.protocol)&&!parsed.username&&!parsed.password?parsed.href:'';
  } catch {return '';}
}

export function todoData(state) {
  return state.todos??{tasks:[],lists:starterLists.map(list=>({...list}))};
}
export function todoPreferences(state) {
  const prefs=todoData(state).prefs??{};
  const valid=Object.fromEntries(Object.entries(preferences).map(([key,choices])=>[
    key,Object.hasOwn(choices,prefs[key])?prefs[key]:defaults[key]
  ]));
  return {...valid,completed:prefs.completed!==false};
}
export const editTodos = state => state.todos??=todoData(state);
export const todoGroupsInOrder = (rows=[]) => [...rows].sort((a,b)=>(a.order??0)-(b.order??0)||a.name.localeCompare(b.name,'es'));
const nextOrder = rows => rows.reduce((last,row)=>Math.max(last,row.order??0),0)+1;

export function addTodo(db,fields,id=uid(),now=Date.now()) {
  if(db.tasks.some(task=>task.id===id)||db.deletedTasks?.includes(id))return;
  const listId=db.lists.some(list=>list.id===fields.listId)?fields.listId:null;
  const task={id,...fields,listId,order:nextOrder(db.tasks),created:now,log:{}};
  if(!taskSectionOf(db,task))delete task.sectionId;
  db.tasks.push(task);
}

function markDeleted(db,key,id) {
  db[key]=[...new Set([...(db[key]??[]),id])].sort();
}

export function deleteTodo(state,id,source) {
  const tasks=source==='habit'?state.habits:state.todos?.tasks;
  const index=tasks?.findIndex(task=>task.id===id&&(source!=='habit'||task.type==='task'))??-1;
  if(index<0)return null;
  const [task]=tasks.splice(index,1);
  markDeleted(editTodos(state),'deletedTasks',id);
  return task;
}

export function deleteTodoList(state,id) {
  const db=editTodos(state);
  const index=db.lists.findIndex(list=>list.id===id);
  if(index<0)return false;
  db.lists.splice(index,1);
  for(const task of db.tasks)if(task.listId===id){task.listId=null;delete task.sectionId;}
  for(const section of (db.taskSections??[]).filter(section=>section.listId===id)){
    db.taskSections.splice(db.taskSections.indexOf(section),1);
    markDeleted(db,'deletedTaskSections',section.id);
  }
  markDeleted(db,'deletedLists',id);
  return true;
}

export function deleteTodoSection(state,id) {
  const db=state.todos, index=db?.sections?.findIndex(section=>section.id===id)??-1;
  if(index<0)return false;
  db.sections.splice(index,1);
  for(const list of db.lists)if(list.sectionId===id)list.sectionId=null;
  markDeleted(db,'deletedSections',id);
  return true;
}

// Secciones de tareas: viven dentro de una lista (o de la Bandeja, listId null) y agrupan sus tareas.
const sameList = (a,b) => (a??null)===(b??null);
export const taskSectionOf = (db,task) => (db.taskSections??[]).find(section=>section.id===task?.sectionId&&sameList(section.listId,task.listId));
export const taskSectionsFor = (db,listId,{archived=false}={}) =>
  todoGroupsInOrder((db.taskSections??[]).filter(section=>sameList(section.listId,listId)&&!!section.archived===archived));

export function addTaskSection(db,{name,listId=null,after},id=uid()) {
  const sections=db.taskSections??=[];
  if(sections.some(section=>section.id===id)||db.deletedTaskSections?.includes(id))return null;
  const list=db.lists.some(list=>list.id===listId)?listId:null;
  const peers=taskSectionsFor(db,list);
  const index=after?peers.findIndex(section=>section.id===after)+1:peers.length;
  const section={id,name,listId:list,order:0};
  peers.splice(index||peers.length,0,section);
  peers.forEach((row,order)=>{row.order=order;});
  sections.push(section);
  return section;
}

export function moveTaskSection(db,id,listId) {
  const section=db.taskSections?.find(row=>row.id===id);
  const target=db.lists.some(list=>list.id===listId)?listId:null;
  if(!section||sameList(section.listId,target))return false;
  for(const task of db.tasks)if(task.sectionId===id&&sameList(task.listId,section.listId))task.listId=target;
  section.listId=target;
  section.order=taskSectionsFor(db,target).reduce((last,row)=>row.id===id?last:Math.max(last,row.order??0),-1)+1;
  return true;
}

export function duplicateTaskSection(db,id,now=Date.now()) {
  const original=db.taskSections?.find(row=>row.id===id);
  if(!original)return null;
  const copy=addTaskSection(db,{name:(original.name+' (copia)').slice(0,42),listId:original.listId,after:original.id});
  if(!copy)return null;
  if(original.collapsed)copy.collapsed=true;
  const tasks=db.tasks.filter(task=>task.sectionId===id&&sameList(task.listId,original.listId)).sort((a,b)=>(a.order??0)-(b.order??0));
  for(const task of tasks){
    const {id:_,log,attachments,order,created,...fields}=structuredClone(task);
    addTodo(db,{...fields,sectionId:copy.id,attachments:[],steps:(fields.steps??[]).map(step=>({...step,id:uid()}))},uid(),now);
  }
  return copy;
}

export function deleteTaskSection(state,id) {
  const db=state.todos, index=db?.taskSections?.findIndex(section=>section.id===id)??-1;
  if(index<0)return null;
  const [section]=db.taskSections.splice(index,1);
  const removed=db.tasks.filter(task=>task.sectionId===id&&sameList(task.listId,section.listId));
  for(const task of removed)deleteTodo(state,task.id);
  for(const task of db.tasks)if(task.sectionId===id)delete task.sectionId;
  markDeleted(db,'deletedTaskSections',id);
  return {section,tasks:removed};
}

export function setTodoStatus(task,key,status,today) {
  if(!Object.hasOwn(statuses,status)||!(key==='once'||taskDate(key)))return false;
  task.log??={};
  const previous=task.log[key]??{};
  if((previous.status??'todo')===status)return false;
  task.log[key]={...previous,status,completedOn:status==='done'?today:null};
  return true;
}

export function setTodoStep(task,key,id,checked) {
  if(!(key==='once'||taskDate(key))||!task.steps?.some(step=>step.id===id))return;
  task.log??={};
  const progress=task.log[key]??={};
  progress.checked??={};
  if(checked)progress.checked[id]=true;
  else delete progress.checked[id];
}

export function moveTodo(rows,id,direction,allowed) {
  const sorted=[...rows].sort((a,b)=>(a.order??0)-(b.order??0)||a.id.localeCompare(b.id));
  const positions=sorted.flatMap((row,index)=>!allowed||allowed.includes(row.id)?[index]:[]);
  const i=positions.findIndex(index=>sorted[index].id===id), neighbor=i+direction;
  if(i<0||Math.abs(direction)!==1||neighbor<0||neighbor>=positions.length)return false;
  const first=positions[i], second=positions[neighbor];
  [sorted[second],sorted[first]]=[sorted[first],sorted[second]];
  sorted.forEach((row,order)=>{row.order=order;});
  return true;
}

// Una tarea repetida mantiene su historial por fecha, incluso al cambiar de hora.
export function scheduledTodo(task,pivot,direction=1) {
  const due=task.due;
  if(!taskDate(due)||!taskDate(pivot)||direction<0&&pivot<due)return null;
  if(!task.repeat||task.repeat==='none')return direction>0&&pivot<=due||direction<0&&pivot>=due?due:null;
  const start=pivot<due?due:pivot;
  if(task.repeat==='daily')return start;
  if(task.repeat==='weekdays'){
    const weekday=parseDay(start).getDay();
    const result=weekday===0?shiftTaskDay(start,direction>0?1:-2):weekday===6?shiftTaskDay(start,direction>0?2:-1):start;
    return result>=due?result:null;
  }
  if(task.repeat==='weekly'){
    const remainder=(dayNumber(start)-dayNumber(due))%7;
    return shiftTaskDay(start,direction>0?(7-remainder)%7:-remainder);
  }
  const date=parseDay(start), month=date.getMonth(), year=date.getFullYear(), day=parseDay(due).getDate();
  const fromMonth=index=>dayKey(new Date(year,index,Math.min(day,new Date(year,index+1,0,12).getDate()),12));
  let result=fromMonth(month);
  if(direction>0&&result<start||direction<0&&result>start)result=fromMonth(month+direction);
  return result>=due?result:null;
}

const repeating = task => taskDate(task.due)&&task.repeat&&task.repeat!=='none';
const progressFor = (task,key) => task.log?.[key]??{};

export function todoRow(task,key='once') {
  const progress=progressFor(task,key);
  return {task,key,due:key==='once'?task.due??null:key,status:progress.status??'todo',progress};
}

export function activeTodo(task,today) {
  if(!repeating(task))return todoRow(task);
  const recent=scheduledTodo(task,today,-1);
  if(recent&&progressFor(task,recent).status!=='done')return todoRow(task,recent);
  let next=scheduledTodo(task,shiftTaskDay(today,recent===today?1:0));
  while(next&&progressFor(task,next).status==='done')next=scheduledTodo(task,shiftTaskDay(next,1));
  return next?todoRow(task,next):null;
}

export function carryTodoProgress(task,key,today) {
  const valid=repeating(task)?taskDate(key)&&scheduledTodo(task,key)===key:key==='once';
  const previous=task.log?.[key];
  if(valid||previous?.status==='done')return key;
  const next=activeTodo(task,today);
  if(!next||next.key===key||next.status==='done')return key;
  if(previous){
    const progress={...previous,...next.progress};
    if(previous.status==='doing'||next.status==='doing')progress.status='doing';
    if(previous.checked||next.progress.checked)progress.checked={...previous.checked,...next.progress.checked};
    task.log[next.key]=progress;
    delete task.log[key];
  }
  return next.key;
}

export function matchesTodo(task,query,lists,sections=[]) {
  if(!query)return true;
  const list=lists.find(list=>list.id===task.listId);
  const section=sections.find(section=>section.id===list?.sectionId);
  const content=searchText([task.title,task.place,task.notes,list?.name,section?.name,task.person,...(task.tags??[]),...(task.steps??[]).map(step=>step.title)].join(' '));
  return searchText(query).split(/\s+/).every(word=>content.includes(word));
}

export function rowsForTodos(tasks,{scope='day',day,today,completed=true}) {
  return tasks.flatMap(task=>{
    if(scope==='inbox'&&task.listId)return [];
    const active=activeTodo(task,today);
    const candidates=new Map(active?[[active.key,active]]:[]);
    if(repeating(task)&&scope==='day'&&scheduledTodo(task,day)===day)candidates.set(day,todoRow(task,day));
    if(completed&&scope!=='next')for(const [key,value] of Object.entries(task.log??{})){
      if(value.status==='done')candidates.set(key,todoRow(task,key));
    }
    return [...candidates.values()].filter(row=>{
      if(row.status==='done'&&!completed)return false;
      if(scope==='next')return row.status!=='done'&&row.due>today;
      if(scope==='day')return row.due===day;
      if(scope==='undated')return !row.due;
      return true;
    });
  });
}

export function todosOn(tasks,day) {
  const totals={open:0,done:0};
  for(const task of tasks){
    if(scheduledTodo(task,day)===day){
      if(progressFor(task,repeating(task)?day:'once').status==='done')totals.done++;
      else totals.open++;
    }else if(task.log?.[day]?.status==='done')totals.done++;
  }
  return totals;
}

export function sortTodos(rows,sort) {
  const date=(a,b)=>(a.due??'9999').localeCompare(b.due??'9999')||(a.task.time??'99:99').localeCompare(b.task.time??'99:99');
  const priority=(a,b)=>(a.task.priority||4)-(b.task.priority||4);
  const name=(a,b)=>a.task.title.localeCompare(b.task.title,'es',{sensitivity:'base',numeric:true});
  const manual=(a,b)=>(a.task.order??0)-(b.task.order??0);
  const compare={date,priority,name,manual,smart:(a,b)=>Number(!!b.task.starred)-Number(!!a.task.starred)};
  return [...rows].sort((a,b)=>compare[sort](a,b)||manual(a,b)||name(a,b));
}

export function todoDayLabel(day,today) {
  if(!day)return 'Sin fecha';
  if(day===today)return 'Hoy';
  if(day===shiftTaskDay(today,1))return 'Mañana';
  return shortDate(parseDay(day));
}

const week = ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
const weekdayPattern = 'domingo|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado';
const numberWords = {un:1,uno:1,una:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12};

export function parseTodoText(raw,{today=dayKey(new Date()),lists=[]}={}) {
  let title=raw.trim(), due=null, time=null, endTime=null, repeat='none', priority=0, person='', listId=null;
  const tags=[];
  const take=(pattern,read)=>{
    for(const match of title.matchAll(new RegExp(pattern.source,pattern.flags+'g'))){
      if(read(match)===false)continue;
      title=title.slice(0,match.index)+' '+title.slice(match.index+match[0].length);
      return true;
    }
    return false;
  };
  take(/(?:^|\s)p([123])(?=\s|$|[.,])/i,m=>{priority=Number(m[1]);})||
    take(/\bprioridad (alta|media|baja)\b/i,m=>{priority=['alta','media','baja'].indexOf(m[1].toLowerCase())+1;});
  take(/(?:^|\s)\+(?:[“"]([^”"]+)[”"]|([\p{L}\p{N}_-]+))(?=\s|$|[.,])/u,m=>{person=m[1]??m[2];});
  title=title.replace(/(?:^|\s)#([\p{L}\p{N}_-]+)/gu,(_,tag)=>{
    const list=lists.find(list=>searchText(list.name)===searchText(tag.replace(/_/g,' ')));
    if(list&&!listId)listId=list.id;else tags.push(tag);
    return ' ';
  });
  const weekday=(word,next=false)=>{
    const target=week.findIndex(value=>searchText(value)===searchText(word));
    const gap=(target-parseDay(today).getDay()+7)%7;
    return shiftTaskDay(today,next&&!gap?7:gap);
  };
  take(new RegExp(`\\bcada\\s+(${weekdayPattern})(?=\\s|$|[.,])`,'iu'),m=>{repeat='weekly';due=weekday(m[1]);})||
    take(/\b(?:cada d[ií]a|a diario|todos los d[ií]as)\b/i,()=>{repeat='daily';})||
    take(/\b(?:entre semana|de lunes a viernes)\b/i,()=>{repeat='weekdays';})||
    take(/\bcada (semana|mes)\b/i,m=>{repeat=m[1].toLowerCase()==='mes'?'monthly':'weekly';});
  if(!due){
    take(/(?<!de la )\b(?:para\s+)?(pasado ma[ñn]ana|ma[ñn]ana|hoy)\b/i,m=>{
      due=shiftTaskDay(today,searchText(m[1])==='hoy'?0:searchText(m[1]).startsWith('pasado')?2:1);
    })||take(/\ben\s+(\d{1,3}|un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)\s+d[ií]as?\b/i,m=>{
      due=shiftTaskDay(today,Number(m[1])||numberWords[m[1].toLowerCase()]||0);
    })||take(/(?:^|\s)(?:el\s+|para\s+)?(\d{4}-\d{2}-\d{2})(?=\s|$|[.,])/i,m=>{
      if(!taskDate(m[1]))return false;
      due=m[1];
    })||take(new RegExp(`(?:^|\\s)(?:para\\s+)?(?:(?:el|este)\\s+)?(pr[oó]ximo\\s+)?(${weekdayPattern})(?=\\s|$|[.,])`,'iu'),m=>{
      due=weekday(m[2],!!m[1]);
    });
  }
  const clock=(hour,minute,suffix)=>{
    let h=Number(hour);
    if(suffix){
      if(h<1||h>12)return null;
      h=h%12+(suffix.toLowerCase().startsWith('p')?12:0);
    }
    const value=String(h).padStart(2,'0')+':'+(minute??'00');
    return taskTime(value)?value:null;
  };
  take(/(?:^|\s)(?:(a la[s]?)\s+)?(\d{1,2})(?::(\d{2}))?\s*(a\.?\s*m\.?|p\.?\s*m\.?)?(?:\s*[-–]\s*(\d{1,2}):(\d{2})\s*(a\.?\s*m\.?|p\.?\s*m\.?)?)?(?=\s|$|[.,])/i,m=>{
    if(!m[1]&&!m[3]&&!m[4])return false;
    const value=clock(m[2],m[3],m[4]);
    const end=m[5]&&clock(m[5],m[6],m[7]??m[4]);
    if(!value||m[5]&&(!end||end<=value))return false;
    time=value;endTime=end||null;
  })||take(/\ba las? (un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce)(?:\s+de la (ma[ñn]ana|tarde|noche))?\b/i,m=>{
    time=clock(numberWords[m[1].toLowerCase()],null,m[2]&&searchText(m[2])==='manana'?'am':m[2]?'pm':null);
  });
  return {
    title:title.trim().replace(/\s+/g,' ').replace(/\s*[,:;·]+$/,'').slice(0,160),
    due,time,endTime,repeat,priority,person:person.slice(0,60),listId,
    tags:[...new Set(tags)].slice(0,12).map(tag=>tag.slice(0,32)),notes:'',steps:[],attachments:[],reminder:null
  };
}

export function parseTodoBatch(text,options) {
  return text.split(/\n|;|\b(?:siguiente|nueva) tarea\b/iu).map(line=>line.trim()).filter(Boolean).slice(0,30)
    .map(line=>{const parsed=parseTodoText(line,options);return parsed.title?parsed:{...parsed,title:line.slice(0,160)};});
}

const icalText = text => String(text??'').replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&');
const icalDate = date => date.replaceAll('-','');
const icalTime = time => time.replace(':','')+'00';
function foldCalendarLine(line) {
  const encoder=new TextEncoder();
  let folded='', bytes=0;
  for(const char of line){
    const size=encoder.encode(char).length;
    if(bytes+size>75){folded+='\r\n ';bytes=1;}
    folded+=char;bytes+=size;
  }
  return folded;
}
export function todoCalendarFile(task,today=dayKey(new Date()),now=new Date()) {
  const row=activeTodo(task,today), start=row?.due;
  if(!start||row.status==='done')return '';
  const date=icalDate(start), stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d+/,'');
  const weekDays='SU,MO,TU,WE,TH,FR,SA'.split(',');
  const monthDay=parseDay(task.due).getDate();
  const monthly=monthDay>28?`BYMONTHDAY=${Array.from({length:monthDay-27},(_,i)=>28+i).join(',')};BYSETPOS=-1`:`BYMONTHDAY=${monthDay}`;
  const rule={daily:'FREQ=DAILY',weekdays:'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR',weekly:'FREQ=WEEKLY;BYDAY='+weekDays[parseDay(start).getDay()],monthly:'FREQ=MONTHLY;'+monthly}[task.repeat];
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Tanda//To Do//ES','BEGIN:VEVENT',`UID:${task.id}@tanda`,
    `DTSTAMP:${stamp}`,task.time?`DTSTART:${date}T${icalTime(task.time)}`:`DTSTART;VALUE=DATE:${date}`,
    task.endTime?`DTEND:${date}T${icalTime(task.endTime)}`:'',rule?'RRULE:'+rule:'','SUMMARY:'+icalText(task.title),
    task.notes?'DESCRIPTION:'+icalText(task.notes):'',
    task.place?'LOCATION:'+icalText(task.place):'',
    'END:VEVENT','END:VCALENDAR'];
  return lines.filter(Boolean).map(foldCalendarLine).join('\r\n')+'\r\n';
}
