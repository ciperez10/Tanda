import {harder,modeFor,nextLoad} from './loads.js';
import {exerciseDef,trackingMode} from './model.js';
import {exerciseHistory,trainingSetup} from './trends.js';
import {normalSeries as normal} from './series-blocks.js';

// Working ranges and checks for Tanda's double progression.
// https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/
// https://doi.org/10.7717/peerj.14142
const ranges = {general:[8,12],strength:[4,8],muscle:[8,12]};
const sameLoad = (a,b) => Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<0.00001;
const sameSetup = (a,b) => a && b && a.group===b.group &&
  (a.rest==null || b.rest==null || a.rest===b.rest);
const hasReserve = set => Number.isInteger(set.rir) && set.rir>=0 && set.rir<=4;
const nearLimit = sets => sets.some(set=>hasReserve(set)&&set.rir<2);
const target = set => ({kg:set.kg,reps:set.reps});
const guidance = (title,reason,targets=[]) => ({title,reason,targets});

function repRange(state,code){
  const focus=state.strengthTraining?.[code]?.focus;
  const [low,high]=Object.hasOwn(ranges,focus)?ranges[focus]:ranges.general;
  const reps=state.strengthGoals?.[code]?.reps;
  const ceiling=Number.isSafeInteger(reps)&&reps>0?reps:high;
  return {floor:Math.min(low,ceiling),ceiling};
}

export function exerciseRecommendation(state,item,{history,workout}={}) {
  if(trackingMode(item)!=='load-reps')return null;
  const planned=item.sets.filter(normal);
  if(!planned.length)return null;
  const {code}=item, mode=workout?item.loadMode||'standard':modeFor(state,item);
  const preference=state.strengthTraining?.[code]||{}, goal=state.strengthGoals?.[code];
  const {floor,ceiling}=repRange(state,code);
  const rows=history??exerciseHistory(state,code,mode,'load-reps');
  const last=workout?rows.find(row=>row.id===workout.id):rows.at(-1);
  if(!last)return null;
  const recent=last.sets.filter(normal);
  const plan=workout?.items??(state.active?.items?.includes(item)?state.active.items:state.routine?.items)??[item];
  if(!sameSetup(last.setup,trainingSetup(item,plan))){
    return guidance('Mantén tu plan','Establece una referencia con esta combinación de ejercicios y descansos.');
  }
  if(recent.length!==planned.length){
    return guidance('Mantén tus series',`La última sesión tiene ${recent.length} series normales. Tu plan tiene ${planned.length}.`);
  }
  const bodyweight=mode==='assist'||mode==='added'||/peso corporal/i.test(exerciseDef(item)?.gear||'');
  const valid=set=>Number.isFinite(set.kg)&&(set.kg>0||(bodyweight&&set.kg===0))&&Number.isSafeInteger(set.reps)&&set.reps>0;
  if(!recent.every(valid)){
    return guidance('Completa el registro','Anota la carga y las repeticiones de cada serie normal.');
  }
  const targets=recent.map(target), kg=recent[0].kg;
  const uniform=sets=>sets.every(set=>sameLoad(set.kg,sets[0].kg));
  if(!uniform(recent)||!uniform(planned)){
    return guidance('Mantén la distribución','Compara por separado las series que haces con cargas distintas.');
  }
  if((!workout || mode===(preference.loadMode||'standard'))&&preference.loads?.length&&
      !preference.loads.some(load=>sameLoad(load,kg))){
    return guidance('Revisa los pesos disponibles','La carga registrada queda fuera de tu lista de equipo.');
  }
  if(nearLimit(recent)){
    const easier=recent.map(set=>({...target(set),reps:hasReserve(set)?Math.max(1,set.reps-Math.max(0,2-set.rir)):set.reps}));
    return guidance('Deja 2 rep. en reserva','Alguna serie quedó cerca del límite. Termina cada serie cuando todavía puedas hacer unas 2 repeticiones con buena técnica.',easier);
  }
  const repeat=reason=>guidance('Repite la carga',reason,targets);
  const previous=rows.findLast(row=>row.day<last.day), before=previous?.sets.filter(normal);
  if(before?.length!==recent.length||!sameSetup(previous.setup,last.setup)||
      !before.every(set=>valid(set)&&sameLoad(set.kg,kg))){
    return repeat('Completa otra sesión con la misma carga y anota cuántas repeticiones te quedaban al terminar.');
  }
  if(recent.some((set,index)=>set.reps<before[index].reps)){
    return repeat('Alguna serie bajó en repeticiones. Repite este nivel y anota cómo te sientes.');
  }
  const lastSet=recent.at(-1), priorLast=before.at(-1);
  if(!hasReserve(lastSet))return repeat('Anota cuántas repeticiones te quedaban en la última serie.');
  const extra=recent.findLastIndex(set=>set.reps<ceiling&&hasReserve(set)&&set.rir>=3);
  if(extra>=0){
    targets[extra].reps++;
    return guidance('Suma 1 repetición',`Te quedaban ${recent[extra].rir===4?'al menos 4':recent[extra].rir} repeticiones en la serie ${extra+1}. Prueba una más allí con la misma carga.`,targets);
  }
  if(recent.some(set=>set.reps<ceiling))return repeat('Consolida estas repeticiones hasta que te queden unas 3 en reserva.');
  if(Number.isFinite(goal?.kg)&&!harder(goal.kg,kg,mode))return repeat('Ya alcanzaste tu objetivo de carga y repeticiones.');
  if(before.some(set=>set.reps<ceiling)||!hasReserve(priorLast)||nearLimit(before)){
    return repeat('Repite el objetivo en otra sesión y anota el esfuerzo de la última serie.');
  }
  if(kg===0)return repeat('Completaste el objetivo con tu peso corporal. Consolida esta variante.');
  if(workout&&mode!==(preference.loadMode||'standard')){
    return repeat('Revisa la forma de registrar esta carga antes de cambiarla.');
  }
  if(!preference.loads?.length&&!(preference.incrementKg>0)){
    return repeat('Indica el incremento que ofrece tu equipo para calcular el siguiente peso.');
  }
  const next=nextLoad(kg,preference,true,mode);
  if(next==null||(Number.isFinite(goal?.kg)&&harder(next,goal.kg,mode))){
    return repeat('El siguiente salto de tu equipo supera el incremento previsto o tu objetivo.');
  }
  const reps=Math.max(floor,ceiling-2);
  return guidance(mode==='assist'?'Reduce la asistencia':'Prueba más carga',
    'Alcanzaste el objetivo en todas las series de dos sesiones, con margen al terminar.',
    recent.map(()=>({kg:next,reps})));
}

