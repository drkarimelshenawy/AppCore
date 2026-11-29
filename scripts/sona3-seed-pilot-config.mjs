import {randomUUID} from 'node:crypto';
import fs from 'node:fs/promises';
import {publicConfig,targetFor} from '../dashboard/integration-v1.mjs';
const root='projects/appcore-2026/databases/(default)/documents';
const base='https://firestore.googleapis.com/v1/'+root;
const gateway='https://appcore-poc.dr-karimelshenawy.workers.dev/api/v1/';
const token=process.env.GOOGLE_ACCESS_TOKEN;
if(!token)throw Error('Missing authorization');
const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
async function req(url,opts={}){return fetch(url,{...opts,redirect:'error',signal:AbortSignal.timeout(15000)});}
const stringValue=v=>({stringValue:v}),integerValue=v=>({integerValue:String(v)});
const platforms=['web','android'],writes=[];
for(const p of platforms){
 const path='pilotConfigs/sona3_'+p;
 const r=await req(base+'/'+path,{headers});
 if(r.ok){console.log('Existing config retained:',p);await r.body?.cancel();continue;}
 if(r.status!==404)throw Error('Read '+p+' HTTP '+r.status);
 await r.body?.cancel();
 const fields={schemaVersion:integerValue(1),projectId:stringValue('sona3'),platform:stringValue(p),revision:integerValue(1),expiresAt:integerValue(Date.now()+23*3600000),maintenance:{booleanValue:false},flags:{mapValue:{fields:{service_notice:{booleanValue:false}}}}};
 writes.push({update:{name:root+'/'+path,fields},currentDocument:{exists:false}});
 writes.push({update:{name:root+'/controlAudit/'+randomUUID(),fields:{appId:stringValue('sona3'),action:stringValue('pilot.config.publish')}},updateTransforms:[{fieldPath:'createdAt',setToServerValue:'REQUEST_TIME'}],currentDocument:{exists:false}});
}
if(writes.length){
 const r=await req(base+':commit',{method:'POST',headers,body:JSON.stringify({writes})});
 if(!r.ok){const e=await r.json().catch(()=>({}));throw Error('Create-only pilot config HTTP '+r.status+' '+(e.error?.status??''));}
 console.log('Created missing Sona3 pilot configs:',writes.length/2);
}
for(const p of platforms){
 const r=await req(gateway+'pilot/apps/sona3/'+p+'/config');
 if(!r.ok)throw Error('Sona3 '+p+' gateway HTTP '+r.status);
 const value=publicConfig(await r.json(),targetFor('sona3',p));
 console.log('VERIFIED Sona3 '+p+' HTTP 200 revision '+value.revision+' maintenance '+value.maintenance);
}
for(const path of ['exmore/android','altabloh/android','altabloh/web']){
 const r=await req(gateway+'apps/'+path+'/config');
 console.log('Existing gateway '+path+' HTTP '+r.status);await r.body?.cancel();
 if(!r.ok)throw Error('Existing gateway unavailable');
}
await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'Sona3 Web and Android pilot configs verified HTTP 200. Existing application config endpoints verified.\n');
