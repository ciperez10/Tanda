import {strengthChanges,weeklyReview} from './trends.js';
import {addDays,dayKey,dayNumber,duration,num,parseDay,plural,shortDate,weekStart} from './model.js';
import {due,markedDays,succeeded} from './habits.js';
import {nutritionReading} from './food.js';
import {nutritionDay,weeklyNutritionCard} from './profile.js';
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
  const {maintenance,burned,knownBurn}=nutritionDay(s,key);
  return {burned,knownBurn,total:Number.isFinite(maintenance)&&Number.isFinite(burned)?maintenance+burned:null};
}

export function dayOverview(s,key){
  const sessions=s.history.filter(w=>w.day===key), food=dayIntake(s,key);
  const goals=goalsForDay(habitRows(s),key);
  const {burned,knownBurn,total}=dayExpenditure(s,key);
  return {sessions,ms:sessions.reduce((n,w)=>n+(w.ms||0),0),...food,
    water:s.food?.days?.[key]?.water,steps:stepsDay(s,key),weight:s.weights?.[key],
    goalCount:goals.length,achieved:goals.filter(row=>row.done).length,goals,burned,knownBurn,total,
    balance:food.intake!=null&&total!=null?food.intake-total:null};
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
  if(value==null)return {label:'Balance pendiente',amount:'',tone:'pending'};
  const rounded=Math.round(value);
  return {label:rounded<0?'Déficit estimado':rounded>0?'Superávit estimado':'Balance en equilibrio',
    amount:kcal(Math.abs(rounded)),tone:rounded<0?'deficit':rounded>0?'surplus':'even'};
}
function metric(icon,label,value,action,day,note=''){
  const tag=action?'button':'div',attrs=action?' type="button" data-act="'+action+'" data-day="'+day+'"':'';
  return '<'+tag+' class="journal-metric '+(action?'journal-link':'')+'"'+attrs+'><small>'+ic(icon,16)+label+'</small><b>'+value+'</b>'+(note?'<span>'+note+'</span>':'')+'</'+tag+'>';
}
function sessionList(sessions,gains){
  if(!sessions.length)return '';
  return '<section class="journal-sessions"><h3>Entrenamientos</h3>'+sessions.map(w=>{
    const notes=gains.bySession.get(w.id)||[];
    return '<div class="journal-session"><button type="button" data-act="record" data-id="'+esc(w.id)+'">'+
      '<span><strong>'+esc(w.name)+'</strong><small>'+[w.kind==='cardio'?'Cardio':'Gimnasio',duration(w.ms||0),
      w.kind==='cardio'&&w.cardio?.km!=null?num(w.cardio.km,3)+' km':'',
      Number.isFinite(w.activeKcal)?kcal(w.activeKcal)+' activas':''].filter(Boolean).join(' · ')+'</small></span>'+ic('right',15)+'</button>'+
      notes.map(note=>'<p class="journal-gain">'+ic('medal',15)+esc(note.exercise)+' · '+esc(note.text)+'</p>').join('')+'</div>';
  }).join('')+'</section>';
}
function previewPhotos(photos){
  return photos.length?'<div class="journal-photos">'+photos.map(photo=>photoTile(photo)).join('')+'</div>':'';
}
function dayDetail(s,key,gains,photos,detail=true){
  const d=dayOverview(s,key), b=balance(d.balance), unit=s.settings.unit;
  const lifting=d.sessions.filter(w=>w.kind!=='cardio');
  const gymMinutes=lifting.reduce((n,w)=>n+(w.ms||0),0);
  const gymSeries=lifting.reduce((n,w)=>n+(Number.isFinite(w.sets)?w.sets:(w.items||[]).reduce((total,item)=>total+(item.sets||[]).filter(set=>set.done!==false).length,0)),0);
  const weightDelta=detail&&Number.isFinite(d.weight)?weightOverview(s,key,key).change:null;
  const extras=[d.water!=null?num(d.water)+' ml de agua':'',d.steps!=null?num(d.steps,0)+' pasos':''].filter(Boolean);
  const status=d.foodCount?(d.complete?'Diario completo':'Diario parcial'):'';
  const activeCalories=d.burned==null?(d.sessions.some(w=>Number.isFinite(w.activeKcal))?kcal(d.knownBurn)+' conocidas':'Calorías activas pendientes'):kcal(d.burned)+' activas';
  const body='<div class="journal-grid">'+
    metric('timer','Ejercicio',d.sessions.length?duration(d.ms):'Sin sesión',null,key,d.sessions.length?activeCalories:'')+
    metric('train','Gimnasio',lifting.length?duration(gymMinutes):'Sin sesión',null,key,lifting.length?gymSeries+' '+plural(gymSeries,'serie','series'):'')+
    metric('meal','Comida',d.foodCount?kcal(d.knownIntake):'Sin registro','history-food-day',key,d.intake==null&&d.knownIntake!=null?'Calorías parciales':'')+
    metric('fire','Gasto estimado',kcal(d.total),null,key)+
    metric('habits','Hábitos logrados',d.goalCount?d.achieved+' de '+d.goalCount:'Sin metas','history-habit-day',key)+
    metric('target','Peso',Number.isFinite(d.weight)?displayWeight(d.weight,unit):'Sin pesaje','profile-measures',key,weightDelta!=null?weightChange(weightDelta,unit):'')+'</div>'+
    (detail&&d.goals.length?'<ul class="journal-habits">'+d.goals.map(h=>'<li>'+ic(h.done?'check':'minus',16)+'<span>'+esc(h.name)+'</span><small>'+(h.done?'Logrado':key<dayKey(new Date())?'Sin cumplir':'Pendiente')+'</small></li>').join('')+'</ul>':'')+
    sessionList(d.sessions,gains)+previewPhotos(photos)+(extras.length?'<p class="journal-extras">'+extras.join(' · ')+'</p>':'');
  const balanceLine='<span class="journal-day-balance '+b.tone+'">'+(b.amount?'<b>'+b.amount+'</b> · ':'')+b.label+
    (b.amount&&!d.complete?' · provisional':'')+'</span>';
  const date=esc(calendarDate(parseDay(key),true));
  if(detail)return '<article class="journal-card" data-history-day="'+key+'"><header><div><h2>'+date+'</h2>'+balanceLine+'</div>'+
    (status?'<span class="journal-status '+(d.complete?'complete':'')+'">'+status+'</span>':'')+'</header>'+body+'</article>';
  return '<details class="journal-card journal-day" data-history-day="'+key+'"><summary><span><strong>'+date+'</strong>'+balanceLine+'</span></summary>'+
    (status?'<p class="journal-status '+(d.complete?'complete':'')+'">'+status+'</p>':'')+body+'</details>';
}

