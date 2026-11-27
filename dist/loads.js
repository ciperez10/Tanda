export const loadModes={standard:'Carga registrada',single:'Por mancuerna · una',pair:'Por mancuerna · dos simultáneas',bar:'Peso total de la barra',added:'Lastre',assist:'Asistencia'};
export function modeFor(state,item){
  if(state.active?.items?.includes(item))return item.loadMode||'standard';
  const saved=state.strengthTraining?.[item.code]?.loadMode;
  if(Object.hasOwn(loadModes,saved))return saved;
  const recent=state.history?.find(workout=>workout.items?.some(row=>row.code===item.code&&Object.hasOwn(loadModes,row.loadMode)));
  if(recent)return recent.items.find(row=>row.code===item.code&&Object.hasOwn(loadModes,row.loadMode)).loadMode;
  const description=[item.definition?.name,item.definition?.gear].filter(Boolean).join(' ');
  return /asistid[ao]|assisted/i.test(description)?'assist':/con lastre|weighted/i.test(description)?'added':'standard';
}
export const externalVolume=(set,mode)=>mode==='assist'?0:(set.kg||0)*set.reps*(mode==='pair'?2:1);
export const harder=(a,b,mode)=>mode==='assist'?a<b:a>b;
export const sameLoad=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<1e-5;
export function nextLoad(kg,pref,increase,mode){
  const direction=(mode==='assist'?-1:1)*(increase?1:-1);
  const choices=(pref?.loads||[]).filter(n=>(n-kg)*direction>1e-5).sort((a,b)=>Math.abs(a-kg)-Math.abs(b-kg));
  const next=pref?.loads?.length?choices[0]:kg+direction*(pref?.incrementKg||0);
  if(!Number.isFinite(next)||next<0||Math.abs(next-kg)<1e-5||Math.abs(next-kg)>kg*.1+1e-5)return null;
  return next;
}
