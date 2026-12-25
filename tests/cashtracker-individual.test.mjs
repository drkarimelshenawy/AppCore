import {test} from 'node:test';import assert from 'node:assert/strict';import {webJob,queries,decodeRows,createFinalOperations,fields} from '../scripts/appcore-final-operations.mjs';
const s=stringValue=>({stringValue}),now=Date.parse('2026-11-27T20:00:00Z'),job={uid:s('example'),title:s('Test'),body:s('Only test'),status:s('queued'),createdAt:{timestampValue:new Date(now).toISOString()}},id='12345678-1234-1234-1234-123456789abc',root='projects/appcore-2026/databases/(default)/documents';
test('CashTracker individual notices are version-linked, data-only and claimed once',async()=>{
 const uid='cashtracker-fixture',name=root+'/webPushJobs/'+id,token='synthetic-cashtracker-token-12345678';
 let subscribedVersion=2,linked=true,claimed=false,sends=0;
 const api=createFinalOperations({token:'synthetic',clock:()=>now,fetchImpl:async(url,opts)=>{
  if(url.endsWith('/webPushJobs/'+id))return Response.json({name,updateTime:'fixture',fields:{appId:s('cashtracker'),installation:s(uid),title:s('Update'),body:s('Fixture'),status:s(claimed?'sending':'queued'),createdAt:job.createdAt}});
  if(url.endsWith('/apps/cashtracker'))return Response.json({name:root+'/apps/cashtracker',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
  if(url.endsWith('/registeredDevices/cashtracker/items/'+uid))return linked?Response.json({name:root+'/registeredDevices/cashtracker/items/'+uid,fields:{platform:s('android'),versionCode:{integerValue:'1'}}}):Response.json({},{status:404});
  if(url.endsWith('/cashtrackerPushSubscriptions/'+uid))return Response.json({name:root+'/cashtrackerPushSubscriptions/'+uid,fields:{platform:s('android'),versionCode:{integerValue:String(subscribedVersion)},token:s(token)}});
  if(url.endsWith(':commit')){if(JSON.parse(opts.body).writes[0].currentDocument.updateTime)claimed=true;return Response.json({});}
  if(url.endsWith('messages:send')){assert.ok(claimed);const message=JSON.parse(opts.body).message;assert.equal(message.token,token);assert.deepEqual(message.data,{projectId:'cashtracker',appcoreNotificationId:id,title:'Update',body:'Fixture',versionCode:'1'});assert.ok(!Object.hasOwn(message,'notification'));sends++;return Response.json({name:'projects/appcore-2026/messages/fixture'});}
  throw Error('Unexpected request '+url);
 }});
 await assert.rejects(api.webnotify(id),/subscription build changed/);assert.equal(sends,0);
 subscribedVersion=1;linked=false;await assert.rejects(api.webnotify(id));assert.equal(sends,0);
 linked=true;assert.equal((await api.webnotify(id)).status,'accepted_by_fcm');
 await assert.rejects(api.webnotify(id),/Invalid CashTracker request/);assert.equal(sends,1);
});
