import {initialState, dayKey, plural} from './model.js';
import {commitBackup,readBackupBase,readBackupLocal} from './db.js';
import {captureBackup,exportBackup,importBackup} from './backup-files.js';
import {backupChunks,hashPattern,idPattern,sha256} from './backup-format.js';
import {accountHeader,backupRequest,downloadChunk} from './backup-network.js';
import {reconcileBackups,sameData} from './backup-merge.js';
import {btn,esc,ic} from './ui.js';

const phases = {
  pending:'Comprobando tus registros…',
  saving:'Subiendo tus cambios a la cuenta…',
  restoring:'Actualizando el diario de este equipo…',
  empty:'Esta cuenta todavía no tiene registros. Si los tienes en otro equipo, abre Tanda allí con conexión.',
  offline:'Tus cambios se guardaron en este equipo. Se sincronizarán cuando vuelva la conexión.',
  sign_in:'Inicia sesión en ChatGPT con la misma cuenta que usas en tu otro equipo.',
  conflict:'Hay cambios sobre los mismos datos. Elige cuál tiene prioridad para combinar los diarios.',
  account_changed:'Abre Tanda con la cuenta de ChatGPT que usaste para guardar este diario.',
  ready:'El diario está sincronizado con tu cuenta.',
  wait:'Cierra la ficha abierta para recibir los cambios del otro equipo.',
  too_large:'El diario superó el tamaño disponible para la copia.',
  invalid_backup:'No se pudo comprobar la integridad de la copia de Tanda.',
  invalid_file:'Quedan fotos o vídeos pendientes. Conéctate para incluirlos en el archivo.',
  missing_files:'Quedan fotos o vídeos pendientes de guardar.',
  version_removed:'Esa versión salió de la lista de copias.',
  local_changed:'Se guardaron más cambios en este equipo. Tanda volverá a sincronizarlos.',
  error:'La sincronización está pendiente. Tus registros siguen disponibles en este equipo.'
};
const dateText = time => new Date(time).toLocaleString('es-DO',{dateStyle:'medium',timeStyle:'short'});
const busyPhases = new Set(['pending','saving','restoring']);

function pristine(local) {
  if(!local.journal)return true;
  if(local.revision||local.receipt||local.fileCount)return false;
  const normalize = value => JSON.stringify(value,(key,data)=>['id','start','from'].includes(key)?undefined:data);
  return normalize(local.journal)===normalize(initialState());
}
const journalDigest = journal => sha256(JSON.stringify(journal));
const sameLocal = (a,b) => a.revision===b.revision && sameData(a.receipt,b.receipt) && sameData(a.journal,b.journal);

async function catalog() {
  const remote=await backupRequest();
  if(!hashPattern.test(remote?.account)||!Array.isArray(remote.versions))throw new Error('error');
  return remote;
}
async function downloadSnapshot(remote,version) {
  if(!idPattern.test(version.id))throw new Error('invalid_backup');
  const snapshot=await backupRequest('/versions/'+version.id,{headers:accountHeader(remote.account)});
  if(await sha256(JSON.stringify(snapshot))!==version.digest)throw new Error('invalid_backup');
  try{backupChunks(snapshot);}catch{throw new Error('invalid_backup');}
  return snapshot;
}
function receiptFor(remote,localHash,localRevision,snapshot) {
  const head=remote.versions[0];
  return {account:remote.account,remoteId:head.id,at:head.at,localHash,localRevision,
    chunks:[...new Set(snapshot.files.flatMap(file=>file.chunks))]};
}

