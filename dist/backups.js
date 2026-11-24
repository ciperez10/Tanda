import {initialState, dayKey} from './model.js';
import {commitBackup, readBackupLocal} from './db.js';
import {captureBackup,exportBackup,importBackup,materializeBackup} from './backup-files.js';
import {hashPattern,idPattern,sha256} from './backup-format.js';
import {btn,esc,ic} from './ui.js';

const basePath = './api/tanda-backup';
const jsonHeader = {'Content-Type':'application/json'};
const phases = {
  pending:'Comprobando tu copia de seguridad…',
  saving:'Guardando una copia en tu cuenta…',
  restoring:'Recuperando el diario y sus fotos…',
  empty:'La copia automática empezará al guardar tu primer registro.',
  offline:'Conéctate para guardar los cambios pendientes.',
  sign_in:'Inicia sesión en ChatGPT para acceder a tus copias.',
  conflict:'Hay dos diarios con cambios distintos. Elige cuál quieres usar.',
  account_changed:'Abre Tanda con la cuenta de ChatGPT que usaste para guardar este diario.',
  ready:'La copia de tu cuenta está al día.',
  wait:'Cierra la ficha abierta para actualizar el diario de este dispositivo.',
  too_large:'El diario superó el tamaño disponible para la copia.',
  invalid_backup:'El archivo no es una copia válida de Tanda.',
  invalid_file:'Faltan datos en una foto o un vídeo de la copia.',
  missing_files:'Algunos archivos siguen pendientes de guardar.',
  version_removed:'Esa versión salió de la lista de copias.',
  local_changed:'El diario cambió mientras se guardaba la copia. Vuelve a intentarlo.',
  error:'La copia está pendiente. Vuelve a intentarlo con conexión.'
};
const dateText = time => new Date(time).toLocaleString('es-DO',{dateStyle:'medium',timeStyle:'short'});

function pristine(local) {
  if(!local.journal)return true;
  if(local.revision||local.receipt||local.fileCount)return false;
  const normalize = value => JSON.stringify(value,(key,data)=>['id','start','from'].includes(key)?undefined:data);
  return normalize(local.journal)===normalize(initialState());
}
const stateDigest = local => sha256(JSON.stringify(local.journal));
const sameLocal = (a,b) => a.revision===b.revision &&
  JSON.stringify(a.receipt)===JSON.stringify(b.receipt) && JSON.stringify(a.journal)===JSON.stringify(b.journal);

