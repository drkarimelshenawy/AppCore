import {targetFor,publicConfig,persistentConfig,localDefaults} from '../../dashboard/integration-v1.mjs';
export async function readConfig(projectId,platform,{fetchImpl=globalThis.fetch,cache,now=Date.now()}={}){
 const target=targetFor(projectId,platform),key='appcore:v1:'+target.projectId+':'+platform;
 const validate=v=>v?.expiresAt===0?persistentConfig(v,target):publicConfig(v,target,now);
 let previous;
 try{previous=validate(await cache?.get(key));}catch{}
 try{
  const response=await fetchImpl('https://appcore-poc.dr-karimelshenawy.workers.dev/api/v1/apps/'+target.projectId+'/'+platform+'/config?persistent=1',{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw Error('Unavailable');
  const value=validate(await response.json());
  if(previous&&(value.revision<previous.revision||(value.revision===previous.revision&&(value.maintenance!==previous.maintenance||JSON.stringify(Object.entries(value.flags).sort())!==JSON.stringify(Object.entries(previous.flags).sort())))))throw Error('Stale revision');
  try{await cache?.set(key,value);}catch{}
  return {...value,source:'network'};
 }catch{return previous?{...previous,source:'cache'}:{...localDefaults(),source:'local'};}
}
