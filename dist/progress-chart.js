import {dayNumber,num,parseDay,shortDate} from './model.js';
import {esc} from './ui.js';

export function progressChart(points,{label,format,digits=1,floor=0}){
  if(!points.length)return '';
  const start=points[0], end=points.at(-1), values=points.map(point=>point.value);
  const bottom=Math.min(...values), top=Math.max(...values), pad=Math.max((top-bottom)*.16,10**-digits);
  const low=Math.max(floor,bottom-pad), high=top+pad;
  const stamp=point=>Number.isFinite(point.time)?point.time:dayNumber(point.day)*86400000;
  const first=stamp(start), span=stamp(end)-first;
  const y=value=>12+90*(high-value)/(high-low);
  const plotted=points.map(point=>({
    x:span>0?53+259*(stamp(point)-first)/span:182,
    y:y(point.value), title:shortDate(parseDay(point.day))+' · '+format(point.value)
  }));
  const last=plotted.at(-1), line=plotted.map(point=>point.x+','+point.y).join(' ');
  const marks=plotted.filter((_,index)=>index===0||index===plotted.length-1||index%Math.ceil(plotted.length/16)===0);
  const dates=start.day===end.day?shortDate(parseDay(start.day)):shortDate(parseDay(start.day))+' – '+shortDate(parseDay(end.day));
  return `<figure class="progress-plot">
    <svg viewBox="0 0 328 116" role="img" aria-label="${esc(label+' · '+dates+' · Último valor '+format(end.value))}">
      ${[high,(high+low)/2,low].map(value=>`<line x1="48" x2="315" y1="${y(value)}" y2="${y(value)}"/><text x="42" y="${y(value)+4}" text-anchor="end">${num(value,digits)}</text>`).join('')}
      ${plotted.length>1?`<polygon points="${plotted[0].x},102 ${line} ${last.x},102"/><polyline points="${line}"/>`:''}
      ${marks.map(point=>`<circle cx="${point.x}" cy="${point.y}" r="${point===last?4.6:2.8}"><title>${esc(point.title)}</title></circle>`).join('')}
    </svg><figcaption><time datetime="${start.day}">${shortDate(parseDay(start.day))}</time>${end.day===start.day?'':`<time datetime="${end.day}">${shortDate(parseDay(end.day))}</time>`}</figcaption>
  </figure>`;
}
