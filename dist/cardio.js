import {currentWeight, dayKey, num, parseDay, uid} from './model.js';
import {btn, esc} from './ui.js';
import {referenceMet} from './lift-catalog.js';

// 2024 Adult Compendium. Generic codes 12020, 12145, 17190, 01016 and 17131.
const activities = {
  jog: ['Trotar a ritmo libre', 7.5, 'running'],
  treadmill: ['Caminadora', null, null],
  run: ['Correr a ritmo libre', 10.5, 'running'],
  runFlat: ['Correr en llano a ritmo continuo', null, 'running'],
  walkFlat: ['Caminar en llano a ritmo continuo', null, 'walking'],
  walk: ['Caminar en llano a paso moderado', 3.8, 'walking'],
  cycle: ['Bicicleta a intensidad moderada', 7, 'bicycling'],
  stationarybike: ['Bicicleta ergométrica', referenceMet('stationarybike'), 'bicycling'],
  stairs: ['Subir escaleras', 6.8, 'walking'],
  other: ['Otro cardio', null, null]
};

const elevationUnits = {
  percent: {option:'Inclinación (%)', label:'Inclinación', suffix:'%'},
  m: {option:'Elevación (m)', label:'Elevación acumulada', suffix:'m'}
};

function validElevation(elevation) {
  return !!elevation&&Object.hasOwn(elevationUnits,elevation.unit)&&Number.isFinite(elevation.value)&&
    (elevation.unit==='percent'||elevation.value>=0);
}

function treadmillRequirements(cardio) {
  if(cardio?.activity!=='treadmill')return {km:true,manual:true,elevation:true};
  return {km:cardio.km!=null,manual:cardio.manual!=null,elevation:validElevation(cardio.elevation)};
}

// Published speed bands in mph. Only match a reported band, at its published precision.
const speedBands = {
  runFlat: [[4,4.2,6.5],[4.3,4.8,7.8],[5,5.2,8.5],[5.5,5.8,9],[6,6.3,9.3],[6.7,6.7,10.5],[7,7,11],[7.5,7.5,11.8],[8,8,12],[8.6,8.6,12.5],[9,9,13],[9.3,9.6,14.8],[10,10,14.8],[11,11,16.8],[12,12,18.5],[13,13,19.8],[14,14,23]],
  walkFlat: [[2,2.4,2.8],[2.5,2.5,3],[2.8,3.4,3.8],[3.5,3.9,4.8],[4,4.4,5.5],[4.5,4.9,7],[5,5.5,8.5]]
};
function activityMet(activity,minutes,km){
  if (!speedBands[activity]) return activities[activity]?.[1]??null;
  if (!(km>0 && minutes>0)) return null;
  const mph=Math.round(km*60/minutes/1.609344*10)/10;
  return speedBands[activity].find(([lo,hi])=>mph>=lo && mph<=hi)?.[2]??null;
}

export function cardioEnergy(activity, minutes, kg, manual, age, km) {
  if (Number.isFinite(manual) && manual >= 0) return manual;
  if (!Number.isInteger(age) || age<19 || age>59) return null;
  const met = activityMet(activity, minutes, km);
  if (!met || !Number.isFinite(kg) || kg <= 0 || !Number.isFinite(minutes) || minutes <= 0) return null;
  // Subtract one resting MET; the daily baseline already includes resting energy.
  return Math.round((met - 1) * 3.5 * kg * minutes / 200);
}

function ageOnDay(state,day){
  const profile=state.profile?.from<=day?state.profile:(state.profileVersions||[]).filter(p=>p.from<=day).at(-1);
  return profile?.age;
}

function keepEstimate(record,day,activity,minutes,km,manual){
  const c=record?.cardio;
  return record?.activeKcal!=null && record.day===day && c?.activity===activity && c.minutes===minutes && c.km===km && c.manual===manual;
}

function readForm(form) {
  const fields = form.elements;
  const activity=fields.activity.value;
  const elevation=activity==='treadmill'&&fields.elevation?.value?
    {value:fields.elevation.valueAsNumber,unit:fields.elevationUnit.value}:null;
  return {day:fields.day.value, activity, name:fields.title.value.trim(), elevation,
    minutes:fields.minutes.valueAsNumber, km:fields.km.value === '' ? null : fields.km.valueAsNumber,
    manual:fields.energy.value === '' ? null : fields.energy.valueAsNumber};
}

