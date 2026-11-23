import {addDays, dayKey, shortDate} from './model.js';
import {btn, esc, ib, ic} from './ui.js';

export function weekCalendar({key,start,today,label,actions,classes='',status}) {
  const [previous,reset,next,select]=actions;
  const days=Array.from({length:7},(_,i)=>{
    const date=addDays(start,i), day=dayKey(date), mark=status(day);
    return `<button type="button" class="fd-date ${day===key?'selected':''} ${day>today?'future':''}" data-act="${select}" data-day="${day}" aria-pressed="${day===key}" aria-label="${esc(shortDate(date)+(mark.label?', '+mark.label:''))}"><small>${['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'][date.getDay()]}</small><b class="fd-ring ${mark.ring}">${date.getDate()}${mark.check?`<i aria-hidden="true">${ic('check',12)}</i>`:''}</b></button>`;
  }).join('');
  return `<section class="week-calendar fd-calendar ${classes}" aria-label="${label}"><div class="fd-week"><span>${shortDate(start)} – ${shortDate(addDays(start,6))}</span><div>${ib(previous,'left','Semana anterior')}${btn(reset,'Hoy')}${ib(next,'right','Semana siguiente')}</div></div><div class="fd-dates">${days}</div></section>`;
}
