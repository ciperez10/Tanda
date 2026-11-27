import {strengthChanges,weeklyReview} from './trends.js';
import {addDays,dayKey,dayNumber,duration,num,parseDay,plural,shortDate,weekStart} from './model.js';
import {due,markedDays,succeeded} from './habits.js';
import {nutritionReading} from './food.js';
import {nutritionDay,weeklyNutritionCard,weightDetails} from './profile.js';
import {dayBalanceReading,energyDifference,estimatedExpenditure} from './day-energy.js';
import {stepsDay} from './steps.js';
import {activityPage,activitySummary} from './training.js';
import {calendarState,weekCalendar} from './week-calendar.js';
import {displayWeight,photoTile,progressPhotos,weightChange,weightOverview,weightTrend} from './weight.js';
import {btn,calendarDate,cap,emptyState,esc,ic,pageHeading} from './ui.js';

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

function habitRows(s){
  return s.habits.filter(h=>h.type!=='track').map(h=>({
    h, marked:markedDays(h,s.history), firstDone:h.type==='task'?h.days.filter(k=>k>=h.start).sort()[0]:undefined
  }));
}

function goalsForDay(habits,key){
  return habits.filter(({h,firstDone})=>due(h,key)&&!(firstDone&&firstDone<key))
    .map(({h,marked})=>({name:h.name,done:succeeded(h,marked,key)}));
}

function dayIntake(s,key){
  const day=s.food?.days?.[key], entries=day?.entries||[];
  const {value,missing}=nutritionReading(entries,'kcal');
  return {intake:entries.length&&!missing?value:null,knownIntake:entries.length?value:null,foodCount:entries.length,complete:!!day?.complete};
}
function dayExpenditure(s,key){
  const goal=nutritionDay(s,key);
  return {burned:goal.burned,knownBurn:goal.knownBurn,total:estimatedExpenditure(goal),maintenanceIssue:goal.maintenanceIssue};
}

export function dayOverview(s,key){
  const sessions=s.history.filter(w=>w.day===key), food=dayIntake(s,key);
  const goals=goalsForDay(habitRows(s),key);
  const {burned,knownBurn,total,maintenanceIssue}=dayExpenditure(s,key);
  return {sessions,ms:sessions.reduce((n,w)=>n+(w.ms||0),0),...food,
    water:s.food?.days?.[key]?.water,steps:stepsDay(s,key),weight:s.weights?.[key],
    goalCount:goals.length,achieved:goals.filter(row=>row.done).length,goals,burned,knownBurn,total,maintenanceIssue,
    balance:energyDifference(food.intake,total)};
}

export function historyRange(period,key,first,today=dayKey(new Date())){
  const date=parseDay(key);
  if(period==='day')return {start:key,end:key};
  const month=period==='month', week=period==='week';
  const start=month?new Date(date.getFullYear(),date.getMonth(),1,12):week?weekStart(date):parseDay(first||today);
  const finish=month?new Date(date.getFullYear(),date.getMonth()+1,0,12):week?addDays(start,6):parseDay(today);
  const end=dayKey(finish);
  return {start:dayKey(start),end:end>today?today:end};
}

export function periodOverview(s,{start,end}){
  const days=recordedDates(s).filter(day=>day>=start&&day<=end);
  let intake=0, intakeDays=0, fullCalorieDays=0, foodDays=0, complete=0, matchedIntake=0, matchedSpent=0, matchedDays=0;
  for(const key of days){
    const food=dayIntake(s,key);
    if(!food.foodCount)continue;
    foodDays++;
    if(food.complete)complete++;
    if(food.knownIntake!=null){intake+=food.knownIntake;intakeDays++;}
    if(food.intake==null)continue;
    fullCalorieDays++;
    if(!food.complete)continue;
    const {total}=dayExpenditure(s,key);
    if(total==null)continue;
    matchedDays++;
    matchedIntake+=food.intake;
    matchedSpent+=total;
  }
  const gym=s.history.filter(w=>w.kind!=='cardio'&&w.day>=start&&w.day<=end);
  const activity=activitySummary(s.history,end,Math.max(0,dayNumber(end)-dayNumber(start)+1));
  const habits=habitRows(s);
  let achieved=0, daysWithGoals=0, allDoneDays=0;
  const last=end>dayKey(new Date())?dayKey(new Date()):end;
  if(habits.length)for(let date=parseDay(start);dayKey(date)<=last;date=addDays(date,1)){
    const goals=goalsForDay(habits,dayKey(date)), count=goals.filter(row=>row.done).length;
    achieved+=count;
    if(goals.length){
      daysWithGoals++;
      if(count===goals.length)allDoneDays++;
    }
  }
  return {days,activity,gym,gymMs:gym.reduce((n,w)=>n+(w.ms||0),0),
    gymDays:new Set(gym.map(w=>w.day)).size,
    intake:intakeDays?intake:null,fullCalorieDays,foodDays,complete,
    matchedDays,matchedIntake,matchedSpent,balance:matchedDays?matchedIntake-matchedSpent:null,
    achieved,daysWithGoals,allDoneDays,weights:weightOverview(s,start,end),
    gains:strengthChanges(s.history,start,end),photos:progressPhotos(s).filter(photo=>photo.day>=start&&photo.day<=end)};
}

