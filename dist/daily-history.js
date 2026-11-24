import {weeklyReview} from './trends.js';
import {addDays,dayKey,duration,fromKg,num,parseDay,plural,shortDate} from './model.js';
import {due,markedDays,succeeded} from './habits.js';
import {sumNutrition} from './food.js';
import {nutritionDay,weeklyNutritionCard} from './profile.js';
import {stepsDay} from './steps.js';
import {activityPage} from './training.js';
import {btn,cap,emptyState,esc,ic,pageHeading} from './ui.js';

export function recordedDates(s){
  const keys=new Set(s.history.map(w=>w.day));
  for(const [key,d] of Object.entries(s.food?.days||{})){
    if(d.entries?.length || d.water!=null || d.complete)keys.add(key);
  }
  for(const source of [s.weights,s.steps?.manual,s.steps?.imported?.days]){
    for(const [key,value] of Object.entries(source||{}))if(Number.isFinite(value))keys.add(key);
  }
  for(const h of s.habits){
    for(const key of [...h.days,...(h.omitted||[])])keys.add(key);
  }
  return [...keys].sort().reverse();
}

export function dayOverview(s,key){
  const sessions=s.history.filter(w=>w.day===key);
  const day=s.food?.days?.[key], entries=day?.entries||[];
  const goals=s.habits.filter(h=>h.type!=='track'&&due(h,key)
    && !(h.type==='task'&&h.days.some(k=>k>=h.start&&k<key)));
  const achieved=goals.filter(h=>succeeded(h,markedDays(h,s.history),key)).length;
  const energy=nutritionDay(s,key);
  return {sessions,ms:sessions.reduce((n,w)=>n+w.ms,0),intake:sumNutrition(entries).kcal,
    foodCount:entries.length,complete:!!day?.complete,water:day?.water,steps:stepsDay(s,key),weight:s.weights?.[key],
    goalCount:goals.length,achieved,burned:energy.burned,
    total:Number.isFinite(energy.burned)&&Number.isFinite(energy.maintenance)?energy.burned+energy.maintenance:null};
}

