import {dayKey,dayNumber,parseDay,addDays,num,currentWeight,decimal,inKg,uid,weightText} from './model.js';
import {weightChart} from './trends.js';
import {calibrate} from './adaptive.js';
import {photoBlob} from './db.js';
import {displayWeight,weightTrend} from './weight.js';
import {btn,calendarDate,esc,ic} from './ui.js';

const positive = n => Number.isFinite(n) && n > 0;
const activities = {'1.4':'Principalmente sentado', '1.6':'Habitualmente de pie o caminando', '1.8':'Trabajo físico frecuente'};

export function bodyMassIndex(kg,cm) {
  return positive(kg)&&positive(cm)?kg/(cm/100)**2:null;
}
export function weightAverage(weights,key) {
  const start=dayKey(addDays(parseDay(key),-6));
  const values=Object.entries(weights||{}).filter(([date,kg])=>date>=start && date<=key && positive(kg));
  return {count:values.length,kg:values.length?values.reduce((n,[,kg])=>n+kg,0)/values.length:null};
}

function calculatedDay(s, key, p) {
  const sessions = (s.history || []).filter(w => w.day === key);
  const known = sessions.filter(w => Number.isFinite(w.activeKcal) && w.activeKcal >= 0);
  const knownBurn = known.reduce((n,w) => n+w.activeKcal,0);
  const burned = known.length === sessions.length ? knownBurn : null;
  const result = {kcal:null,protein:null,carbs:null,fat:null,water:p?.water ?? null,sugar:p?.sugar ?? null,burned,knownBurn,reason:''};
  const stop = reason => ({...result,reason});
  const kg=currentWeight(s,key)??p?.weightKg;
  if (!p || ![kg,p.heightCm,p.age].every(positive) || !['female','male'].includes(p.sex)) return stop('Completa peso, estatura, edad y sexo en tu perfil.');
  if (p.age < 20 || p.age > 78 || p.special) return stop('Este cálculo combina referencias para adultos de 20 a 78 años fuera del embarazo y la lactancia.');
  const restingAt = weight => 10*weight+6.25*p.heightCm-5*p.age+(p.sex==='male'?5:-161);
  const rest = restingAt(kg);
  if(rest<=0)return stop('Revisa las medidas y unidades de tu perfil.');
  result.rest=rest;
  if(!activities[p.activity])return stop('Elige tu actividad fuera del gimnasio en Mi perfil.');
  const adaptation=p.overrides?.kcal?null:calibrate(s,key,p);
  const adjustment=adaptation?.offset??0;
  result.adaptation=adaptation;
  result.maintenance=rest*Number(p.activity)+adjustment;
  if(!positive(p.goalKg)||!positive(p.weightKg))return stop('Elige tu peso objetivo en Mi plan.');
  const delta = p.weightKg-p.goalKg;
  const heightM = p.heightCm/100;
  if (Math.min(kg,p.goalKg)/(heightM*heightM) < 18.5) return stop('Se necesita valoración individual para calcular una meta con este peso y estatura.');
  let base=result.maintenance;
  let requestedWeeklyLb=0, projectedWeeklyLb=0, limited=false;
  const reached=delta>0 ? kg<=p.goalKg : delta<0 && kg>=p.goalKg;
  if (delta!==0 && !reached) {
    if (!p.deadline) return stop('Elige una fecha para alcanzar tu peso objetivo.');
    const days=dayNumber(p.deadline)-dayNumber(p.planStart||p.from);
    if (!(days>0) || key>p.deadline) return stop('Actualiza el peso, el objetivo y la fecha de tu plan.');
    // Hall–Chow linearized model under a sustained intake change from initial energy balance.
    const expenditurePerKg=22, energyDensity=9100;
    const timeConstant=energyDensity/expenditurePerKg;
    const response=-Math.expm1(-days/timeConstant)/expenditurePerKg;
    const intakeChange=delta/response;
    const initialMaintenance=restingAt(p.weightKg)*Number(p.activity)+adjustment;
    const applied=delta<0?Math.min(Math.abs(intakeChange),500):intakeChange;
    base=initialMaintenance-Math.sign(delta)*applied;
    limited=applied<Math.abs(intakeChange);
    requestedWeeklyLb=Math.abs(delta)*7/days*lbs;
    projectedWeeklyLb=applied*response*7/days*lbs;
  }
  const deficit=result.maintenance-base;
  if (base<1000) return {...result,requestedWeeklyLb,lowIntake:true,reason:'El cálculo queda por debajo de 1.000 kcal al día. Puedes guardar tu fecha y tu peso objetivo. Para fijar una meta de comida en este caso, consulta con un profesional.'};
  const kcal=Math.round(base+knownBurn);
  const lowEstimate=base<(p.sex==='male'?1500:1200);
  const reason=[lowEstimate?'Esta estimación de ingesta es baja. Revísala con un profesional antes de usarla como meta.':'',limited?'Con estas calorías, el cambio de peso estimado para la fecha elegida es menor que el necesario para alcanzar tu objetivo.':'',burned===null?'La meta suma las calorías activas conocidas. Quedan entrenamientos de este día sin una estimación.':''].filter(Boolean).join(' ');
  return {...result,deficit,base,kcal,requestedWeeklyLb,projectedWeeklyLb,limited,protein:Math.round(kcal*.2/4),carbs:Math.round(kcal*.5/4),fat:Math.round(kcal*.3/9),reason};
}

