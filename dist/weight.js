import {addDays,dayKey,fromKg,num,parseDay,plural,shortDate} from './model.js';
import {progressChart} from './progress-chart.js';
import {btn,calendarDate,esc,ib,ic} from './ui.js';

export function weighings(state,start='',end='9999-12-31') {
  return Object.entries(state.weights||{}).filter(([day,kg])=>day>=start&&day<=end&&Number.isFinite(kg)&&kg>0)
    .sort(([a],[b])=>a.localeCompare(b)).map(([day,kg])=>({day,kg,photo:state.weightPhotos?.[day]}));
}

export function weightAverage(weights,end) {
  const start=dayKey(addDays(parseDay(end),-6));
  const values=weighings({weights},start,end);
  return {count:values.length,kg:values.length?values.reduce((sum,{kg})=>sum+kg,0)/values.length:null};
}

export const displayWeight = (kg,unit) => num(fromKg(kg,unit),2)+' '+unit;

export function weightOverview(state,start,end) {
  const points=weighings(state,start,end), latest=points.at(-1);
  const before=weighings(state,'',end<start?end:start).filter(point=>point.day<start).at(-1);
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

const weightDate=key=>shortDate(parseDay(key))+' '+parseDay(key).getFullYear();

export function weightPhotoPair(state,start,end) {
  const photos=weighings(state).filter(point=>point.photo);
  if(photos.length<2)return null;
  const inPeriod=photos.filter(point=>point.day>=start&&point.day<=end);
  const choices=inPeriod.length>=2?inPeriod:photos;
  return {before:choices[0].day,after:choices.at(-1).day};
}

export function weightComparison(state,selection) {
  const photos=weighings(state).filter(point=>point.photo);
  const before=photos.find(point=>point.day===selection.before), after=photos.find(point=>point.day===selection.after);
  if(!before||!after||before.day>=after.day)return '<p class="sheet-help">Elige dos pesajes con foto disponibles.</p>';
  const unit=state.settings.unit;
  const panel=(point,label,name,choices)=>`<figure class="weight-comparison-card">
    <label>${label}<select name="${name}" data-field="weight-compare-date">${choices.map(choice=>
      `<option value="${choice.day}" ${choice.day===point.day?'selected':''}>${weightDate(choice.day)}</option>`).join('')}</select></label>
    <div class="weight-comparison-image"><img data-photo="${esc(point.photo)}" alt="${esc('Foto del pesaje del '+weightDate(point.day))}"><span>Foto no disponible</span></div>
    <figcaption>${displayWeight(point.kg,unit)}</figcaption></figure>`;
  return `<section class="weight-comparison" aria-label="Comparación de pesajes">
    <p class="weight-comparison-change" role="status">${weightChange(after.kg-before.kg,unit)}</p>
    <div class="weight-comparison-grid">
      ${panel(before,'Antes','before',photos.filter(point=>point.day<after.day))}
      ${panel(after,'Después','after',photos.filter(point=>point.day>before.day))}
    </div></section>`;
}

export function weightTrend(state,{start,end,actionDay,limit=8}){
  const {points,latestKnown}=weightOverview(state,start,end), unit=state.settings.unit;
  const recent=weightAverage(state.weights,end), previous=weightAverage(state.weights,dayKey(addDays(parseDay(end),-7)));
  const difference=recent.kg==null||previous.kg==null?null:Number(fromKg(recent.kg-previous.kg,unit).toFixed(2));
  const movement=difference==null?'Por comparar':difference===0?'Sin cambio':(difference<0?'−':'+')+num(Math.abs(difference),2)+' '+unit;
  const reading=kg=>`<p class="weight-reading"><strong>${num(fromKg(kg,unit),2)}</strong> <span>${unit}</span></p>`;
  const earlier=points.slice(0,-1);
  const edit=Number.isFinite(state.weights?.[actionDay]);
  const register=actionDay?btn('profile-measures',edit?'Editar pesaje':'Registrar peso',
    edit?'edit':'plus','button primary small',`data-day="${actionDay}"`):'';
  const editLatest=latestKnown&&latestKnown.day!==actionDay?ib('profile-measures','edit','Editar el último pesaje',`data-day="${latestKnown.day}"`):'';
  const pair=weightPhotoPair(state,start,end);
  const inPeriod=weighings(state,start,end).filter(point=>point.photo);
  const photos=pair?weighings(state).filter(point=>point.day===pair.before||point.day===pair.after):
    inPeriod.slice(-1);
  const photoCard=photos.length?`<section class="panel weight-photos"><div class="panel-title"><h3>${ic('photo',18)} Fotos de progreso</h3>
    ${pair?btn('history-compare','Comparar','photo','button small',`data-before="${pair.before}" data-after="${pair.after}" aria-label="Comparar fotos"`):''}</div>
    <div class="weight-photo-strip">${photos.map(point=>`<div>
      ${photoTile({id:point.photo,day:point.day,name:'pesaje · '+displayWeight(point.kg,unit)},{gallery:true,label:false})}
      <p><time datetime="${point.day}">${weightDate(point.day)}</time><strong>${displayWeight(point.kg,unit)}</strong></p></div>`).join('')}</div>
    </section>`:'';
  const graph=progressChart(points.map(point=>({day:point.day,value:fromKg(point.kg,unit)})),{
    label:'Evolución de tu peso',format:value=>num(value,2)+' '+unit
  });
  return `<div class="weight-trend">
    <section class="panel weight-overview" aria-labelledby="weight-latest-title">
      <header class="weight-head"><h2 id="weight-latest-title">${ic('target',19)} Mi peso</h2>
        ${register||editLatest?`<div class="weight-head-actions">${register}${editLatest}</div>`:''}</header>
      ${latestKnown?`<div class="weight-at-a-glance"><div class="weight-stat">
        <p class="weight-stat-label">Último pesaje</p>${reading(latestKnown.kg)}
        <time datetime="${latestKnown.day}">${weightDate(latestKnown.day)}</time></div>
        <div class="weight-stat"><p class="weight-stat-label">Promedio de 7 días</p>
        ${recent.count?reading(recent.kg):'<p class="weight-stat-empty">Sin pesajes</p>'}</div></div>
      <div class="weight-change">
        <p class="weight-change-main"><strong>${difference==null?'':ic(difference===0?'minus':difference<0?'down':'up',16)}${movement}</strong>
          <span>Frente a los 7 días anteriores</span></p>
        <small>${recent.count} ${plural(recent.count,'pesaje reciente','pesajes recientes')} · ${previous.count} ${plural(previous.count,'anterior','anteriores')}</small>
      </div>`:''}
      ${graph?`<div class="weight-curve"><h3>Evolución</h3>${graph}</div>`:
        `<p class="weight-empty">${latestKnown?'Sin pesajes en este periodo.':'Registra tu primer pesaje para ver tu progreso.'}</p>`}
    </section>
    ${photoCard}
    ${earlier.length?`<section class="panel weight-log"><div class="panel-title"><h3>Pesajes anteriores</h3><span>${earlier.length} ${plural(earlier.length,'registro','registros')}</span></div>
      ${earlier.slice(-limit).reverse().map(point=>`<div class="weight-log-row">
        ${point.photo?photoTile({id:point.photo,day:point.day,name:'pesaje'}):''}
        <button type="button" class="weight-log-reading" data-act="profile-measures" data-day="${point.day}" aria-label="${esc('Editar pesaje del '+calendarDate(parseDay(point.day),true))}">
        <span><small>${esc(calendarDate(parseDay(point.day),true))}</small><strong>${displayWeight(point.kg,unit)}</strong></span>${ic('edit',16)}</button>
      </div>`).join('')}${earlier.length>limit?btn('history-weight-more','Mostrar más pesajes','plus','button wide'):''}</section>`:''}
    </div>`;
}
