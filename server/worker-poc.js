import {ownerApkUpload} from './apk-upload.js';
import {registeredAccountRequest,accountGatewayProof} from './registered-accounts.js';
import {createGithubWif} from './google-wif.js';
import {KeepAlive,PULSE_CRON} from './keepalive/engine.js';
import {keepAliveAdmin,pulseStub,isSona3Preview} from './keepalive/gateway.js';
export {KeepAlive};
import {readAlTablohManagement} from './altabloh-management.js';
import {readPublicConfig} from './public-config.js';
import {ownerDispatch,scheduledOperations,ownerOperationStatus,ownerOperationHistory} from './operation-dispatch.js';
import {ownerIntegrationStatus} from './integration-status.js';
import {checkWebsite} from './website-monitor.js';
import {delegatedProof} from './delegated-proof.js';
import {githubConnectionProof} from './github-connection-proof.js';
import {createOwnerFirestore} from './owner-firestore.js';
const readApp=createOwnerFirestore({projectId:'appcore-2026'});
// Isolated network diagnostics. No credentials, writes or notification delivery.
const endpoints=[
 ['firestore','https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents/appcore_poc/connectivity','GET'],
 ['fcm','https://fcm.googleapis.com/v1/projects/appcore-2026/messages:send','POST'],
 ['sts','https://sts.googleapis.com/v1/token','POST']
];
async function probe([service,url,method]){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),8000);
 try{
  const response=await fetch(url,{method,redirect:'manual',signal:controller.signal,...(method==='POST'?{headers:{'Content-Type':'application/json'},body:'{}'}:{})});
  const status=response.status;
  await response.body?.cancel();
  return {service,status,reachable:true};
 }catch(e){return {service,reachable:false,error:e?.name==='AbortError'?'timeout':String(e?.name||'Error')};}
 finally{clearTimeout(timer);}
}
async function run(){return Promise.all(endpoints.map(probe));}
export default {
 async fetch(request,env){
  const path=new URL(request.url).pathname;
  if(path==='/api/v1/apps/altabloh/management')return readAlTablohManagement(request);
  const accountRoute=/^\/api\/v1\/apps\/(hatchtracker|exmore|altabloh|cashtracker)\/registered-account$/.exec(path);
  if(accountRoute)return registeredAccountRequest(request,env,accountRoute[1]);
  if(path==='/internal/registered-accounts-proof')return accountGatewayProof(request,env,{acquire:createGithubWif()});
  if(path==='/api/admin/keepalive/sona3'||path==='/api/admin/keepalive/sona3/health')return keepAliveAdmin(request,env,readApp);
  if(path==='/api/admin/apk-upload')return ownerApkUpload(request,env,readApp);
  if(path==='/api/admin/operations')return ownerDispatch(request,env,readApp);
  if(path==='/api/admin/operation-status')return ownerOperationStatus(request,env,readApp);
  if(path==='/api/admin/operation-history')return ownerOperationHistory(request,env,readApp);
  if(path==='/api/admin/integrations')return ownerIntegrationStatus(request,env,readApp);
  const pilotConfig=/^\/api\/v1\/pilot\/apps\/([a-z0-9-]+)\/([a-z]+)\/config$/.exec(path);
  if(pilotConfig&&request.method==='GET')return readPublicConfig(pilotConfig[1],pilotConfig[2],undefined,'pilot');
  const config=/^\/api\/v1\/apps\/([a-z0-9-]+)\/([a-z]+)\/config$/.exec(path);
  if(config&&request.method==='GET')return readPublicConfig(config[1],config[2],undefined,'production',new URL(request.url).searchParams.get('persistent')==='1');
  if(path==='/internal/github-connection-proof'&&request.method==='POST'&&!request.headers.has('Origin'))return githubConnectionProof(request,env);
  if(path==='/internal/delegated-proof'&&request.method==='POST'&&!request.headers.has('Origin'))return delegatedProof(request);
  const match=/^\/api\/apps\/(exmore|altabloh|sona3)(\/website)?$/.exec(path);
  if(match){
   const origin=request.headers.get('Origin');
   const allowed=origin==='https://appcore-2026.web.app'||origin==='https://appcore-2026.firebaseapp.com'||origin==='https://appcore-2026--gateway-poc-ill315eo.web.app'||(match[1]==='sona3'&&isSona3Preview(origin,env));
   const headers=allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Authorization','Vary':'Origin'}:{};
   if(origin&&!allowed)return new Response(null,{status:403});
   if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
   if(request.method==='GET'){
    let result=await readApp(request,match[1]);
    if(match[2]&&result.ok){if(match[1]!=='altabloh')result=new Response(null,{status:404});else{const doc=await result.json();const modules=doc.fields?.modules?.arrayValue?.values;if(modules&&!modules.some(v=>v.stringValue==='web'))result=new Response(null,{status:403});else result=Response.json(await checkWebsite(),{headers:{'Cache-Control':'no-store'}});}}
    const response=new Response(result.body,result);
    for(const [k,v] of Object.entries(headers))response.headers.set(k,v);
    return response;
   }
  }
  if(request.method!=='GET'||path!=='/health')return new Response('Not found',{status:404});
  return Response.json({service:'appcore-poc',status:'ok',secretBinding:env.POC_TEST_SECRET==='synthetic-test-only-not-a-credential'},{headers:{'Cache-Control':'no-store'}});
 },
 async scheduled(controller,env){
  if(controller.cron===PULSE_CRON){
   const stub=pulseStub(env);
   const tasks=[];
   if(env.SONA3_KEEPALIVE_ARMED==='true')tasks.push(['tick','sona3_keepalive_scheduler_unavailable']);
   if(env.SONA3_MONITOR_ENABLED==='true'&&new Date(controller.scheduledTime).getUTCHours()%6===0)
    tasks.push(['monitor','sona3_uptime_scheduler_unavailable']);
   await Promise.all(tasks.map(async ([route,code])=>{
    try{
     const result=await stub?.fetch('https://pulse.internal/'+route,{method:'POST'});
     if(!result?.ok)console.warn(code);
    }catch{console.warn(code);}
   }));
   return;
  }
  try{const result=await scheduledOperations(controller,env);if(result)console.log(JSON.stringify({event:'operations-cycle',...result}));}catch{console.log(JSON.stringify({event:'operations-cycle',status:'unconfirmed'}));}
  for(const [project,platform] of [['exmore','android'],['altabloh','android'],['altabloh','web']]){
   try{
    const response=await readPublicConfig(project,platform,undefined,'production',true);
    const config=response.ok?await response.json():null;
    console.log(JSON.stringify({event:'config-health',project,platform,status:response.status,state:!config?'unavailable':'healthy'}));
   }catch{console.log(JSON.stringify({event:'config-health',project,platform,state:'unavailable'}));}
  }
  console.log(JSON.stringify({event:'website-monitor',appId:'altabloh',legacyStorageId:'3al-tabloh',...await checkWebsite()}));for(const result of await run())console.log(JSON.stringify({event:'google-connectivity-v2',...result}));}
};