const fields=[
  ['kcal','Calorías','kcal','var(--accent)'],['carbs','Carbohidratos','g','#e3a65c'],
  ['protein','Proteína','g','#cb697c'],['fat','Grasas','g','#7898d2'],
  ['saturated','Grasa saturada','g'],['trans','Grasas trans','g'],['cholesterol','Colesterol','mg'],
  ['sodium','Sodio','mg'],['sugar','Azúcar total','g'],['fiber','Fibra','g'],['vitA','Vitamina A','µg RAE'],
  ['vitC','Vitamina C','mg'],['calcium','Calcio','mg'],['iron','Hierro','mg'],['water','Agua bebida','ml']
];
function daily(s,key,p) {
  const result=calculatedDay(s,key,p), custom=p?.overrides||{};
  if (positive(custom.kcal)) {
    result.base=custom.kcal;
    result.kcal=Math.round(custom.kcal+result.knownBurn);
    result.protein=Math.round(result.kcal*.2/4); result.carbs=Math.round(result.kcal*.5/4); result.fat=Math.round(result.kcal*.3/9);
    result.reason=result.burned===null?'Meta personal más las calorías activas conocidas. Hay sesiones sin estimación.':'Meta calórica personal más las calorías activas registradas.';
  }
  for(const [key] of fields.slice(1)) result[key]=custom[key]??result[key]??null;
  return result;
}
const profileAt=(s,key)=>s.profile?.from<=key?s.profile:(s.profileVersions||[]).filter(v=>v.from<=key).at(-1);
export function nutritionDay(s,key) {return daily(s,key,profileAt(s,key));}

export function weeklyNutritionDecision(s,key){
  const p=profileAt(s,key), target=nutritionDay(s,key);
  let complete=0,partial=0;
  for(let i=1;i<=7;i++){
    const d=s.food?.days?.[dayKey(addDays(parseDay(key),-i))];
    if(d?.entries?.length){if(d.complete)complete++;else partial++;}
  }
  const result={target,complete,partial,title:'Esperar más registros',message:'Para comparar cuatro semanas, Tanda busca al menos seis diarios completos con calorías y cuatro pesajes en cada semana.'};
  const expired=p?.deadline && key>p.deadline && target.reason==='Actualiza el peso, el objetivo y la fecha de tu plan.';
  if(!positive(target.base) && !expired)return {...result,title:'Revisar mi plan',message:target.reason};
  if(p?.overrides?.kcal)return {...result,title:'Mantener la meta personal',message:'Esta meta la fijaste tú. Puedes revisarla en Mi plan.'};
  const a=target.adaptation;
  if(!a?.active)return {...result,message:({noise:'Los pesajes varían demasiado para distinguir un ritmo estable.',exercise:'Faltan calorías de entrenamientos en los días registrados.',profile:'Los cambios de perfil requieren un nuevo período comparable.'})[a?.reason]||result.message};
  const start=p.planStart||p.from;
  if(dayNumber(key)-dayNumber(start)<28)return {...result,message:'Todavía no hay cuatro semanas bajo el plan actual.'};
  const difference=p.goalKg-p.weightKg;
  const desired=difference===0?0:difference/(dayNumber(p.deadline)-dayNumber(start));
  if(!Number.isFinite(desired))return result;
  result.observed=a.slope*7*lbs;result.desired=desired*7*lbs;
  const gap=p.goalKg-a.trendKg,days=gap/a.slope;
  if(desired!==0 && Math.sign(gap)===Math.sign(desired) && a.slope*Math.sign(desired)>2*a.slopeSE && days>0 && days<=730)
    result.eta=dayKey(addDays(parseDay(key),Math.ceil(days)));
  const keep=message=>({...result,title:'Mantener',message});
  if(expired && !result.eta)return {...result,title:'Revisar mi plan',message:'El plazo guardado terminó. Revisa tu peso objetivo y elige un nuevo plazo.'};
  if(desired!==0 && Math.sign(gap)!==Math.sign(desired))return keep('Tu tendencia de peso ya alcanzó la meta. Revisa si quieres pasar a mantenimiento.');
  if(!expired && Math.abs(a.slope-desired)<=Math.max(2*a.slopeSE,0.1/7))return keep('La tendencia de cuatro semanas es compatible con el ritmo de tu plan.');
  if(Math.abs(a.netIntake-target.base)>150)return keep('El promedio registrado, descontando el ejercicio, difiere de tu meta base. Prueba primero la meta actual y vuelve a revisar la tendencia.');
  const proposal=result.eta>p.deadline?{...p,weightKg:currentWeight(s,key),from:key,planStart:key,deadline:result.eta}:null;
  if(proposal){
    proposal.rateKg=Math.abs(proposal.goalKg-proposal.weightKg)*7/(dayNumber(proposal.deadline)-dayNumber(key));
    const projected=calculatedDay(s,key,proposal);
    if(positive(projected.base) && !projected.reason && proposal.rateKg>0){
      return {...result,proposal,proposedBase:projected.base,title:'Proponer un ajuste',message:'El ritmo observado es más lento que el elegido. Puedes ampliar el plazo para acercarlo a tu tendencia actual.'};
    }
  }
  return {...result,title:'Proponer un ajuste',message:'El ritmo observado se aparta del elegido incluso con una ingesta cercana a la meta. Revisa el ritmo o el plazo en Mi plan para previsualizar las calorías antes de guardar.'};
}