const kcal=value=>value==null?'Pendiente':num(value,0)+' kcal';
function balance(value){
  const {tone,amount}=dayBalanceReading(value);
  const labels={deficit:'Déficit estimado',surplus:'Superávit estimado',even:'Balance en equilibrio',pending:'Balance pendiente'};
  return {label:labels[tone],amount:tone==='pending'?'':amount,tone};
}
function setCount(workout){
  return Number.isFinite(workout.sets)?workout.sets:
    (workout.items||[]).reduce((total,item)=>total+(item.sets||[]).filter(set=>set.done!==false).length,0);
}
function sessionList({sessions,ms,burned},gains){
  if(!sessions.length)return '';
  const total=[sessions.length>1?duration(ms):'',burned>0?kcal(burned)+' activas':''].filter(Boolean).join(' · ');
  return '<section class="journal-sessions"><div class="journal-session-head"><h3>Ejercicio</h3>'+
    (total?'<small>'+total+'</small>':'')+'</div>'+sessions.map(w=>{
    const notes=gains.bySession.get(w.id)||[];
    const sets=w.kind==='cardio'?0:setCount(w);
    return '<div class="journal-session"><button type="button" data-act="record" data-id="'+esc(w.id)+'">'+
      '<span><strong>'+esc(w.name)+'</strong><small>'+[w.kind==='cardio'?'Cardio':'Gimnasio',duration(w.ms||0),
      sets?sets+' '+plural(sets,'serie','series'):'',
      w.kind==='cardio'&&w.cardio?.km!=null?num(w.cardio.km,3)+' km':''].filter(Boolean).join(' · ')+'</small></span>'+ic('right',15)+'</button>'+
      notes.map(note=>'<p class="journal-gain">'+ic('medal',15)+esc(note.exercise)+' · '+esc(note.text)+'</p>').join('')+'</div>';
  }).join('')+'</section>';
}
function previewPhotos(photos){
  return photos.length?'<div class="journal-photos">'+photos.map(photo=>photoTile(photo)).join('')+'</div>':'';
}
function habitDetails(d,key){
  if(!d.goalCount)return '';
  return `<details class="journal-habit-details"><summary>${ic('habits',17)} <span>Hábitos logrados</span><b>${d.achieved} de ${d.goalCount}</b></summary>
    <ul class="journal-habits">${d.goals.map(h=>`<li>${ic(h.done?'check':'minus',16)}<span>${esc(h.name)}</span><small ${h.done?'class="sr"':''}>${h.done?'Logrado':key<dayKey(new Date())?'Sin cumplir':'Pendiente'}</small></li>`).join('')}</ul>
    ${btn('history-habit-day','Abrir Hábitos','right','fd-link',`data-day="${key}"`)}</details>`;
}
function pendingBalance(d,key){
  const today=dayKey(new Date());
  const notice=(message,action='')=>`<div class="journal-balance-note"><p>${esc(message)}</p>${action}</div>`;
  if(key>today)return notice('El balance estará disponible cuando llegue este día y tengas registros.');
  const foodAction=(mode,label)=>btn('history-food-day',label,'right','fd-link',`data-day="${key}" data-complete="${mode}"`);
  if(!d.foodCount)return notice('Falta registrar la comida de este día.',foodAction('meal','Añadir comida'));
  if(d.intake==null)return notice('Faltan calorías en una o más comidas.',foodAction('kcal','Completar calorías'));
  if(d.maintenanceIssue){
    const message=key===today?d.maintenanceIssue:'El gasto necesita datos del perfil de esta fecha. '+d.maintenanceIssue;
    return notice(message,btn('profile-open',key===today?'Revisar mi perfil':'Ver mi perfil actual','right','fd-link'));
  }
  const workout=d.sessions.find(w=>!Number.isFinite(w.activeKcal)||w.activeKcal<0);
  if(workout)return notice('Faltan las calorías activas de '+workout.name+'.',
    btn(workout.kind==='cardio'?'cardio-open':'workout-energy','Completar calorías del ejercicio','right','fd-link',`data-id="${esc(workout.id)}"`));
  return notice('Todavía falta un total de gasto para calcular este día.');
}
function dayEnergy(d,key,reading,headline){
  const spent=`<div><span>Gasto total estimado</span><b>${kcal(d.total)}</b></div>`;
  const foodText=`<b>${d.foodCount?kcal(d.knownIntake):'Sin registro'}</b>${d.intake==null&&d.knownIntake!=null?'<small>Calorías parciales</small>':''}`;
  const consumed=d.intake==null?`<div><span>Comida registrada</span>${foodText}</div>`:
    `<button type="button" data-act="history-food-day" data-day="${key}"><span>Comida registrada ${ic('right',13)}</span>${foodText}</button>`;
  const parts=reading.tone==='surplus'?[consumed,spent]:[spent,consumed];
  const minus=reading.tone==='pending'?'':'<span class="journal-energy-minus" aria-hidden="true">−</span>';
  const label=reading.tone==='deficit'?'Déficit del día':reading.tone==='surplus'?'Superávit del día':'Balance del día';
  return `<section class="journal-energy ${reading.tone}" ${headline?`aria-labelledby="day-energy-${key}"`:''}>
    ${headline?`<h3 id="day-energy-${key}">${ic('fire',18)} ${label}</h3><p class="journal-energy-reading"><strong>${reading.amount}</strong>${reading.tone==='pending'?'':`<small>${d.complete?'Estimado':'Provisional'}</small>`}</p>`:''}
    <div class="journal-energy-parts">${parts.join(minus)}</div>${reading.tone==='pending'?pendingBalance(d,key):''}</section>`;
}
function dayDetail(s,key,gains,photos,detail=true){
  const d=dayOverview(s,key), reading=dayBalanceReading(d.balance), unit=s.settings.unit;
  const weightDelta=detail&&Number.isFinite(d.weight)?weightOverview(s,key,key).change:null;
  const extras=[d.water!=null?num(d.water)+' ml de agua':'',d.steps!=null?num(d.steps,0)+' pasos':''].filter(Boolean);
  const status=d.foodCount&&reading.tone==='pending'?(d.complete?'Diario completo':'Diario parcial'):'';
  const weight=Number.isFinite(d.weight)?`<button type="button" class="journal-weight-row" data-act="profile-measures" data-day="${key}">
    ${ic('target',17)} <span>Peso${weightDelta!=null?`<small>${weightChange(weightDelta,unit)}</small>`:''}</span><b>${displayWeight(d.weight,unit)}</b>${ic('right',14)}</button>`:'';
  const body=dayEnergy(d,key,reading,detail)+sessionList(d,gains)+
    habitDetails(d,key)+weight+previewPhotos(photos)+(extras.length?'<p class="journal-extras">'+extras.join(' · ')+'</p>':'');
  const label={deficit:'Déficit',surplus:'Superávit',even:'En equilibrio'}[reading.tone];
  const fallback=d.knownIntake!=null?kcal(d.knownIntake)+' registradas'+(d.intake==null?' · parcial':''):d.sessions.length?duration(d.ms)+' de ejercicio':
    Number.isFinite(d.weight)?displayWeight(d.weight,unit):extras[0]||(d.goalCount?d.achieved+' de '+d.goalCount+' hábitos':'');
  const line=label?'<b>'+reading.amount+'</b> · '+label+(d.complete?'':' · provisional'):fallback;
  const date=parseDay(key), short=cap(weekdayLabel.format(date))+' '+shortDate(date)+
    (date.getFullYear()===new Date().getFullYear()?'':' '+date.getFullYear());
  const title='<time datetime="'+key+'" title="'+esc(calendarDate(date,true))+'">'+esc(short)+'</time>';
  if(detail)return '<article class="journal-card" data-history-day="'+key+'"><header><h2>'+title+'</h2>'+
    (status?'<span class="journal-status '+(d.complete?'complete':'')+'">'+status+'</span>':'')+'</header>'+body+'</article>';
  return '<details class="journal-card journal-day" data-history-day="'+key+'"><summary><span><strong>'+title+'</strong>'+
    (line?'<span class="journal-day-balance '+reading.tone+'">'+line+'</span>':'')+'</span>'+ic('down',16)+'</summary>'+
    (status?'<p class="journal-status '+(d.complete?'complete':'')+'">'+status+'</p>':'')+body+'</details>';
}

