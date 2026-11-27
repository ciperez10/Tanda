import {harder,modeFor,nextLoad,sameLoad} from './loads.js';
import {dayKey,dayNumber,exerciseDef,exercisePosition,isBodyweightExercise,plural,recordedSetSeconds,runningSeries,TRACKING,trackingMode} from './model.js';
import {exerciseHistory,sameTrainingSetup,trainingSetup} from './trends.js';
import {hasBlocks,hasReserve,matchesPlannedSeries,normalSeries as normal} from './series-blocks.js';

// Working ranges and checks for Tanda's double progression.
// https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823/
// https://doi.org/10.7717/peerj.14142
const ranges = {general:[8,12],strength:[4,8],muscle:[8,12]};
const referenceDays = 28;
const nearLimit = sets => sets.some(set=>hasReserve(set)&&set.rir<2);
const target = (set,withLoad) => withLoad?{kg:set.kg,reps:set.reps}:{reps:set.reps};
const guidance = (title,reason,targets=[]) => ({title,reason,targets});
const uniformLoad = sets => sets.every(set=>sameLoad(set.kg,sets[0].kg));
const sameLoads = (a,b) => a.length===b.length&&a.every((set,index)=>sameLoad(set.kg,b[index].kg));

function repRange(state,item){
  const focus=state.strengthTraining?.[item.code]?.focus;
  if(Object.hasOwn(ranges,focus))return ranges[focus];
  const reps=exerciseDef(item).reps;
  if(reps>12)return [Math.max(8,reps-3),reps];
  if(reps>=4&&reps<=6)return ranges.strength;
  return ranges.general;
}

function exercisePlan(state,item,workout){
  return workout?.items??(state.active?.items?.includes(item)?state.active.items:state.routine?.items)??[item];
}

export function recommendationHistory(state,item,workout){
  const mode=workout?item.loadMode||'standard':modeFor(state,item);
  const position=exercisePosition(item,exercisePlan(state,item,workout));
  return exerciseHistory(state,item.code,mode,trackingMode(item),position);
}

function plannedSeriesForRecord(state,item,workout,setup,mode){
  const matches=plan=>workout.templateId?
    (plan.templateId??plan.id)===workout.templateId:!!workout.name&&plan.name===workout.name;
  const saved=state.savedRoutines?.filter(matches)??[];
  const plan=state.routine&&matches(state.routine)?state.routine:saved.length===1?saved[0]:null;
  if(!plan)return null;
  const position=exercisePosition(item,workout.items);
  const match=plan.items.find(row=>{
    if(row.code!==item.code||trackingMode(row)!==trackingMode(item)||modeFor(state,row)!==mode)return false;
    const slot=exercisePosition(row,plan.items);
    return slot.index===position.index&&slot.count===position.count;
  });
  return match&&sameTrainingSetup(setup,trainingSetup(match,plan.items),{upcoming:true})?match.sets.filter(normal).length:null;
}

