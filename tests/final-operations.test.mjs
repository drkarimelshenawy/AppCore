import {test} from 'node:test';import assert from 'node:assert/strict';import {webJob,queries,decodeRows,createFinalOperations,fields} from '../scripts/appcore-final-operations.mjs';
const s=stringValue=>({stringValue}),now=Date.parse('2026-11-27T20:00:00Z'),job={uid:s('example'),title:s('Test'),body:s('Only test'),status:s('queued'),createdAt:{timestampValue:new Date(now).toISOString()}},id='12345678-1234-1234-1234-123456789abc',root='projects/appcore-2026/databases/(default)/documents';
test('valid job and expiry',()=>{assert.equal(webJob(job,now).uid,'example');assert.throws(()=>webJob(job,now+86400001));assert.throws(()=>webJob({...job,status:s('sending')},now));});
test('bounded fixed SQL, injection rejected',()=>{assert.match(queries('exmore','appcore-2026.performance.exmore')[0],/com_exmore_app_ANDROID/);assert.throws(()=>queries('exmore','x`; DROP TABLE x'));assert.throws(()=>queries('unknown','appcore-2026.performance.exmore'));});
test('aggregate only; incomplete or invalid responses fail closed',()=>{const r={jobComplete:true,totalRows:'1',schema:{fields:[{name:'issue_id'},{name:'events'}]},rows:[{f:[{v:'issue'},{v:'3'}]}]};assert.deepEqual(decodeRows(r,'crashes'),[{issueId:'issue',events:3}]);assert.throws(()=>decodeRows({...r,pageToken:'x'},'crashes'));assert.throws(()=>decodeRows({...r,rows:[{f:[{v:'issue'},{v:'NaN'}]}]},'crashes'));assert.equal(fields({x:[1]}).mapValue.fields.x.arrayValue.values[0].integerValue,'1');});
function fixture(fail=false){const calls=[];let claimed=false;const api=createFinalOperations({token:'synthetic',clock:()=>now,fetchImpl:async(url,opts)=>{const body=opts.body?JSON.parse(opts.body):null;calls.push({url,body});let r;if(url.endsWith('/webPushJobs/'+id))r={name:root+'/webPushJobs/'+id,updateTime:'t',fields:claimed?{...job,status:s('sending')}:job};else if(url.endsWith('/apps/3al-tabloh'))r={name:root+'/apps/3al-tabloh',fields:{}};else if(url.endsWith('/webPushSubscriptions/example'))r={name:root+'/webPushSubscriptions/example',fields:{token:s('synthetic-test-token-123456789')}};else if(url.endsWith(':commit')){if(body.writes[0].currentDocument.updateTime)claimed=true;r={};}else if(url.endsWith('messages:send')){if(fail)return new Response('{}',{status:503});r={name:'projects/appcore-2026/messages/test'};}else throw Error('Unexpected URL');return new Response(JSON.stringify(r),{status:200})}});return {api,calls};}
test('claim before single token send and no duplicate',async()=>{const {api,calls}=fixture();assert.equal((await api.webnotify(id)).status,'accepted_by_fcm');await assert.rejects(api.webnotify(id));assert.equal(calls.filter(x=>x.url.endsWith('messages:send')).length,1);assert.ok(calls.findIndex(x=>x.url.endsWith(':commit'))<calls.findIndex(x=>x.url.endsWith('messages:send')));});
test('uncertain send never retried',async()=>{const {api,calls}=fixture(true);await assert.rejects(api.webnotify(id));await assert.rejects(api.webnotify(id));assert.equal(calls.filter(x=>x.url.endsWith('messages:send')).length,1);});