function periodCards(s,summary){
  const b=balance(summary.balance), unit=s.settings.unit, last=summary.weights.latest;
  const card=(icon,title,amount,note='')=>'<section class="history-card"><h3>'+ic(icon,18)+title+'</h3><strong>'+amount+'</strong>'+
    (note?'<p>'+note+'</p>':'')+'</section>';
  const {matchedDays,matchedIntake,matchedSpent,intake,foodDays,complete,activity}=summary;
  const coverage=matchedDays===foodDays?matchedDays+' '+plural(matchedDays,'día incluido','días incluidos'):
    matchedDays+' de '+foodDays+' '+plural(foodDays,'día con comida','días con comida');
  const pending=!complete?'Completa un diario para calcular el balance.':'Faltan calorías de comida o datos de gasto.';
  const calculation=foodDays?'<details class="history-calculation"><summary><span>'+(matchedDays?'Cálculo · '+coverage:'Ver qué falta')+'</span>'+ic('down',16)+'</summary>'+
    (matchedDays?'<dl class="history-energy"><div><dt>Comida incluida</dt><dd>'+kcal(matchedIntake)+'</dd></div>'+
      '<div><dt>Gasto de esos días</dt><dd>'+kcal(matchedSpent)+'</dd></div></dl>':'<p>'+pending+'</p>')+
    (matchedDays&&matchedDays<foodDays?'<small>Solo días completos con gasto estimado.</small>':'')+
    (intake!=null&&(!matchedDays||intake!==matchedIntake)?'<p class="history-total-intake"><span>Comida del periodo</span><b>'+kcal(intake)+'</b></p>':'')+'</details>':
    '<p>Sin comidas registradas.</p>';
  const exerciseNote=activity.sessions?activity.sessions+' '+plural(activity.sessions,'sesión','sesiones')+
    (summary.gym.length&&summary.gym.length<activity.sessions?' · '+duration(summary.gymMs)+' de gimnasio':''):'';
  return '<section class="panel history-balance '+b.tone+'" aria-label="Balance calórico">'+
    '<h2>'+ic('fire',19)+' Balance calórico</h2><p class="history-balance-reading">'+(b.amount?'<strong>'+b.amount+'</strong> ':'')+'<span>'+b.label+'</span></p>'+
    calculation+'</section>'+
    '<div class="panel history-cards">'+
    card('train','Ejercicio',activity.sessions?duration(activity.ms):'Sin sesiones',exerciseNote)+
    card('habits','Hábitos',summary.daysWithGoals?summary.achieved+' '+plural(summary.achieved,'logro','logros'):'Sin hábitos',
      summary.daysWithGoals?summary.allDoneDays+' de '+summary.daysWithGoals+' '+plural(summary.daysWithGoals,'día','días')+' con todo cumplido':'')+
    card('target','Peso',last?displayWeight(last.kg,unit):'Sin pesajes',last?(summary.weights.change==null?shortDate(parseDay(last.day)):weightChange(summary.weights.change,unit)):'')+
    (summary.photos.length?card('photo','Fotos',String(summary.photos.length)):'')+'</div>';
}

