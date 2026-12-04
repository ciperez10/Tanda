import {editTodos} from './todo-model.js';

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
  function locate(target) {
    const grip=target.closest('.todo-task-title[data-act="todo-edit"],.todo-inline-step,.todo-step-grip');
    if(!grip||grip.closest('#sheet')&&!grip.matches('.todo-step-grip'))return;
    const type=grip.classList.contains('todo-task-title')?'task':grip.classList.contains('todo-step-grip')?'editor':'step';
    const row=grip.closest(type==='task'?'.todo-row':type==='editor'?'.todo-editor-step':'li'), parent=row.parentElement;
    const rows=[...parent.children].filter(el=>!el.hidden&&(type==='task'?el.matches('.todo-row')&&el.querySelector('.todo-task-title[data-act="todo-edit"]'):el.tagName===row.tagName));
    if(rows.length<2)return;
    const ids=rows.map(el=>type==='task'?el.dataset.taskId:type==='editor'?el.querySelector('[name=checkedStep]').value:el.querySelector('[data-step]').dataset.step);
    if(new Set(ids).size!==ids.length)return;
    return {type,grip,row,rows,ids,from:rows.indexOf(row),parent};
  }
  function clear() {
    clearTimeout(timer);cancelAnimationFrame(frame);
    document.removeEventListener('touchmove',touchMove);
    if(g){g.row.classList.remove('todo-lifted');g.mark?.classList.remove('todo-drop-before','todo-drop-after');}
    document.body.classList.remove('todo-dragging');g=null;
  }
  function point() {
    if(!g.row.isConnected){clear();return;}
    const {rows,row,from,y,x}=g, others=rows.filter(el=>el!==row);
    const bounds=g.parent.getBoundingClientRect();
    const valid=x>=bounds.left-24&&x<=bounds.right+24&&y>=bounds.top-40&&y<=bounds.bottom+40;
    let to=valid?others.filter(el=>{const b=el.getBoundingClientRect();return y>b.top+b.height/2;}).length:from;
    g.mark?.classList.remove('todo-drop-before','todo-drop-after');
    g.to=to; g.mark=rows[to];
    if(to!==from)g.mark.classList.add(to<from?'todo-drop-before':'todo-drop-after');
  }
  function scroll() {
    if(!g?.active)return;
    const scroller=g.row.closest('dialog')||document.scrollingElement;
    const r=scroller===document.scrollingElement?{top:0,bottom:innerHeight}:scroller.getBoundingClientRect();
    const dy=g.y<r.top+65?-Math.min(12,(r.top+65-g.y)/4):g.y>r.bottom-65?Math.min(12,(g.y-r.bottom+65)/4):0;
    if(dy&&g.moved){scroller.scrollTop+=dy;point();}
    frame=requestAnimationFrame(scroll);
  }
  function start(target,x,y,kind) {
    clear();const found=locate(target);if(!found)return;
    g={...found,x,y,startX:x,startY:y,kind,to:found.from};
    if(kind==='touch')document.addEventListener('touchmove',touchMove,{passive:false});
    timer=setTimeout(()=>{
      if(!g?.row.isConnected){clear();return;}
      g.active=true;g.row.classList.add('todo-lifted');document.body.classList.add('todo-dragging');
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
  function end(e,cancel=false) {
    if(!g)return;
    const s=g;
    if(s.active){if(e.cancelable)e.preventDefault();swallowUntil=Date.now()+550;}
    clear();
    if(s.active&&!cancel)save(s).catch(onError);
  }
  document.addEventListener('touchstart',e=>{if(e.touches.length!==1){clear();return;}swallowUntil=0;const t=e.touches[0];start(e.target,t.clientX,t.clientY,'touch');},{passive:true});
  function touchMove(e){if(g?.kind==='touch'){const t=e.touches[0];move(t.clientX,t.clientY,e);}}
  document.addEventListener('touchend',e=>{if(g?.kind==='touch')end(e);},{passive:false});
  document.addEventListener('touchcancel',clear);
  document.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0){swallowUntil=0;start(e.target,e.clientX,e.clientY,'mouse');}});
  window.addEventListener('pointermove',e=>{if(g?.kind==='mouse')move(e.clientX,e.clientY,e);});
  window.addEventListener('pointerup',e=>{if(g?.kind==='mouse')end(e);});
  window.addEventListener('blur',clear);
  document.addEventListener('contextmenu',e=>{if(g)e.preventDefault();});
  document.addEventListener('click',e=>{if(e.detail>0&&Date.now()<swallowUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&g){end(e,true);return;}
    if(!e.altKey||!['ArrowUp','ArrowDown'].includes(e.key))return;
    const s=locate(e.target);if(!s)return;e.preventDefault();
    s.to=Math.min(s.rows.length-1,Math.max(0,s.from+(e.key==='ArrowUp'?-1:1)));save(s).catch(onError);
  });
}
