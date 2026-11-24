import {initialState} from './model.js';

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
  function dates(before,mine,theirs) {
    const a=new Set(before), l=new Set(mine), r=new Set(theirs);
    return [...new Set([...r,...l,...a])].filter(key=>l.has(key)===a.has(key)?r.has(key):l.has(key)).sort();
  }
  function habit(before,mine,theirs) {
    const section='hábitos';
    return fields(before,mine,theirs,section,{
      days:(a,l,r)=>mine.type==='task'||theirs.type==='task'?choose(a,l,r,section):dates(a,l,r),
      omitted:dates,
      start:(a,l,r)=>!before&&mine.id==='gym'?[l,r].sort()[0]:choose(a,l,r,section),
      rules:(a,l,r)=>rows(a,l,r,section,{key:dateOf}).sort(chronological)
    });
  }
  function mergeWater(before,mine,theirs) {
    const water = value => ({total:value?.water??null,last:value?.waterLast});
    const a=water(before), l=water(mine), r=water(theirs);
    const added = value => value.last?.id&&value.last.before===a.total&&value.last.after===value.total&&
      value.last.ml>0&&value.total===(a.total??0)+value.last.ml;
    if(added(l)&&added(r)&&l.last.id!==r.last.id){
      const total=r.total+l.last.ml;
      return {total,last:{...l.last,before:r.total,after:total}};
    }
    return choose(a,l,r,'agua');
  }
  function mealDay(before,mine,theirs) {
    const entries=rows(before?.entries,mine.entries,theirs.entries,'comidas');
    const water=mergeWater(before,mine,theirs);
    const under=(day)=>sameData(entries,day.entries);
    const complete=under(mine)&&under(theirs)?choose(!!before?.complete,!!mine.complete,!!theirs.complete,'comidas'):
      under(mine)?!!mine.complete:under(theirs)&&!!theirs.complete;
    return fields(before,mine,theirs,'comidas',{
      entries:()=>entries,complete:()=>complete,water:()=>water.total,waterLast:()=>water.last
    });
  }
  function food(before,mine,theirs) {
    return fields(before,mine,theirs,'comidas',{
      foods:(a,l,r)=>rows(a,l,r,'alimentos'),
      meals:(a,l,r)=>rows(a,l,r,'combinaciones'),
      days:(a,l,r)=>mergeMap(a,l,r,(old,left,right)=>choose(old,left,right,'comidas',mealDay))
    });
  }
  const original=base?.journal;
  const mine=local.journal, theirs=remote.journal;
  const defaults=original?null:initialState();
  function routine(before,left,right) {
    const compare=(a,b)=>sameData(planContent(a),planContent(b));
    if(!original){
      const initial=planContent(defaults.routine);
      const empty = plan => {
        const {templateId,...content}=planContent(plan);
        return (!templateId||templateId==='base-0')&&sameData(content,initial);
      };
      if(empty(left))return right;
      if(empty(right))return left;
    }
    return choose(before,left,right,'rutina en uso',null,compare);
  }
  const journal=fields(original,mine,theirs,'ajustes',{
    settings:(a,l,r)=>fields(a??defaults?.settings,l,r,'ajustes'),
    routine,
    active:(a,l,r)=>choose(a??null,l??null,r??null,'entrenamiento en curso'),
    history:(a,l,r)=>rows(a,l,r,'entrenamientos').sort((p,q)=>q.day.localeCompare(p.day)||(q.ended??0)-(p.ended??0)),
    habits:(a,l,r)=>rows(a,l,r,'hábitos',{combine:habit}),
    food:(a,l,r)=>choose(a,l,r,'comidas',food),
    savedRoutines:(a,l,r)=>rows(a,l,r,'rutinas guardadas',{equal:(p,q)=>sameData(planContent(p),planContent(q))}),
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
  // A completed session and its in-progress copy share an ID.
  if(journal.active&&journal.history.some(item=>item.id===journal.active.id))journal.active=null;

  const files=rows(base?.files,local.files,remote.files,'fotos y vídeos');
  const knownFiles=byKey(files,idOf);
  const previous=byKey(remote.files,idOf), device=byKey(local.files,idOf);
  const referenced=[
    ...journal.history.filter(item=>item.hasPhoto).map(item=>item.id),
    ...(journal.active?.hasPhoto?[journal.active.id]:[]),
    ...Object.values(journal.weightPhotos??{}),
    ...Object.values(journal.exerciseEdits??{}).map(item=>item.media?.id),
    ...[journal.routine,journal.active,...journal.history,...(journal.savedRoutines??[])]
      .flatMap(plan=>(plan?.items??[]).map(item=>item.definition?.media?.id))
  ];
  for(const id of new Set(referenced)){
    const attachment=valueAt(previous,id)??valueAt(device,id);
    if(!Object.hasOwn(knownFiles,id)&&attachment)files.push(attachment);
  }
  files.sort((a,b)=>a.id.localeCompare(b.id));
  return {snapshot:{...remote,journal,files},conflicts:[...conflicts]};
}