function improvementsCard(gains){
  const count=gains.improvements.length;
  return '<section class="panel history-improvements"><h2>'+ic('medal',20)+' Avances de fuerza</h2><p>'+
    (count?count+' '+plural(count,'mejora','mejoras')+' frente a la sesión anterior del mismo ejercicio.':
    gains.comparisons?'Sin mejoras en las series comparables del periodo.':'Podrás comparar al repetir un ejercicio con el mismo número de series normales.')+'</p>'+
    (count?'<ul>'+gains.improvements.slice(-5).reverse().map(row=>'<li><div><strong>'+esc(row.exercise)+'</strong><small>'+
      shortDate(parseDay(row.previousDay))+' → '+shortDate(parseDay(row.day))+'</small></div><b>'+esc(row.text)+'</b></li>').join('')+'</ul>':'')+'</section>';
}

function weekAnalysis(s,{start,end},ui){
  const focus=ui.reviewFocus||(s.profile?.goalKg<s.profile?.weightKg?'cut':'strength');
  const tabs='<div class="segmented history-analysis-tabs" role="group" aria-label="Comparación semanal">'+[['strength','Fuerza'],['cut','Peso y comida']].map(([v,l])=>
    btn('review-focus',l,'',focus===v?'on':'','data-value="'+v+'" aria-pressed="'+(focus===v)+'"')).join('')+'</div>';
  return '<details class="panel history-week-detail" '+(ui.historyWeekOpen?'open':'')+'><summary><span>Análisis semanal</span>'+ic('down',16)+'</summary>'+
    '<div class="history-analysis">'+tabs+weeklyReview(s,end,focus,start)+weeklyNutritionCard(s,end)+'</div></details>';
}

