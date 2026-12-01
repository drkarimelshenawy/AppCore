import test from 'node:test';import assert from 'node:assert/strict';
import {providerTarget,broadcastTarget} from '../dashboard/broadcast-contract.mjs';
import {createBroadcastRunner,WEB_BROADCAST_LIMIT} from '../scripts/broadcast-v2.mjs';
test('Android topics only, strict scope',()=>{
 assert.equal(providerTarget('exmore','android','version',81).topic,'appcore_v2_exmore_android_v81');
 assert.throws(()=>providerTarget('sona3','all','all',0));assert.throws(()=>providerTarget('sona3','web','all',0));assert.throws(()=>broadcastTarget('exmore','web','all',0));
});
test('mixed runner checks consent, exact build, deduplicates and claims before sending',async()=>{
 const id='00000000-0000-4000-8000-000000000001',root='projects/appcore-2026/databases/(default)/documents',s=stringValue=>({stringValue}),n=value=>({integerValue:String(value)});
 const job={projectId:s('sona3'),platform:s('all'),audience:s('version'),versionCode:n(62008),title:s('Test'),body:s('Fixture'),status:s('queued'),createdAt:{timestampValue:new Date(100000).toISOString()}};
 const reg='universalInstallations/sona3_web/items/';
 const consent=(uid,version=62008,allowed=true)=>({name:root+'/'+reg+uid,fields:{schemaVersion:n(2),projectId:s('sona3'),platform:s('web'),versionCode:n(version),broadcastConsent:{booleanValue:allowed},pushEnabled:{booleanValue:true},lastSeen:{timestampValue:new Date(100000).toISOString()}}});
 let allow=false,claimed=false,sends=[],overflow=false,final;
 const mock=async(url,o)=>{
  if(url.includes('/simpleBroadcastJobs/'))return Response.json({name:root+'/simpleBroadcastJobs/'+id,updateTime:'revision',fields:job});
  if(url.includes('/apps/'))return Response.json({name:root+'/apps/sona3',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
  if(url.includes('/simpleTrustedCapabilities/'))return Response.json({name:root+'/simpleTrustedCapabilities/'+url.split('/').at(-1),fields:{state:s('verified'),broadcastV2:{booleanValue:allow},versionTargetingV2:{booleanValue:allow}}});
  if(url.endsWith(':runQuery'))return Response.json(overflow?Array.from({length:WEB_BROADCAST_LIMIT+1},(_,i)=>({document:consent('fixture'+i)})):[{document:consent('one')},{document:consent('wrong',62007)},{document:consent('withdrawn')},{document:consent('duplicate')}]);
  if(url.includes('/'+reg)){const uid=url.split('/').at(-1);return Response.json(consent(uid,62008,uid!=='withdrawn'))}
  if(url.includes('/sona3Installations/'))return Response.json({name:root+'/sona3Installations/'+url.split('/').at(-1),fields:{platform:s('web'),versionCode:n(62008),pushToken:s('fixture-token-at-least-20-chars')}});
  if(url.endsWith(':commit')){const v=JSON.parse(o.body).writes[0];if(v.update.fields.status.stringValue==='sending')claimed=true;else final=v.update.fields;return Response.json({});}
  if(url.includes('fcm.googleapis.com')){assert.equal(claimed,true);sends.push(JSON.parse(o.body).message);return Response.json({name:'projects/appcore-2026/messages/fixture'});}
  throw Error('Unexpected URL '+url);
 };
 const run=createBroadcastRunner({token:'fixture',fetchImpl:mock,clock:()=>100001});
 overflow=true;
 await assert.rejects(run(id),/safe batch limit/);assert.equal(sends.length,0);assert.equal(claimed,false);assert.equal(final.status.stringValue,'blocked_capacity');overflow=false;
 const result=await run(id);assert.equal(result.status,'accepted_by_fcm');assert.equal(result.webAccepted,1);assert.equal(result.webSkipped,2);assert.equal(sends.length,2);
 assert.equal(sends[0].topic,'appcore_v2_sona3_android_v62008');assert.equal(sends[1].token,'fixture-token-at-least-20-chars');assert.equal(final.webAccepted.integerValue,'1');
 for(const message of sends){assert.equal(message.notification,undefined);assert.equal(message.data.type,'appcore_broadcast_v2');assert.equal(message.data.audience,'version');assert.equal(message.data.versionCode,'62008');assert.equal(message.data.title,'Test');assert.equal(message.data.appcoreNotificationId,id);}
});

test('ExMore all and exact-version broadcasts use data-only Android topics',async()=>{
 const id='00000000-0000-4000-8000-000000000002',root='projects/appcore-2026/databases/(default)/documents',s=stringValue=>({stringValue}),n=value=>({integerValue:String(value)});
 for(const [audience,versionCode,topic] of [['all',0,'appcore_v2_exmore_android_all'],['version',84,'appcore_v2_exmore_android_v84']]){
  let claimed=false,sent=0;
  const run=createBroadcastRunner({token:'fixture',clock:()=>100001,fetchImpl:async(url,o)=>{
   if(url.endsWith('/simpleBroadcastJobs/'+id))return Response.json({name:root+'/simpleBroadcastJobs/'+id,updateTime:'revision',fields:{projectId:s('exmore'),platform:s('android'),audience:s(audience),versionCode:n(versionCode),title:s('Test'),body:s('Fixture'),status:s('queued'),createdAt:{timestampValue:new Date(100000).toISOString()}}});
   if(url.endsWith('/apps/exmore'))return Response.json({name:root+'/apps/exmore',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
   if(url.endsWith(':commit')){if(JSON.parse(o.body).writes[0].update.fields.status.stringValue==='sending')claimed=true;return Response.json({});}
   if(url.includes('fcm.googleapis.com')){assert.ok(claimed);const {message}=JSON.parse(o.body);assert.equal(message.topic,topic);assert.equal(message.notification,undefined);assert.deepEqual(message.android,{ttl:'300s',priority:'HIGH'});assert.deepEqual(message.data,{appcoreNotificationId:id,projectId:'exmore',title:'Test',body:'Fixture',...(audience==='version'?{targetVersion:String(versionCode)}:{})});sent++;return Response.json({name:'projects/appcore-2026/messages/fixture'});}
   throw Error('Unexpected request');
  }});
  assert.equal((await run(id)).status,'accepted_by_fcm');assert.equal(sent,1);
 }
});

test('HatchTracker all and version Android broadcasts stay data-only and never query Web',async()=>{
 const id='00000000-0000-4000-8000-000000000003',root='projects/appcore-2026/databases/(default)/documents',s=stringValue=>({stringValue}),n=value=>({integerValue:String(value)});
 assert.throws(()=>broadcastTarget('hatchtracker','web','all',0));
 assert.throws(()=>broadcastTarget('hatchtracker','android','version',0));
 for(const [platform,audience,versionCode,suffix] of [['all','all',0,'_all'],['android','version',1,'_v1']]){
  let claimed=false,sent=0;
  const run=createBroadcastRunner({token:'fixture',clock:()=>100001,fetchImpl:async(url,o)=>{
   if(url.endsWith('/simpleBroadcastJobs/'+id))return Response.json({name:root+'/simpleBroadcastJobs/'+id,updateTime:'revision',fields:{projectId:s('hatchtracker'),platform:s(platform),audience:s(audience),versionCode:n(versionCode),title:s('Test'),body:s('Fixture'),status:s('queued'),createdAt:{timestampValue:new Date(100000).toISOString()}}});
   if(url.endsWith('/apps/hatchtracker'))return Response.json({name:root+'/apps/hatchtracker',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
   if(url.endsWith(':commit')){if(JSON.parse(o.body).writes[0].update.fields.status.stringValue==='sending')claimed=true;return Response.json({});}
   if(url.includes('fcm.googleapis.com')){assert.ok(claimed);const {message}=JSON.parse(o.body);assert.equal(message.topic,'appcore_v2_hatchtracker_android'+suffix);assert.equal(message.notification,undefined);assert.deepEqual(message.data,{type:'appcore_broadcast_v2',appcoreNotificationId:id,projectId:'hatchtracker',audience,versionCode:String(versionCode),title:'Test',body:'Fixture'});sent++;return Response.json({name:'projects/appcore-2026/messages/fixture'});}
   throw Error('Unexpected request '+url);
  }});
  assert.equal((await run(id)).status,'accepted_by_fcm');assert.equal(sent,1);
 }
});