async function request(path='',options={}) {
  const timeout=new AbortController();
  const timer=setTimeout(()=>timeout.abort(),25000);
  let response;
  try{
    response=await fetch(basePath+path,{cache:'no-store',credentials:'same-origin',redirect:'manual',...options,signal:timeout.signal});
    if(response.type==='opaqueredirect'||[302,303,307,308,401,403].includes(response.status))throw new Error('sign_in');
    if(!response.ok){
      const result=await response.json().catch(()=>({}));
      throw new Error(result.error||'error');
    }
    if(response.status===204)return;
    return path.startsWith('/chunks/')?await response.arrayBuffer():await response.json();
  } finally {clearTimeout(timer);}
}
const accountHeader = remote => ({'X-Tanda-Account':remote.account});
async function catalog() {
  if(navigator.onLine===false)throw new Error('offline');
  const remote=await request();
  if(!hashPattern.test(remote?.account)||!Array.isArray(remote.versions))throw new Error('error');
  return remote;
}
async function downloadVersion(remote,version) {
  const headers=accountHeader(remote);
  const snapshot=await request('/versions/'+version.id,{headers});
  if(await sha256(JSON.stringify(snapshot))!==version.digest)throw new Error('invalid_backup');
  const replacement=await materializeBackup(snapshot,hash=>request('/chunks/'+hash,{headers}));
  return {snapshot,replacement};
}
function receiptFor(remote,localHash,localRevision,chunks) {
  const head=remote.versions[0];
  return {account:remote.account,remoteId:head.id,at:head.at,localHash,localRevision,chunks:[...chunks]};
}
export function backupStatusText(info) {
  if(!info)return phases.pending;
  const at=info.versions?.[0]?.at||info.lastAt;
  if(info.phase==='ready'&&at)return 'Última copia en tu cuenta · '+dateText(at);
  return phases[info.phase]||phases.error;
}
export function backupPanel(info={},downloadUrl='') {
  const {phase,versions=[],lastAt}=info;
  const busy=['pending','saving','restoring'].includes(phase);
  const buttons=busy?'disabled':'';
  return `<div id="backup-panel" class="backup-panel">
    <div class="backup-status-card"><span>${ic('cloud',22)} Copia automática</span><p role="status">${esc(backupStatusText(info))}</p>
    ${phase!=='ready'&&(versions[0]?.at||lastAt)?`<small>Última copia · ${esc(dateText(versions[0]?.at||lastAt))}</small>`:''}
    ${phase==='sign_in'?'<a class="button" href="./signin-with-chatgpt?return_to=%2F" target="_top">Iniciar sesión</a>':''}</div>
    <div class="backup-buttons">
    ${btn('backup-now','Guardar copia ahora','cloud','button primary wide',buttons)}
    ${phase==='conflict'?btn('backup-keep-local','Usar el diario de este dispositivo','save','button wide'):''}
    ${downloadUrl?`<a class="button wide backup-download" href="${esc(downloadUrl)}" download="Tanda-${dayKey(new Date())}.tanda">${ic('download')} Guardar archivo</a>`:
      btn('backup-export','Preparar archivo','download','button wide',buttons)}
    <label class="backup-import button wide">${ic('upload')} Recuperar desde un archivo<input type="file" id="backup-import" accept=".tanda,application/octet-stream" aria-label="Recuperar archivo de Tanda" ${buttons}></label>
    </div>
    ${versions.length?`<h3>Copias de tu cuenta</h3><div class="backup-versions">${versions.map((copy,i)=>`<div class="backup-version">
      <span><strong>${esc(dateText(copy.at))}${i===0?' · última':''}</strong><small>${copy.meals} comidas · ${copy.sessions} sesiones · ${copy.files} archivos</small></span>
      ${btn('backup-restore','Recuperar','', 'button small',`data-id="${esc(copy.id)}" ${busy||phase==='offline'||phase==='account_changed'?'disabled':''}`)}</div>`).join('')}</div>`:''}
    </div>`;
}