const periods=[['day','Día'],['week','Semana'],['month','Mes'],['all','Todo']];
const views=[['sessions','Resumen'],['activity','Ejercicio'],['weight','Peso'],['photos','Fotos']];
const monthLabel=new Intl.DateTimeFormat('es-DO',{month:'long',year:'numeric'});
const weekdayLabel=new Intl.DateTimeFormat('es-DO',{weekday:'long'});
export const validHistoryPeriod=value=>periods.some(([key])=>key===value);
export const validHistoryView=value=>views.some(([key])=>key===value);

export function historyPage(s,ui){
  const dates=calendarState(ui,'historial'), {key,today}=dates;
  const period=validHistoryPeriod(ui.historyPeriod)?ui.historyPeriod:'week';
  const view=validHistoryView(ui.historyTab)?ui.historyTab:'sessions';
  const recorded=recordedDates(s), range=historyRange(period,key,recorded.at(-1),today);
  const month=period==='month'?cap(monthLabel.format(parseDay(key))):'';
  const present=new Set(recorded);
  const calendar=weekCalendar({...dates,classes:'history-calendar',month,shadeWeek:period==='week',status:day=>({
    recorded:present.has(day),label:present.has(day)?'con registros':'sin registros'
  })});
  const options=periods.map(([value,label])=>`<option value="${value}" ${period===value?'selected':''}>${label}</option>`).join('');
  const select=`<select class="history-period" data-field="history-period" aria-label="Periodo del historial">${options}</select>`;
  const controls='<div class="segmented view-tabs" role="group" aria-label="Vista del historial">'+
    views.map(([value,label])=>btn('history-tab',label,'',view===value?'on':'','data-value="'+value+'" aria-pressed="'+(view===value)+'"')).join('')+'</div>';
  const header=pageHeading('Historial',{actions:select})+calendar+controls;
  const actionDay=period==='day'?key:today;
  const logWeight=actionDay<=today?btn('profile-measures',actionDay===today?'Registrar peso de hoy':'Registrar peso','plus','button primary wide','data-day="'+actionDay+'"'):'';
  if(view==='weight'){
    const end=range.end>today?today:range.end;
    return header+weightTrend(s,{...range,end,actionDay:actionDay<=today?actionDay:null,limit:ui.historyWeightLimit||8})+weightDetails(s,end);
  }
  if(view==='photos'){
    const photos=progressPhotos(s).filter(photo=>photo.day>=range.start&&photo.day<=range.end);
    return header+(photos.length?'<div class="photo-gallery history-list">'+photos.map(photo=>photoTile(photo,{gallery:true})).join('')+'</div>':
      emptyState('photo','Sin fotos en este periodo','Añade una foto al guardar un pesaje o un entrenamiento.',logWeight));
  }
  if(view==='activity')return header+activityPage(s,range)+improvementsCard(strengthChanges(s.history,range.start,range.end));
  if(period==='day'){
    const gains=strengthChanges(s.history,key,key);
    return header+dayDetail(s,key,gains,progressPhotos(s).filter(photo=>photo.day===key));
  }
  const summary=periodOverview(s,range);
  const gains=summary.gains;
  const requestedPage=Math.max(0,ui.historyPage||0), page=Math.min(requestedPage,Math.max(0,Math.ceil(summary.days.length/7)-1));
  const days=summary.days.slice(page*7,page*7+7);
  const navigation=(page?btn('history-page','Más recientes','','button small','data-page="'+(page-1)+'"'):'')+
    ((page+1)*7<summary.days.length?btn('history-page','Más antiguos','','button small','data-page="'+(page+1)+'"'):'');
  const analysis=period==='week'&&range.end>=range.start?weekAnalysis(s,range,ui):'';
  return header+periodCards(s,summary)+analysis+
    (days.length?'<section class="history-days"><h2 tabindex="-1">Días con registros</h2><div class="journal-timeline">'+
    days.map(day=>dayDetail(s,day,gains,summary.photos.filter(photo=>photo.day===day),false)).join('')+'</div>'+
    (navigation?'<div class="journal-pages">'+navigation+'</div>':'')+'</section>':'');
}