function periodCards(s,summary){
  const b=balance(summary.balance), unit=s.settings.unit, last=summary.weights.latest, count=summary.gym.length;
  const card=(icon,title,amount,notes,action='')=>'<section class="panel history-card"><h3>'+ic(icon,18)+title+'</h3><strong>'+amount+'</strong>'+
    notes.map(note=>'<p>'+note+'</p>').join('')+action+'</section>';
  return '<section class="panel history-balance '+b.tone+'" aria-label="Balance calórico">'+
    '<h2>'+ic('fire',19)+' Balance calórico</h2><p class="history-balance-reading">'+(b.amount?'<strong>'+b.amount+'</strong> ':'')+'<span>'+b.label+'</span></p>'+
    '<dl class="history-energy"><div><dt>Comida registrada</dt><dd>'+(summary.intake==null?'Sin calorías registradas':kcal(summary.intake))+'</dd></div>'+
    '<div><dt>Gasto comparable</dt><dd>'+(summary.matchedDays?kcal(summary.matchedSpent):'Pendiente')+'</dd></div></dl>'+
    '<p>'+(summary.matchedDays?summary.matchedDays+' '+plural(summary.matchedDays,'día completo con gasto','días completos con gasto')+' · '+kcal(summary.matchedIntake)+' de comida en esos días.':
      'El balance usa días de comida completos con gasto estimado.')+'</p>'+
    (summary.foodDays?'<small>Calorías completas en '+summary.fullCalorieDays+' de '+summary.foodDays+' días registrados · '+summary.complete+' diarios completos.</small>':'')+'</section>'+
    '<div class="history-cards">'+
    card('train','Ejercicio',summary.activity.sessions?duration(summary.activity.ms):'Sin sesiones',[
      summary.activity.sessions+' '+plural(summary.activity.sessions,'sesión','sesiones')+(summary.activity.kcal!=null?' · '+kcal(summary.activity.kcal)+(summary.activity.pending?' conocidas':' activas'):''),
      count?'Gimnasio · '+duration(summary.gymMs)+' en '+summary.gymDays+' '+plural(summary.gymDays,'día','días'):'Gimnasio · sin sesiones',
      count?summary.activity.sets+' series · '+summary.activity.reps+' rep.':''
    ].filter(Boolean))+
    card('habits','Hábitos',summary.achieved+' '+plural(summary.achieved,'logro','logros'),[
      summary.daysWithGoals?summary.allDoneDays+' de '+summary.daysWithGoals+' días con todos los hábitos del día cumplidos.':'Sin hábitos programados en el periodo.'
    ])+
    card('target','Peso',last?displayWeight(last.kg,unit):'Sin pesajes',last?[shortDate(parseDay(last.day)),weightChange(summary.weights.change,unit)]:[],
      btn('history-tab','Ver peso','','button small','data-value="weight"'))+
    card('photo','Fotos',summary.photos.length+' '+plural(summary.photos.length,'foto','fotos'),[],
      previewPhotos(summary.photos.slice(0,3))+btn('history-tab','Ver fotos','','button small','data-value="photos"'))+'</div>';
}

