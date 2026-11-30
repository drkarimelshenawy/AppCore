import test from 'node:test';import assert from 'node:assert/strict';
import {providerTarget,broadcastTarget} from '../dashboard/broadcast-contract.mjs';
import {createBroadcastRunner} from '../scripts/broadcast-v2.mjs';
test('topic targets are derived only from approved project and platform',()=>{
 assert.equal(providerTarget('exmore','android','version',81).topic,'appcore_v2_exmore_android_v81');
 assert.equal(providerTarget('sona3','all','all',0).condition,"'appcore_v2_sona3_android_all' in topics || 'appcore_v2_sona3_web_all' in topics");
 assert.throws(()=>broadcastTarget('exmore','web','all',0));assert.throws(()=>broadcastTarget('sona3','all','version',0));
});
test('trusted runner checks capability and claims before FCM; provider receipt is not delivery',async()=>{
 const id='00000000-0000-4000-8000-000000000001',root='projects/appcore-2026/databases/(default)/documents',s=stringValue=>({stringValue});
 const job={projectId:s('sona3'),platform:s('all'),audience:s('all'),versionCode:{integerValue:'0'},title:s('Test'),body:s('Fixture'),status:s('queued'),createdAt:{timestampValue:new Date(100000).toISOString()}};
 let allow=false,claimed=false,sends=0;
 const mock=async(url,o)=>{
  if(url.includes('/simpleBroadcastJobs/'))return Response.json({name:root+'/simpleBroadcastJobs/'+id,updateTime:'revision',fields:job});
  if(url.includes('/apps/'))return Response.json({name:root+'/apps/sona3',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
  if(url.includes('/simpleTrustedCapabilities/'))return Response.json({name:root+'/simpleTrustedCapabilities/'+url.split('/').at(-1),fields:{state:s('verified'),broadcastV2:{booleanValue:allow}}});
  if(url.endsWith(':commit')){claimed=true;return Response.json({});}
  if(url.includes('fcm.googleapis.com')){assert.equal(claimed,true);sends++;const msg=JSON.parse(o.body).message;assert.ok(msg.condition.includes('sona3_web_all'));return Response.json({name:'projects/appcore-2026/messages/fixture'});}
  throw Error('Unexpected URL');
 };
 const run=createBroadcastRunner({token:'fixture',fetchImpl:mock,clock:()=>100001});
 await assert.rejects(run(id),/not verified/);assert.equal(sends,0);allow=true;
 assert.equal((await run(id)).status,'accepted_by_fcm');assert.equal(sends,1);
});
