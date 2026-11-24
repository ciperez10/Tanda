import {backupChunks,backupFormat,chunkBytes,journalBytes,sha256} from './backup-format.js';

const magic = 'TANDA001';
const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8',{fatal:true});

export async function captureBackup(local) {
  const snapshot={format:backupFormat,journal:local.journal,files:[]};
  const chunks=new Map(), cloudChunks=new Map();
  for(const [id,value] of local.files){
    if(value?.cloudFile){
      const {account,file}=value.cloudFile;
      if(file.id!==id)throw new Error('invalid_file');
      snapshot.files.push(file);
      file.chunks.forEach((hash,i)=>{
        const start=i*chunkBytes;
        if(value.bytes)chunks.set(hash,new Uint8Array(value.bytes,start,Math.min(chunkBytes,file.size-start)));
        else cloudChunks.set(hash,account);
      });
      continue;
    }
    const kind=value instanceof ArrayBuffer||value instanceof Blob?'photo':'exercise';
    const mime=kind==='photo'?'image/jpeg':value?.mime;
    const buffer=value instanceof Blob?await value.arrayBuffer():kind==='photo'?value:value?.bytes;
    if(!(buffer instanceof ArrayBuffer))throw new Error('invalid_file');
    const file={id,kind,mime,size:buffer.byteLength,chunks:[]};
    const bytes=new Uint8Array(buffer);
    for(let offset=0;offset<bytes.length;offset+=chunkBytes){
      const part=bytes.subarray(offset,offset+chunkBytes);
      const hash=await sha256(part);
      chunks.set(hash,part);
      file.chunks.push(hash);
    }
    snapshot.files.push(file);
  }
  try{backupChunks(snapshot);}catch{throw new Error('invalid_backup');}
  return {snapshot,chunks,cloudChunks};
}

export function exportBackup({snapshot,chunks}) {
  const metadata=encoder.encode(JSON.stringify(snapshot));
  if(metadata.length>journalBytes)throw new Error('too_large');
  const header=new Uint8Array(12);
  header.set(encoder.encode(magic));
  new DataView(header.buffer).setUint32(8,metadata.length);
  const parts=[header,metadata];
  for(const file of snapshot.files)for(const hash of file.chunks){
    const part=chunks.get(hash);
    if(!part)throw new Error('invalid_file');
    parts.push(part);
  }
  return new Blob(parts,{type:'application/octet-stream'});
}

export async function materializeFile(file,readChunk) {
  const bytes=new Uint8Array(file.size);
  let offset=0;
  for(const hash of file.chunks){
    const length=Math.min(chunkBytes,file.size-offset);
    const part=await readChunk(hash,length);
    if(part.byteLength!==length||await sha256(part)!==hash)throw new Error('invalid_file');
    bytes.set(new Uint8Array(part),offset);
    offset+=length;
  }
  return {...file,bytes:bytes.buffer};
}

export async function materializeBackup(snapshot,readChunk) {
  backupChunks(snapshot);
  const files=[];
  for(const file of snapshot.files)files.push(await materializeFile(file,readChunk));
  return {journal:snapshot.journal,files};
}

export async function importBackup(file) {
  const header=await file.slice(0,12).arrayBuffer();
  if(header.byteLength!==12||decoder.decode(new Uint8Array(header,0,8))!==magic)throw new Error('invalid_backup');
  const length=new DataView(header).getUint32(8);
  if(!length||length>journalBytes||12+length>file.size)throw new Error('invalid_backup');
  let offset=12+length,snapshot;
  try {snapshot=JSON.parse(decoder.decode(await file.slice(12,offset).arrayBuffer()));}
  catch{throw new Error('invalid_backup');}
  backupChunks(snapshot);
  const size=snapshot.files.reduce((sum,item)=>sum+item.size,offset);
  if(size!==file.size)throw new Error('invalid_file');
  return materializeBackup(snapshot,async(hash,length)=>{
    const part=file.slice(offset,offset+length);
    offset+=length;
    return part.arrayBuffer();
  });
}
