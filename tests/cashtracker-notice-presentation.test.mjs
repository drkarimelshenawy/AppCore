import test from 'node:test';
import assert from 'node:assert/strict';
import {broadcastTarget,providerTarget,CASH_NOTICE_CAPABILITY_TOPIC} from '../dashboard/broadcast-contract.mjs';
import {broadcastStore} from '../dashboard/broadcast-store.mjs';
import {createBroadcastRunner,readBroadcast} from '../scripts/broadcast-v2.mjs';

const id='00000000-0000-4000-8000-000000000013',root='projects/appcore-2026/databases/(default)/documents';
const s=stringValue=>({stringValue}),n=value=>({integerValue:String(value)});
const fields=(project='cashtracker',audience='all',versionCode=0,presentation=undefined)=>({projectId:s(project),platform:s('android'),audience:s(audience),versionCode:n(versionCode),title:s('Fixture'),body:s('Synthetic body'),status:s('queued'),createdAt:{timestampValue:new Date(100000).toISOString()},...(presentation===undefined?{}:{presentation:s(presentation)})});
const topic=(suffix)=>'appcore_v2_cashtracker_android'+suffix;
const condition=suffix=>"'"+topic(suffix)+"' in topics && '"+CASH_NOTICE_CAPABILITY_TOPIC+"' in topics";

test('CashTracker presentation is exact, defaults legacy both, never changes unrelated apps or updates',()=>{
 for(const name of ['internal','external','both']){
  assert.equal(broadcastTarget('cashtracker','android','all',0,name).job.presentation,name);
  assert.equal(broadcastTarget('cashtracker','all','version',7,name).job.presentation,name);
  assert.throws(()=>broadcastTarget('cashtracker','web','all',0,name));
  assert.throws(()=>broadcastTarget('cashtracker','android','update',7,name));
  for(const project of ['sona3','altabloh','exmore','hatchtracker'])assert.throws(()=>broadcastTarget(project,'android','all',0,name));
 }
 for(const value of [null,'',0,'INTERNAL','toast',{},['internal']])assert.throws(()=>broadcastTarget('cashtracker','android','all',0,value));
 assert.equal(Object.hasOwn(broadcastTarget('cashtracker','android','all',0).job,'presentation'),false);
 assert.deepEqual(providerTarget('cashtracker','android','all',0),{topic:topic('_all')});
 assert.deepEqual(providerTarget('cashtracker','android','all',0,'both'),{topic:topic('_all')});
 for(const presentation of ['internal','external']){
  assert.deepEqual(providerTarget('cashtracker','android','all',0,presentation),{condition:condition('_all')});
  assert.deepEqual(providerTarget('cashtracker','android','version',7,presentation),{condition:condition('_v7')});
 }
 assert.deepEqual(providerTarget('cashtracker','android','update',7),{topic:topic('_updates')});
 assert.throws(()=>readBroadcast({...fields(),presentation:{integerValue:'1'}},100001));
 assert.throws(()=>readBroadcast(fields('hatchtracker','all',0,'internal'),100001));
 assert.throws(()=>readBroadcast(fields('cashtracker','update',7,'external'),100001));
});
test('CashTracker owner queue validates presentation, honors notifications module and requires explicit production approval',async()=>{
 let owner=true,production=true,enabled=true;const writes=[],dispatches=[];
 const api=broadcastStore({db:{},doc:(_db,...path)=>path.join('/'),collection:()=>{},query:()=>{},orderBy:()=>{},limit:()=>{},getDocs:()=>{},getDoc:async()=>({data:()=>null}),serverTimestamp:()=>'<server timestamp>',
  runTransaction:async(_db,f)=>f({get:async()=>({data:()=>({modules:enabled?['notifications']:[]})}),set:(...args)=>writes.push(args)}),
  assertOwner:()=>{if(!owner)throw Error('unauthorized');return ()=>{}},dispatch:(...args)=>dispatches.push(args),publicOrigin:()=>production,uuid:()=>id});
 const request={projectId:'cashtracker',platform:'android',audience:'all',versionCode:0,title:' Fixture ',body:' Body ',confirm:true};
 for(const p of ['internal','external','both']){
  const created=await api('queue',{...request,presentation:p});
  assert.equal(created.id,id);assert.deepEqual(writes.at(-1)[1],{projectId:'cashtracker',platform:'android',audience:'all',versionCode:0,presentation:p,title:'Fixture',body:'Body',status:'queued',createdAt:'<server timestamp>'});
 }
 await api('queue',request);assert.equal(Object.hasOwn(writes.at(-1)[1],'presentation'),false);
 await assert.rejects(api('queue',{...request,presentation:'invalid'}));
 await assert.rejects(api('queue',{...request,projectId:'exmore',presentation:'internal'}));
 await assert.rejects(api('queue',{...request,confirm:false,presentation:'external'}));
 await assert.rejects(api('queueUpdate',{...request,versionCode:7,presentation:'external'}));
 owner=false;await assert.rejects(api('queue',{...request,presentation:'internal'}));owner=true;
 production=false;await assert.rejects(api('queue',{...request,presentation:'internal'}));production=true;
 enabled=false;await assert.rejects(api('queue',{...request,presentation:'internal'}));
 assert.equal(writes.length,4);assert.equal(dispatches.length,0);
});
test('mock FCM runner claims once, condition-limits single modes, keeps data-only and legacy compatibility',async()=>{
 for(const [audience,versionCode,suffix] of [['all',0,'_all'],['version',7,'_v7']])for(const presentation of [undefined,'internal','external','both']){
  let claimed=false,sent=0;const run=createBroadcastRunner({token:'fixture',clock:()=>100001,fetchImpl:async(url,o)=>{
   if(url.endsWith('/simpleBroadcastJobs/'+id))return Response.json({name:root+'/simpleBroadcastJobs/'+id,updateTime:'revision',fields:fields('cashtracker',audience,versionCode,presentation)});
   if(url.endsWith('/apps/cashtracker'))return Response.json({name:root+'/apps/cashtracker',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
   if(url.endsWith(':commit')){if(JSON.parse(o.body).writes[0].update.fields.status.stringValue==='sending')claimed=true;return Response.json({});}
   if(url.includes('fcm.googleapis.com')){
    assert.ok(claimed);const {message}=JSON.parse(o.body);
    assert.equal(message.notification,undefined);assert.equal(message.android.ttl,presentation==='internal'?'86400s':'300s');
    if(presentation==='internal'||presentation==='external'){assert.equal(message.condition,condition(suffix));assert.equal(message.topic,undefined)}
    else{assert.equal(message.topic,topic(suffix));assert.equal(message.condition,undefined)}
    assert.deepEqual(message.data,{type:'appcore_broadcast_v2',appcoreNotificationId:id,projectId:'cashtracker',audience,versionCode:String(versionCode),title:'Fixture',body:'Synthetic body',...(presentation===undefined?{}:{presentation})});
    sent++;return Response.json({name:'projects/appcore-2026/messages/fixture'});
   }
   throw Error('Unexpected mock request '+url);
  }});
  assert.equal((await run(id)).status,'accepted_by_fcm');assert.equal(sent,1);
 }
});
