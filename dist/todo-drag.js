import {editTodos} from './todo-model.js';

// Zona (sección o «sin sección») bajo el dedo; si hay zonas anidadas, gana la más interna.
function zoneAt(x,y,row) {
  const own=row.closest('[data-drop-zone]');
  const hits=[...document.querySelectorAll('main [data-drop-zone]')].filter(el=>{
    const r=el.getBoundingClientRect();
    return x>=r.left&&x<=r.right&&y>=r.top&&y<=r.bottom;
  });
  const zone=hits.find(el=>!hits.some(other=>other!==el&&el.contains(other)));
  if(!zone||zone===own)return null;
  const same=(zone.dataset.dropList===(own?.dataset.dropList??zone.dataset.dropList))&&zone.dataset.dropSection===(own?.dataset.dropSection??'');
  return same?null:zone;
}
const hasZones = row => [...document.querySelectorAll('main [data-drop-zone]')].some(el=>el!==row.closest('[data-drop-zone]'));

// Only rewrite visible slots. Filtered tasks and concurrently added steps keep their places.
export function orderedSlots(rows,ids) {
  const byId=new Map(rows.map(row=>[row.id,row]));
  const order=[...new Set(ids)].filter(id=>byId.has(id)), selected=new Set(order);
  let i=0;
  return rows.map(row=>selected.has(row.id)?byId.get(order[i++]):row);
}
export function dropOrder(ids,from,to) {
  const next=[...ids], item=next.splice(from,1)[0];
  next.splice(to,0,item);
  return next;
}
export function installTodoDrag(api,onError) {
  let g, timer, frame, swallowUntil=0;
  const reduced=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  function lift(s) {
    const box=s.row.getBoundingClientRect(), top=s.parent.getBoundingClientRect().top;
    s.bounds=s.rows.map(el=>{const r=el.getBoundingClientRect();return {y:r.top-top,h:r.height};});
    s.slots=[...s.parent.children].filter(el=>el.tagName===s.row.tagName&&!el.hidden).map(el=>{
      const r=el.getBoundingClientRect();return {el,y:r.top-top,h:r.height};
    });
    const face=document.createElement('div'),name=document.createElement('strong'),count=document.createElement('small');
    face.className='todo-float';face.setAttribute('aria-hidden','true');
    name.textContent=s.type==='editor'?s.row.querySelector('[name^="step-"]').value:s.grip.querySelector(s.type==='task'?'strong':'span:last-child:not([aria-hidden])').textContent.trim();
    const handle=document.createElement('i');face.append(handle,name,count);
    s.face=face;s.count=count;s.left=box.left+3;s.w=box.width-6;
    face.style.width=s.w+'px';(s.row.closest('dialog')||document.body).append(face);
    s.anchor=Math.min(40,Math.max(12,s.startY-box.top));
    s.slots.forEach(({el})=>el.classList.add('todo-sort-peer'));
    s.row.classList.add('todo-sort-slot');paint(s,s.from,true);
  }
  function paint(s,to,valid) {
    const dx=Math.max(-12,Math.min(12,(s.x-s.startX)*.16));
    s.face.style.transform='translate3d('+(s.left+dx)+'px,'+(s.y-s.anchor)+'px,0)';
    if(s.preview===to&&s.valid===valid&&s.shownZone===s.zone)return;
    s.preview=to;s.valid=valid;s.shownZone=s.zone;
    s.count.textContent=s.zone?'Mover a «'+s.zone.dataset.dropName+'»':valid?(to+1)+' / '+s.rows.length:'Cancelar';
    s.face.classList.toggle('outside',!valid&&!s.zone);
    s.face.classList.toggle('to-section',!!s.zone);
    const order=dropOrder(s.rows,s.from,to), peers=new Set(s.rows), sizes=new Map(s.slots.map(b=>[b.el,b]));
    let y=s.slots[0].y,i=0;
    s.slots.forEach((slot,j)=>{
      const placed=peers.has(slot.el)?order[i++]:slot.el, b=sizes.get(placed);
      placed.style.setProperty('--sort-y',(y-b.y)+'px');if(placed===s.row)s.landing=y;
      const next=s.slots[j+1];y+=b.h+(next?next.y-slot.y-slot.h:0);
    });
  }
  function locate(target) {
    const grip=target.closest('.todo-task-title[data-act="todo-edit"],.todo-inline-step,.todo-step-grip');
    if(!grip||grip.closest('#sheet')&&!grip.matches('.todo-step-grip'))return;
    const type=grip.classList.contains('todo-task-title')?'task':grip.classList.contains('todo-step-grip')?'editor':'step';
    const row=grip.closest(type==='task'?'.todo-row':type==='editor'?'.todo-editor-step':'li'), parent=row.parentElement;
    const rows=[...parent.children].filter(el=>!el.hidden&&(type==='task'?el.matches('.todo-row')&&el.querySelector('.todo-task-title[data-act="todo-edit"]'):el.tagName===row.tagName));
    if(rows.length<2&&!(type==='task'&&hasZones(row)))return;
    const ids=rows.map(el=>type==='task'?el.dataset.taskId:type==='editor'?el.querySelector('[name=checkedStep]').value:el.querySelector('[data-step]').dataset.step);
    if(new Set(ids).size!==ids.length)return;
    return {type,grip,row,rows,ids,from:rows.indexOf(row),parent};
  }
  function clear(landing=false) {
    clearTimeout(timer);cancelAnimationFrame(frame);
    document.removeEventListener('touchmove',touchMove);
    if(g?.face){
      const s=g,endY=s.parent.getBoundingClientRect().top+(landing&&s.valid?s.landing:s.bounds[s.from].y);
      const face=s.face;
      if(landing&&!reduced()&&face.animate){
        const anim=face.animate([{transform:face.style.transform,opacity:1},{transform:'translate3d('+s.left+'px,'+endY+'px,0)',opacity:0}],{duration:175,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});
        anim.finished.then(()=>face.remove(),()=>face.remove());
      }else face.remove();
      s.row.classList.remove('todo-sort-slot');
      s.slots.forEach(({el})=>{el.classList.remove('todo-sort-peer');el.style.removeProperty('--sort-y');});
    }
    g?.zone?.classList.remove('todo-drop-target');
    g?.grip.classList.remove('todo-holding');
    document.body.classList.remove('todo-dragging');g=null;
  }
  function point() {
    if(!g.row.isConnected){clear();return;}
    const {from,y,x}=g;
    if(g.type==='task'){
      const zone=zoneAt(x,y,g.row);
      if(zone!==g.zone){
        g.zone?.classList.remove('todo-drop-target');zone?.classList.add('todo-drop-target');
        g.zone=zone;if(zone)api.pulse();
      }
      if(zone){g.to=from;paint(g,from,false);return;}
    }
    const bounds=g.parent.getBoundingClientRect();
    const valid=x>=bounds.left-24&&x<=bounds.right+24&&y>=bounds.top-40&&y<=bounds.bottom+40;
    const to=valid?g.bounds.filter((b,i)=>i!==from&&y>bounds.top+b.y+b.h/2).length:from;
    g.to=to;paint(g,to,valid);
  }
  function scroll() {
    if(!g?.active)return;
    const scroller=g.row.closest('.todo-form-body,dialog')||document.scrollingElement;
    const r=scroller===document.scrollingElement?{top:0,bottom:innerHeight}:scroller.getBoundingClientRect();
    const dy=g.y<r.top+65?-Math.min(12,(r.top+65-g.y)/4):g.y>r.bottom-65?Math.min(12,(g.y-r.bottom+65)/4):0;
    if(dy&&g.moved){scroller.scrollTop+=dy;point();}
    frame=requestAnimationFrame(scroll);
  }
  function start(target,x,y,kind) {
    clear();const found=locate(target);if(!found)return;
    g={...found,x,y,startX:x,startY:y,kind,to:found.from};
    g.grip.classList.add('todo-holding');
    if(kind==='touch')document.addEventListener('touchmove',touchMove,{passive:false});
    timer=setTimeout(()=>{
      if(!g?.row.isConnected){clear();return;}
      g.active=true;g.grip.classList.remove('todo-holding');lift(g);document.body.classList.add('todo-dragging');
      api.pulse();scroll();
    },380);
  }
  function move(x,y,e) {
    if(!g)return;
    if(!g.active){if(Math.hypot(x-g.startX,y-g.startY)>8)clear();return;}
    if(e.cancelable)e.preventDefault();g.x=x;g.y=y;
    if(!g.moved&&Math.hypot(x-g.startX,y-g.startY)<5)return;
    g.moved=true;point();
  }
  async function save(s) {
    const {type,row,grip,parent,rows,ids,from,to}=s;
    if(from===to)return;
    const order=dropOrder(ids,from,to);
    if(type==='editor'){
      rows[to][to>from?'after':'before'](row);parent.dataset.reordered='1';grip.focus({preventScroll:true});return;
    }
    const taskId=row.closest('.todo-row')?.dataset.taskId;
    await api.change(state=>{
      const db=editTodos(state);
      if(type==='task'){
        const sorted=[...db.tasks].sort((a,b)=>(a.order??0)-(b.order??0));
        orderedSlots(sorted,order).forEach((t,i)=>{t.order=i;});db.prefs={...db.prefs,sort:'manual'};
      }else{
        const t=db.tasks.find(t=>t.id===taskId);if(t?.steps)t.steps=orderedSlots(t.steps,order);
      }
    });
    const opened=[...document.querySelectorAll('.todo-row-steps[open]')].map(el=>el.closest('.todo-row').dataset.taskId);
    api.render();
    for(const el of document.querySelectorAll('.todo-row-steps'))if(opened.includes(el.closest('.todo-row').dataset.taskId))el.open=true;
    const moved=[...document.querySelectorAll('.todo-row')].find(el=>el.dataset.taskId===taskId);
    const control=type==='task'?moved?.querySelector('.todo-task-title'):[...(moved?.querySelectorAll('[data-step]')??[])].find(el=>el.dataset.step===ids[from]);
    control?.focus({preventScroll:true});api.pulse();
  }
  async function moveToZone(s,zone) {
    const taskId=s.row.dataset.taskId, sectionId=zone.dataset.dropSection||null, name=zone.dataset.dropName;
    let moved=false;
    await api.change(state=>{
      const db=editTodos(state), task=db.tasks.find(row=>row.id===taskId);
      const section=sectionId?db.taskSections?.find(row=>row.id===sectionId):null;
      if(!task||sectionId&&!section)return;
      const listId=section?section.listId??null:zone.dataset.dropList||null;
      if((task.listId??null)===listId&&(task.sectionId??null)===sectionId)return;
      task.listId=listId;
      if(sectionId)task.sectionId=sectionId;else delete task.sectionId;
      task.order=db.tasks.reduce((last,row)=>Math.max(last,row.order??0),0)+1;
      moved=true;
    });
    api.render();
    if(moved){api.pulse('success');api.toast(sectionId?'Tarea movida a «'+name+'».':'Tarea sin sección.');}
  }
  function end(e,cancel=false) {
    if(!g)return;
    const s=g;
    if(s.active){if(e.cancelable)e.preventDefault();swallowUntil=Date.now()+550;}
    const zone=s.active&&!cancel?s.zone:null;
    clear(s.active&&!cancel&&!zone);
    if(zone)moveToZone(s,zone).catch(onError);
    else if(s.active&&!cancel)save(s).catch(onError);
  }
  document.addEventListener('touchstart',e=>{if(e.touches.length!==1){clear();return;}swallowUntil=0;const t=e.touches[0];start(e.target,t.clientX,t.clientY,'touch');},{passive:true});
  function touchMove(e){if(g?.kind==='touch'){const t=e.touches[0];move(t.clientX,t.clientY,e);}}
  document.addEventListener('touchend',e=>{if(g?.kind==='touch')end(e);},{passive:false});
  document.addEventListener('touchcancel',()=>clear());
  document.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0){swallowUntil=0;start(e.target,e.clientX,e.clientY,'mouse');}});
  window.addEventListener('pointermove',e=>{if(g?.kind==='mouse')move(e.clientX,e.clientY,e);});
  window.addEventListener('pointerup',e=>{if(g?.kind==='mouse')end(e);});
  window.addEventListener('blur',()=>clear());
  document.addEventListener('contextmenu',e=>{if(g)e.preventDefault();});
  document.addEventListener('click',e=>{if(e.detail>0&&Date.now()<swallowUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&g){end(e,true);return;}
    if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
    const s=locate(e.target);if(!s)return;e.preventDefault();
    s.to=Math.min(s.rows.length-1,Math.max(0,s.from+(e.key==='ArrowUp'?-1:1)));save(s).catch(onError);
  });
}