export function backupStatusText(info={}) {
  return phases[info.phase??'pending']||phases.error;
}
export function backupBadge(info={}) {
  const {phase='pending'}=info;
  if(busyPhases.has(phase))return 'Sincronizando';
  return {ready:'Sincronizada',empty:'Sincronización lista',offline:'Sin conexión',
    sign_in:'Iniciar sesión',account_changed:'Revisar cuenta'}[phase]||'Sincronización pendiente';
}
export function backupPanel(info={},downloadUrl='') {
  const {phase,versions=[],lastAt,conflicts=[]}=info;
  const busy=busyPhases.has(phase);
  const disabled=busy?'disabled':'';
  const time=versions[0]?.at||lastAt;
  return `<div id="backup-panel" class="backup-panel">
    <div class="backup-status-card"><span>${ic('cloud',22)} iPhone y PC</span><p role="status">${esc(backupStatusText(info))}</p>
    ${time?`<small>Última copia del diario · ${esc(dateText(time))}</small>`:''}
    ${phase==='sign_in'||phase==='account_changed'?'<a class="button" href="./signin-with-chatgpt?return_to=%2F" target="_top">Iniciar sesión con ChatGPT</a>':''}</div>
    ${phase==='conflict'?`<div class="backup-buttons">
      ${conflicts.length?`<p class="form-help">Revisa los cambios en ${esc(conflicts.join(', '))}. El resto de los registros se combinará.</p>`:
        '<p class="form-help">Elige cómo combinar los diarios. Los registros de ambos equipos quedarán en las copias anteriores.</p>'}
      ${btn('backup-resolve','Dar prioridad a este equipo','','button wide','data-value="device"')}
      ${btn('backup-resolve','Dar prioridad a la cuenta','','button wide','data-value="account"')}
    </div>`:''}
    <div class="backup-buttons">
    ${btn('backup-now','Sincronizar ahora','cloud','button primary wide',disabled)}
    ${downloadUrl?`<a class="button wide backup-download" href="${esc(downloadUrl)}" download="Tanda-${dayKey(new Date())}.tanda">${ic('download')} Guardar archivo</a>`:
      btn('backup-export','Preparar archivo de copia','download','button wide',disabled)}
    <label class="backup-import button wide">${ic('upload')} Recuperar desde un archivo<input type="file" id="backup-import" accept=".tanda,application/octet-stream" aria-label="Recuperar archivo de Tanda" ${disabled}></label>
    </div>
    ${versions.length?`<h3>Copias de tu cuenta</h3><div class="backup-versions">${versions.map((copy,i)=>`<div class="backup-version">
      <span><strong>${esc(dateText(copy.at))}${i===0?' · actual':copy.checkpoint?' · anterior a un cambio':''}</strong><small>${copy.meals} comidas · ${copy.sessions} sesiones${copy.tasks>0?' · '+copy.tasks+' '+plural(copy.tasks,'tarea','tareas'):''} · ${copy.files} archivos</small></span>
      ${btn('backup-restore','Recuperar','', 'button small',`data-id="${esc(copy.id)}" ${busy||phase==='offline'||phase==='account_changed'?'disabled':''}`)}</div>`).join('')}</div>`:''}
    </div>`;
}

