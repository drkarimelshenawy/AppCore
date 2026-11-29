import {sona3Health} from './health.js';
const origins=new Set(['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com',
 'https://appcore-2026--gateway-poc-ill315eo.web.app']);
export function isSona3Preview(origin,env){
 return typeof origin==='string'&&origin===env.SONA3_PREVIEW_ORIGIN&&
  /^https:\/\/appcore-2026--sona3-pilot-[a-z0-9]+\.web\.app$/.test(origin);
}
export function pulseStub(env){
 return env.APPCORE_KEEPALIVE?.get(env.APPCORE_KEEPALIVE.idFromName('sona3/supabase'));
}
export async function keepAliveAdmin(request,env,authorize){
 const origin=request.headers.get('Origin');
 const headers={'Cache-Control':'no-store','Vary':'Origin'};
 const reply=(body,status)=>Response.json(body,{status,headers});
 if(!origins.has(origin)&&!isSona3Preview(origin,env))return reply({code:'invalid_origin'},403);
 Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers':'Authorization, Content-Type'});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(!['GET','POST'].includes(request.method))return reply({code:'method_not_allowed'},405);
 const auth=await authorize(request,'sona3');
 await auth.body?.cancel();
 if(!auth.ok)return reply({code:'owner_required'},auth.status===401?401:403);
 if(new URL(request.url).pathname.endsWith('/health')){
  if(request.method!=='GET')return reply({code:'method_not_allowed'},405);
  let history=[];
  try {
   const snapshot=await pulseStub(env)?.fetch('https://pulse.internal/monitor');
   if(snapshot?.ok)history=(await snapshot.json()).history;
  }catch{/* On-demand probe remains available. */}
  return reply({services:await sona3Health(env),history},200);
 }
 const stub=pulseStub(env);
 if(!stub)return reply({code:'binding_missing'},503);
 try{
  let internal;
  if(request.method==='GET')internal=await stub.fetch('https://pulse.internal/state');
  else{
   // Small, fixed control payload and no caller-provided target or credential.
   const raw=await request.text();
   if(raw.length>2048)return reply({code:'invalid_input'},400);
   const {action,schedule,revision,requestLimit}=JSON.parse(raw);
   const token=request.headers.get('Authorization').split('.')[1];
   const actor=JSON.parse(atob(token.replace(/-/g,'+').replace(/_/g,'/'))).sub;
   if(typeof actor!=='string'||!actor||actor.length>128)return reply({code:'invalid_owner'},403);
   internal=await stub.fetch('https://pulse.internal/control',{method:'POST',
    body:JSON.stringify({action,schedule,revision,actor,requestLimit})});
  }
  return reply(await internal.json(),internal.status);
 }catch{return reply({code:'operation_unavailable'},503);}
}
