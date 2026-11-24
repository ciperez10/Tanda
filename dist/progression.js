import {harder,modeFor,nextLoad} from './loads.js';
import {exerciseDef,trackingMode} from './model.js';
import {exerciseHistory} from './trends.js';
import {normalSeries as normal} from './series-blocks.js';

// These are Tanda's editable working ranges; recommendations do not infer a 1RM.
// ACSM 2026: https://pubmed.ncbi.nlm.nih.gov/41843416/
// Gradual load progression: https://pubmed.ncbi.nlm.nih.gov/19204579/
const ranges = {general:[8,12],strength:[4,8],muscle:[8,12]};
const comparableLoad = (a,b) => Math.abs(a-b) < 0.00001;

export const pendingWork = item => item.sets.filter(set=>normal(set) && !set.done);

export function todayRecommendation(state,item,history){
  const advice=exerciseRecommendation(state,item,history);
  if(!advice.applicable)return advice;
  const last=item.sets.filter(set=>normal(set) && set.done).at(-1);
  if(last && Number.isFinite(last.kg) && comparableLoad(last.kg,advice.kg) &&
      Number.isInteger(last.reps) && last.reps>0 && last.reps<advice.reps){
    return {...advice,reps:last.reps,reason:'A esta carga, tu última serie normal marcada en el orden del ejercicio tiene '+last.reps+' repeticiones. Puedes repetirlas en las pendientes y ajustar según cómo te sientas.'};
  }
  return advice;
}

