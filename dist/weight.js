import {dayNumber,fromKg,num,parseDay,plural,shortDate} from './model.js';
import {btn,calendarDate,esc,ic} from './ui.js';

export function weighings(state,start='',end='9999-12-31') {
  return Object.entries(state.weights||{}).filter(([day,kg])=>day>=start&&day<=end&&Number.isFinite(kg)&&kg>0)
    .sort(([a],[b])=>a.localeCompare(b)).map(([day,kg])=>({day,kg,photo:state.weightPhotos?.[day]}));
}

export const displayWeight = (kg,unit) => num(fromKg(kg,unit),2)+' '+unit;

export function weightOverview(state,start,end) {
  const points=weighings(state,start,end), latest=points.at(-1);
  const before=weighings(state,'',start).filter(point=>point.day<start).at(-1);
  const baseline=points.length>1?points[0]:before;
  return {points,latest,baseline,latestKnown:latest||before,change:latest&&baseline?latest.kg-baseline.kg:null};
}

export function weightChange(change,unit) {
  if(change==null)return 'Falta un pesaje para comparar';
  const delta=Number(fromKg(change,unit).toFixed(2));
  if(delta===0)return 'Sin cambio';
  return (delta<0?'Bajaste ':'Subiste ')+displayWeight(Math.abs(change),unit);
}

export function photoTile(photo,{gallery=false,label=true}={}) {
  const date=shortDate(parseDay(photo.day));
  return `<button type="button" class="${gallery?'gallery-photo':'journal-photo'}" data-act="history-photo" data-id="${esc(photo.id)}" aria-label="${esc('Ver foto de '+photo.name+' del '+date)}">
    <img data-photo="${esc(photo.id)}" loading="lazy" alt="">${gallery&&label?`<span>${esc(date)} · ${esc(photo.name)}</span>`:''}</button>`;
}

export function progressPhotos(state) {
  const workouts=(state.history||[]).filter(workout=>workout.hasPhoto);
  const weightPhotos=weighings(state).filter(point=>point.photo).map(point=>({
    id:point.photo, day:point.day, name:'Pesaje · '+displayWeight(point.kg,state.settings.unit)
  }));
  return [...workouts,...weightPhotos].sort((a,b)=>b.day.localeCompare(a.day)||(b.ended??0)-(a.ended??0));
}

function chart(points,unit) {
  if(points.length<2)return '';
  const first=points[0], last=points.at(-1), days=dayNumber(last.day)-dayNumber(first.day)||1;
  const weights=points.map(point=>fromKg(point.kg,unit));
  const low=Math.min(...weights),high=Math.max(...weights), pad=Math.max((high-low)*.16,.5);
  const x=day=>49+263*(dayNumber(day)-dayNumber(first.day))/days;
  const y=weight=>14+82*(high+pad-weight)/(high-low+2*pad);
  const guides=[high+pad,(high+low)/2,low-pad];
  const polyline=points.map((point,i)=>`${x(point.day)},${y(weights[i])}`).join(' ');
  return `<figure class="weight-chart">
    <figcaption>Evolución del peso <span>${unit}</span></figcaption>
    <svg viewBox="0 0 328 122" role="img" aria-label="${esc('Peso del '+shortDate(parseDay(first.day))+' al '+shortDate(parseDay(last.day))+'. '+weightChange(last.kg-first.kg,unit))}">
    ${guides.map(guide=>`<line x1="45" x2="316" y1="${y(guide)}" y2="${y(guide)}"></line><text x="2" y="${y(guide)+4}">${num(guide,1)}</text>`).join('')}
    <polyline points="${polyline}"></polyline>
    ${points.map((point,i)=>`<circle cx="${x(point.day)}" cy="${y(weights[i])}" r="${i===points.length-1?4:2.5}"><title>${esc(shortDate(parseDay(point.day))+' · '+displayWeight(point.kg,unit))}</title></circle>`).join('')}
    <text x="46" y="115">${shortDate(parseDay(first.day))}</text><text x="315" y="115" text-anchor="end">${shortDate(parseDay(last.day))}</text></svg></figure>`;
}

export function weightTrend(state,{start,end,showRecent=false,limit=8}){
  const {points,latest,baseline,latestKnown,change}=weightOverview(state,start,end), unit=state.settings.unit;
  return `<div class="weight-trend">
    <section class="panel weight-overview" aria-label="Resumen de tu peso">
      <h3>${ic('target',19)} ${latest?'Último pesaje del periodo':'Último pesaje'}</h3>
      ${latestKnown?`<p class="weight-reading"><strong>${displayWeight(latestKnown.kg,unit)}</strong><small>${esc(calendarDate(parseDay(latestKnown.day),true))}</small></p>`:'<p class="weight-empty">Sin pesajes en este periodo.</p>'}
      ${latest?`<div class="weight-change"><strong>${weightChange(change,unit)}</strong>${baseline?`<small>Desde el ${shortDate(parseDay(baseline.day))} ${parseDay(baseline.day).getFullYear()}</small>`:''}</div>`:
      latestKnown?'<p class="weight-empty">Sin pesajes en este periodo.</p>':''}
      ${chart(points,unit)}
    </section>
    ${showRecent&&points.length?`<section class="panel weight-log"><div class="panel-title"><h3>Pesajes</h3><span>${points.length} ${plural(points.length,'registro','registros')}</span></div>
      ${points.slice(-limit).reverse().map(point=>`<div class="weight-log-row">
        ${point.photo?photoTile({id:point.photo,day:point.day,name:'pesaje'}):''}
        <button type="button" class="weight-log-reading" data-act="profile-measures" data-day="${point.day}" aria-label="${esc('Editar pesaje del '+calendarDate(parseDay(point.day),true))}">
        <span><strong>${displayWeight(point.kg,unit)}</strong><small>${esc(calendarDate(parseDay(point.day),true))}</small></span>${ic('edit',16)}</button>
      </div>`).join('')}${points.length>limit?btn('history-weight-more','Mostrar más pesajes','plus','button wide'):''}</section>`:''}
    </div>`;
}
