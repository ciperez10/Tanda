import {btn,esc} from './ui.js';
import {dayKey,parseDay,shortDate} from './model.js';

const xmlHelp='Descomprime el ZIP en Archivos y selecciona el XML principal de Salud.';
const decoder=new TextDecoder('utf-8');
const zipEnd=0x06054b50, zipEntry=0x02014b50, zipLocal=0x04034b50;
async function bytes(file,at,length) {
  if(at<0||at+length>file.size)throw new Error('El archivo ZIP está incompleto.');
  return new DataView(await file.slice(at,at+length).arrayBuffer());
}
async function xmlStream(file) {
  if((await bytes(file,0,4)).getUint32(0,true)!==zipLocal)return file.stream();
  const length=Math.min(file.size,65557), tail=await bytes(file,file.size-length,length);
  let end=length-22;
  for(;end>=0;end--)if(tail.getUint32(end,true)===zipEnd && end+22+tail.getUint16(end+20,true)===length)break;
  if(end<0)throw new Error('El ZIP está incompleto. '+xmlHelp);
  const size=tail.getUint32(end+12,true),offset=tail.getUint32(end+16,true);
  if(offset===0xffffffff || size===0xffffffff || size>32*1024*1024)throw new Error(xmlHelp);
  const list=await bytes(file,offset,size);let entry=null;
  for(let p=0;p+46<=size;){
    if(list.getUint32(p,true)!==zipEntry)throw new Error(xmlHelp);
    const n=list.getUint16(p+28,true), extra=list.getUint16(p+30,true), comment=list.getUint16(p+32,true);
    if(p+46+n+extra+comment>size)throw new Error(xmlHelp);
    const path=decoder.decode(new Uint8Array(list.buffer,p+46,n)), leaf=path.split('/').pop().toLowerCase();
    if(leaf.endsWith('.xml')&&!leaf.includes('cda')&&!path.startsWith('__MACOSX/')){
      const depth=path.split('/').length, exact=leaf==='export.xml'||leaf==='exportar.xml';
      const packed=list.getUint32(p+20,true),score=(exact?1000:0)-depth;
      if(!entry||score>entry.score||score===entry.score&&packed>entry.packed)entry={score,packed,method:list.getUint16(p+10,true),flags:list.getUint16(p+8,true),at:list.getUint32(p+42,true)};
    }
    p+=46+n+extra+comment;
  }
  if(!entry)throw new Error('No se encontró el XML de Salud en este ZIP.');
  if(entry.flags&1||entry.at===0xffffffff||entry.packed===0xffffffff)throw new Error(xmlHelp);
  const header=await bytes(file,entry.at,30);
  if(header.getUint32(0,true)!==zipLocal)throw new Error(xmlHelp);
  const start=entry.at+30+header.getUint16(26,true)+header.getUint16(28,true);
  if(start+entry.packed>file.size)throw new Error(xmlHelp);
  const stream=file.slice(start,start+entry.packed).stream();
  if(entry.method===0)return stream;
  try{if(entry.method===8)return stream.pipeThrough(new DecompressionStream('deflate-raw'));}catch{}
  throw new Error(xmlHelp);
}
function unescapeXML(value){
  const entities={amp:'&',quot:'"',apos:"'",lt:'<',gt:'>'};
  return value.replace(/&(amp|quot|apos|lt|gt|#\d+|#x[\da-f]+);/gi,(_,k)=>{
    if(k in entities)return entities[k];
    const n=k[1]==='x'?parseInt(k.slice(2),16):Number(k.slice(1));
    return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';
  });
}
function addRecord(tag,sources){
  if(!tag.includes('HKQuantityTypeIdentifierStepCount'))return;
  const attrs=new Map();
  for(const match of tag.matchAll(/\s([\w:.-]+)\s*=\s*(["'])([\s\S]*?)\2/g))attrs.set(match[1],match[3]);
  if(attrs.get('type')!=='HKQuantityTypeIdentifierStepCount')return;
  const source=unescapeXML(attrs.get('sourceName')||'Fuente sin nombre');
  const value=Number(attrs.get('value')), date=(attrs.get('startDate')||'').match(/^(\d{4}-\d\d-\d\d)[ T]/)?.[1];
  if(!date || dayKey(parseDay(date))!==date || !Number.isSafeInteger(value)||value<0||
    !attrs.get('value')?.trim() || (attrs.has('unit') && attrs.get('unit')!=='count'))return;
  if(!sources.has(source))sources.set(source,new Map());
  const totals=sources.get(source);totals.set(date,(totals.get(date)||0)+value);
}
function tagEnd(text,at){
  let quote='';
  for(let i=at;i<text.length;i++){
    const c=text[i];
    if(quote){if(c===quote)quote='';}
    else if(c==='"'||c==="'")quote=c;
    else if(c==='>')return i;
  }
  return -1;
}
export async function readStepFile(file,active=()=>true) {
  const reader=(await xmlStream(file)).getReader(), decode=new TextDecoder('utf-8',{fatal:true}), sources=new Map();
  let buffer='', health=false, ended=false, stamp=performance.now();
  try{
    for(;;){
      if(!active())throw new Error('Importación cancelada.');
      const {done,value}=await reader.read();
      buffer+=decode.decode(value,{stream:!done});
      if(!health)health=/<HealthData[\s>]/.test(buffer);
      if(!ended)ended=/<\/HealthData\s*>/.test(buffer);
      let from=0;
      for(;;){
        const at=buffer.indexOf('<Record',from);
        if(at<0){buffer=buffer.slice(Math.max(from,buffer.length-20));break;}
        const end=tagEnd(buffer,at+7);
        if(end<0){
          if(buffer.length-at>1024*1024)throw new Error('Un registro del XML supera el tamaño admitido.');
          buffer=buffer.slice(at);break;
        }
        if(/\s/.test(buffer[at+7]))addRecord(buffer.slice(at,end),sources);
        from=end+1;
      }
      if(done)break;
      if(performance.now()-stamp>24){await new Promise(resolve=>setTimeout(resolve,0));stamp=performance.now();}
    }
    if(!health||!ended)throw new Error('Selecciona una exportación XML completa de Apple Salud.');
    if(!sources.size)throw new Error('La exportación no contiene registros de pasos.');
    return sources;
  }finally{await reader.cancel().catch(()=>{});}
}
export function stepsDay(s,key){return s.steps?.manual?.[key]??s.steps?.imported?.days?.[key]??null;}
let selection=null;
export async function stepsAction(act,button,api){
  const key=button.dataset.day||api.ui.foodDay||dayKey(new Date());
  if(act==='steps-open'){
    selection=null;
    const manual=api.state.steps?.manual?.[key], imported=api.state.steps?.imported;
    const saved=imported?.days?.[key];
    api.open('Pasos · '+shortDate(parseDay(key)),`<p class="sheet-help">${saved!=null?'Apple Salud · '+esc(imported.source)+' · '+saved+' pasos':'Sin pasos importados para este día.'}</p><label class="field-label">Total manual del día<input id="steps-manual" inputmode="numeric" value="${manual??''}" placeholder="Pasos"></label>${btn('steps-save','Guardar total manual','check','button wide',`data-day="${key}"`)}${manual!=null?btn('steps-clear','Quitar total manual','','button wide',`data-day="${key}"`):''}<hr><h3>Importar desde Apple Salud</h3><p class="form-help">En Salud, toca tu foto de perfil, exporta todos los datos y guarda el ZIP en Archivos. Aquí se leen únicamente los pasos. Elige una sola fuente para evitar sumar dos dispositivos. Los registros cuentan en su fecha de inicio.</p><label class="field-label">Exportación de Salud<input id="steps-file" type="file" accept=".xml,.zip,application/zip,application/xml,text/xml"></label>${btn('steps-read','Leer exportación','','button wide',`data-day="${key}"`)}`);
    return;
  }
  if(act==='steps-save'||act==='steps-clear'){
    const raw=document.querySelector('#steps-manual')?.value.trim();
    if(act==='steps-save'&&(!/^\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))){api.toast('Introduce una cantidad entera de pasos.');return;}
    await api.change(s=>{s.steps??={};s.steps.manual??={};if(act==='steps-clear')delete s.steps.manual[key];else s.steps.manual[key]=Number(raw);});
    api.close();api.render();return;
  }
  if(act==='steps-read'){
    const file=document.querySelector('#steps-file')?.files?.[0];
    if(!file){api.toast('Selecciona el ZIP o el XML exportado por Salud.');return;}
    const token=crypto.randomUUID();
    api.open('Leer pasos',`<p class="sheet-help" id="steps-reading" data-token="${token}">Leyendo los pasos en este dispositivo…</p>`);
    const active=()=>document.querySelector('#steps-reading')?.dataset.token===token;
    try{
      const sources=await readStepFile(file,active);
      if(!active())return;
      selection=[...sources.entries()];
      const thisSelection=selection;
      document.querySelector('#sheet')?.addEventListener('close',()=>{if(selection===thisSelection)selection=null;},{once:true});
      api.open('Elegir fuente de pasos',`<label class="field-label">Fuente<select id="steps-source">${selection.map(([name,days],i)=>`<option value="${i}">${esc(name)} · ${days.size} días</option>`).join('')}</select></label><p class="form-help">Esta importación sustituye los totales importados anteriores. Los totales manuales tienen prioridad.</p>${btn('steps-import','Importar pasos','check','button primary wide',`data-day="${key}"`)}`);
    }catch(err){if(active()){await stepsAction('steps-open',button,api);api.toast(err.message||'No se pudo leer la exportación.');}}
    return;
  }
  if(act==='steps-import'){
    const selected=selection?.[Number(document.querySelector('#steps-source')?.value)];
    if(!selected)return;
    const [source,totals]=selected;
    const days=Object.fromEntries([...totals].map(([day,sum])=>[day,Math.round(sum)]));
    await api.change(s=>{s.steps??={};s.steps.imported={source,days};});
    selection=null;api.close();api.render();api.toast('Pasos importados en este dispositivo.');
  }
}