export function exerciseRecommendation(state,item,{history,workout,day=workout?.day??dayKey(new Date())}={}) {
  const tracking=trackingMode(item), withLoad=TRACKING[tracking].load;
  if(tracking==='load')return null;
  const {code}=item, mode=workout?item.loadMode||'standard':modeFor(state,item);
  const rows=history??recommendationHistory(state,item,workout);
  const last=workout?rows.find(row=>row.id===workout.id):rows.findLast(row=>row.day<=day);
  if(!last)return null;
  if(tracking==='time'){
    return last.sets.some(set=>normal(set)&&recordedSetSeconds(set)==null)
      ?guidance('Registra el tiempo','Cronometra la próxima serie para tener una duración real que comparar.')
      :null;
  }
  const planned=item.sets.filter(normal);
  const bodyweight=mode==='assist'||mode==='added'||isBodyweightExercise(item);
  const validLoad=set=>Number.isFinite(set.kg)&&(set.kg>0||bodyweight&&set.kg===0);
  if(!planned.length){
    const blocks=last.sets.filter(hasBlocks);
    if(!item.sets.some(hasBlocks)||!blocks.length)return null;
    if(withLoad&&blocks.some(set=>!validLoad(set))){
      return guidance('Registra la carga','Anota el peso usado, incluida la barra si corresponde. Repite las mismas repeticiones y pausas para comparar.');
    }
    return guidance('Repite los bloques','Mantén las repeticiones y las pausas de cada bloque para comparar el esfuerzo.');
  }
  const preference=state.strengthTraining?.[code]||{}, goal=state.strengthGoals?.[code];
  const [floor,ceiling]=repRange(state,item);
  const recent=last.sets.filter(normal);
  if(!recent.length){
    return guidance('Falta una serie de trabajo','Registra una serie completa para comparar tu progreso.');
  }
  const plan=exercisePlan(state,item,workout);
  if(!sameTrainingSetup(last.setup,trainingSetup(item,plan),{upcoming:true})){
    return guidance('Mantén tu plan','Registra una sesión comparable con el descanso previsto para tener una referencia.');
  }
  if(!matchesPlannedSeries(last,recent.length)){
    const work=plural(recent.length,'serie de trabajo','series de trabajo');
    return guidance('Revisa las series',`Registraste ${recent.length} ${work}. El plan indicaba ${last.plannedNormalSets}.`);
  }
  const expected=workout?(plannedSeriesForRecord(state,item,workout,last.setup,mode)??last.plannedNormalSets):planned.length;
  if(expected!=null&&recent.length!==expected){
    return guidance('Mantén tus series',`La última sesión tuvo ${recent.length} ${plural(recent.length,'serie de trabajo','series de trabajo')}. Tu plan indica ${expected}.`);
  }
  const valid=set=>Number.isSafeInteger(set.reps)&&set.reps>0&&(!withLoad||validLoad(set));
  if(!recent.every(valid)){
    return guidance('Completa el registro',withLoad?'Anota la carga y las repeticiones de cada serie normal.':'Anota las repeticiones de cada serie normal.');
  }
  const gap=dayNumber(day)-dayNumber(last.day);
  if(gap>referenceDays){
    return guidance('Retoma con margen',`Han pasado ${gap} días desde el último registro. Empieza con una carga que te deje unas 3 repeticiones en reserva y toma una nueva referencia.`);
  }
  const targets=recent.map(set=>target(set,withLoad)), kg=recent[0].kg;
  const mixed=withLoad&&!uniformLoad(recent);
  if(withLoad&&!uniformLoad(planned)&&!sameLoads(planned,recent)){
    return guidance('Mantén la distribución','Tu plan tiene cargas distintas de las registradas. Completa otra sesión con esta distribución para compararlas.');
  }
  if(withLoad&&(!workout || mode===(preference.loadMode||'standard'))&&preference.loads?.length&&
      recent.some(set=>!preference.loads.some(load=>sameLoad(load,set.kg)))){
    return guidance('Revisa los pesos disponibles','La carga registrada queda fuera de tu lista de equipo.');
  }
  if(nearLimit(recent)){
    const easier=recent.map(set=>{
      const reps=hasReserve(set)?Math.max(1,set.reps-Math.max(0,2-set.rir)):set.reps;
      return {...target(set,withLoad),reps};
    });
    return guidance('Deja 2 rep. en reserva','Alguna serie quedó cerca del límite. Termina cada serie cuando todavía puedas hacer unas 2 repeticiones con buena técnica.',expected==null?[]:easier);
  }
  const repeat=reason=>guidance(withLoad&&kg!==0?'Repite la carga':'Repite las series',reason,expected==null?[]:targets);
  const lastSet=recent.at(-1), firstReps=recent[0].reps;
  const drop=firstReps-lastSet.reps;
  if(!mixed&&drop>=Math.max(2,firstReps/4)&&!hasReserve(lastSet)){
    return repeat(`Las repeticiones bajaron de ${firstReps} a ${lastSet.reps}. Deja tiempo para recuperarte ${item.group?'tras cada ronda':'entre series'} y anota la reserva al final.`);
  }
  if(expected==null)return repeat('Confirma las series previstas en la preparación para comparar este registro.');
  const earliest=dayNumber(last.day)-referenceDays;
  const previous=rows.findLast(row=>{
    if(row.day>=last.day||dayNumber(row.day)<earliest||!sameTrainingSetup(row.setup,last.setup))return false;
    const sets=row.sets.filter(normal);
    return sets.length===recent.length&&matchesPlannedSeries(row,sets.length)&&sets.every(valid)&&(!withLoad||sameLoads(sets,recent));
  });
  const before=previous?.sets.filter(normal);
  if(before&&recent.some((set,index)=>set.reps<before[index].reps)){
    return repeat('Alguna serie bajó en repeticiones. Repite este nivel y anota cómo te sientes.');
  }
  if(mixed&&!before)return repeat('Repite esta distribución de cargas para tener una referencia comparable.');
  const extra=recent.findLastIndex(set=>set.reps<ceiling&&hasReserve(set)&&set.rir>=3);
  if(extra>=0){
    targets[extra].reps++;
    return guidance('Suma 1 repetición',`Te quedaban ${recent[extra].rir===4?'al menos 4':recent[extra].rir} repeticiones en la serie ${extra+1}. Prueba ${targets[extra].reps} ${withLoad?'con la misma carga':'con la misma técnica'}.`,targets);
  }
  if(!before)return repeat('Repite en las mismas condiciones y anota cuántas repeticiones te quedaban al terminar.');
  if(!hasReserve(lastSet))return repeat(lastSet.reps<ceiling?
    'Si en la última serie te quedan unas 3 repeticiones, prueba una más allí. Anota el esfuerzo.' :
    'Anota cuántas repeticiones te quedaban en la última serie para decidir el próximo paso.');
  if(recent.some(set=>set.reps<ceiling))return repeat('Consolida estas repeticiones hasta que te queden unas 3 en reserva.');
  if(!withLoad)return repeat('Consolida estas repeticiones con el mismo recorrido y la misma técnica.');
  if(mixed)return repeat('Consolida el rango con la distribución de cargas que vienes usando.');
  if(Number.isFinite(goal?.kg)&&!harder(goal.kg,kg,mode)){
    return repeat(lastSet.reps>=goal.reps?'Ya alcanzaste tu marca objetivo. Consolida estas series.':'Ya usas la carga de tu marca objetivo. Consolida las repeticiones.');
  }
  if(before.some(set=>set.reps<ceiling)||!hasReserve(before.at(-1))||nearLimit(before)){
    return repeat('Repite el objetivo en otra sesión y anota el esfuerzo de la última serie.');
  }
  if(kg===0)return repeat('Ya completas el rango con tu peso corporal. Puedes preparar una variante más difícil cuando repitas estas series con buena técnica.');
  if(workout&&preference.loadMode&&mode!==preference.loadMode){
    return repeat('Revisa la forma de registrar esta carga antes de cambiarla.');
  }
  const observed=rows.filter(row=>row.day>=last.day?row===last:dayNumber(row.day)>=earliest&&sameTrainingSetup(row.setup,last.setup))
    .flatMap(row=>row.sets.filter(set=>normal(set)&&valid(set)).map(set=>set.kg));
  const limits=preference.loads?.length||preference.incrementKg>0?preference:{loads:observed};
  const next=nextLoad(kg,limits,true,mode);
  if(Number.isFinite(goal?.kg)&&next!=null&&harder(next,goal.kg,mode)){
    return repeat('El siguiente peso disponible supera tu marca objetivo. Consolida estas series.');
  }
  if(next==null){
    const extra=recent.findLastIndex(set=>set.reps<ceiling+2&&hasReserve(set)&&set.rir>=3);
    if(extra<0)return repeat('Mantén la carga. Tanda usará un incremento pequeño cuando haya uno en tus registros comparables.');
    targets[extra].reps++;
    return guidance('Suma 1 repetición',`El equipo no ofrece un aumento pequeño. Prueba ${targets[extra].reps} repeticiones en la serie ${extra+1} con la carga actual.`,targets);
  }
  const reps=Math.max(floor,ceiling-2);
  return guidance(mode==='assist'?'Reduce la asistencia':'Prueba más carga',
    'Alcanzaste el objetivo en todas las series de dos sesiones, con margen al terminar.',
    recent.map(()=>({kg:next,reps})));
}

