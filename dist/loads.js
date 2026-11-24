export const loadModes={standard:'Carga registrada',single:'Por mancuerna · una',pair:'Por mancuerna · dos simultáneas',bar:'Peso total de la barra',added:'Lastre',assist:'Asistencia'};
export function modeFor(state,item){
  return state.active?.items?.includes(item)?item.loadMode||'standard':state.strengthTraining?.[item.code]?.loadMode||'standard';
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
