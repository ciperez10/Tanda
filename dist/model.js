import {newLifts,photographedExercises,activeRate,activeMinutes} from './lift-catalog.js';
import {openExercises} from './open-exercises.js';
import {blockReps,canConfigureSeries,hasBlocks,normalSeries,normalizeBlocks} from './series-blocks.js';
const ORIGINAL = {
  ...newLifts,
  goblet:   { name: 'Sentadilla goblet', gear: 'Mancuerna', muscle: 'Cuádriceps', reps: 10 },
  rdl:      { name: 'Peso muerto rumano', gear: 'Mancuernas', muscle: 'Isquiotibiales', reps: 10 },
  hipthrust:{ name: 'Hip thrust', gear: 'Barra', muscle: 'Glúteos', reps: 12, aliases: 'Elevación de cadera en banco' },
  lunge:    { name: 'Zancadas', gear: 'Mancuernas', muscle: 'Cuádriceps', reps: 10, aliases: 'Zancada con mancuernas' },
  bench:    { name: 'Press de banca', gear: 'Barra', muscle: 'Pecho', reps: 8 },
  row:      { name: 'Remo a una mano', gear: 'Mancuerna', muscle: 'Espalda', reps: 10, aliases: 'Remo unilateral en el banco con mancuernas' },
  shoulder: { name: 'Press de hombros', gear: 'Mancuernas', muscle: 'Hombros', reps: 10, aliases: 'Press militar sentado con mancuernas' },
  curl:     { name: 'Curl de bíceps', gear: 'Mancuernas', muscle: 'Bíceps', reps: 12 },
  pushup:   { name: 'Flexiones', gear: 'Peso corporal', muscle: 'Pecho', reps: 10 },
  pulldown: { name: 'Jalón al pecho', gear: 'Polea', muscle: 'Espalda', reps: 10, aliases: 'Jalón en polea alta' },
  lateral:  { name: 'Elevaciones laterales', gear: 'Mancuernas', muscle: 'Hombros', reps: 12 },
  calf:     { name: 'Elevación de talones', gear: 'Mancuernas', muscle: 'Pantorrillas', reps: 15 },
  ...photographedExercises,
  ...openExercises
};
export const CATALOG = {...ORIGINAL};
export function syncExerciseCatalog(state) {
  for (const code of Object.keys(CATALOG)) delete CATALOG[code];
  Object.assign(CATALOG,ORIGINAL);
  for(const [code,edits] of Object.entries(state.exerciseEdits||{})) CATALOG[code]={...ORIGINAL[code],...edits};
}
export function exerciseDef(item) {
  if(item.definition)return item.definition;
  if(Object.hasOwn(ORIGINAL,item.code))return ORIGINAL[item.code];
  if(Object.hasOwn(CATALOG,item.code))return CATALOG[item.code];
  return {name:typeof item.name==='string'&&item.name.trim()||'Ejercicio guardado',gear:'',muscle:'',reps:10,custom:true};
}
export const isBodyweightExercise = item => /peso corporal/i.test(exerciseDef(item)?.gear||'');
export const ROUTINES = [
  { name: 'Tren inferior', ids: ['goblet', 'rdl', 'hipthrust'] },
  { name: 'Tren superior', ids: ['bench', 'row', 'shoulder', 'curl'] },
  { name: 'Cuerpo completo', ids: ['goblet', 'pushup', 'row', 'rdl'] }
];
import {externalVolume,modeFor} from './loads.js';
export const TYPES = {
  normal: { name: 'Normal', mark: 'N', detail: 'La serie habitual de trabajo.' },
  warm:   { name: 'Calentamiento', mark: 'W', detail: 'Una serie de preparación.' },
  drop:   { name: 'Descendente', mark: 'D', detail: 'La carga baja durante la serie.' },
  fail:   { name: 'Al fallo', mark: 'F', detail: 'Hasta la última repetición posible.' }
};
export const TRACKING = {
  'load-reps': { label: 'Repeticiones y carga', load: true, reps: true },
  reps: { label: 'Solo repeticiones', reps: true },
  load: { label: 'Solo carga', load: true },
  time: { label: 'Tiempo', time: true }
};
export function trackingMode(item) {
  if (Object.hasOwn(TRACKING, item.tracking)) return item.tracking;
  const definition = exerciseDef(item);
  return item.code === 'plank' || definition?.cardio || definition?.timed ? 'time' : 'load-reps';
}
export const uid = () => crypto.randomUUID();
export const num = (n, digits = 1) => new Intl.NumberFormat('es-DO', { maximumFractionDigits: digits }).format(n);
export const plural = (n, one, many) => n === 1 ? one : many;
export function decimal(raw) {
  const val=String(raw).trim().replace(',','.');
  return /^\d+(?:\.\d*)?$/.test(val) && Number.isFinite(Number(val)) ? Number(val) : null;
}
const LB = 0.45359237;
export const inKg = (value, unit) => unit === 'lbs' ? value * LB : value;
export const fromKg = (value, unit) => unit === 'lbs' ? value / LB : value;
export const weightText = (kg, unit) => kg == null ? '' : String(Number(fromKg(kg, unit).toFixed(2)));
export function makeSet(reps, kg = 0, type = 'normal') {
  return { id: uid(), reps, kg, type, done: false };
}
export function makeExercise(code, unit, state) {
  const definition = {...ORIGINAL[code], ...state?.exerciseEdits?.[code]};
  const timedBlock = code==='plank'||definition.cardio||definition.timed;
  const previous=state?.history?.find(workout=>workout.items?.some(item=>item.code===code))?.items.find(item=>item.code===code);
  const loadMode=modeFor(state??{},{code,definition});
  const bodyweight=/peso corporal/i.test(definition.gear||'')&&!['assist','added'].includes(loadMode);
  const tracking=previous?trackingMode(previous):timedBlock?'time':bodyweight?'reps':'load-reps';
  const sets = Array.from({ length: timedBlock&&code!=='plank' ? 1 : 3 }, () => makeSet(definition.reps));
  if (code === 'plank') for (const set of sets) set.targetSeconds = 30;
  const rest=validRest(previous?.rest)?previous.rest:timedBlock&&code!=='plank'?0:90;
  return { id: uid(), code, definition, unit, tracking, rest, group: null, sets };
}
export function makeRoutine(template, unit, state) {
  return { name: template.name, items: template.ids.filter(code => !state?.exerciseEdits?.[code]?.hidden).map(code => makeExercise(code, unit, state)) };
}
export function initialState() {
  return {
    settings: { unit: 'lbs', bodyKg: null },
    routine: makeRoutine(ROUTINES[0], 'lbs'), active: null, history: [],
    habits: [{
      id: 'gym', name: 'Días de gimnasio', type: 'good', color: 'orange', icon: '🏋️',
      view: 'simple', start: dayKey(new Date()), days: [], omitted: [],
      rules: [{ from: dayKey(new Date()), mode: 'weekly', n: 3 }]
    }]
  };
}
export function cleanPlan(items) {
  const copy = structuredClone(items).map(({position,plannedNormalSets,...item}) => ({ ...item, minutes: null, id: uid(), sets: item.sets.map(({rir,began,finished,blockRun,blockMs,...s}) => ({ ...s, id: uid(), done: false })) }));
  tidyGroups(copy);
  return copy;
}

