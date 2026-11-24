import {backupChunks, chunkBytes, hashPattern, idPattern, journalBytes, sha256} from '../dist/backup-format.js';

const apiPath = '/api/tanda-backup';
const noCache = {'Cache-Control':'private, no-store', 'X-Content-Type-Options':'nosniff'};
const decoder = new TextDecoder('utf-8', {fatal:true});
class BackupError extends Error {
  constructor(status, code) { super(code); this.status=status; }
}
const json = (value,status=200) => Response.json(value,{status,headers:noCache});

async function limitedBody(request, limit) {
  const size=Number(request.headers.get('Content-Length'));
  if(size>limit)throw new BackupError(413,'too_large');
  const reader=request.body?.getReader();
  if(!reader)throw new BackupError(400,'missing_body');
  let length=0;
  const buffers=[];
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      length+=value.byteLength;
      if(length>limit){await reader.cancel();throw new BackupError(413,'too_large');}
      buffers.push(value);
    }
  } finally {reader.releaseLock();}
  const bytes=new Uint8Array(length);
  let offset=0;
  for(const buffer of buffers){bytes.set(buffer,offset);offset+=buffer.byteLength;}
  return bytes;
}
function retainedVersions(newest, previous) {
  const recent=[newest,...previous];
  const days=new Set();
  return recent.filter((version,i)=>{
    const date=version.at.slice(0,10);
    if(i>=5&&(days.has(date)||days.size>=30))return false;
    days.add(date);
    return true;
  });
}
function counts(journal,files) {
  return {
    sessions:journal.history.length,
    tasks:(journal.todos?.tasks.length??0)+journal.habits.filter(habit=>habit.type==='task').length,
    foods:journal.food?.foods?.length??0,
    meals:Object.values(journal.food?.days??{}).reduce((n,day)=>n+day.entries.length,0),
    files:files.length
  };
}
async function head(bucket,prefix) {
  const object=await bucket.get(prefix+'head.json');
  return object?{etag:object.etag,versions:await object.json()}:{etag:null,versions:[]};
}
async function requireChunks(bucket,prefix,chunkSizes) {
  if(!chunkSizes.size)return;
  let cursor;
  do {
    const page=await bucket.list({prefix:prefix+'chunks/',cursor,limit:1000});
    for(const object of page.objects){
      const hash=object.key.slice((prefix+'chunks/').length);
      if(chunkSizes.get(hash)===object.size)chunkSizes.delete(hash);
    }
    cursor=page.truncated?page.cursor:undefined;
  } while(cursor&&chunkSizes.size);
  if(chunkSizes.size)throw new BackupError(422,'missing_files');
}
async function putVersion(request,bucket,prefix,account,ctx,checkpoint=false) {
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))throw new BackupError(415,'expected_json');
  let body;
  try {body=JSON.parse(decoder.decode(await limitedBody(request,journalBytes+1024)));}
  catch(error) {if(error instanceof BackupError)throw error;throw new BackupError(400,'invalid_backup');}
  const {snapshot,base}=body||{};
  if(base!==null&&(typeof base!=='string'||!idPattern.test(base)))throw new BackupError(400,'invalid_base');
  let required;
  try{required=backupChunks(snapshot);}catch{throw new BackupError(400,'invalid_backup');}
  const serialized=JSON.stringify(snapshot);
  if(new TextEncoder().encode(serialized).length>journalBytes)throw new BackupError(413,'too_large');
  const current=await head(bucket,prefix),latest=current.versions[0];
  const digest=await sha256(serialized);
  if(!checkpoint&&latest?.digest===digest)return json({account,versions:current.versions});
  if((latest?.id??null)!==base)throw new BackupError(409,'conflict');
  if(checkpoint&&current.versions.some(version=>version.digest===digest))return json({account,versions:current.versions});
  await requireChunks(bucket,prefix,required);

  const version={id:crypto.randomUUID(),at:new Date().toISOString(),digest,...counts(snapshot.journal,snapshot.files)};
  if(checkpoint&&latest)version.checkpoint=true;
  const versions=version.checkpoint?retainedVersions(latest,[version,...current.versions.slice(1)]):retainedVersions(version,current.versions);
  const path=prefix+'versions/'+version.id;
  await bucket.put(path,serialized);
  // A new snapshot is visible only after all its files and its manifest are stored.
  const result=await bucket.put(prefix+'head.json',JSON.stringify(versions),{
    onlyIf:current.etag?{etagMatches:current.etag}:{etagDoesNotMatch:'*'}
  });
  if(!result){
    ctx.waitUntil(bucket.delete(path).catch(()=>{}));
    throw new BackupError(409,'conflict');
  }
  const keep=new Set(versions.map(row=>row.id));
  const expired=current.versions.filter(row=>!keep.has(row.id)).map(row=>prefix+'versions/'+row.id);
  if(expired.length)ctx.waitUntil(bucket.delete(expired).catch(()=>{}));
  return json({account,versions},201);
}
async function serveChunk(request,bucket,prefix,hash) {
  const key=prefix+'chunks/'+hash;
  if(request.method==='GET'){
    const object=await bucket.get(key);
    return object?new Response(object.body,{headers:{...noCache,'Content-Type':'application/octet-stream'}}):json({error:'missing_files'},404);
  }
  if(request.method!=='PUT')return json({error:'method'},405);
  if(request.headers.get('Content-Type')!=='application/octet-stream')throw new BackupError(415,'expected_bytes');
  const bytes=await limitedBody(request,chunkBytes);
  if(!bytes.length||await sha256(bytes)!==hash)throw new BackupError(400,'invalid_file');
  await bucket.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'}});
  return new Response(null,{status:204,headers:noCache});
}
async function backupApi(request,env,ctx,url) {
  const bucket=env.BUCKET;
  if(!bucket)throw new BackupError(503,'storage_unavailable');
  // Sites dispatch supplies this header after signing the browser into this Site.
  const user=request.headers.get('oai-authenticated-user-id')?.trim();
  if(!user)throw new BackupError(401,'sign_in');
  if(request.method!=='GET'&&request.headers.has('Origin')&&request.headers.get('Origin')!==url.origin)throw new BackupError(403,'origin');
  const account=await sha256(user),prefix='tanda/'+account+'/';
  const path=url.pathname.slice(apiPath.length);
  if((request.method!=='GET'||path&&path!=='/')&&request.headers.get('X-Tanda-Account')!==account){
    throw new BackupError(409,'account_changed');
  }
  if(!path||path==='/'){
    if(request.method==='GET')return json({account,versions:(await head(bucket,prefix)).versions});
    if(request.method==='PUT')return putVersion(request,bucket,prefix,account,ctx);
    return json({error:'method'},405);
  }
  if(path==='/checkpoints'&&request.method==='PUT')return putVersion(request,bucket,prefix,account,ctx,true);
  const chunk=/^\/chunks\/([a-f0-9]{64})$/.exec(path);
  if(chunk&&hashPattern.test(chunk[1]))return serveChunk(request,bucket,prefix,chunk[1]);
  const copy=/^\/versions\/([a-zA-Z0-9_-]{1,128})$/.exec(path);
  if(copy&&request.method==='GET'){
    const {versions}=await head(bucket,prefix);
    if(!versions.some(row=>row.id===copy[1]))throw new BackupError(404,'version_removed');
    const object=await bucket.get(prefix+'versions/'+copy[1]);
    if(!object)throw new BackupError(404,'version_removed');
    return new Response(object.body,{headers:{...noCache,'Content-Type':'application/json'}});
  }
  return json({error:'not_found'},404);
}
export default {
  async fetch(request,env,ctx){
    const url=new URL(request.url);
    if(url.pathname===apiPath||url.pathname.startsWith(apiPath+'/')){
      try{return await backupApi(request,env,ctx,url);}
      catch(error){
        if(error instanceof BackupError)return json({error:error.message},error.status);
        return json({error:'storage_unavailable'},503);
      }
    }
    return env.ASSETS?env.ASSETS.fetch(request):new Response('Tanda',{status:404});
  }
};
