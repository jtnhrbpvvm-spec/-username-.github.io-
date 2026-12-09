'use strict';

const assetRoot=new URL('assets/',self.registration.scope);
const storageRoot='https://bzozxhkalyuijsrqkmto.supabase.co/storage/v1/object/public/tianmo-assets/';
const localIcons=new Set([
 'assets/interface/reference-skin/craft.svg',
 'assets/interface/reference-skin/quest.svg'
]);

function objectKey(pathname){
 return pathname.split('/').map(part=>{
  const name=decodeURIComponent(part);
  if(/^[A-Za-z0-9._-]+$/.test(name)&&!name.startsWith('_tmu_'))return name;
  const bytes=new TextEncoder().encode(name);
  return '_tmu_'+btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 }).join('/');
}

self.addEventListener('install',event=>event.waitUntil(self.skipWaiting()));
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));

self.addEventListener('fetch',event=>{
 const request=event.request,url=new URL(request.url);
 if((request.method!=='GET'&&request.method!=='HEAD')||url.origin!==assetRoot.origin
  ||!url.pathname.startsWith(assetRoot.pathname))return;
 const sourcePath='assets/'+url.pathname.slice(assetRoot.pathname.length);
 if(localIcons.has(sourcePath)){
  event.respondWith(fetch(request).then(response=>{
   if(!response.ok)return response;
   const headers=new Headers(response.headers);
   headers.set('Content-Type','image/svg+xml');
   return new Response(response.body,{status:response.status,headers});
  }));
  return;
 }
 event.respondWith(fetchAsset(request,sourcePath,url.search));
});

async function fetchAsset(request,sourcePath,search){
 let cloud;
 try{
  const headers=new Headers();
  const range=request.headers.get('Range');
  if(range)headers.set('Range',range);
  const storageUrl=storageRoot+objectKey(sourcePath)+search;
  const options={credentials:'omit',redirect:'error',signal:AbortSignal.timeout(8000)};
  cloud=await fetch(storageUrl,{
   ...options,method:request.method,headers
  });
  if(cloud.ok){
   const responseHeaders=new Headers(cloud.headers);
   if(cloud.status===206&&!responseHeaders.has('Content-Range')){
    // Storage returns Content-Range but does not expose it to cross-origin reads.
    const metadata=await fetch(storageUrl,{...options,method:'HEAD'});
    const total=Number(metadata.headers.get('Content-Length'));
    const count=Number(responseHeaders.get('Content-Length'));
    const requested=/^bytes=(\d*)-(\d*)$/.exec(range||'');
    if(!metadata.ok||!requested||!Number.isSafeInteger(total)||!Number.isSafeInteger(count)||count<1||count>total)
     throw Error('Unavailable asset range metadata.');
    const first=requested[1]?Number(requested[1]):total-count;
    if(!Number.isSafeInteger(first)||first<0||first+count>total)throw Error('Invalid asset range.');
    responseHeaders.set('Content-Range','bytes '+first+'-'+(first+count-1)+'/'+total);
    responseHeaders.set('Accept-Ranges','bytes');
   }
   if(responseHeaders.has('Content-Encoding')){
    responseHeaders.delete('Content-Encoding');
    responseHeaders.delete('Content-Length');
   }
   responseHeaders.set('X-Tianmo-Asset-Source','supabase');
   return new Response(cloud.body,{status:cloud.status,statusText:cloud.statusText,headers:responseHeaders});
  }
  await cloud.body?.cancel();
 }catch{
  // Keep the local copy as a fallback during migration.
  await cloud?.body?.cancel().catch(()=>{});
 }
 return fetch(request);
}