export const latestWorkSet = item => item.sets.findLast(set=>normal(set)&&set.done);

export function todayRecommendation(state,item,history){
  if(trackingMode(item)!=='load-reps')return null;
  const last=latestWorkSet(item);
  if(!last)return exerciseRecommendation(state,item,{history});
  const work=item.sets.filter(normal), index=work.indexOf(last), next=work[index+1];
  if(!next||next.done||next.began!=null||!hasReserve(last)||!sameLoad(next.kg,last.kg)||next.reps!==last.reps)return null;
  const {ceiling}=repRange(state,item.code);
  const reps=last.rir<=1?Math.max(1,last.reps-1):last.rir===4?Math.min(ceiling,last.reps+1):last.reps;
  if(reps===next.reps||(last.rir===4&&reps<last.reps))return null;
  const targets=work.map(target);
  targets[index+1].reps=reps;
  return guidance(reps<last.reps?'Deja 2 rep. en reserva':'Prueba 1 repetición más',
    `Para la siguiente serie, mantén la carga y apunta a ${reps} rep. Termina con unas 2 en reserva.`,targets);
}

export function recommendationChanges(item,advice){
  const work=item.sets.filter(normal);
  if(advice?.targets.length!==work.length)return [];
  return work.map((set,index)=>({set,target:advice.targets[index]})).filter(({set,target})=>
    !set.done&&set.began==null&&(!sameLoad(set.kg,target.kg)||set.reps!==target.reps));
}

export const recommendationKey = changes => JSON.stringify(changes.map(({set,target})=>[set.id,target.kg,target.reps]));

export function useForToday(state,item,expected){
  const changes=recommendationChanges(item,todayRecommendation(state,item));
  if(recommendationKey(changes)!==expected)return 0;
  for(const {set,target} of changes)writeToday(state.active,set,target);
  return changes.length;
}

function writeToday(active,set,advice){
  if(!active.templateId){
    const originals=active.todayOverrides??={};
    const previous=originals[set.id];
    originals[set.id]={
      kg:previous && previous.appliedKg===set.kg?previous.kg:set.kg,
      reps:previous && previous.appliedReps===set.reps?previous.reps:set.reps,
      appliedKg:advice.kg,appliedReps:advice.reps
    };
  }
  set.kg=advice.kg;
  set.reps=advice.reps;
}

export function recordReserve(item,set,rir){
  if(trackingMode(item)!=='load-reps'||!normal(set)||!set.done||set.rir!=null||!hasReserve({rir}))return false;
  set.rir=rir;
  return true;
}

export function undoReserve(active,item,set){
  delete set.rir;
  const change=active.reserveChanges?.[set.id];
  if(!change)return;
  const target=item.sets.find(t=>t.id===change.target);
  if(target && !target.done && normal(target) && target.kg===change.kg && target.reps===change.reps){
    writeToday(active,target,change.before);
  }
  delete active.reserveChanges[set.id];
}