export function useForToday(state,item){
  const advice=todayRecommendation(state,item);
  if(!advice.applicable)return 0;
  const pending=pendingWork(item);
  for(const set of pending)writeToday(state.active,set,advice);
  return pending.length;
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

export function recordReserve(state,item,set,rir){
  if(trackingMode(item)!=='load-reps' || !set.done || !Number.isInteger(rir) || rir<0 || rir>4 || set.rir!=null)return null;
  set.rir=rir;
  if(!normal(set))return null;
  const next=item.sets.slice(item.sets.indexOf(set)+1).find(t=>normal(t) && !t.done);
  if(!next || next.began!=null)return null;
  const pref=state.strengthTraining?.[item.code],goal=state.strengthGoals?.[item.code];
  const [low,high]=ranges[pref?.focus]||ranges.general;
  const ceiling=goal?.reps||high, floor=Math.min(low,ceiling);
  const mode=modeFor(state,item),easier=nextLoad(set.kg,pref,false,mode),tougher=nextLoad(set.kg,pref,true,mode);
  let kg=set.kg,reps=set.reps;
  if(rir<=1){
    if(reps<=floor && easier!=null)kg=easier;
    else reps=Math.max(1,reps-1);
  }else if(rir===4){
    if(reps<ceiling)reps++;
    else if(tougher!=null && (goal?.kg==null || !harder(tougher,goal.kg,mode))){
      kg=tougher;
      reps=Math.max(floor,Math.min(ceiling,reps-1));
    }
  }
  if(pref?.loads?.length && !pref.loads.some(n=>comparableLoad(n,kg)))return null;
  const before={kg:next.kg,reps:next.reps};
  writeToday(state.active,next,{kg,reps});
  (state.active.reserveChanges??={})[set.id]={target:next.id,before,kg,reps};
  return next;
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

export function exerciseRecommendation(state,item,history=exerciseHistory(state,item.code,modeFor(state,item),trackingMode(item))) {
  const {code}=item, preference=state.strengthTraining?.[code] || {};
  const focus=Object.hasOwn(ranges,preference.focus)?preference.focus:'general';
  const goal=state.strengthGoals?.[code], increment=preference.incrementKg;
  const planned=item.sets?.filter(normal) || [];
  const [low,high]=ranges[focus];
  let ceiling=high;
  if(Number.isInteger(goal?.reps) && goal.reps>0)ceiling=goal.reps;
  const floor=Math.min(low,ceiling);
  const maxSets=focus==='muscle'?4:3;
  const fallback={kg:null,reps:floor,sets:Math.min(planned.length || 2,maxSets),applicable:false};
  if(trackingMode(item)==='time')return {...fallback,reason:'Registra la duración de cada serie con el cronómetro de la sesión.'};
  if(trackingMode(item)!=='load-reps')return {...fallback,reason:'Ajusta el objetivo de cada serie en la configuración del ejercicio.'};
  if(item.sets?.length && !planned.length)return {...fallback,reason:'Esta rutina solo contiene series especiales.'};
  const mode=modeFor(state,item);
  const bodyweight=['assist','added'].includes(mode)||/peso corporal/i.test(exerciseDef(item)?.gear || '');
  const rows=history.map(row=>({...row,sets:row.sets.filter(normal)})).filter(row=>row.sets.length);
  const latest=rows.at(-1),previous=rows.at(-2);
  const valid=set=>Number.isFinite(set.kg) && (set.kg>0 || (bodyweight&&set.kg===0)) && Number.isInteger(set.reps)&&set.reps>0;
  if(!latest || !latest.sets.every(valid))return {...fallback,reason:'Registra una sesión con repeticiones y carga en tus series normales para establecer tu punto de partida.'};
  const kg=Math.min(...latest.sets.map(set=>set.kg));
  if(preference.loads?.length && !preference.loads.some(n=>comparableLoad(n,kg)))return {...fallback,reason:'La carga anterior no está en tu equipo actual. Registra una sesión con uno de los pesos disponibles.'};
  const baseSets=Math.min(planned.length || latest.sets.length,latest.sets.length,maxSets);
  const repeatable=Math.min(...latest.sets.map(set=>set.reps));
  let reps=Math.min(ceiling,repeatable);
  const result=(reason,changes={})=>({kg,reps,sets:baseSets,reason,applicable:true,...changes});
  if(!latest.sets.every(set=>comparableLoad(set.kg,kg))){
    return result('Tu última sesión tuvo cargas diferentes. Conserva esa distribución hasta tener series comparables.',{applicable:false});
  }
  const comparable=previous && previous.day!==latest.day && previous.sets.length===latest.sets.length
    && previous.sets.every(set=>valid(set)&&comparableLoad(set.kg,kg));
  const priorReps=comparable?Math.min(...previous.sets.map(set=>set.reps)):null;
  if(comparable && repeatable<priorReps)return result('En la última sesión bajaron las repeticiones a esta carga. Repite el nivel que completaste en todas las series.');
  if(repeatable<ceiling){
    reps=Math.min(ceiling,repeatable+1);
    return result('Mantén la carga e intenta una repetición más que en tu serie normal más corta, si conservas la técnica.');
  }
  if(!comparable || priorReps<ceiling)return result('Completaste el objetivo de repeticiones. Repite la carga para confirmarlo en otra sesión comparable.');
  if((planned.length>baseSets || focus==='muscle') && baseSets<maxSets){
    return result('Completaste dos sesiones al ritmo previsto. Prueba una serie adicional con el mismo peso y repeticiones.',{sets:baseSets+1});
  }
  if(Number.isFinite(goal?.kg)&&!harder(goal.kg,kg,mode))return result('Ya alcanzaste la carga y las repeticiones de tu meta. Puedes consolidarlas o editar tu objetivo.');
  if(kg===0 && mode!=='assist')return result('Completaste dos sesiones con tu peso corporal. Conserva la variante que has registrado.');
  if(!preference.loads?.length && (!Number.isFinite(increment)||increment<=0))return result('Completaste dos sesiones comparables. Indica el incremento disponible en tu equipo para proponer la próxima carga.');
  const next=nextLoad(kg,preference,true,mode);
  if(next==null || (Number.isFinite(goal?.kg)&&harder(next,goal.kg,mode)))
    return result('El siguiente salto de tu equipo supera el margen de progresión o tu meta. Mantén la carga actual.');
  return result('Alcanzaste las repeticiones en todas las series durante dos sesiones comparables. Prueba el siguiente incremento de tu equipo.',{kg:next,reps:floor});
}
