import {dayKey,dayNumber} from './model.js';
import {esc} from './ui.js';

const positive = n => Number.isFinite(n) && n > 0;
const activities = {'1.4':'Principalmente sentado', '1.6':'Habitualmente de pie o caminando', '1.8':'Trabajo físico frecuente'};

export function nutritionDay(s, key) {
  const sessions = (s.history || []).filter(w => w.day === key);
  const known = sessions.filter(w => Number.isFinite(w.activeKcal) && w.activeKcal >= 0);
  const knownBurn = known.reduce((n,w) => n+w.activeKcal,0);
  const burned = known.length === sessions.length ? knownBurn : null;
  const p = (s.profileVersions || []).filter(p => p.from <= key).at(-1) || (s.profile?.from <= key ? s.profile : null);
  const result = {kcal:null,protein:null,carbs:null,fat:null,water:p?.water ?? null,sugar:p?.sugar ?? null,burned,reason:''};
  const stop = reason => ({...result,reason});
  if (!p || ![p.weightKg,p.heightCm,p.age,p.goalKg].every(positive) || !['female','male'].includes(p.sex) || !activities[p.activity]) return stop('Completa tu perfil y tu peso objetivo para estimar tus metas.');
  if (p.age < 19 || p.age > 78 || p.special) return stop('Este cálculo está previsto para adultos de 19 a 78 años fuera del embarazo y la lactancia.');
  const delta = p.weightKg-p.goalKg;
  const heightM = p.heightCm/100;
  if (Math.min(p.weightKg,p.goalKg)/(heightM*heightM) < 18.5) return stop('Se necesita valoración individual para calcular una meta con este peso y estatura.');
  if (delta < 0) return stop('La estimación disponible cubre mantenimiento y pérdida de peso.');
  const rest = 10*p.weightKg+6.25*p.heightCm-5*p.age+(p.sex==='male'?5:-161);
  let deficit=0;
  if (delta>0) {
    if (!p.deadline) return stop('Elige una fecha para alcanzar tu peso objetivo.');
    const days=dayNumber(p.deadline)-dayNumber(p.planStart||p.from);
    if (!(days>0) || key>p.deadline) return stop('Actualiza el peso, el objetivo y la fecha de tu plan.');
    // Population-level approximation of Hall et al., 2011 (24 kcal/day per kg, one-year half-time).
    deficit=24*delta/(1-Math.pow(0.5,days/365));
    if (deficit>750 || delta/days*7>0.9) return stop('Amplía el plazo o reduce la pérdida prevista para obtener una meta moderada.');
  }
  const base=rest*Number(p.activity)-deficit;
  if (base<Math.max(rest,p.sex==='male'?1500:1200)) return stop('Este objetivo produciría una ingesta demasiado baja para la estimación. Revisa el plazo y el peso objetivo.');
  const kcal=Math.round(base+knownBurn);
  const reason=burned===null?'La meta suma las calorías activas conocidas. Quedan entrenamientos de este día sin una estimación.':'';
  return {...result,kcal,protein:Math.round(kcal*.2/4),carbs:Math.round(kcal*.5/4),fat:Math.round(kcal*.3/9),reason};
}

function profileForm(p) {
  const input=(key,label,attrs='')=>`<label class="form-line">${label}<input name="${key}" type="number" step="any" ${attrs} value="${esc(p[key]??'')}"></label>`;
  const select=(key,label,opts)=>`<label class="form-line">${label}<select name="${key}"><option value="">Elegir</option>${Object.entries(opts).map(([v,title])=>`<option value="${v}" ${String(p[key])===v?'selected':''}>${title}</option>`).join('')}</select></label>`;
  return `<form id="nutrition-profile">
  ${input('weightKg','Peso actual (kg)','min="0.1"')}${input('age','Edad (años)','min="1" max="120"')}${input('heightCm','Estatura (cm)','min="1" max="300"')}
  ${select('sex','Sexo usado en la ecuación',{female:'Femenino',male:'Masculino'})}
  ${select('activity','Actividad fuera del gimnasio',activities)}
  ${input('goalKg','Peso objetivo (kg)','min="0.1"')}
  <label class="form-line">Fecha objetivo<input type="date" name="deadline" value="${esc(p.deadline||'')}"></label>
  <label class="form-line">Embarazo o lactancia<input type="checkbox" name="special" ${p.special?'checked':''}></label>
  <h3>Metas opcionales</h3>
  ${input('water','Agua bebida (ml/día)','min="1"')}${input('sugar','Límite personal de azúcar total (g/día)','min="0"')}
  <button type="button" class="button primary wide" data-act="profile-save">Guardar perfil</button>
  <details class="credits"><summary>Cómo se estiman tus metas</summary>
  <p>El peso objetivo y el plazo los eliges tú. Estimamos el gasto en reposo con edad, estatura, peso y sexo. Multiplicamos por un factor de actividad cotidiana de 1,4, 1,6 o 1,8 según tu elección. Añadimos las calorías activas de tus sesiones una vez. <a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noopener">Mifflin–St Jeor</a> · <a href="https://www.niddk.nih.gov/bwp" target="_blank" rel="noopener">NIDDK</a></p>
  <p>Para la pérdida de peso usamos una aproximación poblacional de 24 kcal por día por kilo de cambio a largo plazo, con un año para la mitad del cambio esperado. La evolución real varía. Solicita orientación individual para metas más exigentes. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC3880593/" target="_blank" rel="noopener">Hall y colaboradores</a></p>
  <p>Como reparto orientativo usamos 50 % de carbohidratos, 20 % de proteína y 30 % de grasa. La meta de agua bebida y el límite de azúcar total son personales. <a href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html" target="_blank" rel="noopener">Rangos de referencia</a></p></details></form>`;
}
export async function profileAction(act,button,api) {
  if (act==='profile-open') {api.open('Mi perfil',profileForm(api.state.profile||{}));return true;}
  if (act!=='profile-save') return false;
  const form=button.closest('form');
  if (!form.reportValidity()) return true;
  const fd=new FormData(form), p={from:dayKey(new Date())};
  for(const k of ['weightKg','age','heightCm','goalKg','water','sugar']) p[k]=fd.get(k)===''?null:Number(fd.get(k));
  if (p.age!=null&&!Number.isInteger(p.age)) {api.toast('Introduce tu edad en años enteros.');return true;}
  for(const k of ['activity','sex','deadline']) p[k]=fd.get(k)||null;
  p.special=fd.has('special');
  await api.change(s=>{
    const previous=s.profile;
    const planFields=['weightKg','age','heightCm','goalKg','activity','sex','deadline','special'];
    // Keep the original planning interval when editing water or sugar only.
    p.planStart=previous && planFields.every(k=>p[k]===previous[k]) ? previous.planStart||previous.from : p.from;
    s.profile=p;s.settings.bodyKg=p.weightKg;
    s.profileVersions=[...(s.profileVersions||[]).filter(v=>v.from<p.from),p];
  });
  api.close();api.render();api.toast('Perfil guardado.');return true;
}
