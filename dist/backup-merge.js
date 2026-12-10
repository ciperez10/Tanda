import {initialState} from './model.js';
import {waterLog,waterTotal} from './water-log.js';

const record = value => value != null && typeof value==='object' && !Array.isArray(value);
const valueAt = (value,key) => Object.hasOwn(value,key)?value[key]:undefined;

export function sameData(a,b) {
  if(a===b)return true;
  if(Array.isArray(a)&&Array.isArray(b))return a.length===b.length&&a.every((value,i)=>sameData(value,b[i]));
  return record(a)&&record(b)&&[...new Set([...Object.keys(a),...Object.keys(b)])]
    .every(key=>sameData(valueAt(a,key),valueAt(b,key)));
}

export function planContent(plan) {
  if(!plan)return plan;
  const {id, items, ...details}=plan;
  return {...details,items:items.map(({id,sets,...item})=>({...item,sets:sets.map(({id,...set})=>set)}))};
}

const samePlan = (a,b) => sameData(planContent(a),planContent(b));
function activeContent(workout){
  if(!workout)return null;
  const {preservePreparation,...content}=workout;
  return content;
}
const sameActive = (a,b) => sameData(activeContent(a),activeContent(b));

function byKey(rows,key) {
  return Object.fromEntries((rows??[]).map(row=>[key(row),row]));
}
const idOf = row => row.id;
const dateOf = row => row.from;
const chronological = (a,b) => a.from.localeCompare(b.from);

function mergeMap(before={},mine={},theirs={},select) {
  const keys=new Set([...Object.keys(theirs),...Object.keys(mine),...Object.keys(before)]);
  const rows=[];
  for(const key of keys){
    const value=select(valueAt(before,key),valueAt(mine,key),valueAt(theirs,key),key);
    if(value!==undefined)rows.push([key,value]);
  }
  return Object.fromEntries(rows);
}

export function journalFileIds(journal) {
  return new Set([
    ...journal.history.filter(item=>item.hasPhoto).map(item=>item.id),
    ...(journal.active?.hasPhoto?[journal.active.id]:[]),
    ...Object.values(journal.weightPhotos??{}),
    ...Object.values(journal.exerciseEdits??{}).map(item=>item.media?.id),
    ...(journal.todos?.tasks??[]).flatMap(task=>(task.attachments??[]).map(file=>file.id)),
    ...[journal.routine,journal.active,...journal.history,...(journal.savedRoutines??[])]
      .flatMap(plan=>(plan?.items??[]).map(item=>item.definition?.media?.id))
  ].filter(Boolean));
}

