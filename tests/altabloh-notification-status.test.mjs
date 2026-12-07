import test from 'node:test';
import assert from 'node:assert/strict';
import {broadcastStore} from '../dashboard/broadcast-store.mjs';
import {ALTABLOH_NATIVE_NOTICE_TOPIC,altablohAndroidMessages,createBroadcastRunner} from '../scripts/broadcast-v2.mjs';
const id='9de78be7-acae-479e-a2b5-167f5168b772';
const projectId='altabloh', root='projects/appcore-2026/databases/(default)/documents';
const s=stringValue=>({stringValue});
const fieldKey='simpleBroadcastJobs/'+id;
test('owner draft reuses one stored UUID, detects conflicting approval, reads exactly that job from server',async()=>{
 const docs=new Map([['apps/3al-tabloh',{modules:['notifications']}]]);
 const snap=k=>({data:()=>docs.get(k),exists:()=>docs.has(k)});let reads=0,dispatches=0;
 const store=broadcastStore({db:null,doc:(_,a,b)=>a+'/'+b,getDoc:async k=>snap(k),getFreshDoc:async k=>{reads++;assert.equal(k,fieldKey);return snap(k)},
 runTransaction:async(_,fn)=>fn({get:async k=>snap(k),set:(k,v)=>docs.set(k,v)}),serverTimestamp:()=>1,assertOwner:()=>()=>{},
 dispatch:async()=>{dispatches++;return 'run'},publicOrigin:()=>true});
 const req={projectId,platform:'android',audience:'all',versionCode:0,title:'Test',body:'One intention',requestId:id,confirm:true};
 assert.deepEqual(await store('queue',req),{id,status:'queued',existing:false});
 assert.deepEqual(await store('queue',req),{id,status:'queued',existing:true});
 await assert.rejects(()=>store('queue',{...req,title:'A different approval'}),/another approval/);
 docs.get(fieldKey).status='accepted_by_fcm';
 assert.equal((await store('queue',req)).status,'accepted_by_fcm');
 assert.equal((await store('read',{projectId,id})).status,'accepted_by_fcm');
 await assert.rejects(()=>store('read',{projectId:'exmore',id}),/not available/);
 await assert.rejects(()=>store('send',{projectId,id,confirm:true}),/Not queued/);
 assert.equal(reads,2);assert.equal(dispatches,0);assert.equal(docs.size,2);
});
test('upgraded Android and legacy deliveries retain independent, disjoint wire contracts',()=>{
 for(const [audience,versionCode,scope] of [['all',0,'all'],['version',1000901,'v1000901']]){
  const [modern,legacy]=altablohAndroidMessages(id,{audience,versionCode,title:'Hello',body:'World'});
  const source="('appcore_v2_altabloh_android_"+scope+"' in topics)";
  const group="('"+ALTABLOH_NATIVE_NOTICE_TOPIC+"' in topics)";
  assert.equal(modern.condition,source+' && '+group);assert.equal(legacy.condition,source+' && !'+group);
  assert.equal(modern.notification,undefined);assert.equal(modern.android.priority,'HIGH');
  assert.equal(modern.data.type,'appcore_general_v2');assert.equal(modern.data.notificationId,id);assert.equal(modern.data.appcoreNotificationId,id);
  assert.equal(legacy.android.notification.tag,id);assert.equal(legacy.notification.title,'Hello');
 }
});
function runnerFixture({platform='all',replies=[]}={}){
 let claims=0,status='queued',last=null;
 const sent=[],now=Date.parse('2026-12-07T00:00:00Z'),mkname=p=>root+'/'+p;
 const installs='universalInstallations/altabloh_web/items/';
 const active={schemaVersion:{integerValue:'2'},projectId:s('altabloh'),platform:s('web'),broadcastConsent:{booleanValue:true},pushEnabled:{booleanValue:true},versionCode:{integerValue:'1000901'},lastSeen:{timestampValue:new Date(now).toISOString()}};
 const jfields=()=>({projectId:s(projectId),platform:s(platform),audience:s('all'),versionCode:{integerValue:'0'},title:s('One'),body:s('Message'),status:s(status),createdAt:{timestampValue:new Date(now).toISOString()}});
 const dbDoc=(p,fields)=>Response.json({name:mkname(p),fields,updateTime:'precondition'});
 const fetchImpl=async(url,opts)=>{
  if(url.endsWith('/'+fieldKey))return dbDoc(fieldKey,jfields());
  if(url.endsWith('/apps/3al-tabloh'))return dbDoc('apps/3al-tabloh',{modules:{arrayValue:{values:[s('notifications')]}}});
  if(url.endsWith('/universalInstallations/altabloh_web:runQuery'))return Response.json(['one','two'].map(k=>({document:{name:mkname(installs+k),fields:active}})));
  for(const k of ['one','two']){
   if(url.endsWith('/'+installs+k))return dbDoc(installs+k,active);
   if(url.endsWith('/webPushSubscriptions/'+k))return dbDoc('webPushSubscriptions/'+k,{token:s('EXAMPLE_SAME_TOKEN_WEB_ONLY')});
  }
  if(url.endsWith('/documents:commit')){
   const op=JSON.parse(opts.body).writes[0];last=op.update.fields;
   if(last.status.stringValue==='sending'){assert.deepEqual(op.currentDocument,{updateTime:'precondition'});claims++}
   status=last.status.stringValue;return Response.json({});
  }
  if(url.endsWith('/messages:send')){
   const i=sent.push(JSON.parse(opts.body).message)-1;
   return replies[i]&&replies[i]!==200?Response.json({}, {status:replies[i]}):Response.json({name:'projects/appcore-2026/messages/m'+i});
  }
  assert.fail('Unexpected path '+url);
 };
 return {runner:createBroadcastRunner({token:'fixture',clock:()=>now,fetchImpl}),sent,claims:()=>claims,last:()=>last};
}
test('all-platform single job reports FCM acceptance; duplicate Web tokens/second runner do not resend',async()=>{
 const h=runnerFixture();assert.equal((await h.runner(id)).status,'accepted_by_fcm');
 assert.equal(h.claims(),1);assert.equal(h.sent.length,3);
 assert.ok(h.sent[0].condition);assert.ok(h.sent[1].condition);assert.equal(h.sent[2].token,'EXAMPLE_SAME_TOKEN_WEB_ONLY');
 assert.equal(h.sent[2].data.appcoreNotificationId,id);assert.equal(h.sent[2].webpush.notification.tag,id);assert.equal(h.sent[2].webpush.notification.icon,'https://al-tabloh.web.app/assets/logo-round.png');
 assert.equal(h.last().webAccepted.integerValue,'1');assert.equal(h.last().androidAcceptedRequests.integerValue,'2');
 await assert.rejects(()=>h.runner(id),/Invalid or expired/);assert.equal(h.sent.length,3);
});
test('record true provider rejection, partial acceptance, and uncertainty without retrying',async()=>{
 for(const [replies,expected] of [[[400,403],'failed_by_fcm'],[[200,400],'partially_accepted'],[[200,503],'unknown_or_failed']]){
  const h=runnerFixture({platform:'android',replies});
  await assert.rejects(()=>h.runner(id),/never auto-resend/);
  assert.equal(h.last().status.stringValue,expected);
  const n=h.sent.length;await assert.rejects(()=>h.runner(id),/Invalid or expired/);assert.equal(h.sent.length,n);
 }
});
