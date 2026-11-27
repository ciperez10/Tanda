import {addDays, dayKey, parseDay, shortDate, weekStart} from './model.js';
import {btn, calendarDate, esc, ib, ic} from './ui.js';

const calendars = {
  entrenar:{day:'trainDay',start:'trainStart',label:'Calendario de entrenamientos',actions:['train-prev','train-today','train-next','train-day']},
  habitos:{day:'day',start:'habitStart',label:'Calendario de hábitos',actions:['prev-week','today','next-week','select-day']},
  comida:{day:'foodDay',start:'foodStart',label:'Calendario de comidas',actions:['food-prev','food-today','food-next','food-day']},
  pendientes:{day:'todoDay',start:'todoStart',label:'Calendario de To Do',actions:['todo-prev','todo-today','todo-next','todo-day']},
  historial:{day:'historyDay',start:'historyStart',label:'Calendario del historial',actions:['history-prev','history-today','history-next','history-day']}
};
const actionsByView = new Map(Object.entries(calendars).flatMap(([view,{actions}])=>actions.map((act,i)=>[act,{view,i}])));
const firstDay=(view,date)=>['historial','pendientes'].includes(view)?weekStart(date):addDays(date,-5);

export function calendarState(ui,view,today=dayKey(new Date())) {
  const calendar=calendars[view], key=ui[calendar.day]||today;
  const start=ui[calendar.start]?parseDay(ui[calendar.start]):firstDay(view,parseDay(key));
  return {key,start,today,label:calendar.label,actions:calendar.actions,view};
}

export function advanceToday(ui,previous,today) {
  for(const [view,{day,start}] of Object.entries(calendars)){
    if(view==='pendientes'&&ui.todoScope==='day')continue;
    if(ui[day]&&ui[day]!==previous)continue;
    if(ui[day])ui[day]=today;
    delete ui[start];
    if(view==='historial')ui.historyPage=0;
  }
}

export function selectCalendarDay(ui,view,day,start=null) {
  if(!Object.hasOwn(calendars,view)||!/^\d{4}-\d{2}-\d{2}$/.test(day)||dayKey(parseDay(day))!==day)return false;
  const calendar=calendars[view];
  ui[calendar.day]=day;
  ui[calendar.start]=dayKey(start||firstDay(view,parseDay(day)));
  if(view==='historial')ui.historyPage=0;
  return true;
}

export function navigateCalendar(ui,act,day,today=dayKey(new Date())) {
  const command=actionsByView.get(act);
  if(!command)return '';
  const {view,i}=command, {key,start}=calendarState(ui,view,today);
  if(i===1){
    if(view==='historial'||view==='pendientes')return selectCalendarDay(ui,view,today)?view:'';
    const calendar=calendars[view];
    ui[calendar.day]=view==='habitos'?today:undefined;
    delete ui[calendar.start];
    return view;
  }
  if(i===3)return selectCalendarDay(ui,view,day,start)?view:'';
  if(view==='historial'&&ui.historyPeriod==='month'||view==='pendientes'&&ui.todoFormat==='calendar'){
    const date=parseDay(key), month=date.getMonth()+(i===0?-1:1);
    const lastDay=new Date(date.getFullYear(),month+1,0,12).getDate();
    date.setMonth(month,Math.min(date.getDate(),lastDay));
    return selectCalendarDay(ui,view,dayKey(date))?view:'';
  }
  const offset=i===0?-7:7;
  return selectCalendarDay(ui,view,dayKey(addDays(parseDay(key),offset)),addDays(start,offset))?view:'';
}

export function weekCalendar({key,start,today,label,actions,view,classes='',status,shadeWeek=false,month=''}) {
  const [previous,reset,next,select]=actions;
  const weekdays=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'];
  const days=Array.from({length:7},(_,i)=>{
    const date=addDays(start,i), day=dayKey(date), mark=status(day);
    const selected=day===key;
    return `<button type="button" class="fd-date ${selected?'selected':''} ${day>today?'future':''} ${shadeWeek?'in-week':''}" data-act="${select}" data-day="${day}" aria-pressed="${selected}" ${day===today?'aria-current="date"':''} aria-label="${esc(calendarDate(date,true)+(mark.label?', '+mark.label:''))}">
      <small>${day===today?'Hoy':weekdays[date.getDay()]}</small><b>${date.getDate()}</b>${mark.recorded?`<span class="calendar-dot ${mark.tone?`calendar-dot-${mark.tone}`:''}" aria-hidden="true"></span>`:''}</button>`;
  }).join('');
  const range=month||`${shortDate(start)} – ${shortDate(addDays(start,6))}`;
  const navigation=month?'Mes':'Semana';
  return `<div class="calendar-dock"><div class="fd-week" data-calendar-tools="${view}"><label class="calendar-range ${month?'calendar-month':''}">${ic('calendar',16)}<span>${esc(range)}</span>
      <input type="date" data-field="calendar-date" data-view="${view}" value="${key}" aria-label="Elegir fecha"></label>
      <div class="calendar-controls" role="group" aria-label="Cambiar ${navigation.toLowerCase()}">${ib(previous,'left',navigation+' anterior')}${btn(reset,'Hoy')}${ib(next,'right',navigation+' siguiente')}</div>
    </div><section class="week-calendar ${classes}" data-calendar-view="${view}" aria-label="${label}${shadeWeek?', semana seleccionada':''}"><div class="fd-dates">${days}</div></section></div>`;
}
