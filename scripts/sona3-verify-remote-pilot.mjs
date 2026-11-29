import {randomUUID} from 'node:crypto';
import {publicConfig,targetFor} from '../dashboard/integration-v1.mjs';
const root='projects/appcore-2026/databases/(default)/documents';
const base='https://firestore.googleapis.com/v1/'+root;
const gateway='https://appcore-poc.dr-karimelshenawy.workers.dev/api/v1/';
const token=process.env.GOOGLE_ACCESS_TOKEN;
if(!token)throw Error('Missing authorization');
const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
async function req(url,opts={}){const r=await fetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok){await r.body?.cancel();throw Error('HTTP '+r.status+' at '+new URL(url).pathname);}return r.json();}
const paths=['android','web'];
const s=v=>({stringValue:v}),n=v=>({integerValue:String(v)}),b=v=>({booleanValue:v});
const configs=()=>Promise.all(paths.map(p=>req(base+'/pilotConfigs/sona3_'+p,{headers})));
async function readGateway(p){return publicConfig(await req(gateway+'pilot/apps/sona3/'+p+'/config'),targetFor('sona3',p));}
const before=await configs();
const beforePublic=await Promise.all(paths.map(readGateway));
for(let i=0;i<paths.length;i++){const p=paths[i],doc=before[i],v=beforePublic[i];if(doc.name!==root+'/pilotConfigs/sona3_'+p||!doc.updateTime||v.maintenance||Object.values(v.flags).some(Boolean)||Number(doc.fields.revision.integerValue)!==v.revision)throw Error('Non-default or inconsistent pilot state; no writes');}
const auditId=()=>root+'/controlAudit/'+randomUUID();
async function commit(docs,values){const writes=[];for(let i=0;i<docs.length;i++){const doc=docs[i],v=values[i];writes.push({update:{name:doc.name,fields:{schemaVersion:n(1),projectId:s('sona3'),platform:s(v.platform),revision:n(v.revision),expiresAt:n(v.expiresAt),maintenance:b(v.maintenance),flags:{mapValue:{fields:Object.fromEntries(Object.entries(v.flags).map(([k,value])=>[k,b(value)]))}}}},currentDocument:{updateTime:doc.updateTime}},{update:{name:auditId(),fields:{appId:s('sona3'),action:s('pilot.config.publish')}},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}],currentDocument:{exists:false}});}
return req(base+':commit',{method:'POST',headers,body:JSON.stringify({writes})});}
const test=beforePublic.map(v=>({...v,revision:v.revision+1,expiresAt:Date.now()+10*60000,maintenance:true,flags:{...v.flags,service_notice:true}}));
const verify=async(values,label)=>{for(const expected of values){const v=await readGateway(expected.platform);if(v.revision!==expected.revision||v.maintenance!==expected.maintenance||JSON.stringify(v.flags)!==JSON.stringify(expected.flags))throw Error('Unexpected '+label+' '+v.platform);console.log(label,v.platform,'revision',v.revision,'maintenance',v.maintenance,'service_notice',v.flags.service_notice);}};
let published=false;
try{
 await commit(before,test);published=true;
 await verify(test,'Pilot toggle ON verified');
}finally{
 if(published){
  const current=await configs();
  for(let i=0;i<current.length;i++)if(Number(current[i].fields.revision.integerValue)!==test[i].revision)throw Error('Concurrent config change; refusing overwrite');
  const restore=beforePublic.map((v,i)=>({...v,revision:test[i].revision+1,expiresAt:Date.now()+23*3600000}));
  await commit(current,restore);await verify(restore,'Pilot restored verified');
 }
}
for(const path of ['exmore/android','altabloh/android','altabloh/web']){const r=await fetch(gateway+'apps/'+path+'/config',{redirect:'error',signal:AbortSignal.timeout(15000)});await r.body?.cancel();if(!r.ok)throw Error('Existing app config HTTP '+r.status);console.log('Existing application unchanged/reachable:',path,r.status);}