export function createBackups({onStatus,onRestore,canRestore,waitForEdits}) {
  let queue=Promise.resolve(), timer, state={phase:'pending',versions:[],lastAt:null};
  function status(phase,remote,lastAt=state.lastAt) {
    state={phase,versions:remote?.versions??state.versions,lastAt};
    onStatus(state);
  }
  function serialize(operation) {
    const task=queue.then(operation);
    queue=task.catch(()=>{});
    return task;
  }
  function schedule(delay=900) {
    clearTimeout(timer);
    timer=setTimeout(()=>sync(),delay);
  }
  function report(error) {
    const message=error?.message;
    const phase=Object.hasOwn(phases,message)?message:navigator.onLine===false?'offline':'error';
    status(phase);
    return phase;
  }
  function ensureAccount(local,remote) {
    if(local.receipt&&local.receipt.account!==remote.account)throw new Error('account_changed');
  }
  async function capture(local) {
    const full=await readBackupLocal(true);
    if(!sameLocal(local,full))throw new Error('local_changed');
    return captureBackup(full);
  }
  async function acknowledge(local,remote,packageData) {
    const receipt=receiptFor(remote,await stateDigest(local),local.revision,packageData.chunks.keys());
    if(!await commitBackup(local,receipt))throw new Error('local_changed');
    return {...local,receipt};
  }
  async function save(local,remote,packageData) {
    ensureAccount(local,remote);
    const {snapshot,chunks}=packageData??await capture(local);
    status('saving',remote);
    const known=new Set(local.receipt?.chunks??[]);
    const headers=accountHeader(remote);
    const ship=async(includeKnown)=>{
      for(const [id,bytes] of chunks){
        if(includeKnown||!known.has(id))await request('/chunks/'+id,{method:'PUT',headers:{...headers,'Content-Type':'application/octet-stream'},body:bytes});
      }
    };
    const upload=()=>request('',{method:'PUT',headers:{...headers,...jsonHeader},body:JSON.stringify({base:remote.versions[0]?.id??null,snapshot})});
    await ship(false);
    let result;
    try{result=await upload();}
    catch(error){
      if(error.message!=='missing_files')throw error;
      await ship(true);result=await upload();
    }
    return {remote:result,local:await acknowledge(local,result,{chunks})};
  }
  async function replace(local,remote,{snapshot,replacement},latest) {
    const receipt=remote?.versions.length?receiptFor(remote,latest?await sha256(JSON.stringify(replacement.journal)):null,
      null,snapshot.files.flatMap(file=>file.chunks)):local.receipt;
    if(!await commitBackup(local,receipt,replacement))throw new Error('local_changed');
    await onRestore();
  }
  async function auto() {
    await waitForEdits();
    const local=await readBackupLocal();
    const remote=await catalog(), head=remote.versions[0];
    status('pending',remote,local.receipt?.at??null);
    ensureAccount(local,remote);
    if(!head&&pristine(local)){status('empty',remote);return;}
    const clean=local.receipt&&local.revision===local.receipt.localRevision&&await stateDigest(local)===local.receipt.localHash;
    if(head&&(pristine(local)||clean&&head.id!==local.receipt.remoteId)){
      if(!canRestore()){status('wait',remote);schedule(5000);return;}
      status('restoring',remote);
      const copy=await downloadVersion(remote,head);
      if(!canRestore()){status('wait',remote);schedule(5000);return;}
      await replace(local,remote,copy,true);
      status('ready',remote);return;
    }
    if(head&&clean&&head.id===local.receipt.remoteId){status('ready',remote);return;}
    if(head&&head.id!==local.receipt?.remoteId){
      const packageData=await capture(local);
      if(await sha256(JSON.stringify(packageData.snapshot))===head.digest){
        await acknowledge(local,remote,packageData);status('ready',remote);return;
      }
      status('conflict',remote);return;
    }
    const stored=await save(local,remote);
    status('ready',stored.remote);
  }
  function sync() {
    return serialize(async()=>{try{await auto();}catch(error){
      const phase=report(error);
      if(['error','conflict','local_changed'].includes(phase))schedule(phase==='conflict'?45000:12000);
    }});
  }
  async function checkpoint(local,remote) {
    ensureAccount(local,remote);
    if(pristine(local))return {local,remote};
    const head=remote.versions[0];
    if(head&&local.receipt?.remoteId===head.id&&local.revision===local.receipt.localRevision&&
      await stateDigest(local)===local.receipt.localHash)return {local,remote};
    return save(local,remote);
  }
  function task(operation) {
    return serialize(async()=>{
      try{await operation();return true;}
      catch(error){report(error);return false;}
    });
  }
  return {
    schedule, sync,
    async exportFile(){
      try{await waitForEdits();return exportBackup(await captureBackup(await readBackupLocal(true)));}
      catch(error){report(error);return null;}
    },
    keepLocal:()=>task(async()=>{
      await waitForEdits();
      const remote=await catalog(), local=await readBackupLocal();
      const result=await save(local,remote);
      status('ready',result.remote);
    }),
    restore:id=>task(async()=>{
      if(!idPattern.test(id))throw new Error('invalid_backup');
      await waitForEdits();
      const remote=await catalog(), local=await readBackupLocal();
      ensureAccount(local,remote);
      const source=remote.versions.find(copy=>copy.id===id);
      if(!source)throw new Error('version_removed');
      status('restoring',remote);
      const copy=await downloadVersion(remote,source);
      const saved=await checkpoint(local,remote);
      const latest=saved.remote.versions[0]?.digest===source.digest;
      await replace(saved.local,saved.remote,copy,latest);
      status(latest?'ready':'pending',saved.remote);
      if(!latest)schedule(0);
    }),
    importFile:file=>task(async()=>{
      await waitForEdits();
      const local=await readBackupLocal();
      status('restoring');
      const replacement=await importBackup(file);
      const saved=pristine(local)?{local,remote:null}:await checkpoint(local,await catalog());
      await replace(saved.local,saved.remote,{snapshot:{files:[]},replacement},false);
      status('pending',saved.remote);schedule(0);
    })
  };
}