function improvementsCard(gains){
  const count=gains.improvements.length;
  return '<section class="panel history-improvements"><h2>'+ic('medal',20)+' Avances de fuerza</h2><p>'+
    (count?count+' '+plural(count,'mejora','mejoras')+' frente a la sesión anterior del mismo ejercicio.':
    gains.comparisons?'Sin mejoras en las series comparables del periodo.':'Podrás comparar al repetir un ejercicio con el mismo número de series normales.')+'</p>'+
    (count?'<ul>'+gains.improvements.slice(-5).reverse().map(row=>'<li><div><strong>'+esc(row.exercise)+'</strong><small>'+
      shortDate(parseDay(row.previousDay))+' → '+shortDate(parseDay(row.day))+'</small></div><b>'+esc(row.text)+'</b></li>').join('')+'</ul>':'')+'</section>';
}

function weekAnalysis(s,end,ui){
  const focus=ui.reviewFocus||(s.profile?.goalKg<s.profile?.weightKg?'cut':'strength');
  const tabs='<div class="segmented" role="group" aria-label="Enfoque semanal">'+[['strength','Fuerza'],['cut','Definición']].map(([v,l])=>
    btn('review-focus',l,'',focus===v?'on':'','data-value="'+v+'" aria-pressed="'+(focus===v)+'"')).join('')+'</div>';
  return '<details class="panel history-week-detail" '+(ui.historyWeekOpen?'open':'')+'><summary>Análisis semanal</summary>'+
    '<div class="lift-flow">'+weeklyNutritionCard(s,end)+tabs+weeklyReview(s,end,focus)+'</div></details>';
}

const periods=[['day','Día'],['week','Semana'],['month','Mes'],['all','Todo']];
const views=[['sessions','list','Resumen'],['activity','train','Ejercicio'],['weight','target','Peso'],['photos','photo','Fotos']];
const monthLabel=new Intl.DateTimeFormat('es-DO',{month:'long',year:'numeric'});
export const validHistoryPeriod=value=>periods.some(([key])=>key===value);
export const validHistoryView=value=>views.some(([key])=>key===value);