export function exercisePosition(item,items){
  const position=item.position;
  if(Number.isSafeInteger(position?.index)&&Number.isSafeInteger(position?.count)&&position.index>=0&&position.index<position.count)return position;
  const matches=items.filter(row=>row.code===item.code);
  return {index:Math.max(0,matches.indexOf(item)),count:Math.max(1,matches.length)};
}

export function configureBlocks(item, rows, count){
  const blocks=normalizeBlocks(rows);
  if(!TRACKING[trackingMode(item)].reps||!blocks||!Number.isSafeInteger(count)||count<1||count>1000)return false;
  const reps=blockReps(blocks), pending=item.sets.filter(canConfigureSeries), retained=new Set(pending.slice(0,count));
  const base=pending.at(-1)||item.sets.at(-1);
  item.sets=item.sets.filter(set=>!canConfigureSeries(set)||retained.has(set));
  for(let n=retained.size;n<count;n++){
    const added=makeSet(reps,base?.kg??0);
    item.sets.push(added);retained.add(added);
  }
  for(const set of retained){
    set.blocks=blocks.map(block=>({...block}));
    set.reps=reps;
  }
  return true;
}
export function configureTracking(item,mode){
  const tracking=TRACKING[mode];
  const pending=item.sets.filter(canConfigureSeries);
  if(!tracking||!pending.length||mode!==trackingMode(item)&&pending.length!==item.sets.length)return false;
  item.tracking=mode;
  for(const set of pending){
    delete set.blocks;
    if(tracking.reps&&(!Number.isSafeInteger(set.reps)||set.reps<1))set.reps=exerciseDef(item).reps||10;
    if(tracking.load&&!Number.isFinite(set.kg))set.kg=0;
  }
  return true;
}
export function startSession(state, now = Date.now(), plan = state.routine) {
  if (state.active || !plan.items.length) return;
  const items = cleanPlan(plan.items);
  for(const item of items)item.loadMode=modeFor(state,item);
  state.active = {
    id: uid(), templateId:plan.templateId, name:plan.name, items, selected:items[0].id,
    ...(plan!==state.routine?{preservePreparation:true}:{}),
    started: now, ended: null, restEnd: null, restSet: null, hasPhoto: false
  };
}
export function totals(workout,bodyKg) {
  let volume = 0, sets = 0;
  for (const item of workout.items) {
    const weightedReps = trackingMode(item) === 'load-reps';
    for (const set of item.sets) if (set.done) {
      sets++;
      if (weightedReps) volume += externalVolume(set,item.loadMode);
    }
  }
  const ms = Math.max(0, (workout.ended ?? Date.now()) - workout.started - (workout.pausedMs || 0));
  const estimates = workout.items.filter(x => x.sets.some(t => t.done)).map(x => exerciseEnergy(x,bodyKg).kcal);
  const autoKcal = estimates.length && estimates.every(Number.isFinite) ? Math.round(estimates.reduce((a,b)=>a+b,0)) : null;
  const activeKcal = Number.isFinite(workout.manualKcal) && workout.manualKcal >= 0 ? Math.round(workout.manualKcal) : autoKcal;
  return { sets, volume, ms, kcal: activeKcal, activeKcal };
}
export function exerciseEnergy(item,bodyKg) {
  const minutes = activeMinutes(item), rate = activeRate(item.code,exerciseDef(item)?.rate,bodyKg);
  return { minutes, rate, kcal: minutes && rate != null ? minutes * rate : null };
}
export function currentWeight(state,key){
  const latest=Object.keys(state.weights||{}).filter(k=>k<=key&&Number.isFinite(state.weights[k])&&state.weights[k]>0).sort().at(-1);
  if(latest)return state.weights[latest];
  const profile=state.profile?.from<=key?state.profile:(state.profileVersions||[]).filter(p=>p.from<=key).at(-1);
  return profile?.weightKg??null;
}
export function finishSession(state, id) {
  const a = state.active;
  if (!a || a.id !== id || a.ended == null) return;
  const metrics = totals(a,currentWeight(state,dayKey(new Date(a.ended)))??state.settings?.bodyKg);
  if (!metrics.sets) return;
  const record = {
    id: a.id, name: a.name.trim() || 'Mi entrenamiento', started: a.started, ended: a.ended,
    day: dayKey(new Date(a.ended)), bodyKg: currentWeight(state,dayKey(new Date(a.ended))), ...metrics, hasPhoto: a.hasPhoto,
    ...(a.templateId?{templateId:a.templateId}:{}),
    items: a.items.map(item => ({...item, position:exercisePosition(item,a.items),
      plannedNormalSets:item.sets.filter(normalSeries).length,
      sets:item.sets.filter(set=>set.done)})).filter(item=>item.sets.length)
  };
  if (Number.isFinite(a.manualKcal) && a.manualKcal >= 0) record.kcalSource = 'manual';
  state.history.unshift(record);
  const gym = state.habits.find(h => h.id === 'gym');
  if (gym) gym.omitted = (gym.omitted || []).filter(d => d !== record.day);
  state.active=null;
  if(a.preservePreparation)return;
  if(a.templateId){
    const template=state.savedRoutines?.find(r=>r.id===a.templateId);
    if(template)state.routine={name:template.name,templateId:template.id,items:cleanPlan(template.items)};
    return;
  }
  const next = cleanPlan(!a.todayOverrides?a.items:a.items.map(item=>({...item,sets:item.sets.map(set=>{
    const original=a.todayOverrides[set.id];
    if(!original)return set;
    return {...set,kg:set.kg===original.appliedKg?original.kg:set.kg,reps:!hasBlocks(set)&&set.reps===original.appliedReps?original.reps:set.reps};
  })}))).filter(x => !state.exerciseEdits?.[x.code]?.hidden);
  for (const x of next) x.definition = {...ORIGINAL[x.code], ...state.exerciseEdits?.[x.code]};
  tidyGroups(next);
  state.routine = { name: record.name, items: next };
}
export function grouped(items) {
  const result = [];
  for (const item of items) {
    const last = result[result.length - 1];
    if (item.group && last?.[0].group === item.group) last.push(item);
    else result.push([item]);
  }
  return result;
}
const validRest = seconds => Number.isInteger(seconds) && seconds >= 0 && seconds <= 3600;
const initialRest = item => validRest(item?.rest) ? item.rest : 90;
export function roundRest(members) {
  // Older routines used the last exercise's timer to finish a round.
  return members.find(item => validRest(item.roundRest))?.roundRest ?? initialRest(members.at(-1));
}
export function tidyGroups(items) {
  const groups = new Map();
  for (const item of items) {
    if (!item.group) { delete item.roundRest; continue; }
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group).push(item);
  }
  for (const members of groups.values()) {
    if (members.length < 2) {
      members[0].group = null;
      delete members[0].roundRest;
      continue;
    }
    const seconds = roundRest(members);
    for (const member of members) member.roundRest = seconds;
  }
}
export function setGroup(plan, anchorId, ids, seconds) {
  const chosen = plan.items.filter(x => ids.includes(x.id));
  const anchor = plan.items.find(x => x.id === anchorId);
  if (chosen.length < 2 || chosen.length !== ids.length || anchorId && !anchor) return false;
  const old = anchor?.group;
  if (anchor && !old && !chosen.includes(anchor)) return false;
  const rest = seconds === undefined
    ? old ? roundRest(plan.items.filter(item => item.group === old)) : initialRest(chosen.at(-1))
    : seconds;
  if (!validRest(rest)) return false;
  tidyGroups(plan.items);
  const group = old || uid();
  const first = plan.items.findIndex(x => chosen.includes(x));
  if (old) for (const x of plan.items) if (x.group === old) x.group = null;
  for (const x of chosen) {
    x.group = group;
    x.roundRest = rest;
  }
  const before = plan.items.slice(0, first);
  const after = plan.items.slice(first).filter(x => x.group !== group);
  plan.items = [...before, ...chosen, ...after];
  // A moved partner can divide another group. Keep its remaining partners together.
  const seen = new Set();
  plan.items = plan.items.flatMap(x => {
    if (!x.group) return [x];
    if (seen.has(x.group)) return [];
    seen.add(x.group);
    return plan.items.filter(y => y.group === x.group);
  });
  tidyGroups(plan.items);
  return true;
}
export function moveBlock(plan, id, delta, withinGroup = false) {
  const blocks = grouped(plan.items);
  const groupIndex = blocks.findIndex(block => block.some(x => x.id === id));
  if (groupIndex < 0) return false;
  const list = withinGroup ? blocks[groupIndex] : blocks;
  const index = withinGroup ? list.findIndex(item => item.id === id) : groupIndex;
  const target = index + delta;
  if (!list[target] || target === index) return false;
  if (withinGroup) {
    const seconds = roundRest(list);
    for (const member of list) member.roundRest = seconds;
  }
  [list[index], list[target]] = [list[target], list[index]];
  plan.items = blocks.flat();
  return true;
}
export function runningSeries(workout) {
  for (const item of workout.items) {
    const set = item.sets.find(s => !s.done && Number.isFinite(s.began));
    if (set) return { item, set };
  }
  return null;
}
export function beginSeries(workout,set,now=Date.now()){
  const running=runningSeries(workout), blocks=hasBlocks(set);
  if(set.done||running&&(running.set!==set||!blocks||Number.isFinite(set.blockRun?.began)))return false;
  if(blocks&&workout.restEnd>now)return false;
  if(blocks){
    set.blockRun??={index:0,ms:0};
    set.blockRun.began=now;
  }
  set.began??=now;
  workout.restEnd=null;workout.restSet=null;
  return true;
}
export function clearSeriesTiming(workout,set){
  delete set.began;delete set.finished;delete set.blockRun;delete set.blockMs;
  if(workout.restSet===set.id){workout.restEnd=null;workout.restSet=null;}
}
export function completeBlock(workout,item,set,index,now=Date.now()){
  const current=set.blockRun;
  if(!hasBlocks(set)||set.done||!current||current.index!==index||!Number.isFinite(current.began)||current.began>now)return false;
  const ms=current.ms+now-current.began;
  if(index===set.blocks.length-1){
    if(!toggleSet(workout,item,set,now))return false;
    set.blockMs=ms;delete set.blockRun;
  }else{
    const rest=set.blocks[index].rest;
    set.blockRun={index:index+1,ms};
    workout.restEnd=rest?now+rest*1000:null;
    workout.restSet=workout.restEnd?set.id:null;
  }
  return true;
}
export function toggleSet(a, item, set, now = Date.now()) {
  if (!set.done) {
    const tracking = TRACKING[trackingMode(item)];
    if (tracking.reps && (!Number.isSafeInteger(set.reps) || set.reps < 1)) return false;
    if (tracking.load && (!Number.isFinite(set.kg) || set.kg < 0)) return false;
    if (tracking.time && (!Number.isFinite(set.began) || set.began >= now)) return false;
    if (!tracking.load) set.kg = 0;
  }
  set.done = !set.done;
  if (!set.done) {
    clearSeriesTiming(a,set);
    return true;
  }
  set.finished=now;
  let rest = item.rest;
  const partners = item.group ? a.items.filter(x => x.group === item.group) : [];
  if (partners.length > 1) {
    const at = partners.indexOf(item);
    const completed = item.sets.filter(s => s.done).length;
    const next = [...partners.slice(at + 1), ...partners.slice(0, at)].find(x => x.sets.some(s => !s.done) && x.sets.filter(s => s.done).length < completed);
    if (next) { a.selected = next.id; a.restEnd = null; a.restSet = null; return true; }
    const firstPending = partners.find(x => x.sets.some(s => !s.done));
    if (firstPending) a.selected = firstPending.id;
    rest = roundRest(partners);
  }
  a.restEnd = rest ? now + rest * 1000 : null;
  a.restSet = a.restEnd ? set.id : null;
  return true;
}
export function recordedSetSeconds(set) {
  const {recordedSeconds,began,finished}=set;
  if(Number.isFinite(recordedSeconds)&&recordedSeconds>=1)return recordedSeconds;
  if(Number.isFinite(began)&&Number.isFinite(finished)&&finished-began>=1000)return (finished-began)/1000;
  return null;
}
export function clock(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = n => String(n).padStart(2, '0');
  const h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60;
  return (h ? h + ':' : '') + pad(m) + ':' + pad(total % 60);
}
export function duration(ms) {
  const sec = Math.floor(ms / 1000);
  if (sec < 60) return sec + ' s';
  const min = Math.floor(sec / 60);
  return min < 60 ? min + ' min' : Math.floor(min / 60) + ' h ' + min % 60 + ' min';
}
export const shortDate = d => new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'short' }).format(d);
export const fullDate = d => new Intl.DateTimeFormat('es-DO', { day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(d);
export const dayKey = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
export const parseDay = key => new Date(key + 'T12:00:00');
export function addDays(d, days) { const a = new Date(d); a.setDate(a.getDate() + days); return a; }
export function weekStart(d) { return addDays(d, -((d.getDay() + 6) % 7)); }
export const dayNumber = key => Date.parse(key + 'T00:00:00Z') / 86400000;
export const countWeek = (dates, start) => {
  const first = dayKey(start), last = dayKey(addDays(start, 6));
  return dates.filter(d => d >= first && d <= last).length;
};