export const latestWorkSet = item => item.sets.findLast(set=>normal(set)&&set.done);

export function pendingFinalReserve(active){
  if(!active||active.ended!=null||runningSeries(active))return null;
  let latest=null;
  for(const item of active.items)for(const set of item.sets){
    if(set.done&&Number.isFinite(set.finished)&&set.finished>=(latest?.set.finished??-Infinity))latest={item,set};
  }
  if(!latest)return null;
  const {item,set}=latest;
  if(!TRACKING[trackingMode(item)].reps||!normal(set)||set.rir!=null||item.sets.some(row=>normal(row)&&!row.done))return null;
  return latest;
}

export function todayRecommendation(state,item,history){
  const tracking=TRACKING[trackingMode(item)];
  if(!tracking.reps){
    return tracking.time&&!item.sets.some(set=>set.done)?exerciseRecommendation(state,item,{history}):null;
  }
  const last=latestWorkSet(item);
  if(!last)return exerciseRecommendation(state,item,{history});
  const work=item.sets.filter(normal), index=work.indexOf(last), next=work[index+1];
  if(!next||next.done||next.began!=null||!hasReserve(last)||tracking.load&&!sameLoad(next.kg,last.kg)||next.reps!==last.reps)return null;
  const [,ceiling]=repRange(state,item);
  const reps=last.rir<=1?Math.max(1,last.reps-1):last.rir===4?Math.min(ceiling,last.reps+1):last.reps;
  if(reps===next.reps||(last.rir===4&&reps<last.reps))return null;
  const targets=work.map(set=>target(set,tracking.load));
  targets[index+1].reps=reps;
  return guidance(reps<last.reps?'Deja 2 rep. en reserva':'Prueba 1 repetición más',
    `Para la siguiente serie, ${tracking.load?'mantén la carga y ':''}apunta a ${reps} rep. Termina con unas 2 en reserva.`,targets);
}

