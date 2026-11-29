import {readPublicConfig} from '../public-config.js';
const website='https://sona3.pages.dev/';
const images='https://sona3-images-worker-test.dr-karimelshenawy.workers.dev/';
const authHealth='https://rnliavliecgcfpocriya.supabase.co/auth/v1/health';

export async function sona3Health(env,fetchImpl=fetch){
 const probes=[
  ['cloudflare-pages','monitoring',()=>fetchImpl(website,{redirect:'manual',signal:AbortSignal.timeout(8000)})],
  ['image-worker-root','reachability',()=>fetchImpl(images,{redirect:'manual',signal:AbortSignal.timeout(8000)})],
  ['supabase-auth','monitoring',env.SONA3_PULSE_PUBLIC_KEY?()=>fetchImpl(authHealth,{
   redirect:'manual',signal:AbortSignal.timeout(8000),headers:{apikey:env.SONA3_PULSE_PUBLIC_KEY}
  }):null],
  ...['web','android'].map(platform=>['pilot-config-'+platform,'monitoring',
   ()=>readPublicConfig('sona3',platform,fetchImpl,'pilot')])
 ];
 return Promise.all(probes.map(async ([service,scope,probe])=>{
  const start=Date.now();
  if(!probe)return {service,scope,status:'unknown',reason:'missing_public_key'};
  try{
   const response=await probe();await response.body?.cancel();
   return {service,scope,httpStatus:response.status,status:scope==='reachability'&&response.status<500?
    'reachable':response.ok?'healthy':response.status===404?'unavailable':'failed',latencyMs:Date.now()-start,checkedAt:Date.now()};
  }catch{return {service,scope,status:'failed',reason:'transport',latencyMs:Date.now()-start,checkedAt:Date.now()};}
 }));
}