export function reconcileBackups(base,local,remote,priority='account') {
  const conflicts=new Set();
  function choose(before,mine,theirs,section,combine,equal=sameData) {
    if(equal(mine,theirs)||equal(theirs,before))return mine;
    if(equal(mine,before))return theirs;
    if(combine&&mine!=null&&theirs!=null)return combine(before,mine,theirs);
    conflicts.add(section);
    return priority==='device'?mine:theirs;
  }
  function fields(before,mine,theirs,section,rules={}) {
    return mergeMap(before,mine,theirs,(a,l,r,key)=>Object.hasOwn(rules,key)?rules[key](a,l,r):choose(a,l,r,section));
  }
  function rows(before,mine,theirs,section,{key=idOf,combine,equal}={}){
    return Object.values(mergeMap(byKey(before,key),byKey(mine,key),byKey(theirs,key),
      (a,l,r)=>choose(a,l,r,section,combine,equal)));
  }
  function mergeSet(before,mine,theirs) {
    const a=new Set(before), l=new Set(mine), r=new Set(theirs);
    return [...new Set([...r,...l,...a])].filter(key=>l.has(key)===a.has(key)?r.has(key):l.has(key)).sort();
  }
  function habit(before,mine,theirs) {
    const section='hábitos';
    return fields(before,mine,theirs,section,{
      days:(a,l,r)=>mine.type==='task'||theirs.type==='task'?choose(a,l,r,section):mergeSet(a,l,r),
      omitted:mergeSet,
      start:(a,l,r)=>!before&&mine.id==='gym'?[l,r].sort()[0]:choose(a,l,r,section),
      rules:(a,l,r)=>rows(a,l,r,section,{key:dateOf}).sort(chronological)
    });
  }
  function mergeWater(before,mine,theirs) {
    const water = value => ({total:value?.water??null,last:value?.waterLast,log:value?.waterLog});
    const a=water(before), l=water(mine), r=water(theirs);
    return choose(a,l,r,'agua',()=>{
      const shared=waterLog(before), localLog=waterLog(mine,shared), remoteLog=waterLog(theirs,shared);
      if([localLog,remoteLog].some(log=>log.base!==shared.base||log.reset!==shared.reset)){
        conflicts.add('agua');
        return priority==='device'?l:r;
      }
      const drinks=rows(shared.drinks,localLog.drinks,remoteLog.drinks,'agua');
      const log={...shared,drinks}, total=waterTotal(log);
      if(total!==null&&!Number.isFinite(total)){
        conflicts.add('agua');
        return priority==='device'?l:r;
      }
      const lastDrink=[l.last,r.last].map(last=>drinks.find(drink=>drink.id===last?.id)).find(Boolean);
      const last=lastDrink&&{...lastDrink,before:waterTotal({...log,drinks:drinks.filter(drink=>drink.id!==lastDrink.id)}),after:total};
      return {total,last,log};
    });
  }
  function mealDay(before,mine,theirs) {
    const entries=rows(before?.entries,mine.entries,theirs.entries,'comidas');
    const water=mergeWater(before,mine,theirs);
    const under=(day)=>sameData(entries,day.entries);
    const complete=under(mine)&&under(theirs)?choose(!!before?.complete,!!mine.complete,!!theirs.complete,'comidas'):
      under(mine)?!!mine.complete:under(theirs)&&!!theirs.complete;
    return fields(before,mine,theirs,'comidas',{
      entries:()=>entries,complete:()=>complete,water:()=>water.total,waterLast:()=>water.last,waterLog:()=>water.log
    });
  }
  function food(before,mine,theirs) {
    return fields(before,mine,theirs,'comidas',{
      foods:(a,l,r)=>rows(a,l,r,'alimentos'),
      meals:(a,l,r)=>rows(a,l,r,'combinaciones'),
      days:(a,l,r)=>mergeMap(a,l,r,(old,left,right)=>choose(old,left,right,'comidas',mealDay))
    });
  }
  function todos(before,mine,theirs) {
    const section='To Do';
    const combineFields=(a,l,r)=>fields(a,l,r,section);
    const progress=(a,l,r)=>{
      const status=value=>({status:value?.status,completedOn:value?.completedOn});
      return {...choose(status(a),status(l),status(r),section),checked:fields(a?.checked,l.checked,r.checked,section)};
    };
    const task=(a,l,r)=>{
      const keys=['due','time','endTime','repeat','reminder'];
      const schedule=value=>Object.fromEntries(keys.map(key=>[key,value?.[key]]));
      const timing=choose(schedule(a),schedule(l),schedule(r),section);
      const rules=Object.fromEntries(keys.map(key=>[key,()=>timing[key]]));
      return fields(a,l,r,section,{
        ...rules,
        steps:(past,local,remote)=>rows(past,local,remote,section),
        attachments:(past,local,remote)=>rows(past,local,remote,section),
        log:(past,local,remote)=>mergeMap(past,local,remote,(x,y,z)=>choose(x,y,z,section,progress))
      });
    };
    return fields(before,mine,theirs,section,{
      tasks:(a,l,r)=>rows(a,l,r,section,{combine:task}),
      lists:(a,l,r)=>rows(a,l,r,section,{combine:combineFields}),
      sections:(a,l,r)=>rows(a,l,r,section,{combine:combineFields}),
      taskSections:(a,l,r)=>rows(a,l,r,section,{combine:combineFields}),
      prefs:(a,l,r)=>choose(a,l,r,section,combineFields)
    });
  }
  const original=base?.journal;
  const mine=local.journal, theirs=remote.journal;
  const defaults=original?null:initialState();
  const deletedTasks=mergeSet(original?.todos?.deletedTasks,mine.todos?.deletedTasks,theirs.todos?.deletedTasks);
  const deletedLists=mergeSet(original?.todos?.deletedLists,mine.todos?.deletedLists,theirs.todos?.deletedLists);
  const deletedSections=mergeSet(original?.todos?.deletedSections,mine.todos?.deletedSections,theirs.todos?.deletedSections);
  const deletedTaskSections=mergeSet(original?.todos?.deletedTaskSections,mine.todos?.deletedTaskSections,theirs.todos?.deletedTaskSections);
  const removedTasks=new Set(deletedTasks), removedLists=new Set(deletedLists), removedSections=new Set(deletedSections);
  const removedTaskSections=new Set(deletedTaskSections);
  const keptHabits=habits=>habits?.filter(habit=>habit.type!=='task'||!removedTasks.has(habit.id));
  const keptTodos=store=>{
    if(!store)return store;
    // Normalize each copy before merging, so moving an item outranks clearing its deleted group.
    const result={...store,lists:store.lists.filter(list=>!removedLists.has(list.id)).map(list=>removedSections.has(list.sectionId)?{...list,sectionId:null}:list),
      tasks:store.tasks.filter(task=>!removedTasks.has(task.id)).map(task=>{
        const {sectionId,...rest}=task, gone=removedLists.has(task.listId);
        if(gone)return {...rest,listId:null};
        return sectionId!=null&&removedTaskSections.has(sectionId)?rest:task;
      })};
    if(store.sections)result.sections=store.sections.filter(section=>!removedSections.has(section.id));
    if(store.taskSections)result.taskSections=store.taskSections.filter(section=>!removedTaskSections.has(section.id)&&!removedLists.has(section.listId));
    if(deletedTaskSections.length)result.deletedTaskSections=deletedTaskSections;else delete result.deletedTaskSections;
    if(deletedTasks.length)result.deletedTasks=deletedTasks;else delete result.deletedTasks;
    if(deletedLists.length)result.deletedLists=deletedLists;else delete result.deletedLists;
    if(deletedSections.length)result.deletedSections=deletedSections;else delete result.deletedSections;
    return result;
  };
  function routine(before,left,right) {
    if(!original){
      const initial=planContent(defaults.routine);
      const empty = plan => {
        const {templateId,...content}=planContent(plan);
        return (!templateId||templateId==='base-0')&&sameData(content,initial);
      };
      if(empty(left))return right;
      if(empty(right))return left;
    }
    return choose(before,left,right,'rutina en uso',null,samePlan);
  }
  const journal=fields(original,mine,theirs,'ajustes',{
    settings:(a,l,r)=>fields(a??defaults?.settings,l,r,'ajustes'),
    routine,
    active:(a,l,r)=>choose(a??null,l??null,r??null,'entrenamiento en curso',null,sameActive),
    history:(a,l,r)=>rows(a,l,r,'entrenamientos').sort((p,q)=>q.day.localeCompare(p.day)||(q.ended??0)-(p.ended??0)),
    habits:(a,l,r)=>rows(keptHabits(a),keptHabits(l),keptHabits(r),'hábitos',{combine:habit}),
    food:(a,l,r)=>choose(a,l,r,'comidas',food),
    todos:(a,l,r)=>choose(keptTodos(a),keptTodos(l),keptTodos(r),'To Do',todos),
    savedRoutines:(a,l,r)=>rows(a,l,r,'rutinas guardadas',{equal:samePlan}),
    weights:(a,l,r)=>fields(a,l,r,'peso'),
    weightPhotos:(a,l,r)=>fields(a,l,r,'fotos de peso'),
    profile:(a,l,r)=>choose(a,l,r,'perfil',l?.from&&r?.from&&l.from!==r.from?(_,p,q)=>p.from>q.from?p:q:null),
    profileVersions:(a,l,r)=>rows(a,l,r,'perfil',{key:dateOf}).sort(chronological),
    exerciseEdits:(a,l,r)=>fields(a,l,r,'ejercicios'),
    strengthGoals:(a,l,r)=>fields(a,l,r,'objetivos de fuerza'),
    strengthTraining:(a,l,r)=>fields(a,l,r,'preferencias de fuerza'),
    steps:(a,l,r)=>choose(a,l,r,'pasos',(prior,left,right)=>fields(prior,left,right,'pasos',{
      manual:(b,x,y)=>fields(b,x,y,'pasos')
    }))
  });
  const active=journal.active;
  if(active&&journal.history.some(item=>item.id===active.id)){
    const preferred=priority==='device'?mine:theirs;
    const edited=!sameActive(active,original?.active);
    if(edited)conflicts.add('entrenamiento en curso');
    if(edited&&sameActive(active,preferred.active)&&!preferred.history.some(item=>item.id===active.id)){
      // The closed copy remains in the backup catalog after conflict resolution.
      journal.history=journal.history.filter(item=>item.id!==active.id);
    }else journal.active=null;
  }
  if(journal.active){
    const preserve=[mine,theirs].some(source=>source.active?.id===active.id&&
      (source.active.preservePreparation||sameActive(source.active,active)&&!samePlan(source.routine,journal.routine)));
    if(preserve)journal.active={...active,preservePreparation:true};
  }

  const referenced=journalFileIds(journal);
  const removedAttachments=new Set([original,mine,theirs].flatMap(state=>(state?.todos?.tasks??[])
    .filter(task=>removedTasks.has(task.id)).flatMap(task=>(task.attachments??[]).map(file=>file.id))));
  const keptFiles=files=>files?.filter(file=>!removedAttachments.has(file.id)||referenced.has(file.id));
  const files=rows(keptFiles(base?.files),keptFiles(local.files),keptFiles(remote.files),'fotos y vídeos');
  const knownFiles=byKey(files,idOf);
  const previous=byKey(remote.files,idOf), device=byKey(local.files,idOf);
  for(const id of referenced){
    const attachment=valueAt(previous,id)??valueAt(device,id);
    if(!Object.hasOwn(knownFiles,id)&&attachment)files.push(attachment);
  }
  files.sort((a,b)=>a.id.localeCompare(b.id));
  return {snapshot:{...remote,journal,files},conflicts:[...conflicts]};
}
