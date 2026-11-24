const amount = value => Number.isFinite(value)&&value>=0;
const sameAmount = (a,b) => a===b||amount(a)&&amount(b)&&
  Math.abs(a-b)<=Number.EPSILON*Math.max(a,b)*4;
const validDrink = drink => typeof drink?.id==='string'&&drink.id.length>0&&amount(drink.ml)&&drink.ml>0;

export function waterTotal(log){
  return log.drinks.length?log.drinks.reduce((sum,drink)=>sum+drink.ml,log.base??0):log.base;
}

export function waterLog(day,prior){
  const total=day?.water??null, last=day?.waterLast;
  const latest=validDrink(last)&&(last.before==null||amount(last.before))&&
    sameAmount(last.after,total)&&sameAmount((last.before??0)+last.ml,total)?last:null;
  const log=day?.waterLog??prior;
  if(log&&(log.base===null||amount(log.base))&&Array.isArray(log.drinks)&&log.drinks.every(validDrink)&&
    new Set(log.drinks.map(drink=>drink.id)).size===log.drinks.length){
    const known=waterTotal(log);
    const already=latest&&log.drinks.some(drink=>drink.id===latest.id);
    if(sameAmount(known,total)&&(!latest||already))return log;
    // An older client can leave the log behind while saving one more drink.
    if(latest&&!already&&sameAmount(known,latest.before??null)){
      return {...log,drinks:[...log.drinks,{id:latest.id,ml:latest.ml}]};
    }
  }
  // Recover only the last identifiable drink from a legacy record.
  return latest?{base:latest.before??null,drinks:[{id:latest.id,ml:latest.ml}]}:{base:total,drinks:[]};
}
