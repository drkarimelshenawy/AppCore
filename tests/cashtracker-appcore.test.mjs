import test from 'node:test';import assert from 'node:assert/strict';
import {providerTarget,broadcastTarget} from '../dashboard/broadcast-contract.mjs';
import {createBroadcastRunner} from '../scripts/broadcast-v2.mjs';
import {identityFor} from '../dashboard/identity.mjs';
import {candidateFromRecord,cashtrackerSigner,validAsset} from '../dashboard/apk-trust.mjs';
test('CashTracker identity and signer are production scoped',()=>{
 assert.equal(identityFor('cashtracker').applicationId,'com.cashtracker.app');
 const sha='7'.repeat(64),url='https://github.com/drkarimelshenawy/CashTracker/releases/download/v1.0.2/CashTracker.apk';
 assert.equal(validAsset('cashtracker',url,123,sha),true);
 assert.equal(validAsset('cashtracker',url.replace('CashTracker','HatchTracker'),123,sha),false);
 const candidate={projectId:'cashtracker',sha256:sha,applicationId:'com.cashtracker.app',verification:'verified',url,size:123,signerSha256:cashtrackerSigner,versionCode:3,versionName:'1.0.2'};
 assert.equal(candidateFromRecord('cashtracker',sha,candidate),candidate);
 assert.throws(()=>candidateFromRecord('cashtracker',sha,{...candidate,signerSha256:'1'.repeat(64)}));
 assert.equal(providerTarget('cashtracker','android','update',3).topic,'appcore_v2_cashtracker_android_updates');
});
test('CashTracker all and version Android broadcasts stay data-only and never query Web',async()=>{
 const id='00000000-0000-4000-8000-000000000003',root='projects/appcore-2026/databases/(default)/documents',s=stringValue=>({stringValue}),n=value=>({integerValue:String(value)});
 assert.throws(()=>broadcastTarget('cashtracker','web','all',0));
 assert.throws(()=>broadcastTarget('cashtracker','android','version',0));
 for(const [platform,audience,versionCode,suffix] of [['all','all',0,'_all'],['android','version',1,'_v1']]){
  let claimed=false,sent=0;
  const run=createBroadcastRunner({token:'fixture',clock:()=>100001,fetchImpl:async(url,o)=>{
   if(url.endsWith('/simpleBroadcastJobs/'+id))return Response.json({name:root+'/simpleBroadcastJobs/'+id,updateTime:'revision',fields:{projectId:s('cashtracker'),platform:s(platform),audience:s(audience),versionCode:n(versionCode),title:s('Test'),body:s('Fixture'),status:s('queued'),createdAt:{timestampValue:new Date(100000).toISOString()}}});
   if(url.endsWith('/apps/cashtracker'))return Response.json({name:root+'/apps/cashtracker',fields:{modules:{arrayValue:{values:[s('notifications')]}}}});
   if(url.endsWith(':commit')){if(JSON.parse(o.body).writes[0].update.fields.status.stringValue==='sending')claimed=true;return Response.json({});}
   if(url.includes('fcm.googleapis.com')){assert.ok(claimed);const {message}=JSON.parse(o.body);assert.equal(message.topic,'appcore_v2_cashtracker_android'+suffix);assert.equal(message.notification,undefined);assert.deepEqual(message.data,{type:'appcore_broadcast_v2',appcoreNotificationId:id,projectId:'cashtracker',audience,versionCode:String(versionCode),title:'Test',body:'Fixture'});sent++;return Response.json({name:'projects/appcore-2026/messages/fixture'});}
   throw Error('Unexpected request '+url);
  }});
  assert.equal((await run(id)).status,'accepted_by_fcm');assert.equal(sent,1);
 }
});