export function createBackups({onStatus,onRestore,canRestore,waitForEdits}) {
  let queue=Promise.resolve(),timer,running=null,followUp=false,statusInfo={phase:'pending',versions:[],lastAt:null,conflicts:[]};
  function status(phase,remote,lastAt=statusInfo.lastAt,conflicts=[]) {
    const next={phase,versions:remote?.versions??statusInfo.versions,lastAt,conflicts};
    if(sameData(next,statusInfo))return;
    statusInfo=next;
    onStatus(next);
  }
  function serialize(operation) {
    const task=queue.then(operation);
    queue=task.catch(()=>{});
    return task;
  }
  function schedule(delay=700) {
    clearTimeout(timer);
    timer=setTimeout(()=>{
      timer=null;
      if(running)followUp=true;
      else sync();
    },delay);
  }
  function report(error) {
    const message=error?.message;
    const phase=message==='conflict'?'error':Object.hasOwn(phases,message)?message:navigator.onLine===false?'offline':'error';
    status(phase);
    return phase;
  }
  function ensureAccount(local,remote) {
    if(local.receipt&&local.receipt.account!==remote.account){
      status('account_changed',{versions:[]},local.receipt.at);
      throw new Error('account_changed');
    }
  }
  async function capture(local) {
    const full=await readBackupLocal(true);
    if(!sameLocal(local,full))throw new Error('local_changed');
    return captureBackup(full);
  }
  async function clean(local) {
    return local.receipt&&local.revision===local.receipt.localRevision&&
      await journalDigest(local.journal)===local.receipt.localHash;
  }
  async function baseFor(local,remote) {
    const id=local.receipt?.remoteId;
    if(!id)return null;
    const base=await readBackupBase(id);
    if(base)return base;
    const version=remote.versions.find(copy=>copy.id===id);
    if(!version)return null;
    try{return await downloadSnapshot(remote,version);}
    catch(error){if(error.message==='version_removed')return null;throw error;}
  }
  async function acknowledge(local,remote,snapshot) {
    const receipt=receiptFor(remote,await journalDigest(local.journal),local.revision,snapshot);
    if(!await commitBackup(local,receipt,null,snapshot))throw new Error('local_changed');
  }
  async function upload(remote,{snapshot,chunks},local,checkpoint=false) {
    const headers=accountHeader(remote.account);
    const known=new Set(local.receipt?.chunks??[]);
    const ship=async(includeKnown)=>{
      for(const [hash,bytes] of chunks){
        if(includeKnown||!known.has(hash))await backupRequest('/chunks/'+hash,{
          method:'PUT',headers:{...headers,'Content-Type':'application/octet-stream'},body:bytes
        });
      }
    };
    const put=()=>backupRequest(checkpoint?'/checkpoints':'',{
      method:'PUT',headers:{...headers,'Content-Type':'application/json'},
      body:JSON.stringify({base:remote.versions[0]?.id??null,snapshot})
    });
    await ship(false);
    try{return await put();}
    catch(error){
      if(error.message!=='missing_files')throw error;
      await ship(true);
      return put();
    }
  }
  async function install(local,remote,base,next,previousFiles=[]) {
    const keep=new Set(),files=[];
    const previous=new Map(previousFiles.map(file=>[file.id,file]));
    for(const file of next.files){
      if(sameData(previous.get(file.id),file))keep.add(file.id);
      else files.push({id:file.id,cloudFile:{file,account:remote.account}});
    }
    const merged=sameData(next,base);
    const hash=merged?await journalDigest(next.journal):null;
    if(!canRestore()){status('wait',remote);return 'waiting';}
    const receipt=receiptFor(remote,hash,null,base);
    if(!await commitBackup(local,receipt,{journal:next.journal,files,keep},base))throw new Error('local_changed');
    await onRestore();
    status(merged?'ready':'saving',remote);
    return merged?'ready':'dirty';
  }
  async function merge(local,remote,packageData,priority) {
    const [target,base]=await Promise.all([downloadSnapshot(remote,remote.versions[0]),baseFor(local,remote)]);
    const {snapshot,conflicts}=reconcileBackups(base,packageData.snapshot,target,priority);
    if(!priority&&(conflicts.length||local.receipt&&!base)){
      status('conflict',remote,statusInfo.lastAt,conflicts);
      return false;
    }
    const safe=priority?await upload(remote,packageData,local,true):remote;
    return await install(local,safe,target,snapshot,packageData.snapshot.files)==='dirty';
  }
  async function auto() {
    await waitForEdits();
    const local=await readBackupLocal(),remote=await catalog(),head=remote.versions[0];
    ensureAccount(local,remote);
    const isNew=pristine(local), isClean=await clean(local);
    if(!head&&isNew){status('empty',remote);return;}
    if(head&&isClean&&head.id===local.receipt.remoteId){status('ready',remote);return;}

    if(head&&head.id!==local.receipt?.remoteId){
      if(!canRestore()){status('wait',remote);return;}
      if(isNew||isClean){
        status('restoring',remote);
        const [target,previous]=await Promise.all([downloadSnapshot(remote,head),baseFor(local,remote)]);
        await install(local,remote,target,target,previous?.files);
        return;
      }
      const packageData=await capture(local);
      if(await sha256(JSON.stringify(packageData.snapshot))===head.digest){
        await acknowledge(local,remote,packageData.snapshot);
        status('ready',remote);
        return;
      }
      return merge(local,remote,packageData);
    }

    status('saving',remote);
    const packageData=await capture(local);
    const stored=await upload(remote,packageData,local);
    await acknowledge(local,stored,packageData.snapshot);
    status('ready',stored);
  }
  function sync() {
    if(running)return running;
    clearTimeout(timer);
    running=serialize(async()=>{
      for(let attempt=0;attempt<3;attempt++){
        try{if(!await auto())return;}
        catch(error){
          if(attempt<2&&['conflict','version_removed','local_changed'].includes(error?.message))continue;
          const phase=report(error);
          if(['error','local_changed','missing_files'].includes(phase))schedule(10000);
          return;
        }
      }
      schedule(700);
    }).finally(()=>{
      running=null;
      if(followUp){followUp=false;schedule(0);}
    });
    return running;
  }
  async function checkpoint(local,remote) {
    ensureAccount(local,remote);
    if(pristine(local)||remote.versions[0]?.id===local.receipt?.remoteId&&await clean(local))return remote;
    return upload(remote,await capture(local),local,true);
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
      try{
        await waitForEdits();
        const local=await readBackupLocal(true);
        const packageData=await captureBackup(local.journal?local:{...local,journal:initialState()});
        for(const [hash,account] of packageData.cloudChunks){
          if(packageData.chunks.has(hash))continue;
          const chunk=await downloadChunk(account,hash).catch(()=>{throw new Error('invalid_file');});
          if(await sha256(chunk)!==hash)throw new Error('invalid_file');
          packageData.chunks.set(hash,chunk);
        }
        return exportBackup(packageData);
      }catch(error){report(error);return null;}
    },
    resolve:priority=>task(async()=>{
      if(!['device','account'].includes(priority))return;
      await waitForEdits();
      const local=await readBackupLocal(),remote=await catalog();
      ensureAccount(local,remote);
      if(!remote.versions[0]||remote.versions[0].id===local.receipt?.remoteId){schedule(0);return;}
      status('restoring',remote);
      await merge(local,remote,await capture(local),priority);
      schedule(0);
    }),
    restore:id=>task(async()=>{
      if(!idPattern.test(id))throw new Error('invalid_backup');
      await waitForEdits();
      const local=await readBackupLocal(),remote=await catalog();
      ensureAccount(local,remote);
      const source=remote.versions.find(copy=>copy.id===id);
      if(!source)throw new Error('version_removed');
      status('restoring',remote);
      const snapshot=await downloadSnapshot(remote,source);
      const safe=await checkpoint(local,remote);
      const stored=safe.versions[0]?.digest===source.digest?safe:await upload(safe,{snapshot,chunks:new Map()},local);
      await install(local,stored,snapshot,snapshot,(await baseFor(local,remote))?.files);
    }),
    importFile:file=>task(async()=>{
      await waitForEdits();
      const local=await readBackupLocal();
      status('restoring');
      const replacement=await importBackup(file);
      const remote=pristine(local)?null:await checkpoint(local,await catalog());
      const head=remote?.versions[0];
      const base=head?await downloadSnapshot(remote,head):null;
      const receipt=head?receiptFor(remote,null,null,base):null;
      if(!canRestore()||!await commitBackup(local,receipt,replacement,base))throw new Error('local_changed');
      await onRestore();
      status('pending',remote);schedule(0);
    })
  };
}
