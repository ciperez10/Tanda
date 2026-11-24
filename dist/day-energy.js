import {num} from './model.js';

export function estimatedExpenditure({maintenance,burned}) {
  return Number.isFinite(maintenance)&&Number.isFinite(burned)?maintenance+burned:null;
}

export function energyDifference(intake,spent) {
  return Number.isFinite(intake)&&Number.isFinite(spent)?intake-spent:null;
}

export function dayBalanceReading(difference) {
  const label='Balance calórico del día';
  if(!Number.isFinite(difference))return {label,amount:'Pendiente',tone:'pending'};
  const rounded=Math.round(Math.abs(difference));
  const amount=num(rounded,0)+' kcal';
  if(!rounded)return {label,amount,tone:'even'};
  return difference<0?{label:'Déficit calórico total del día',amount,tone:'deficit'}:
    {label:'Superávit calórico total del día',amount,tone:'surplus'};
}