export function weeklyNutritionCard(s,key){
  const r=weeklyNutritionDecision(s,key),t=r.target;
  const rate=n=>(n>0?'+':'')+num(n,2)+' lb/semana';
  const dates={day:'numeric',month:'short',year:'numeric'};
  return `<section class="lift-card"><small>Meta diaria · ${parseDay(key).toLocaleDateString('es-DO',dates)}</small><h2>${positive(t.kcal)?num(t.kcal,0)+' kcal':'Pendiente'}</h2>
  ${positive(t.base)?`<p>${num(t.base,0)} kcal de base + ${num(t.knownBurn,0)} kcal de ejercicio registrado${t.burned==null?' (parcial)':''}</p>`:''}
  <h3>${r.title}</h3><p>Últimos 7 días cerrados · ${r.complete} completos y ${r.partial} parciales.</p><p>${esc(r.message||'Configura tu objetivo.')}</p>
  ${r.observed!=null?`<p>Ritmo observado · ${rate(r.observed)}<br>Ritmo elegido · ${rate(r.desired)}</p>${r.desired!==0?`<small>${r.eta?'Fecha estimada si continúa la tendencia · '+parseDay(r.eta).toLocaleDateString('es-DO',dates):'Sin fecha estimada fiable con esta tendencia.'}</small>`:''}`:''}
  ${t.reason && t.reason!==r.message?`<p>${esc(t.reason)}</p>`:''}
  ${r.proposal?`<p>Con el plazo propuesto · ${num(r.proposedBase,0)} kcal/día antes del ejercicio.</p>`:''}
  ${key===today()?`<button class="button small" data-act="profile-${r.proposal?'weekly-preview':r.title==='Proponer un ajuste'?'configure':'plan'}">${r.proposal?'Ver propuesta':'Revisar mi plan'}</button>`:''}</section>`;
}

