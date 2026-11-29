import fs from 'node:fs/promises';
import {createFinalOperations} from './appcore-final-operations.mjs';
const token=process.env.GOOGLE_ACCESS_TOKEN;
if(!token)throw Error('Missing Google authorization');
const request=JSON.parse(await fs.readFile('.appcore/sona3-acceptance-request.json','utf8'));
if(request.confirm!==true||!['inspect','send'].includes(request.mode)||!Array.isArray(request.jobIds)||request.jobIds.length>2||new Set(request.jobIds).size!==request.jobIds.length||request.jobIds.some(id=>!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id))||(request.mode==='inspect'&&request.jobIds.length)||(request.mode==='send'&&!request.jobIds.length))throw Error('Invalid approval');
const root='https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents';
const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
async function read(url,opts={}){
 const r=await fetch(url,{...opts,headers,redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok){await r.body?.cancel();throw Error('Google API HTTP '+r.status);}
 return r.json();
}
const app=await read(root+'/apps/sona3');
const registered=app.fields?.projectId?.stringValue==='sona3';
const notifications=app.fields?.modules?.arrayValue?.values?.some(v=>v.stringValue==='notifications')===true;
if(!registered||!notifications)throw Error('Sona3 registration or notification module unavailable');
const stats={android:{paired:0,heartbeat:0,pushReady:0,metrics:0},web:{paired:0,heartbeat:0,pushReady:0,metrics:0}};
let pageToken='',pages=0;
do{
 const query=new URLSearchParams({pageSize:'100'});
 for(const field of ['platform','versionCode','pushToken','metrics'])query.append('mask.fieldPaths',field);
 if(pageToken)query.set('pageToken',pageToken);
 const page=await read(root+'/pairedDevices/sona3/items?'+query);
 for(const item of page.documents??[]){
  const f=item.fields??{},p=f.platform?.stringValue;
  if(!['android','web'].includes(p))continue;
  const s=stats[p];s.paired++;
  if(Number(f.versionCode?.integerValue)>0)s.heartbeat++;
  if(typeof f.pushToken?.stringValue==='string'&&f.pushToken.stringValue.length>=20)s.pushReady++;
  if(f.metrics?.mapValue)s.metrics++;
 }
 pageToken=page.nextPageToken??'';
 if(++pages>=10&&pageToken)throw Error('Device inspection exceeded bounded page limit');
}while(pageToken);
console.log('Sona3 registered; aggregate device status:',JSON.stringify(stats));
const gateway='https://appcore-poc.dr-karimelshenawy.workers.dev/api/v1/pilot/apps/sona3/';
for(const platform of ['android','web']){
 const r=await fetch(gateway+platform+'/config',{redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Pilot config '+platform+' HTTP '+r.status);
 const cfg=await r.json();
 if(cfg.projectId!=='sona3'||cfg.platform!==platform)throw Error('Wrong pilot configuration');
 console.log('Pilot config '+platform+' revision '+cfg.revision+' maintenance '+cfg.maintenance);
}
if(request.mode==='inspect'){
 const result=await read('https://fcm.googleapis.com/v1/projects/appcore-2026/messages:send',{method:'POST',body:JSON.stringify({validate_only:true,message:{topic:'sona3_acceptance_validation',data:{type:'sona3_test'}}})});
 console.log('FCM validate_only accepted; no message delivered.');
}else{
 const api=createFinalOperations({token});
 for(const id of request.jobIds){
  if(request.expectedPlatform){
   if(!['web','android'].includes(request.expectedPlatform))throw Error('Invalid target platform');
   const job=await read(root+'/webPushJobs/'+id);
   const pairing=job.fields?.pairing?.stringValue;
   if(job.fields?.appId?.stringValue!=='sona3'||!/^[a-f0-9]{64}$/.test(pairing??''))throw Error('Invalid Sona3 job');
   const device=await read(root+'/pairedDevices/sona3/items/'+pairing);
   if(device.fields?.platform?.stringValue!==request.expectedPlatform)throw Error('Target platform mismatch; no message sent');
   console.log('Verified target platform:',request.expectedPlatform);
  }
  const result=await api.sonanotify(id);
  console.log('Explicit Sona3 job '+id+': '+result.status);
 }
}
await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'Sona3 acceptance: '+request.mode+'\nDevice aggregates: '+JSON.stringify(stats)+'\nFCM authorization/acceptance is not proof of device receipt.\n');