function openCardio(api, existing) {
  const today = dayKey(new Date()), c = existing?.cardio;
  const elevation=validElevation(c?.elevation)?c.elevation:null;
  const options = Object.entries(activities).map(([key,[label]]) => `<option value="${key}" ${key===c?.activity?'selected':''}>${label}</option>`).join('');
  const elevationOptions=Object.entries(elevationUnits).map(([key,{option}])=>
    `<option value="${key}" ${key===elevation?.unit?'selected':''}>${option}</option>`).join('');
  api.open(c?'Editar cardio':'Registrar cardio', `<form id="cardio-form" data-id="${existing?.id||uid()}" data-edit="${!!existing}">
    <label class="field-label">Actividad<select name="activity">${options}</select></label>
    <div class="cardio-measures">
      <label class="field-label">Tiempo (min)<input name="minutes" type="number" inputmode="decimal" min="0.01" max="1440" step="any" required value="${c?.minutes??''}"></label>
      <label class="field-label">Distancia (km)<input name="km" type="number" inputmode="decimal" min="0" step="any" value="${c?.km??''}"></label>
    </div>
    <label class="field-label">Calorías activas (kcal)<input name="energy" type="number" inputmode="decimal" min="0" step="any" placeholder="Del reloj o la máquina" value="${c?.manual??''}"></label>
    <fieldset class="cardio-elevation" hidden disabled>
      <legend>Inclinación o elevación</legend>
      <div class="cardio-elevation-fields">
        <input name="elevation" type="number" inputmode="decimal" step="any" aria-label="Valor de inclinación o elevación" value="${elevation?.value??''}">
        <select name="elevationUnit" aria-label="Unidad de inclinación o elevación">${elevationOptions}</select>
      </div>
    </fieldset>
    <div class="cardio-measures">
      <label class="field-label">Fecha<input type="date" name="day" required max="${today}" value="${existing?.day||today}"></label>
      <label class="field-label">Nombre opcional<input name="title" maxlength="80" value="${esc(c?.title)}"></label>
    </div>
    <p class="plan-preview" role="status" id="cardio-preview"></p>${btn('cardio-save','Guardar cardio','check','button primary wide')}</form>`);
  const form = document.querySelector('#cardio-form');
  const elevationFields=form.querySelector('.cardio-elevation'), output=form.querySelector('#cardio-preview');
  const required=treadmillRequirements(c);
  function preview() {
    const {activity, minutes, day, manual, km} = readForm(form);
    const treadmill=activity==='treadmill', fields=form.elements;
    elevationFields.hidden=elevationFields.disabled=!treadmill;
    fields.km.required=treadmill&&required.km;
    fields.km.placeholder=fields.km.required?'':'Opcional';
    fields.energy.required=treadmill&&required.manual;
    fields.elevation.required=treadmill&&required.elevation;
    fields.elevation.min=fields.elevationUnit.value==='m'?'0':'';
    fields.elevation.placeholder=fields.elevationUnit.value==='m'?'Ej. 60':'Ej. 0';
    if(treadmill){
      output.textContent=Number.isFinite(manual)?num(manual)+' kcal activas para el día seleccionado.':
        'Usa las calorías activas que indica la caminadora o tu reloj.';
      return;
    }
    if(keepEstimate(existing,day,activity,minutes,km,manual)){
      output.textContent=num(existing.activeKcal)+' kcal activas guardadas en esta sesión.';
      return;
    }
    const kg = currentWeight(api.state,day), age=ageOnDay(api.state,day);
    const kcal = cardioEnergy(activity,minutes,kg,manual,age,km);
    output.textContent = kcal != null
      ? num(kcal)+' kcal activas '+(manual!=null?'introducidas':'estimadas con '+num(kg,2)+' kg y '+num(activityMet(activity,minutes,km))+' MET'+(speedBands[activity]?' según tu velocidad media.':' según la actividad elegida.'))
      : !activities[activity]?.[1]&&!speedBands[activity]?'Introduce las calorías activas del dispositivo si las conoces.'
      : !Number.isInteger(age)||age<19||age>59?'Esta tabla requiere una edad registrada de 19 a 59 años. Puedes introducir las kcal activas de tu dispositivo.'
      : !kg?'Falta tu peso para esta fecha. Puedes guardar la sesión y completar las calorías después.'
      : speedBands[activity]&&minutes>0?(!(km>0)?'Introduce la distancia recorrida.':'La tabla no incluye esa velocidad. Puedes introducir las kcal activas de tu dispositivo.')
      :'Introduce los minutos para ver la estimación.';
  }
  form.oninput = preview;
  form.onchange = preview;
  preview();
}

