import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {broadcastTarget,providerTarget,updateNotice,updateNoticeId,matchesPublishedUpdate,updateNoticeMessage} from '../dashboard/broadcast-contract.mjs';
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
