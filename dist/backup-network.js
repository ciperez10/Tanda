const basePath = './api/tanda-backup';

export const accountHeader = account => ({'X-Tanda-Account':account});

export async function backupRequest(path='', options={}) {
  if(navigator.onLine===false)throw new Error('offline');
  const timeout=new AbortController();
  const timer=setTimeout(()=>timeout.abort(),25000);
  try{
    const response=await fetch(basePath+path,{cache:'no-store',credentials:'same-origin',redirect:'manual',...options,signal:timeout.signal});
    if(response.type==='opaqueredirect'||[302,303,307,308,401,403].includes(response.status))throw new Error('sign_in');
    if(!response.ok){
      const result=await response.json().catch(()=>({}));
      throw new Error(result.error||'error');
    }
    if(response.status===204)return;
    return path.startsWith('/chunks/')?await response.arrayBuffer():await response.json();
  } finally {clearTimeout(timer);}
}

export const downloadChunk = (account,hash) => backupRequest('/chunks/'+hash,{headers:accountHeader(account)});
