export const exampleBlocks=[{reps:3,rest:10},{reps:4,rest:10},{reps:5,rest:6},{reps:6,rest:6},{reps:7,rest:0}];

export const hasBlocks=set=>Array.isArray(set?.blocks)&&set.blocks.length>1;
export const blockReps=blocks=>blocks.reduce((sum,block)=>sum+block.reps,0);
export const normalSeries=set=>(set.type==null||set.type==='normal')&&!hasBlocks(set);
export const hasReserve=set=>normalSeries(set)&&Number.isInteger(set.rir)&&set.rir>=0&&set.rir<=4;
export const matchesPlannedSeries=(item,count)=>!Number.isSafeInteger(item.plannedNormalSets)||item.plannedNormalSets===count;

export function normalizeBlocks(rows){
  if(!Array.isArray(rows)||rows.length<2)return null;
  const blocks=rows.map((row,i)=>({reps:row?.reps,rest:i===rows.length-1?0:row?.rest}));
  if(blocks.some(({reps,rest})=>!Number.isSafeInteger(reps)||reps<1||!Number.isSafeInteger(rest)||rest<0||rest>3600)||
    !Number.isSafeInteger(blockReps(blocks)))return null;
  return blocks;
}

export function blockDetails(blocks){
  return blocks.map(({reps,rest})=>reps+' rep.'+(rest?' + '+rest+' s de pausa':'')).join(' / ');
}

export const canConfigureSeries=set=>!set.done&&!Number.isFinite(set.began);

export function copyFirstSeriesValue(item,first,field,before,value){
  if(item.sets[0]!==first||first.done||!Number.isFinite(value)||field==='reps'&&hasBlocks(first))return [];
  const matching=item.sets.slice(1).filter(set=>canConfigureSeries(set)&&
    (set.type||'normal')===(first.type||'normal')&&hasBlocks(set)===hasBlocks(first)&&
    (set[field]==null||Number.isFinite(before)&&Math.abs(set[field]-before)<1e-5));
  for(const set of matching)set[field]=value;
  return matching;
}