function weighedPlan(p,kg,key) {
  if(!positive(kg)||!positive(p?.goalKg)||p.overrides?.kcal)return null;
  // Once the measured weight reaches the goal, switch the proposal to maintenance.
  const reached=p.goalKg<p.weightKg?kg<=p.goalKg:kg>=p.goalKg;
  const goalKg=p.goalKg===p.weightKg || reached ? kg : p.goalKg;
  return {...p,weightKg:kg,goalKg,deadline:goalKg===kg?null:p.deadline,from:key,planStart:key};
}
function bmiCard(bmi,p,kg,measured){
  if(bmi==null)return '<section class="bmi-card"><h3>Tu IMC</h3><p>Registra tu peso y estatura para calcularlo.</p></section>';
  const bands=[['Peso bajo','Menos de 18,5'],['Peso saludable','18,5 a <25'],['Sobrepeso','25 a <30'],['Obesidad','30 o más']];
  const index=bmi<18.5?0:bmi<25?1:bmi<30?2:3;
  const adult=p?.age>=20&&!p.special;
  const position=Math.min(100,Math.max(0,(bmi-13)/27*100));
  return `<section class="bmi-card"><h3>Índice de masa corporal</h3>
    <div class="bmi-reading"><strong>${num(bmi,1)}</strong><small>kg/m²</small>${adult?`<b class="bmi-tag bmi-band-${index}">${bands[index][0]}</b>`:''}</div>
    <p class="bmi-inputs">${measured!=null?'Pesaje del día':'Último peso registrado'} · ${num(kg,2)} kg · ${num(p.heightCm,2)} cm</p>
    ${adult?`<div class="bmi-scale" aria-hidden="true" style="--marker:${position}%"><i></i><i></i><i></i><i></i><span></span></div>
    <ul class="bmi-legend">${bands.map(([label,range],i)=>`<li class="bmi-band-${i} ${i===index?'is-current':''}"><i></i><span>${label}</span><small>${range}</small></li>`).join('')}</ul>`:''}
    <details class="credits"><summary>Cómo interpretar el IMC</summary><p>Se calcula dividiendo el peso en kilos por la estatura en metros al cuadrado. Orienta sobre el peso en relación con la estatura. La masa muscular también influye en el resultado. <a href="https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html" target="_blank" rel="noopener">Rangos de IMC para adultos (CDC)</a></p></details></section>`;
}
function measures(api,key,message='') {
  const s=api.state, p=profileAt(s,key), measured=s.weights?.[key], kg=currentWeight(s,key);
  const unit=s.settings.unit;
  const bmi=bodyMassIndex(kg,p?.heightCm), mean=weightAverage(s.weights,key), t=nutritionDay(s,key);
  const proposal=key===today()?weighedPlan(p,measured,key):null;
  const next=proposal?calculatedDay(s,key,proposal):null;
  const row=(label,value)=>`<p class="calc-row"><span>${label}</span><b>${value}</b></p>`;
  const energy=n=>Number.isFinite(n)?num(n,0)+' kcal':'Pendiente';
  const weight=n=>displayWeight(n,unit), photo=s.weightPhotos?.[key];
  const ranges=[['7','7 días'],['30','30 días'],['all','Todo']];
  const range=api.ui.weightRange||'30';
  const start=range==='all'?'':dayKey(addDays(parseDay(key),1-Number(range)));
  api.open('Peso y progreso',`<div class="weight-sheet">
    ${key<=today()?`<form id="weight-form" class="panel weight-entry">
      <div class="panel-title"><div><h3>${measured!=null?'Editar pesaje':'Registrar peso'}</h3><p>${calendarDate(parseDay(key),true)}</p></div>${ic('target',22)}</div>
      <label class="field-label">Peso (${unit})<input inputmode="decimal" required name="weighing" autocomplete="off" value="${weightText(measured,unit)}"></label>
      <div class="weight-entry-media">${photo?`<img class="weight-entry-thumb" data-photo="${esc(photo)}" alt="Foto adjunta al pesaje">`:''}
        <label class="button weight-photo-picker">${ic('camera',18)} <span data-weigh-photo>${photo?'Cambiar foto':'Añadir foto (opcional)'}</span>
        <input type="file" name="weightPhoto" accept="image/*" aria-label="Foto del pesaje"></label></div>
      ${photo?'<label class="weight-remove-photo"><input type="checkbox" name="removePhoto">Quitar foto al guardar</label>':''}
      <button type="submit" class="button primary wide" data-act="profile-weigh" data-day="${key}" data-unit="${unit}">${ic('check')} Guardar pesaje</button>
      ${message?`<p class="weight-saved" role="status">${esc(message)}</p>`:''}
    </form>`:''}
    <div class="segmented weight-ranges" role="group" aria-label="Periodo del peso">
      ${ranges.map(([value,label])=>btn('profile-weight-range',label,'',range===value?'on':'',`data-day="${key}" data-value="${value}" aria-pressed="${range===value}"`)).join('')}</div>
    ${weightTrend(s,{start,end:key})}
    ${btn('weight-history','Ver pesajes y fotos','history','button wide',`data-day="${key}"`)}
    <details class="credits weight-context"><summary>IMC y datos de tu plan</summary>
    ${bmiCard(bmi,p,kg,measured)}
    ${row('Media de los últimos 7 días',mean.count?weight(mean.kg)+' · '+mean.count+' de 7 días':'Sin pesajes')}
    <h3>Cómo se calcula tu día</h3>
    ${row('Reposo estimado',energy(t.rest))}${row('Sin entrenar, con actividad cotidiana',energy(t.maintenance))}
    ${t.rest!=null?`<details class="credits"><summary>Datos usados para el gasto</summary><p>Mifflin–St Jeor · ${num(kg,2)} kg · ${num(p.heightCm,1)} cm · ${num(p.age)} años · ecuación ${p.sex==='male'?'masculina':'femenina'}.</p>${t.maintenance!=null?`<p>Actividad cotidiana seleccionada · ${activities[p.activity]} · factor ×${num(Number(p.activity),1)}. Para el total de 24 horas se suman las calorías activas registradas.</p>`:''}</details>`:''}
    ${p?.overrides?.kcal?row('Base fijada por ti',energy(t.base)):row(t.deficit<0?'Superávit estimado':'Déficit estimado',energy(Number.isFinite(t.deficit)?Math.abs(t.deficit):null))+row('Meta antes del ejercicio',energy(t.base))}
    ${row('Entrenamiento registrado',energy(t.knownBurn)+(t.burned==null?' · parcial':''))}${row('Meta del día',energy(t.kcal))}
    <p class="plan-muted">${esc(t.reason||'La actividad cotidiana y el gasto del ejercicio son estimaciones. Los pasos se muestran por separado.')}</p>
    ${next && next.base!=null && (p.weightKg!==measured || p.goalKg!==proposal.goalKg)?`<p>Con tu pesaje de hoy, la base estimada sería <b>${energy(next.base)}</b> al día${proposal.goalKg===measured?' para mantener este peso':' hasta la fecha objetivo actual'}.</p><button class="plan-primary" data-act="profile-apply-weight" data-day="${key}">Usar este peso en mi plan</button>`:next?.reason && next.base==null?`<p>${esc(next.reason)}</p>`:''}
    <button class="button wide" data-act="profile-open">Editar perfil y consultar fuentes</button></details></div>`);
}
function profileForm(p, next=false) {
  const input=(key,label,attrs='')=>`<label class="form-line">${label}<input name="${key}" type="number" step="any" ${attrs} value="${esc(p[key]??'')}"></label>`;
  const select=(key,label,opts)=>`<label class="form-line">${label}<select name="${key}"><option value="">Elegir</option>${Object.entries(opts).map(([v,title])=>`<option value="${v}" ${String(p[key])===v?'selected':''}>${title}</option>`).join('')}</select></label>`;
  return `<form id="nutrition-profile" data-next="${next?'plan':''}" data-initial-weight="${esc(p.weightKg??'')}">
  ${input('weightKg','Peso actual (kg)','min="0.1"')}${input('age','Edad (años)','min="1" max="120"')}${input('heightCm','Estatura (cm)','min="1" max="300"')}
  ${select('sex','Sexo usado en la ecuación',{female:'Femenino',male:'Masculino'})}
  ${select('activity','Actividad fuera del gimnasio',activities)}
  <label class="form-line">Embarazo o lactancia<input type="checkbox" name="special" ${p.special?'checked':''}></label>
  <button type="button" class="button primary wide" data-act="profile-save">${next?'Guardar y continuar':'Guardar perfil'}</button>
  ${next?'':'<button type="button" class="button wide" data-act="profile-plan">Ver mi plan</button><button type="button" class="button wide" data-act="profile-goals">Editar objetivos nutricionales</button>'}
  <details class="credits"><summary>Cómo se estiman tus metas</summary>
  <p>El peso objetivo y el plazo los eliges tú. Estimamos el gasto en reposo con edad, estatura, peso y sexo. Multiplicamos por un factor de actividad cotidiana de 1,4, 1,6 o 1,8 según tu elección. Añadimos las calorías activas de tus sesiones una vez. <a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noopener">Mifflin–St Jeor</a> · <a href="https://www.niddk.nih.gov/bwp" target="_blank" rel="noopener">NIDDK</a></p>
  <p>Para estimar una meta de comida usamos el modelo linealizado de Hall y Chow. Parte de un peso inicialmente estable y supone actividad habitual constante. Utiliza dos promedios poblacionales: 9.100 kcal/kg de cambio de peso y 22 kcal/día por kg de cambio. Es una aproximación para cambios modestos de peso. El gasto individual y la fecha real pueden diferir. <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC3127505/" target="_blank" rel="noopener">Hall y Chow, ecuación y parámetros</a></p>
  <p>Al elegir pérdida de peso, el plazo determina el déficit estimado. Por debajo de 1.000 kcal/día se conserva el objetivo de peso y la meta de comida queda pendiente de valoración. Para aumentar de peso se mantiene el margen de 500 kcal/día. <a href="https://www.niddk.nih.gov/bwp" target="_blank" rel="noopener">Umbral del planificador del NIDDK</a> · <a href="https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/healthy-ways-to-gain-weight/" target="_blank" rel="noopener">NHS, aumento de peso</a></p>
  <p>Como reparto orientativo usamos 50 % de carbohidratos, 20 % de proteína y 30 % de grasa. La meta de agua bebida y el límite de azúcar total son personales. <a href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/reference-values-macronutrients.html" target="_blank" rel="noopener">Rangos de referencia</a></p></details></form>`;
}
export async function profileAction(act,button,api) {
  if(['profile-measures','profile-weigh','profile-apply-weight','profile-weight-range'].includes(act)) {
    const key=button.dataset.day||today();
    if(act==='profile-weight-range'&&['7','30','all'].includes(button.dataset.value))api.ui.weightRange=button.dataset.value;
    if(act==='profile-weigh'){
      if(key>today()||!button.form.reportValidity())return true;
      const {unit}=button.dataset, form=button.form, input=form.elements.weighing;
      const value=decimal(input.value);
      if(!positive(value)){input.focus();api.toast('Escribe un peso mayor que cero.');return true;}
      const kg=inKg(value,unit), file=form.elements.weightPhoto.files?.[0], remove=form.elements.removePhoto?.checked;
      let bytes;
      if(file){
        try{const photo=await photoBlob(file);bytes=await photo.arrayBuffer();}
        catch{api.toast('No se pudo abrir la foto. Elige otra imagen.');return true;}
      }
      await api.change((s,photos)=>{
        s.weights??={};
        if(decimal(weightText(s.weights[key],unit))!==value)s.weights[key]=kg;
        if(bytes||remove){
          s.weightPhotos??={};
          const old=s.weightPhotos[key];
          if(bytes){
            const id='weight-'+uid();
            photos.put(bytes,id);
            s.weightPhotos[key]=id;
          }else delete s.weightPhotos[key];
          if(old)photos.delete(old);
        }
      });
      api.render();
      if(form.isConnected&&form.closest('dialog')?.open)measures(api,key,bytes?'Peso y foto guardados.':'Peso guardado.');
      return true;
    }
    if(act==='profile-apply-weight' && key===today()){
      await persist(api,(p,s)=>{
        const next=weighedPlan(p,s.weights?.[key],key);
        if(!next || calculatedDay(s,key,next).base==null)return false;
        Object.assign(p,next);
        s.settings.bodyKg=p.weightKg;
      });
    }
    measures(api,key);return true;
  }
  if (act==='profile-open') {api.open('Mi perfil',profileForm({...api.state.profile,weightKg:currentWeight(api.state,today())}));return true;}
  if (act!=='profile-save') return planAction(act,button,api);
  const form=button.closest('form');
  if(form.dataset.next==='plan'){
    for(const key of ['weightKg','heightCm','age','sex','activity'])form.elements[key].required=true;
  }
  if (!form.reportValidity()) return true;
  const fd=new FormData(form), p={from:dayKey(new Date())};
  for(const k of ['weightKg','age','heightCm']) p[k]=fd.get(k)===''?null:Number(fd.get(k));
  if (p.age!=null&&!Number.isInteger(p.age)) {api.toast('Introduce tu edad en años enteros.');return true;}
  for(const k of ['activity','sex']) p[k]=fd.get(k)||null;
  p.special=fd.has('special');
  await api.change(s=>{
    const previous=s.profile;
    if(positive(p.weightKg)&&p.weightKg!==Number(form.dataset.initialWeight)) (s.weights??={})[p.from]=p.weightKg;
    for(const k of ['goalKg','deadline','water','sugar'])p[k]=previous?.[k]??null;
    if(previous?.goalKg&&positive(p.weightKg)){
      const next=weighedPlan({...previous,overrides:{}},p.weightKg,p.from);
      p.goalKg=next.goalKg;
      p.deadline=next.deadline;
    }
    // Preserve the original interval when the starting weight, goal and deadline are unchanged.
    p.planStart=previous && ['weightKg','goalKg','deadline'].every(k=>p[k]===previous[k]) ? previous.planStart||previous.from : p.from;
    p.overrides={...(previous?.overrides||{})};
    if(previous?.planUnit)p.planUnit=previous.planUnit;
    if(previous?.rateKg && previous.deadline===p.deadline && previous.goalKg===p.goalKg)p.rateKg=previous.rateKg;
    s.profile=p;s.settings.bodyKg=p.weightKg;
    s.profileVersions=[...(s.profileVersions||[]).filter(v=>v.from<p.from),p];
  });
  const next=form.dataset.next==='plan';api.close();api.render();
  if(next || (!api.state.profile?.goalKg && [p.weightKg,p.heightCm,p.age].every(positive)&&p.activity&&p.sex))openPlan(api);else api.toast('Perfil guardado.');return true;
}

