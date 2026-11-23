import {currentWeight, dayKey, num, parseDay, uid} from './model.js';
import {btn, esc} from './ui.js';

// 2024 Adult Compendium. Codes 12020, 12145, 17190, 01016 and 17133.
const activities = {
  jog: ['Trotar a ritmo libre', 7.5, 'running'],
  run: ['Correr a ritmo libre', 10.5, 'running'],
  walk: ['Caminar en llano a paso moderado', 3.8, 'walking'],
  cycle: ['Bicicleta a intensidad moderada', 7, 'bicycling'],
  stairs: ['Subir escaleras', 6.8, 'walking'],
  other: ['Otro cardio', null, null]
};

export function cardioEnergy(activity, minutes, kg, manual) {
  if (Number.isFinite(manual) && manual >= 0) return manual;
  const met = activities[activity]?.[1];
  if (!met || !Number.isFinite(kg) || kg <= 0 || !Number.isFinite(minutes) || minutes <= 0) return null;
  // Subtract one resting MET; the daily baseline already includes resting energy.
  return Math.round((met - 1) * 3.5 * kg * minutes / 200);
}

function readForm(form) {
  const fields = form.elements;
  return {day:fields.day.value, activity:fields.activity.value, name:fields.title.value.trim(),
    minutes:fields.minutes.valueAsNumber, km:fields.km.value === '' ? null : fields.km.valueAsNumber,
    manual:fields.energy.value === '' ? null : fields.energy.valueAsNumber};
}

function openCardio(api, existing) {
  const today = dayKey(new Date()), c = existing?.cardio;
  const options = Object.entries(activities).map(([key,[label]]) => `<option value="${key}" ${key===c?.activity?'selected':''}>${label}</option>`).join('');
  api.open(c?'Editar cardio':'Registrar cardio', `<form id="cardio-form" data-id="${existing?.id||uid()}" data-edit="${!!existing}">
    <label class="form-line">Actividad<select name="activity">${options}</select></label>
    <label class="form-line">Nombre opcional<input name="title" maxlength="80" placeholder="Ej. Carrera en el parque" value="${esc(c?.title)}"></label>
    <label class="form-line">Fecha<input type="date" name="day" required max="${today}" value="${existing?.day||today}"></label>
    <label class="form-line">Duración (min)<input name="minutes" type="number" inputmode="decimal" min="0.01" max="1440" step="any" required value="${c?.minutes??''}"></label>
    <label class="form-line">Distancia (km)<input name="km" type="number" inputmode="decimal" min="0" step="any" placeholder="Opcional" value="${c?.km??''}"></label>
    <label class="form-line">Calorías activas (kcal)<input name="energy" type="number" inputmode="decimal" min="0" step="any" placeholder="Del reloj o la máquina" value="${c?.manual??''}"></label>
    <p class="plan-preview" role="status" id="cardio-preview"></p>${btn('cardio-save','Guardar cardio','check','button primary wide')}</form>`);
  const form = document.querySelector('#cardio-form');
  function preview() {
    const {activity, minutes, day, manual} = readForm(form);
    const kg = currentWeight(api.state,day), kcal = cardioEnergy(activity,minutes,kg,manual);
    form.querySelector('#cardio-preview').textContent = kcal != null
      ? num(kcal)+' kcal activas '+(manual!=null?'introducidas':'estimadas con '+num(kg,2)+' kg y '+num(activities[activity][1])+' MET')
      : !activities[activity][1]?'Introduce las calorías del dispositivo si las conoces.'
      : !kg?'Falta tu peso para esta fecha. Puedes guardar la sesión y completar las calorías después.'
      :'Introduce los minutos para ver la estimación.';
  }
  form.oninput = preview;
  preview();
}

export async function cardioAction(act,button,api) {
  if (act==='cardio-open') {
    const existing = api.state.history.find(w=>w.id===button.dataset.id);
    openCardio(api,existing);
    return;
  }
  const form = button.form;
  if (!form.reportValidity()) return;
  const {id, edit} = form.dataset;
  const {day, activity, name, minutes, km, manual} = readForm(form);
  button.disabled=true;
  try {
    await api.change(s=>{
      const index=s.history.findIndex(w=>w.id===id), old=s.history[index];
      if (edit==='true' && !old) return;
      const kg=currentWeight(s,day), activeKcal=cardioEnergy(activity,minutes,kg,manual);
      const ended=old?.day===day?old.ended:Math.min(Date.now(),parseDay(day).getTime());
      const ms=minutes*60000;
      const record={...old,id,kind:'cardio',name:name||activities[activity][0],day,ended,ms,
        items:[],sets:0,volume:0,hasPhoto:old?.hasPhoto??false,bodyKg:kg,kcal:activeKcal,activeKcal,
        cardio:{activity,title:name,minutes,km,manual,met:activities[activity][1]}};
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
  return `${row('Actividad',esc(activities[c.activity]?.[0]))}${row('Duración',num(c.minutes,2)+' min')}
    ${row('Distancia',c.km==null?'Sin registrar':num(c.km,3)+' km')}
    ${row(c.manual!=null?'Calorías activas introducidas':'Calorías activas estimadas',w.activeKcal==null?'Pendientes':num(w.activeKcal)+' kcal')}
    ${c.manual==null && w.activeKcal!=null && source?`<p class="form-help">${num(c.met)} MET · ${num(w.bodyKg,2)} kg. El cálculo descuenta el gasto en reposo durante la actividad. <a href="https://pacompendium.com/${source}/" target="_blank" rel="noopener">Compendio de actividades físicas</a></p>`:''}
    ${btn('cardio-open','Editar cardio','edit','button wide',`data-id="${w.id}"`)}`;
}
