import {addDays, dayKey, parseDay} from './model.js';

// Prior closed days only. The diary is self-reported, so this is an estimate of
// baseline expenditure, not a metabolic measurement. Window and energy density:
// Hall & Chow, https://pmc.ncbi.nlm.nih.gov/articles/PMC3127505/
export function calibrate(s,key,p){
  const result={active:false,offset:0,meals:0,weights:0,reason:'coverage'};
  const date=parseDay(key), points=[], weeklyWeights=[0,0,0,0];
  const first=dayKey(addDays(date,-28));
  const sessions=(s.history||[]).filter(w=>w.day>=first && w.day<key);
  const weeks=Array.from({length:4},()=>({days:0,net:0,daySum:0}));
  let unknownExercise=false;
  for(let i=0;i<28;i++){
    const day=dayKey(addDays(date,i-28));
    const kg=s.weights?.[day];
    if(Number.isFinite(kg)&&kg>0){
      weeklyWeights[Math.floor(i/7)]++;
      points.push({i,kg});
    }
    const diary=s.food?.days?.[day];
    if(!diary?.complete || !diary.entries?.length)continue;
    if(!diary.entries.every(e=>Number.isFinite(e.qty)&&e.qty>0&&Number.isFinite(e.nutrients?.kcal)&&e.nutrients.kcal>=0))continue;
    result.meals++;
    const workouts=sessions.filter(w=>w.day===day);
    if(workouts.some(w=>!Number.isFinite(w.activeKcal)||w.activeKcal<0)){
      unknownExercise=true;
      continue;
    }
    const week=weeks[Math.floor(i/7)];
    week.days++;
    week.daySum+=i;
    week.net+=diary.entries.reduce((n,e)=>n+e.qty*e.nutrients.kcal,0)-workouts.reduce((n,w)=>n+w.activeKcal,0);
  }
  result.weights=points.length;
  if(weeklyWeights.some(n=>n<4))return result;
  if(weeks.some(w=>w.days<6))return {...result,reason:unknownExercise?'exercise':'coverage'};
  if(!p || !['female','male'].includes(p.sex)|| ![1.4,1.6,1.8].includes(Number(p.activity)) || !(p.heightCm>0&&p.age>=20&&p.age<=78)||p.special||p.overrides?.kcal)return {...result,reason:'profile'};
  // A change of activity or pregnancy status within the observation period
  // invalidates the assumption of a comparable daily baseline.
  const versions=(s.profileVersions||[]).filter(v=>v.from<key).sort((a,b)=>a.from.localeCompare(b.from));
  const prior=versions.filter(v=>v.from<=first).at(-1);
  const relevant=versions.filter(v=>v.from>first);
  if(prior)relevant.push(prior);
  if(relevant.some(v=>Number(v.activity)!==Number(p.activity)||v.sex!==p.sex||!!v.special!==!!p.special))return {...result,reason:'profile'};
  const meanDay=points.reduce((n,v)=>n+v.i,0)/points.length;
  const meanWeight=points.reduce((n,v)=>n+v.kg,0)/points.length;
  const spread=points.reduce((n,v)=>n+(v.i-meanDay)**2,0);
  const slope=points.reduce((n,v)=>n+(v.i-meanDay)*(v.kg-meanWeight),0)/spread;
  const squaredErrors=points.reduce((n,v)=>n+(v.kg-meanWeight-slope*(v.i-meanDay))**2,0);
  const slopeSE=Math.sqrt(squaredErrors/(points.length-2)/spread);
  const kcalPerKg=9100;
  if(2*slopeSE*kcalPerKg>350)return {...result,reason:'noise'};
  // Each week contributes equally. Missing diary days receive no imputed intake;
  // systematic underreporting or missing high-intake days can still bias results.
  const nonExercise=weeks.reduce((n,w)=>n+w.net/w.days,0)/4-kcalPerKg*slope;
  const matchedDay=weeks.reduce((n,w)=>n+w.daySum/w.days,0)/4;
  const midpointWeight=meanWeight+slope*(matchedDay-meanDay);
  const predicted=(10*midpointWeight+6.25*p.heightCm-5*p.age+(p.sex==='male'?5:-161))*Number(p.activity);
  if(!Number.isFinite(nonExercise)||nonExercise<=0)return {...result,reason:'noise'};
  // Product smoothing, not a confidence bound: use a quarter of the discrepancy
  // and limit the absolute correction to 150 kcal relative to the original model.
  const offset=Math.round(Math.max(-150,Math.min(150,(nonExercise-predicted)/4)));
  return {...result,active:true,offset,reason:'ready',slope,slopeSE,
    trendKg:meanWeight+slope*(28-meanDay),netIntake:weeks.reduce((n,w)=>n+w.net/w.days,0)/4};
}