// Drafts live only while comparing options. Persist only an explicitly confirmed plan.
let draft=null;
const lbs=2.20462262185;
const toUnit=(kg,unit)=>kg*(unit==='lb'?lbs:1);
const fromUnit=(n,unit)=>n/(unit==='lb'?lbs:1);
const today=()=>dayKey(new Date());
const dateText=key=>parseDay(key).toLocaleDateString('es-DO',{day:'numeric',month:'long',year:'numeric'});
const action=(act,text,cls='plan-primary')=>`<button type="button" class="${cls}" data-act="profile-${act}">${text}</button>`;
const preview=(p,s)=>daily({...s,history:(s.history||[]).filter(w=>w.day!==today())},today(),p);
const planCard=(inner)=>`<div class="plan-flow">${inner}</div>`;
function savedPlan(api,key){
  const p=profileAt(api.state,key), t=nutritionDay(api.state,key);
  const unit=p?.planUnit||(api.state.settings?.unit==='lbs'?'lb':'kg');
  const weight=n=>positive(n)?num(toUnit(n,unit),2)+' '+unit:'Pendiente';
  const row=(label,value)=>`<p class="calc-row"><span>${label}</span><b>${value}</b></p>`;
  const editing=key===today();
  api.open('Mi plan',planCard(`<p class="plan-muted">${dateText(key)}</p>
    ${p?`<div class="plan-preview">${intakeSummary(p,t,true)}</div><h3>Objetivo de peso</h3>${row('Último peso registrado',weight(currentWeight(api.state,key)))}${row('Peso objetivo',weight(p.goalKg))}${p.deadline?row('Fecha objetivo',dateText(p.deadline)):''}
    ${adaptationDetails(t.adaptation)}
    <h3>Metas del día</h3>${fields.slice(1,4).map(([k,label,u])=>row(label,Number.isFinite(t[k])?num(t[k])+' '+u:'Pendiente')).join('')}
    <p class="plan-muted">${esc(t.reason||'La meta diaria incluye las calorías activas registradas para esta fecha.')}</p>`:'<p class="plan-preview">Todavía no hay un plan guardado para esta fecha.</p>'}
    ${editing&&p?.overrides?.kcal&&calculatedDay(api.state,key,p).kcal!=null?action('automatic','Usar calorías de mi objetivo de peso','button wide'):''}
    ${editing?action('configure',p?'Ajustar plan de peso':'Configurar mi plan'):action('plan','Ver plan de hoy')}
    ${editing&&p?action('goals','Editar objetivos nutricionales','button wide'):''}`));
}
function openPlan(api){
  const p={...api.state.profile,weightKg:currentWeight(api.state,today())};
  if(!p || ![p.weightKg,p.age,p.heightCm].every(positive)||!p.sex||!p.activity){
    api.open('Completa tu perfil',profileForm(p||{},true));return;
  }
  const unit=p.planUnit||(api.state.settings?.unit==='lbs'?'lb':'kg');
  const goalKg=weighedPlan({...api.state.profile,overrides:{}},p.weightKg,today())?.goalKg??p.weightKg;
  draft={...p,overrides:{...p.overrides},from:today(),planStart:today(),planUnit:unit,goalKg,rateKg:p.rateKg||1/lbs};
  delete draft.overrides.kcal;
  weightPage(api);
}
function weightPage(api){
  const u=draft.planUnit,display=toUnit(draft.goalKg,u), current=toUnit(draft.weightKg,u);
  api.open('Peso deseado',planCard(`<div class="plan-steps"><b></b><i></i><i></i></div><h3>¿Cuál es tu peso deseado?</h3>
  <div class="plan-unit"><button type="button" data-act="profile-unit" data-unit="kg" aria-pressed="${u==='kg'}">kg</button><button type="button" data-act="profile-unit" data-unit="lb" aria-pressed="${u==='lb'}">lb</button></div>
  <label class="plan-number">Peso objetivo <span><input id="plan-weight" aria-label="Peso deseado" type="number" step="any" min="0.1" value="${Number(display.toFixed(2))}"> ${u}</span></label>
  <label class="plan-ruler"><span class="sr">Ajustar el peso deseado</span><input type="range" id="plan-weight-range" min="${Math.min(display,Math.max(1,Math.floor(current*.55)))}" max="${Math.ceil(Math.max(current*1.3,display))}" step="0.1" value="${display}"></label>
  <p class="plan-muted">Peso actual · ${num(current,1)} ${u}</p>${action('pace','Siguiente')}`));
  const input=document.getElementById('plan-weight'), range=document.getElementById('plan-weight-range');
  range.oninput=()=>{input.value=range.value;draft.goalKg=fromUnit(Number(range.value),u);};
  input.oninput=()=>{draft.goalKg=fromUnit(input.valueAsNumber,u);if(positive(draft.goalKg))range.value=input.value;};
}
function estimateDeadline(){
  const diff=Math.abs(draft.weightKg-draft.goalKg);
  draft.deadline=dayKey(addDays(parseDay(draft.from),Math.ceil(diff*7/draft.rateKg)));
}
function intakeSummary(p,t,withActivity=false){
  if(t.kcal==null)return `<p>${esc(t.reason||'Completa tu perfil para calcular la meta diaria.')}</p>`;
  const direction=p.goalKg<p.weightKg?'Pérdida':'Aumento';
  const pace=p.overrides?.kcal?'Meta de comida fijada por ti.':Number.isFinite(t.projectedWeeklyLb)&&p.goalKg!==p.weightKg?
    `${direction} media estimada: ${num(t.projectedWeeklyLb,2)} lb por semana.`:'';
  return `<span>${withActivity?'Meta de comida para este día':'Meta de comida antes del ejercicio'}</span><strong class="intake-value">${num(t.kcal,0)} kcal/día</strong>${pace?`<p>${pace}</p>`:''}${!withActivity&&t.reason&&!p.overrides?.kcal?`<p>${esc(t.reason)}</p>`:''}`;
}
function adaptationDetails(a){
  if(!a)return '';
  const status=a.active?(a.offset===0?'La tendencia coincide con la estimación inicial.':`Ajuste aplicado al gasto diario estimado: ${a.offset>0?'+':''}${a.offset} kcal.`):
    ({coverage:'Reuniendo registros.',exercise:'Hay entrenamientos pendientes de calorías.',noise:'Los pesajes todavía fluctúan demasiado.',profile:'El perfil cambió durante el período.'}[a.reason]);
  return `<details class="credits"><summary>Ajuste automático · ${a.active?'activo':'pendiente'}</summary><p>${status} Últimos 28 días anteriores: ${a.meals} diarios completos con calorías y ${a.weights} pesajes.</p><p>Por semana se usan al menos 6 diarios con ejercicio contabilizado y 4 pesajes. Tanda aplica un cuarto de la diferencia estimada, hasta ±150 kcal respecto al cálculo inicial. Los registros incompletos pueden sesgar la estimación.</p></details>`;
}
function updateSimulation(api,manualDate=false){
  if(!manualDate)estimateDeadline();
  document.getElementById('plan-deadline').value=draft.deadline;
  const base=preview(draft,api.state), box=document.getElementById('pace-preview'), out=document.getElementById('pace-value');
  out.textContent=num(toUnit(draft.rateKg,draft.planUnit),2)+' '+draft.planUnit+' por semana';
  for(const b of document.querySelectorAll('.pace-presets button')) b.setAttribute('aria-pressed',String(Math.abs(draft.rateKg-Number(b.dataset.rate))<.002));
  box.innerHTML=intakeSummary(draft,base);
}
function pacePage(api){
  const u=draft.planUnit, lo=0.3/lbs, hi=2/lbs, rate=draft.rateKg;
  const change=draft.goalKg>draft.weightKg?'Aumento':'Pérdida';
  api.open('Ritmo de cambio',planCard(`<div class="plan-steps"><b></b><b></b><i></i></div><h3>¿A qué ritmo quieres alcanzar tu objetivo?</h3>
  <div id="pace-preview" class="plan-preview" aria-live="polite"></div>
  <p class="plan-muted">${change} semanal solicitada</p><output class="pace-display" id="pace-value"></output>
  <input aria-label="${change} semanal en ${u}" id="pace-range" type="range" step="any" min="${toUnit(lo,u)}" max="${toUnit(hi,u)}" value="${toUnit(rate,u)}">
  <div class="pace-presets">${[[0.3,'Gradual'],[1,'Intermedio'],[2,'Rápido']].map(([v,label])=>`<button type="button" data-act="profile-rate" data-rate="${v/lbs}"><b>${num(toUnit(v/lbs,u),2)} ${u}</b><small>${label}</small></button>`).join('')}</div>
  <label class="form-line">Fecha objetivo<input type="date" id="plan-deadline" min="${dayKey(addDays(parseDay(today()),1))}"></label>
  <div class="plan-buttons">${action('back-weight','Volver','plan-secondary')}${action('review','Ver mi plan')}</div>`));
  document.getElementById('plan-deadline').onchange=e=>{
    const days=dayNumber(e.target.value)-dayNumber(draft.from);
    if(!(days>0)){updateSimulation(api,true);return;}
    draft.deadline=e.target.value;draft.rateKg=Math.abs(draft.weightKg-draft.goalKg)*7/days;
    document.getElementById('pace-range').value=toUnit(draft.rateKg,u);
    updateSimulation(api,true);
  };
  document.getElementById('pace-range').oninput=e=>{draft.rateKg=fromUnit(e.target.valueAsNumber,u);updateSimulation(api);};
  if(draft.deadline>draft.from)document.getElementById('plan-deadline').onchange({target:{value:draft.deadline}});
  else updateSimulation(api);
}
function reviewPage(api){
  const t=preview(draft,api.state),loss=draft.weightKg-draft.goalKg;
  const automatic=preview({...draft,overrides:{}},api.state);
  if(automatic.kcal==null){
    if(automatic.lowIntake){
      api.open('Tu objetivo de peso',planCard(`<p>${dateText(draft.deadline)} · ${num(automatic.requestedWeeklyLb,2)} lb por semana solicitadas</p><p class="plan-preview">${esc(automatic.reason)}</p><div class="plan-buttons">${action('back-pace','Volver','plan-secondary')}${action('confirm','Guardar objetivo')}</div>`));return;
    }
    api.open('Revisa tu propuesta',planCard(`<p class="plan-preview">${esc(automatic.reason)}</p>
      ${action(loss!==0?'back-pace':'back-weight',loss!==0?'Cambiar ritmo':'Cambiar peso objetivo')}${action('plan','Ver plan guardado','button wide')}`));return;
  }
  api.open('Tu plan',planCard(`<div class="plan-steps"><b></b><b></b><b></b></div><h3>Tu plan está listo</h3>
  <div class="plan-preview">${intakeSummary(draft,t)}</div><p>${loss!==0?'Objetivo elegido · '+num(toUnit(draft.goalKg,draft.planUnit),2)+' '+draft.planUnit+' para el '+dateText(draft.deadline):'Mantener tu peso actual'}</p>
  <div class="plan-rings">${fields.slice(0,4).map(([k,l,u,c])=>`<button type="button" data-act="profile-draft-goals"><span>${l}</span><b style="--ring:${c}">${num(t[k])}<small>${u}</small></b></button>`).join('')}</div>
  <p class="plan-muted">Objetivos diarios antes del ejercicio registrado. ${api.state.profile?.overrides?.kcal&&!draft.overrides.kcal?'Al confirmar, la meta de peso sustituirá tus calorías manuales.':'Puedes tocar una cifra para editarla.'}</p>
  <div class="plan-buttons">${action('back-weight','Volver','plan-secondary')}${action('confirm','Confirmar plan')}</div>`));
}
function goalPage(api,inPlan,focus){
  const p=inPlan?draft:api.state.profile||{}, auto=preview({...p,overrides:{}},api.state);
  const water=focus==='water';
  const field=([k,label,u,c])=>`<label class="goal-field"><i style="--ring:${c||'#a3b49f'}"></i><span>${label}<input type="number" name="${k}" step="any" min="${k==='kcal'?1:0}" placeholder="${auto[k]??'Sin meta'}" value="${esc(p.overrides?.[k]??(['water','sugar'].includes(k)?p[k]:null)??'')}" aria-label="${esc(label)}"></span><small>${u}</small></label>`;
  api.open('Objetivos nutricionales',planCard(`<form id="plan-goals" data-draft="${inPlan}"><h3>Editar objetivos diarios</h3><p class="plan-muted">Escribe tus valores o deja cada campo vacío para usar su estimación. Las calorías se indican antes de sumar el ejercicio.</p>
  ${water?field(fields.at(-1)):''}
  <details class="credits"><summary>Ver evolución antes de ajustar</summary>${weightChart(api.state,today(),p.goalKg)}</details>${[fields[0],fields[2],fields[1],fields[3]].map(field).join('')}<details><summary>${water?'Ver otros nutrientes':'Ver nutrientes y agua'}</summary>${fields.slice(4,water?-1:undefined).map(field).join('')}</details>
  <div class="plan-buttons">${action('revert','Revertir','plan-secondary')}${action('goals-save','Hecho')}</div></form>`));
}
async function persist(api,edit){
  const key=today();
  await api.change(s=>{
    const p={...(s.profile||{}),from:key};if(edit(p,s)===false)return;
    if(!p.planStart)p.planStart=s.profile?.planStart||s.profile?.from||key;
    s.profile=p;s.profileVersions=[...(s.profileVersions||[]).filter(v=>v.from<key),p];
  });
  api.close();api.render();
}
async function planAction(act,button,api){
  switch(act){
    case 'profile-weekly-preview':{
      const r=weeklyNutritionDecision(api.state,today());
      if(!r.proposal){api.render();return;}
      draft={...r.proposal,overrides:{...r.proposal.overrides},planUnit:r.proposal.planUnit||(api.state.settings?.unit==='lbs'?'lb':'kg')};
      reviewPage(api);break;
    }
    case 'profile-plan':savedPlan(api,button.dataset.day||today());break;
    case 'profile-configure':openPlan(api);break;
    case 'profile-back-pace':pacePage(api);break;
    case 'profile-unit':if(!positive(draft.goalKg)){api.toast('Introduce el peso deseado.');return true;}draft.planUnit=button.dataset.unit;weightPage(api);break;
    case 'profile-back-weight':weightPage(api);break;
    case 'profile-pace':
      if(!positive(draft.goalKg)){api.toast('Indica un peso objetivo mayor que cero.');break;}
      if(Math.abs(draft.goalKg-draft.weightKg)<.005)draft.goalKg=draft.weightKg;
      if(draft.goalKg===draft.weightKg){draft.deadline=null;reviewPage(api);}else pacePage(api);break;
    case 'profile-rate':draft.rateKg=Number(button.dataset.rate);document.getElementById('pace-range').value=toUnit(draft.rateKg,draft.planUnit);updateSimulation(api);break;
    case 'profile-review':reviewPage(api);break;
    case 'profile-automatic':
      await persist(api,(p,s)=>{if(calculatedDay(s,today(),p).kcal==null)return false;p.overrides={...p.overrides};delete p.overrides.kcal;});
      savedPlan(api,today());break;
    case 'profile-confirm':
      await persist(api,p=>Object.assign(p,{weightKg:draft.weightKg,goalKg:draft.goalKg,deadline:draft.deadline,rateKg:draft.rateKg,planUnit:draft.planUnit,planStart:today(),water:draft.water,sugar:draft.sugar,overrides:{...draft.overrides}}));
      draft=null;savedPlan(api,today());api.toast('Plan confirmado.');break;
    case 'profile-goals':goalPage(api,false,button.dataset.focus);break;
    case 'profile-draft-goals':goalPage(api,true);break;
    case 'profile-revert':for(const input of button.form.querySelectorAll('input'))input.value='';break;
    case 'profile-goals-save':{
      const form=button.form;if(!form.reportValidity())break;
      const overrides={};
      for(const [name,value] of new FormData(form))if(value!=='')overrides[name]=Number(value);
      if(overrides.kcal!=null) {
        const p=form.dataset.draft==='true'?draft:api.state.profile;
        if(p?.age!=null&&p.age<19){api.toast('En menores de 19 años la meta calórica requiere orientación individual.');break;}
        if(overrides.kcal<(p?.sex==='male'?1500:1200)){api.toast('Revisa la meta diaria. Esa ingesta requiere valoración individual.');break;}
      }
      if(form.dataset.draft==='true'){draft.overrides=overrides;draft.water=null;draft.sugar=null;reviewPage(api);}
      else {await persist(api,p=>{p.overrides=overrides;p.water=null;p.sugar=null;});api.toast('Objetivos guardados.');}
      break;
    }
    default:return false;
  }
  return true;
}