export async function cardioAction(act,button,api) {
  if (act==='cardio-open') {
    const existing = api.state.history.find(w=>w.id===button.dataset.id);
    if(button.dataset.id&&existing?.kind!=='cardio')return;
    openCardio(api,existing);
    return;
  }
  const form = button.form;
  if (!form.reportValidity()) return;
  const {id, edit} = form.dataset;
  const {day, activity, name, minutes, km, manual, elevation} = readForm(form);
  if(activity==='treadmill'){
    const previous=api.state.history.find(w=>w.id===id)?.cardio;
    const required=treadmillRequirements(previous);
    const missing=(required.km&&km==null)||(required.manual&&manual==null)||(required.elevation&&!elevation);
    const invalid=[km,manual].some(value=>value!=null&&(!Number.isFinite(value)||value<0))||
      (elevation&&!validElevation(elevation));
    if(missing||invalid){api.toast('Revisa la distancia, las calorías y la inclinación o elevación.');return;}
  }
  button.disabled=true;
  try {
    await api.change(s=>{
      const index=s.history.findIndex(w=>w.id===id), old=s.history[index];
      if (edit==='true' && !old) return;
      const previous=old?.cardio;
      const retain=keepEstimate(old,day,activity,minutes,km,manual);
      const kg=retain?old.bodyKg:currentWeight(s,day);
      const activeKcal=retain?old.activeKcal:cardioEnergy(activity,minutes,kg,manual,ageOnDay(s,day),km);
      const ended=old?.day===day?old.ended:Math.min(Date.now(),parseDay(day).getTime());
      const ms=minutes*60000;
      const record={...old,id,kind:'cardio',name:name||activities[activity][0],day,ended,ms,
        items:[],sets:0,volume:0,hasPhoto:old?.hasPhoto??false,bodyKg:kg,kcal:activeKcal,activeKcal,
        cardio:{activity,title:name,minutes,km,manual,met:retain?previous.met:manual==null?activityMet(activity,minutes,km):null,
          ...(elevation?{elevation}:{})}};
      if (index===-1) s.history.push(record); else s.history[index]=record;
      s.history.sort((a,b)=>b.ended-a.ended);
      const gym=s.habits.find(h=>h.id==='gym');
      if (gym && old?.day!==day) gym.omitted=(gym.omitted||[]).filter(k=>k!==day);
    });
    api.close();api.render();api.pulse();api.toast('Cardio guardado.');
  } finally { button.disabled=false; }
}

export function cardioDetails(w) {
  const c=w.cardio, source=activities[c.activity]?.[2];
  const row=(label,value)=>`<p class="calc-row"><span>${label}</span><b>${value}</b></p>`;
  const elevation=validElevation(c.elevation)?c.elevation:null;
  const elevationRow=c.activity==='treadmill'?(elevation?
    row(elevationUnits[elevation.unit].label,num(elevation.value,2)+' '+elevationUnits[elevation.unit].suffix):
    row('Inclinación o elevación','Sin registrar')):'';
  return `${row('Actividad',esc(activities[c.activity]?.[0]))}${row('Duración',num(c.minutes,2)+' min')}
    ${row('Distancia',c.km==null?'Sin registrar':num(c.km,3)+' km')}
    ${elevationRow}
    ${row(c.manual!=null?'Calorías activas introducidas':'Calorías activas estimadas',w.activeKcal==null?'Pendientes':num(w.activeKcal)+' kcal')}
    ${c.manual==null && w.activeKcal!=null && source?`<p class="form-help">${num(c.met)} MET · ${num(w.bodyKg,2)} kg. El cálculo descuenta el gasto en reposo durante la actividad. <a href="https://pacompendium.com/${source}/" target="_blank" rel="noopener">Compendio de actividades físicas</a></p>`:''}
    ${btn('cardio-open','Editar cardio','edit','button wide',`data-id="${w.id}"`)}`;
}
