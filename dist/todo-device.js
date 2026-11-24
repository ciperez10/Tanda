import {dayKey} from './model.js';
import {scheduledTodo,shiftTaskDay,todoData,todoDayLabel,todoRow} from './todo-model.js';
import {esc,ic} from './ui.js';

let listening;
export function dictateTodos(form) {
  if(!form)return;
  const Speech=window.SpeechRecognition??window.webkitSpeechRecognition;
  const note=form.querySelector('.todo-voice-message');
  const button=form.querySelector('[data-act="todo-dictate"]');
  if(!Speech){note.textContent='Puedes usar el micrófono del teclado para dictar aquí.';return;}
  if(listening?.form===form){listening.recognition.stop();return;}
  listening?.recognition.abort();
  const recognition=new Speech(), input=form.elements.text, initial=input.value.trimEnd();
  const original=button.querySelector('span').textContent;
  const release=()=>{
    observer.disconnect();
    if(listening?.recognition!==recognition)return;
    listening=null;
    button.querySelector('span').textContent=original;
    button.setAttribute('aria-pressed','false');
    if(note.textContent==='Escuchando…')note.textContent='Revisa las tareas antes de añadirlas.';
  };
  const sheet=form.closest('dialog');
  const observer=new MutationObserver(()=>{if(!form.isConnected||!sheet.open){recognition.abort();release();}});
  recognition.lang='es-DO';
  recognition.continuous=true;
  recognition.interimResults=true;
  recognition.onresult=e=>{
    if(!form.isConnected||!sheet.open)return;
    const words=Array.from(e.results).map(result=>result[0].transcript.trim()).filter(Boolean).join(' ');
    input.value=[initial,words].filter(Boolean).join('\n').slice(0,5000);
    input.dispatchEvent(new Event('input',{bubbles:true}));
  };
  recognition.onerror=()=>{note.textContent='El dictado no está disponible. Puedes escribir o usar el micrófono del teclado.';release();};
  recognition.onend=release;
  try {
    recognition.start();
    listening={recognition,form};
    observer.observe(sheet,{childList:true,attributes:true,attributeFilter:['open']});
    note.textContent='Escuchando…';button.querySelector('span').textContent='Terminar dictado';
    button.setAttribute('aria-pressed','true');
  } catch {note.textContent='No se pudo iniciar el dictado. Prueba el micrófono del teclado.';release();}
}

export async function enableTodoNotifications(toast) {
  const notifications=window.Notification;
  if(!notifications){toast('Los avisos aparecen en Pendientes. Puedes exportarlos al calendario del iPhone.');return;}
  let allowed=false;
  try{allowed=await notifications.requestPermission()==='granted';}catch{}
  toast(allowed?'Avisos activados mientras Tanda está abierta.':'Puedes ver los avisos en Pendientes y exportarlos al calendario.');
}

export function dueTodoReminders(state,now=new Date()) {
  const today=dayKey(now), dates=[shiftTaskDay(today,-1),today,shiftTaskDay(today,1)];
  return todoData(state).tasks.flatMap(task=>{
    if(task.archived||!task.time||!Number.isFinite(task.reminder))return [];
    return dates.flatMap(day=>{
      if(scheduledTodo(task,day)!==day)return [];
      const row=todoRow(task,task.repeat&&task.repeat!=='none'?day:'once');
      const start=Date.parse(day+'T'+task.time+':00');
      const reminder=start-task.reminder*60000;
      if(row.status==='done'||+now<reminder||+now>reminder+30*60000)return [];
      return [{id:[task.id,day,task.time,task.reminder].join('/'),task,day,row,start}];
    });
  }).sort((a,b)=>a.start-b.start);
}

const seen=new Set();
const sending=new Set();
let lastMinute,lastPanel,lastState;
export function tickTodoReminders(state,stamp=Date.now()) {
  if(!state?.todos?.tasks.length)return;
  const minute=Math.floor(stamp/60000), panel=document.getElementById('todo-alerts');
  if(minute===lastMinute&&panel===lastPanel&&state===lastState)return;
  lastMinute=minute;lastPanel=panel;lastState=state;
  const reminders=dueTodoReminders(state,new Date(stamp));
  if(panel){
    panel.innerHTML=reminders.slice(0,3).map(({task,row,day})=>`<button type="button" class="todo-reminder panel" data-act="todo-edit" data-id="${esc(task.id)}" data-occurrence="${row.key}">
      ${ic('bell',18)}<span><strong>${esc(task.title)}</strong><small>${esc(todoDayLabel(day,dayKey(new Date(stamp))))} · ${esc(task.time)}</small></span>${ic('right',16)}</button>`).join('');
  }
  if(window.Notification?.permission!=='granted'||!navigator.serviceWorker?.getRegistration)return;
  for(const {id,task} of reminders){
    const key='tanda-aviso:'+id;
    if(seen.has(key)||sending.has(key))continue;
    try{if(sessionStorage.getItem(key))continue;}catch{}
    sending.add(key);
    navigator.serviceWorker.getRegistration('./').then(async registration=>{
      if(!registration)return;
      await registration.showNotification('Tanda · Pendientes',{
        body:task.title+' · '+task.time,tag:key,data:{tanda:'pendientes'},icon:'./assets/tanda-logo-192.png'
      });
      seen.add(key);
      try{sessionStorage.setItem(key,'1');}catch{}
    }).catch(()=>{}).finally(()=>sending.delete(key));
  }
}