export function recommendationChanges(item,advice){
  const work=item.sets.filter(normal);
  if(advice?.targets.length!==work.length)return [];
  const withLoad=TRACKING[trackingMode(item)].load;
  return work.map((set,index)=>({set,target:advice.targets[index]})).filter(({set,target})=>
    !set.done&&set.began==null&&(withLoad&&!sameLoad(set.kg,target.kg)||set.reps!==target.reps));
}

export const recommendationKey = changes => JSON.stringify(changes.map(({set,target})=>[set.id,target.kg,target.reps]));

export function useForToday(state,item,expected){
  const changes=recommendationChanges(item,todayRecommendation(state,item));
  if(recommendationKey(changes)!==expected)return 0;
  for(const {set,target} of changes)writeToday(state.active,set,target);
  return changes.length;
}

function writeToday(active,set,advice){
  const kg=advice.kg??set.kg;
  if(!active.templateId){
    const originals=active.todayOverrides??={};
    const previous=originals[set.id];
    originals[set.id]={
      kg:previous && previous.appliedKg===set.kg?previous.kg:set.kg,
      reps:previous && previous.appliedReps===set.reps?previous.reps:set.reps,
      appliedKg:kg,appliedReps:advice.reps
    };
  }
  Object.assign(set,advice);
}

export function recordReserve(item,set,rir){
  if(!TRACKING[trackingMode(item)].reps||!normal(set)||!set.done||set.rir!=null||!hasReserve({rir}))return false;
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