export function historyPage(s,ui){
  const dates=calendarState(ui,'historial'), {key,today}=dates;
  const period=validHistoryPeriod(ui.historyPeriod)?ui.historyPeriod:'week';
  const view=validHistoryView(ui.historyTab)?ui.historyTab:'sessions';
  const recorded=recordedDates(s), range=historyRange(period,key,recorded.at(-1),today);
  const caption=period==='all'?'Todo el historial':period==='month'?cap(monthLabel.format(parseDay(key))):
    period==='day'||range.end<range.start?calendarDate(parseDay(key),true):
      shortDate(parseDay(range.start))+' – '+shortDate(parseDay(range.end))+' '+parseDay(range.end).getFullYear();
  const present=new Set(recorded);
  const calendar=weekCalendar({...dates,classes:'history-calendar',status:day=>present.has(day)?
    {ring:'history-recorded',check:true,label:'con registros'}:{ring:'fd-ring-empty',label:'sin registros'}});
  const controls='<div class="history-heading"><div class="segmented history-period" role="group" aria-label="Periodo del historial">'+
    periods.map(([value,label])=>btn('history-period',label,'',period===value?'on':'','data-value="'+value+'" aria-pressed="'+(period===value)+'"')).join('')+
    '</div><div class="segmented view-tabs" role="group" aria-label="Vista del historial">'+
    views.map(([value,icon,label])=>btn('history-tab',label,icon,view===value?'on':'','data-value="'+value+'" aria-pressed="'+(view===value)+'"')).join('')+
    '</div></div>';
  const header=pageHeading('Historial')+calendar+controls+
    '<p class="history-period-label">'+ic('calendar',16)+esc(caption)+'</p>';
  const actionDay=period==='day'?key:today;
  const logWeight=actionDay<=today?btn('profile-measures',actionDay===today?'Registrar peso de hoy':'Registrar peso','plus','button primary wide','data-day="'+actionDay+'"'):'';
  if(view==='weight')return header+'<div class="history-weight">'+logWeight+
    weightTrend(s,{...range,showRecent:true,limit:ui.historyWeightLimit||8})+'</div>';
  if(view==='photos'){
    const photos=progressPhotos(s).filter(photo=>photo.day>=range.start&&photo.day<=range.end);
    return header+(photos.length?'<div class="photo-gallery history-list">'+photos.map(photo=>photoTile(photo,{gallery:true})).join('')+'</div>':
      emptyState('photo','Sin fotos en este periodo','Añade una foto al guardar un pesaje o un entrenamiento.',logWeight));
  }
  if(view==='activity')return header+activityPage(s,range)+improvementsCard(strengthChanges(s.history,range.start,range.end));
  if(period==='day'){
    const gains=strengthChanges(s.history,key,key);
    return header+dayDetail(s,key,gains,progressPhotos(s).filter(photo=>photo.day===key))+improvementsCard(gains);
  }
  const summary=periodOverview(s,range);
  const gains=summary.gains;
  const requestedPage=Math.max(0,ui.historyPage||0), page=Math.min(requestedPage,Math.max(0,Math.ceil(summary.days.length/7)-1));
  const days=summary.days.slice(page*7,page*7+7);
  return header+periodCards(s,summary)+improvementsCard(gains)+
    (days.length?'<section class="history-days"><h2>Días con registros</h2><div class="journal-timeline">'+
    days.map(day=>dayDetail(s,day,gains,summary.photos.filter(photo=>photo.day===day),false)).join('')+'</div>'+
    '<div class="journal-pages">'+(page?btn('history-page','Más recientes','','button small','data-page="'+(page-1)+'"'):'')+
    ((page+1)*7<summary.days.length?btn('history-page','Más antiguos','','button small','data-page="'+(page+1)+'"'):'')+'</div></section>':'')+
    (period==='week'&&range.end>=range.start?weekAnalysis(s,range.end,ui):'');
}