const kcal=value=>value==null?'Pendiente':num(value,0)+' kcal';
function photoButton(w,inGallery){
  return `<button type="button" class="${inGallery?'gallery-photo':'journal-photo'}" data-act="history-photo" data-id="${esc(w.id)}" aria-label="Ver foto de ${esc(w.name)} del ${shortDate(parseDay(w.day))}"><img data-photo="${esc(w.id)}" alt="">${inGallery?`<span>${shortDate(parseDay(w.day))} · ${esc(w.name)}</span>`:''}</button>`;
}
function metric(icon,label,value,action,day){
  const tag=action?'button':'div',attrs=action?` type="button" data-act="${action}" data-day="${day}"`:'';
  return `<${tag} class="journal-metric ${action?'journal-link':''}"${attrs}><small>${ic(icon,15)}${label}</small><b>${value}</b></${tag}>`;
}
function dateCard(s,key){
  const d=dayOverview(s,key),date=parseDay(key),photos=d.sessions.filter(w=>w.hasPhoto);
  const dateName=cap(date.toLocaleDateString('es-DO',{weekday:'long',day:'numeric',month:'short'}));
  const extras=[d.water!=null?num(d.water)+' ml de agua':'',d.steps!=null?num(d.steps,0)+' pasos':'',d.weight!=null?num(d.weight,2)+' kg':''].filter(Boolean);
  return `<article class="journal-card" data-history-day="${key}"><header><h3>${dateName}</h3>${d.foodCount?`<span class="journal-status ${d.complete?'complete':''}">${d.complete?'Diario completo':'Diario parcial'}</span>`:''}</header>
    <div class="journal-grid">
    ${metric('timer','Entrenado',d.sessions.length?duration(d.ms):'Sin sesión',null,key)}
    ${metric('meal','Comido',d.foodCount?kcal(d.intake):'Sin registro','history-food-day',key)}
    ${metric('fire','Gasto total est.',kcal(d.total),null,key)}
    ${metric('habits','Hábitos logrados',d.goalCount?d.achieved+' de '+d.goalCount:'Sin meta','history-habit-day',key)}</div>
    ${d.sessions.length?`<div class="journal-sessions"><small>Ejercicio · ${kcal(d.burned)}</small>${d.sessions.map(w=>`<button type="button" data-act="record" data-id="${esc(w.id)}"><span>${esc(w.name)}</span><small>${duration(w.ms)}${w.kind==='cardio'&&w.cardio.km!=null?' · '+num(w.cardio.km,3)+' km':''}${w.kind!=='cardio'&&Number.isFinite(w.volume)?' · '+num(fromKg(w.volume,s.settings.unit))+' '+s.settings.unit:''}</small>${ic('right',14)}</button>`).join('')}</div>`:''}
    ${photos.length?`<div class="journal-photos">${photos.map(w=>photoButton(w,false)).join('')}</div>`:''}
    ${extras.length?`<p class="journal-extras">${extras.join(' · ')}</p>`:''}</article>`;
}
export function historyPage(s,ui){
  const keys=recordedDates(s),photoTab=ui.historyTab==='photos';
  const photos=s.history.filter(w=>w.hasPhoto);
  const page=Math.min(ui.historyPage||0,Math.max(0,Math.ceil(keys.length/14)-1));
  const days=keys.slice(page*14,page*14+14);
  const label=keys.length?keys.length+' '+plural(keys.length,'día con registros','días con registros'):'';
  const tabs=[['sessions','calendar','Días'],['activity','train','Actividad'],['weekly','list','Semana'],['photos','photo','Fotos']];
  const header=`<div class="history-heading">${pageHeading('Historial',{icon:'history',label})}<div class="segmented view-tabs" role="group" aria-label="Vista del historial">${tabs.map(([v,icon,title])=>`<button type="button" data-act="history-tab" data-value="${v}" class="${ui.historyTab===v?'on':''}" aria-pressed="${ui.historyTab===v}">${ic(icon,17)}<span>${title}</span></button>`).join('')}</div></div>`;
  if(ui.historyTab==='activity')return header+activityPage(s,ui.activityDays);
  if(ui.historyTab==='weekly'){
    const offset=ui.reviewOffset||0,end=dayKey(addDays(new Date(),-7*offset));
    const focus=ui.reviewFocus||(s.profile?.goalKg<s.profile?.weightKg?'cut':'strength');
    const controls='<div class="panel-title">'+btn('review-week','Anterior','left','button small','data-value="1"')+'<strong>'+shortDate(addDays(parseDay(end),-6))+' – '+shortDate(parseDay(end))+'</strong>'+btn('review-week','Siguiente','right','button small','data-value="-1" '+(offset?'':'disabled'))+'</div>';
    const tabs='<div class="segmented">'+[['strength','Fuerza'],['cut','Definición']].map(([v,l])=>'<button data-act="review-focus" data-value="'+v+'" aria-pressed="'+(focus===v)+'" class="'+(focus===v?'on':'')+'">'+l+'</button>').join('')+'</div>';
    return header+'<section class="lift-flow">'+controls+weeklyNutritionCard(s,end)+tabs+weeklyReview(s,end,focus)+'</section>';
  }
  if(photoTab)return header+(photos.length?`<div class="history-list photo-gallery">${photos.map(w=>photoButton(w,true)).join('')}</div>`:emptyState('photo','Fotos de progreso','Añade una foto al guardar un entrenamiento para verla aquí.'));
  if(!days.length)return header+emptyState('history','Todavía no hay registros','Tus entrenamientos, comidas y hábitos aparecerán por fecha.',btn('nav','Ir a Entrenar','train','button primary','data-to="entrenar"'));
  return header+`<div class="journal-timeline">${days.map((k,i)=>(!i||k.slice(0,7)!==days[i-1].slice(0,7)?`<h2 class="history-month">${cap(parseDay(k).toLocaleDateString('es-DO',{month:'long',year:'numeric'}))}</h2>`:'')+dateCard(s,k)).join('')}</div>
    <div class="journal-pages">${page?btn('history-page','Más recientes','left','button small',`data-page="${page-1}"`):''}${(page+1)*14<keys.length?btn('history-page','Más antiguos','right','button small',`data-page="${page+1}"`):''}</div>`;
}
