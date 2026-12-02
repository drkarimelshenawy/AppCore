import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {broadcastTarget,providerTarget,updateNotice,updateNoticeId,matchesPublishedUpdate,updateNoticeMessage,validUpdateNoticeJobId} from '../dashboard/broadcast-contract.mjs';
import {createBroadcastRunner} from '../scripts/broadcast-v2.mjs';
const project='hatchtracker',versionCode=5,live={projectId:project,platform:'android',channel:'production',state:'published',versionCode,stopped:false,availableAt:0};
test('isolated topic, Android only, stable build identifier and data-only contract',async()=>{
 const id=await updateNoticeId(project,versionCode,webcrypto);
 assert.equal(id,await updateNoticeId(project,versionCode,webcrypto));
 assert.notEqual(id,await updateNoticeId(project,6,webcrypto));
 assert.throws(()=>broadcastTarget(project,'all','update',5));
 assert.throws(()=>updateNotice(project,0));
 const target=providerTarget(project,'android','update',5);assert.deepEqual(target,{topic:'appcore_v2_hatchtracker_android_updates'});
 assert.deepEqual(updateNoticeMessage(target,id,{project,versionCode}),{...target,data:{type:'appcore_update_v2',appcoreNotificationId:id,projectId:project,platform:'android',channel:'production',versionCode:'5'},android:{priority:'HIGH',ttl:'86400s'}});
 for(const record of [{...live,stopped:true},{...live,versionCode:6},{...live,availableAt:1001},{...live,channel:'pilot'}])assert.equal(matchesPublishedUpdate(record,project,5,1000),false);
 assert.equal(matchesPublishedUpdate(live,project,5,1000),true);
});
test('runner rejects stopped/superseded releases and only claims approved live update',async()=>{
 const id=await updateNoticeId(project,versionCode,webcrypto),root='projects/appcore-2026/databases/(default)/documents';
 const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:{stringValue:v}]));
 let stopped=true,sends=0,claimed=false;
 const run=createBroadcastRunner({token:'fixture',clock:()=>1000,fetchImpl:async(url,o)=>{
 if(url.endsWith('/simpleBroadcastJobs/'+id))return Response.json({name:root+'/simpleBroadcastJobs/'+id,updateTime:'rev',fields:{...fields({...updateNotice(project,5),status:'queued'}),createdAt:{timestampValue:new Date(900).toISOString()}}});
 if(url.endsWith('/apps/'+project))return Response.json({name:root+'/apps/'+project,fields:{modules:{arrayValue:{values:[{stringValue:'notifications'},{stringValue:'releases'}]}}}});
 if(url.endsWith('/simpleReleases/'+project+'_android_production'))return Response.json({fields:fields({...live,stopped})});
 if(url.endsWith(':commit')){const status=JSON.parse(o.body).writes[0].update.fields.status.stringValue;if(status==='sending')claimed=true;return Response.json({})}
 if(url.includes('fcm.googleapis.com')){assert.ok(claimed);assert.equal(JSON.parse(o.body).message.data.type,'appcore_update_v2');sends++;return Response.json({name:'projects/appcore-2026/messages/test'})}
 throw Error('Unexpected URL '+url);
 }});
 assert.equal((await run(id)).status,'cancelled');assert.equal(sends,0);stopped=false;
 assert.equal((await run(id)).status,'accepted_by_fcm');assert.equal(sends,1);
});

test('manual resend uses a new valid UUID without changing client wire contract',async()=>{
 const id='12345678-1234-4234-9234-123456789abc';
 assert.equal(await validUpdateNoticeJobId(id,project,versionCode,webcrypto),true);
 assert.equal(await validUpdateNoticeJobId('12345678-1234-5234-9234-123456789abc',project,versionCode,webcrypto),false);
 assert.equal(await validUpdateNoticeJobId(await updateNoticeId(project,versionCode,webcrypto),project,versionCode,webcrypto),true);
 const message=updateNoticeMessage(providerTarget(project,'android','update',5),id,{project,versionCode});
 assert.equal(message.data.appcoreNotificationId,id);assert.equal(message.data.versionCode,'5');assert.equal(message.notification,undefined);
});

import {broadcastStore} from '../dashboard/broadcast-store.mjs';
test('automatic publication is deduplicated and explicit resend reuses pending or creates new job',async()=>{
 const id=await updateNoticeId(project,5,webcrypto),manual='12345678-1234-4234-9234-123456789abc';
 const data=new Map([['apps/'+project,{modules:['notifications','releases']}],['simpleReleases/'+project+'_android_production',live]]);
 const snapshot=key=>({exists:()=>data.has(key),data:()=>data.get(key)});
 const store=broadcastStore({db:{},doc:(_,a,b)=>a+'/'+b,getDoc:async key=>snapshot(key),runTransaction:async(_,fn)=>fn({get:async key=>snapshot(key),set:(key,value)=>data.set(key,value)}),serverTimestamp:()=>({toMillis:()=>1000}),assertOwner:()=>()=>{},publicOrigin:()=>true,uuid:()=>manual});
 const input={projectId:project,versionCode:5,confirm:true};
 assert.deepEqual(await store('queueUpdate',input),{id,status:'queued',existing:false});
 assert.deepEqual(await store('queueUpdate',input),{id,status:'queued',existing:true});
 assert.deepEqual(await store('queueUpdate',{...input,resend:true}),{id,status:'queued',existing:true});
 const key='simpleBroadcastJobs/'+id;data.set(key,{...data.get(key),status:'sending'});
 assert.deepEqual(await store('queueUpdate',{...input,resend:true}),{id,status:'sending',existing:true});
 data.set(key,{...data.get(key),status:'accepted_by_fcm'});
 assert.deepEqual(await store('queueUpdate',{...input,resend:true}),{id:manual,status:'queued',existing:false});
 assert.deepEqual(await store('queueUpdate',input),{id,status:'accepted_by_fcm',existing:true});
 data.set('simpleReleases/'+project+'_android_production',{...live,stopped:true});
 await assert.rejects(store('queueUpdate',{...input,resend:true}),/No eligible published/);
});

test('owner can diagnose disabled modules and explicitly repair them without sending or modifying other app settings',async()=>{
 const data=new Map([['apps/exmore',{modules:['remote','content'],name:'ExMore'}]]);
 const snapshot=key=>({exists:()=>data.has(key),data:()=>data.get(key)});
 let sends=0,writes=0;
 const store=broadcastStore({db:{},doc:(_,a,b)=>a+'/'+b,getDoc:async key=>snapshot(key),runTransaction:async(_,fn)=>fn({get:async key=>snapshot(key),update:(key,value)=>{writes++;data.set(key,{...data.get(key),...value})}}),serverTimestamp:()=>1,assertOwner:()=>()=>{},publicOrigin:()=>true,dispatch:async()=>{sends++}});
 const input={projectId:'exmore',versionCode:89};
 assert.deepEqual((await store('readUpdate',input)).missing,['notifications','releases']);
 await assert.rejects(store('enableUpdate',input),/Explicit production approval/);
 await store('enableUpdate',{...input,confirm:true});
 assert.deepEqual(data.get('apps/exmore').modules,['remote','content','notifications','releases']);
 assert.equal(data.get('apps/exmore').name,'ExMore');
 assert.deepEqual((await store('readUpdate',input)).missing,[]);
 await store('enableUpdate',{...input,confirm:true});assert.equal(writes,1);assert.equal(sends,0);
});
