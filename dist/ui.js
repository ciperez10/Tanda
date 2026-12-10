import {illustrated} from './lift-catalog.js';
import {openExercises} from './open-exercises.js';
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const paths = {
  meal:'<path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v18M18 3c-3 3-4 7-3 11h4M19 3v18"/>',
  water:'<path d="M12 2.5C9.6 6.4 5.5 10.7 5.5 14.7a6.5 6.5 0 0 0 13 0c0-4-4.1-8.3-6.5-12.2ZM9 15c.2 1.3 1.1 2.1 2.3 2.4"/>',
  train: '<path d="m6.5 6.5 11 11m-13-6 7-7m1 15 7-7M2 9l7-7m6 20 7-7"/>',
  habits: '<rect x="3" y="4" width="18" height="17" rx="4"/><path d="M7 2v4m10-4v4M7.8 13l3 3 5.4-6"/>',
  history: '<path d="M3 11a9 9 0 1 1 2.6 7M3 4v7h7m2-4v6l3.5 2"/>',
  gear: '<path d="m9.5 3 .6-1h3.8l.6 2 2 .9 2-.5 1.9 3.2-1.3 1.6.1 2.4 1.2 1.7-1.9 3.3-2-.3-2 1.1-.7 2.1h-3.8l-.7-2.1-2-1.1-2 .3-1.9-3.3 1.2-1.7.1-2.4L3.5 8l1.9-3.2 2 .5 2-.9z" transform="translate(0 1)"/><circle cx="12" cy="12" r="3.2"/>',
  offline:'<rect x="5" y="2.5" width="14" height="19" rx="3"/><path d="m8.5 11.5 2.5 2.5 4.5-5M11 18.5h2"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', minus:'<path d="M5 12h14"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>', check:'<path d="m4 12 5 5L20 6"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',
  timer:'<circle cx="12" cy="14" r="7.8"/><path d="M10 2h4m-2 0v3m6 2 1-1m-7 8 3-4"/>',
  play:'<path d="M7.5 4.8a.8.8 0 0 1 1.2-.7l11 7.2a.8.8 0 0 1 0 1.4l-11 7.2a.8.8 0 0 1-1.2-.7z" fill="currentColor" stroke="none"/>',
  layers:'<path d="m3 8 9-5 9 5-9 5zm0 4.5 9 5 9-5M3 17l9 5 9-5"/>',
  fire:'<path d="M13 2c1 6-4.6 6.4-3 11-2 .1-3.2-1.5-3.6-3-2.7 3.6-3.5 8.2.4 10.8 3.1 2.2 8.9 1.8 11.5-1.8 2.9-4 .6-9.4-1.7-11.2.3 2-1 3.6-2.2 3.6C15.8 8 15.6 5.1 13 2Z" fill="currentColor" stroke="none"/>',
  dots:'<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
  left:'<path d="m14 5-7 7 7 7"/>', right:'<path d="m9 5 7 7-7 7"/>', down:'<path d="m5 9 7 7 7-7"/>', up:'<path d="m5 15 7-7 7 7"/>',
  skip:'<path d="m4 6 6 6-6 6m8-12 6 6-6 6"/>',
  pin:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  grid:'<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>',
  list:'<path d="M9 6h12M9 12h12M9 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  link:'<path d="m9 15 6-6m-4-2 2-2a4.3 4.3 0 1 1 6 6l-2 2m-4 4-2 2a4.3 4.3 0 1 1-6-6l2-2"/>',
  replace:'<path d="M3 8h16m-4-4 4 4-4 4M21 16H5m4-4-4 4 4 4"/>',
  trash:'<path d="M3 6h18M9 6V3h6v3M5.5 6l1 14h11l1-14M10 10v6m4-6v6"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
  edit:'<path d="m5 15 11.7-11.7 4 4L9 19l-5 1zM15 5l4 4"/>',
  camera:'<path d="M3 8h4l2-3h6l2 3h4v12H3z"/><circle cx="12" cy="13" r="3.2"/>',
  chart:'<path d="M3 3v17h18M7 15l4-4 4 2 5-6"/><circle cx="20" cy="7" r="1"/>',
  medal:'<circle cx="12" cy="9" r="6"/><path d="m8 14-1 8 5-3 5 3-1-8"/>',
  save:'<path d="M4 3h13l3 3v15H4zM8 3v6h7V3M8 21v-6h8v6"/>',
  copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  paste:'<path d="M9 5H6a2 2 0 0 0-2 2v13h16V7a2 2 0 0 0-2-2h-3M8 12h8m-8 4h6"/><rect x="9" y="3" width="6" height="4" rx="1"/>',
  cloud:'<path d="M7 18a4.5 4.5 0 1 1 .5-9 5.5 5.5 0 0 1 10.4 1.1A4 4 0 0 1 18 18Z"/>',
  download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/>',
  upload:'<path d="M12 16V4m-4 4 4-4 4 4M4 16v4h16v-4"/>',
  sunrise:'<path d="M3 18h18M6 21h12M7 15a5 5 0 0 1 10 0M12 3v3M4 8l2 2m14-2-2 2"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2m10-10h-2M4 12H2m17-7-1.5 1.5m-11 11L5 19m14 0-1.5-1.5m-11-11L5 5"/>',
  moon:'<path d="M20 14A8.5 8.5 0 0 1 10 3a8.8 8.8 0 1 0 10 11Z"/>',
  cup:'<path d="M4 8h13v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8Zm13 1h2a2.5 2.5 0 1 1 0 5h-2M3 22h15M8 3v2m5-2v2"/>',
  undo:'<path d="M3 11h11a6 6 0 0 1 0 12" transform="translate(0 -3)"/><path d="m8 3-5 5 5 5"/>',
  photo:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8" r="1.5"/><path d="m3 17 6-6 4 4 3-3 5 5"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  tasks:'<rect x="4" y="4" width="16" height="17" rx="3"/><path d="M9 4V2.5h6V4M8 10l1.2 1.2L11 9m2 1h3M8 16l1.2 1.2L11 15m2 1h3"/>',
  flag:'<path d="M5 21V4m0 1c6-5 8 4 14 0v10c-6 4-8-5-14 0"/>',
  star:'<path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2L3 9.6l6.3-.9L12 3Z"/>',
  folder:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
  briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V4h6v3M3 12h18m-9-1v2"/>',
  basket:'<path d="m3 10 2 10h14l2-10H3Zm4 0 5-7 5 7m-8 4v3m6-3v3"/>',
  person:'<circle cx="12" cy="7.5" r="3.5"/><path d="M4.5 21v-2a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v2"/>',
  heart:'<path d="M12 20 4.6 13A5 5 0 1 1 12 6.2 5 5 0 1 1 19.4 13Z"/>',
  sliders:'<path d="M3 7h18M3 17h18"/><circle cx="8" cy="7" r="2.5" fill="var(--raised)"/><circle cx="16" cy="17" r="2.5" fill="var(--raised)"/>',
  mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5.5 11v1a6.5 6.5 0 0 0 13 0v-1M12 18.5V22"/>',
  bell:'<path d="M5 17h14l-2-3V9a5 5 0 0 0-10 0v5l-2 3Zm5 3a2 2 0 0 0 4 0"/>',
  repeat:'<path d="m16 3 4 4-4 4m4-4H8a4 4 0 0 0-4 4m4 10-4-4 4-4m-4 4h12a4 4 0 0 0 4-4"/>',
  clip:'<path d="m8 11 6-6a4 4 0 1 1 5.6 5.6l-8.9 8.9a5 5 0 1 1-7.1-7.1l8.2-8.2m4.5 3-7 7a1.5 1.5 0 0 0 2.1 2.1l5.5-5.5"/>',
  archive:'<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.1"/>'
};
export const ic = (name, size = 20) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || ''}</svg>`;
export const brandMark = `<svg class="brand-mark" viewBox="0 0 48 36" aria-hidden="true"><path fill="currentColor" d="M6 4h37l-3.4 8.5H27.9L20.1 32h-9.5l7.8-19.5H2.6zM29.5 17.2h8.6L32.2 32h-8.6z"/></svg>`;
export const btn = (action, label, icon = '', cls = 'button', attrs = '') => `<button type="button" class="${cls}" data-act="${action}" ${attrs}>${icon ? ic(icon) : ''}<span>${label}</span></button>`;
export const ib = (action, icon, label, attrs = '') => `<button type="button" class="icon-btn" data-act="${action}" aria-label="${esc(label)}" title="${esc(label)}" ${attrs}>${ic(icon)}</button>`;
export const photo = (code, n = 1) => `./assets/exercises/${Object.hasOwn(openExercises,code)?'open/':''}${code}-${n===1 && illustrated.has(code)?'ai':n}.webp`;
export const thumb = (code, alt = '') => `<img class="thumb" src="${photo(code)}" alt="${esc(alt)}" loading="lazy" decoding="async">`;
export const touchToggle=(attrs,checked,label,icon,cls,caption=cls==='day-check')=>`<label class="touch-toggle ${cls}"><input type="checkbox" switch ${attrs} ${checked?'checked':''} aria-label="${esc(label)}"><span aria-hidden="true">${ic(icon)}${caption?' '+esc(label):''}</span></label>`;
export const cap = s => s.charAt(0).toLocaleUpperCase('es') + s.slice(1);
const shortCalendar = new Intl.DateTimeFormat('es-DO',{weekday:'long',day:'numeric',month:'long'});
const fullCalendar = new Intl.DateTimeFormat('es-DO',{dateStyle:'full'});
export const calendarDate = (date,withYear=false) => cap((withYear?fullCalendar:shortCalendar).format(date));

export function pageHeading(title, {actions='', before='', className=''} = {}) {
  return `<header class="page-head ${className}"><div class="page-heading">${before}
    <h1 tabindex="-1">${esc(title)}</h1></div>${actions?`<div class="page-actions">${actions}</div>`:''}</header>`;
}

export function emptyState(icon,title,help,action='') {
  return `<section class="panel empty"><span class="empty-icon">${ic(icon,24)}</span><h2>${esc(title)}</h2>${help?`<p>${esc(help)}</p>`:''}${action}</section>`;
}