test('existing performance is imported independently when crash table absent; fixed table and query budget',async()=>{
 const calls=[];const api=createFinalOperations({token:'synthetic',clock:()=>now,fetchImpl:async(url,opts)=>{
 const body=opts.body?JSON.parse(opts.body):null;calls.push({url,body});
 if(url.includes('/datasets/firebase_crashlytics/'))return Response.json({}, {status:404});
 if(url.includes('/datasets/firebase_performance/'))return Response.json({tableReference:{projectId:'appcore-2026',datasetId:'firebase_performance',tableId:'com_altabloh_app_ANDROID'},location:'US',type:'TABLE'});
 if(url.endsWith('/queries')){assert.equal(body.maximumBytesBilled,'52428800');assert.equal(body.location,'US');assert.match(body.query,/firebase_performance.com_altabloh_app_ANDROID/);return Response.json({jobComplete:true,totalRows:'1',schema:{fields:['day','samples','p90_ms'].map(name=>({name}))},rows:[{f:[{v:'2026-11-26'},{v:'4'},{v:'123'}]}]})}
 if(url.endsWith(':commit'))return Response.json({});throw Error('Unexpected URL') }});
 const r=await api.diagnostics('altabloh','appcore-2026.firebase_performance.com_altabloh_app_ANDROID','US');
 assert.equal(r.crashStatus,'table-not-created');assert.equal(r.performanceStatus,'imported');assert.equal(r.performanceDays,1);assert.equal(calls.filter(c=>c.url.endsWith('/queries')).length,1);
 const fields=calls.at(-1).body.writes[0].update.fields;assert.equal(fields.crashStatus.stringValue,'table-not-created');assert.equal(fields.performanceStatus.stringValue,'imported');assert.equal(fields.performance.arrayValue.values[0].mapValue.fields.p90Ms.integerValue,'123');
 await assert.rejects(api.diagnostics('altabloh','appcore-2026.firebase_performance.com_exmore_app_ANDROID','US'));
});
test('permission failure distinct from missing table and never queries inaccessible data',async()=>{let writes;const api=createFinalOperations({token:'synthetic',fetchImpl:async(url,opts)=>{if(url.endsWith(':commit')){writes=JSON.parse(opts.body);return Response.json({})}assert.match(url,/\/tables\//);return Response.json({}, {status:403})}});const r=await api.diagnostics('exmore','appcore-2026.firebase_performance.com_exmore_app_ANDROID','US');assert.equal(r.crashStatus,'failed-metadata');assert.equal(r.performanceStatus,'failed-metadata');assert.equal(r.crashHttp,403);assert.equal(writes.writes[0].update.fields.crashStatus.stringValue,'failed-metadata')});

test('Sona3 sends only fixed data to the exact paired device after the queue claim',async()=>{
 const pair='a'.repeat(64),target='synthetic-push-token-for-pilot-only';
 const name=root+'/webPushJobs/'+id;
 let sent=0,claimed=false;
 const api=createFinalOperations({token:'synthetic',clock:()=>now,fetchImpl:async(url,opts)=>{
  if(url.endsWith('/webPushJobs/'+id))return Response.json({name,updateTime:'fixture-revision',fields:{
   appId:s('sona3'),pairing:s(pair),createdAt:job.createdAt,status:s(claimed?'sending':'queued')
  }});
  if(url.endsWith('/apps/sona3'))return Response.json({name:root+'/apps/sona3',fields:{
   modules:{arrayValue:{values:[s('notifications')]}}
  }});
  if(url.endsWith('/pairedDevices/sona3/items/'+pair))return Response.json({name:root+'/pairedDevices/sona3/items/'+pair,
   fields:{platform:s('android'),pushToken:s(target)}});
  if(url.endsWith(':commit')){
   const write=JSON.parse(opts.body).writes[0];
   assert.equal(write.update.name,name);
   if(write.currentDocument.updateTime){
    assert.equal(write.currentDocument.updateTime,'fixture-revision');
    claimed=true;
   }
   return Response.json({});
  }
  assert.equal(url,'https://fcm.googleapis.com/v1/projects/appcore-2026/messages:send');
  assert.ok(claimed);
  const body=JSON.parse(opts.body).message;
  assert.equal(body.token,target);
  assert.deepEqual(body.data,{type:'sona3_test'});
  assert.ok(!Object.hasOwn(body,'notification'));
  sent++;
  return Response.json({name:'projects/appcore-2026/messages/fixture'});
 }});
 assert.equal((await api.sonanotify(id)).status,'accepted_by_fcm');
 await assert.rejects(api.sonanotify(id),/Invalid Sona3 test request/);
 assert.equal(sent,1);
});

test('Sona3 general notice routes through existing owner bridge and rejects old builds',async()=>{
 const pair='b'.repeat(64),target='synthetic-push-token-for-notice-only',name=root+'/webPushJobs/'+id;
 let version=62005,claimed=false,sent=0;
 const api=createFinalOperations({token:'synthetic',clock:()=>now,fetchImpl:async(url,opts)=>{
  if(url.endsWith('/webPushJobs/'+id))return Response.json({name,updateTime:'fixture-revision',fields:{appId:s('sona3'),pairing:s(pair),title:s('Maintenance'),body:s('Public service notice'),createdAt:job.createdAt,status:s(claimed?'sending':'queued')}});
  if(url.endsWith('/apps/sona3'))return Response.json({name:root+'/apps/sona3',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
  if(url.endsWith('/pairedDevices/sona3/items/'+pair))return Response.json({name:root+'/pairedDevices/sona3/items/'+pair,fields:{platform:s('web'),pushToken:s(target),versionCode:{integerValue:String(version)}}});
  if(url.endsWith(':commit')){if(JSON.parse(opts.body).writes[0].currentDocument.updateTime)claimed=true;return Response.json({})}
  assert.ok(claimed);const payload=JSON.parse(opts.body).message;assert.equal(payload.token,target);assert.deepEqual(payload.data,{type:'sona3_notice',title:'Maintenance',body:'Public service notice'});sent++;return Response.json({name:'projects/appcore-2026/messages/fixture'});
 }});
 await assert.rejects(api.webnotify(id),/Device needs final/);assert.equal(sent,0);assert.equal(claimed,false);
 version=62006;assert.equal((await api.webnotify(id)).status,'accepted_by_fcm');assert.equal(sent,1);
 await assert.rejects(api.webnotify(id),/Invalid Sona3 test request/);assert.equal(sent,1);
});

test('Sona3 automatically registered device is targeted exclusively by its own registry',async()=>{
 const uid='anonymous-installation-test',name=root+'/webPushJobs/'+id;let sent=0,claimed=false;
 const api=createFinalOperations({token:'synthetic',clock:()=>now,fetchImpl:async(url,opts)=>{
  if(url.endsWith('/webPushJobs/'+id))return Response.json({name,updateTime:'fixture',fields:{appId:s('sona3'),installation:s(uid),title:s('Update'),body:s('General notice'),status:s('queued'),createdAt:job.createdAt}});
  if(url.endsWith('/apps/sona3'))return Response.json({name:root+'/apps/sona3',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
  if(url.endsWith('/sona3Installations/'+uid))return Response.json({name:root+'/sona3Installations/'+uid,fields:{platform:s('web'),pushToken:s('fixture-token-1234567890'),versionCode:{integerValue:'62007'}}});
  if(url.endsWith(':commit')){if(JSON.parse(opts.body).writes[0].currentDocument.updateTime)claimed=true;return Response.json({});}
  assert.ok(claimed);const message=JSON.parse(opts.body).message;assert.equal(message.token,'fixture-token-1234567890');assert.deepEqual(message.data,{type:'sona3_notice',title:'Update',body:'General notice'});sent++;return Response.json({name:'projects/appcore-2026/messages/fixture'});
 }});
 assert.equal((await api.sonanotify(id)).status,'accepted_by_fcm');assert.equal(sent,1);
});

test('Sona3 V2 single-device probe is exact-build, consent-gated, data-only and never targets a topic',async()=>{
 const uid='probe-installation',name=root+'/webPushJobs/'+id,code=62015;
 let allowed=false,claimed=false,sent=0,version=code;
 const api=createFinalOperations({token:'synthetic',clock:()=>now,fetchImpl:async(url,opts)=>{
  if(url.endsWith('/webPushJobs/'+id))return Response.json({name,updateTime:'fixture',fields:{appId:s('sona3'),installation:s(uid),title:s('V2 test'),body:s('One test device'),probeVersion:{integerValue:String(code)},status:s(claimed?'sending':'queued'),createdAt:job.createdAt}});
  if(url.endsWith('/apps/sona3'))return Response.json({name:root+'/apps/sona3',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
  if(url.endsWith('/sona3Installations/'+uid))return Response.json({name:root+'/sona3Installations/'+uid,fields:{platform:s('android'),pushToken:s('fixture-token-1234567890'),versionCode:{integerValue:String(version)}}});
  if(url.endsWith('/universalInstallations/sona3_android/items/'+uid))return Response.json({name:root+'/universalInstallations/sona3_android/items/'+uid,fields:{schemaVersion:{integerValue:'2'},projectId:s('sona3'),platform:s('android'),versionCode:{integerValue:String(code)},pushEnabled:{booleanValue:true},broadcastConsent:{booleanValue:allowed},features:{arrayValue:{values:[s('broadcast-v2'),s('version-targeting-v2')]}},lastSeen:job.createdAt}});
  if(url.endsWith(':commit')){if(JSON.parse(opts.body).writes[0].currentDocument.updateTime)claimed=true;return Response.json({});}
  assert.equal(url,'https://fcm.googleapis.com/v1/projects/appcore-2026/messages:send');assert.ok(claimed);
  const m=JSON.parse(opts.body).message;assert.equal(m.token,'fixture-token-1234567890');assert.equal(m.topic,undefined);assert.equal(m.condition,undefined);assert.equal(m.notification,undefined);assert.equal(m.data.type,'appcore_broadcast_v2');assert.equal(m.data.versionCode,String(code));assert.equal(m.data.audience,'version');assert.equal(m.data.appcoreNotificationId,id);assert.equal(m.android.ttl,'300s');sent++;return Response.json({name:'projects/appcore-2026/messages/fixture'});
 }});
 await assert.rejects(api.webnotify(id),/not reported V2 consent/);assert.equal(claimed,false);allowed=true;version=62014;
 await assert.rejects(api.webnotify(id),/build changed/);assert.equal(sent,0);version=code;
 assert.equal((await api.webnotify(id)).status,'accepted_by_fcm');assert.equal(sent,1);
 await assert.rejects(api.webnotify(id));assert.equal(sent,1);
});

test('Sona3 group test preflights all chosen devices, exact scope, deduplicates and sends no topic',async()=>{
 const name=root+'/webPushJobs/'+id,members=['first','second'],code=62015;
 let allowed=false,claimed=false,sends=[],final,duplicate=false;
 const api=createFinalOperations({token:'fixture',clock:()=>now,fetchImpl:async(url,opts)=>{
  if(url.endsWith('/webPushJobs/'+id))return Response.json({name,updateTime:'fixture',fields:{appId:s('sona3'),probeInstallations:{arrayValue:{values:members.map(s)}},probeAudience:s('version'),probeGroupVersion:{integerValue:String(code)},probePlatform:s('android'),title:s('Test'),body:s('Group'),status:s(claimed?'sending':'queued'),createdAt:job.createdAt}});
  if(url.endsWith('/apps/sona3'))return Response.json({name:root+'/apps/sona3',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
  const uid=url.split('/').at(-1);
  if(url.includes('/sona3Installations/'))return Response.json({name:root+'/sona3Installations/'+uid,fields:{platform:s('android'),pushToken:s('fixture-token-1234567890-'+(duplicate?'first':uid)),versionCode:{integerValue:String(code)}}});
  if(url.includes('/universalInstallations/'))return Response.json({name:root+'/universalInstallations/sona3_android/items/'+uid,fields:{projectId:s('sona3'),platform:s('android'),schemaVersion:{integerValue:'2'},versionCode:{integerValue:String(code)},pushEnabled:{booleanValue:true},broadcastConsent:{booleanValue:uid==='first'||allowed},features:{arrayValue:{values:[s('broadcast-v2'),s('version-targeting-v2')]}},lastSeen:job.createdAt}});
  if(url.endsWith(':commit')){const w=JSON.parse(opts.body).writes[0];if(w.currentDocument.updateTime)claimed=true;else final=w.update.fields;return Response.json({})}
  assert.ok(claimed);assert.ok(url.includes('fcm.googleapis.com'));const m=JSON.parse(opts.body).message;assert.equal(m.topic,undefined);assert.equal(m.notification,undefined);assert.equal(m.data.appcoreNotificationId,id);assert.equal(m.data.versionCode,String(code));assert.equal(m.data.audience,'version');sends.push(m.token);return Response.json({name:'projects/appcore-2026/messages/fixture'});
 }});
 await assert.rejects(api.webnotify(id),/no matching V2 consent/);assert.equal(claimed,false);allowed=true;duplicate=true;await assert.rejects(api.webnotify(id),/share a token/);assert.equal(sends.length,0);duplicate=false;
 assert.equal((await api.webnotify(id)).accepted,2);assert.deepEqual(sends,['fixture-token-1234567890-first','fixture-token-1234567890-second']);assert.equal(final.probeAccepted.integerValue,'2');await assert.rejects(api.webnotify(id));assert.equal(sends.length,2);
});

test('ExMore individual notices require linked current installation and use scoped data only',async()=>{
 const uid='exmore-installation-fixture',name=root+'/webPushJobs/'+id,token='synthetic-exmore-token-12345678';
 let version=83,claimed=false,sends=0,linked=true;
 const api=createFinalOperations({token:'synthetic',clock:()=>now,fetchImpl:async(url,opts)=>{
  if(url.endsWith('/webPushJobs/'+id))return Response.json({name,updateTime:'fixture',fields:{
   appId:s('exmore'),installation:s(uid),title:s('Update'),body:s('Fixture'),status:s(claimed?'sending':'queued'),createdAt:job.createdAt}});
  if(url.endsWith('/apps/exmore'))return Response.json({name:root+'/apps/exmore',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
  if(url.endsWith('/registeredDevices/exmore/items/'+uid))return linked?Response.json({name:root+'/registeredDevices/exmore/items/'+uid,fields:{platform:s('android'),versionCode:{integerValue:String(version)}}}):Response.json({},{status:404});
  if(url.endsWith('/exmorePushSubscriptions/'+uid))return Response.json({name:root+'/exmorePushSubscriptions/'+uid,fields:{token:s(token)}});
  if(url.endsWith(':commit')){if(JSON.parse(opts.body).writes[0].currentDocument.updateTime)claimed=true;return Response.json({});}
  assert.ok(claimed);const message=JSON.parse(opts.body).message;assert.equal(message.token,token);
  assert.deepEqual(message.data,{projectId:'exmore',appcoreNotificationId:id,title:'Update',body:'Fixture'});
  assert.ok(!Object.hasOwn(message,'notification'));sends++;return Response.json({name:'projects/appcore-2026/messages/fixture'});
 }});
 await assert.rejects(api.webnotify(id),/subscription unavailable/);assert.equal(sends,0);
 version=84;linked=false;await assert.rejects(api.webnotify(id));assert.equal(sends,0);
 linked=true;assert.equal((await api.webnotify(id)).status,'accepted_by_fcm');
 await assert.rejects(api.webnotify(id),/Invalid ExMore request/);assert.equal(sends,1);
});

test('HatchTracker individual notices are version-linked, data-only and claimed once',async()=>{
 const uid='hatchtracker-fixture',name=root+'/webPushJobs/'+id,token='synthetic-hatchtracker-token-12345678';
 let subscribedVersion=2,linked=true,claimed=false,sends=0;
 const api=createFinalOperations({token:'synthetic',clock:()=>now,fetchImpl:async(url,opts)=>{
  if(url.endsWith('/webPushJobs/'+id))return Response.json({name,updateTime:'fixture',fields:{appId:s('hatchtracker'),installation:s(uid),title:s('Update'),body:s('Fixture'),status:s(claimed?'sending':'queued'),createdAt:job.createdAt}});
  if(url.endsWith('/apps/hatchtracker'))return Response.json({name:root+'/apps/hatchtracker',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
  if(url.endsWith('/registeredDevices/hatchtracker/items/'+uid))return linked?Response.json({name:root+'/registeredDevices/hatchtracker/items/'+uid,fields:{platform:s('android'),versionCode:{integerValue:'1'}}}):Response.json({},{status:404});
  if(url.endsWith('/hatchtrackerPushSubscriptions/'+uid))return Response.json({name:root+'/hatchtrackerPushSubscriptions/'+uid,fields:{platform:s('android'),versionCode:{integerValue:String(subscribedVersion)},token:s(token)}});
  if(url.endsWith(':commit')){if(JSON.parse(opts.body).writes[0].currentDocument.updateTime)claimed=true;return Response.json({});}
  if(url.endsWith('messages:send')){assert.ok(claimed);const message=JSON.parse(opts.body).message;assert.equal(message.token,token);assert.deepEqual(message.data,{projectId:'hatchtracker',appcoreNotificationId:id,title:'Update',body:'Fixture',versionCode:'1'});assert.ok(!Object.hasOwn(message,'notification'));sends++;return Response.json({name:'projects/appcore-2026/messages/fixture'});}
  throw Error('Unexpected request '+url);
 }});
 await assert.rejects(api.webnotify(id),/subscription build changed/);assert.equal(sends,0);
 subscribedVersion=1;linked=false;await assert.rejects(api.webnotify(id));assert.equal(sends,0);
 linked=true;assert.equal((await api.webnotify(id)).status,'accepted_by_fcm');
 await assert.rejects(api.webnotify(id),/Invalid HatchTracker request/);assert.equal(sends,1);
});
