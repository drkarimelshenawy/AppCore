import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as firebase from 'firebase/firestore';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {centralReleaseStore} from '../dashboard/central-release.mjs';
import {centralNotifications} from '../dashboard/central-operations.mjs';
import {discoverReleases,inspectSelectedApk,matchAttestation,verifyWebMarker} from '../dashboard/release-sources.mjs';
import {approvedApks} from '../dashboard/verified-apks.mjs';

const ruleFile=fs.readFileSync('firestore.rules','utf8');
const owner=ruleFile.match(/request.auth.uid == '([^']+)'/)[1];
let environment, db, guest;
before(async()=>{
  environment=await initializeTestEnvironment({projectId:'demo-appcore',firestore:{rules:ruleFile}});
  db=environment.authenticatedContext(owner).firestore();
  guest=environment.authenticatedContext('visitor').firestore();
  await environment.withSecurityRulesDisabled(async c=>{
    const seed=c.firestore();
    await firebase.setDoc(firebase.doc(seed,'apps','exmore'),{modules:['notifications']});
  });
});
after(async()=>environment?.cleanup());
const deps = () => ({...firebase,db,assertOwner:()=>()=>{}});
const asset=approvedApks[0], policy={mode:'deadline',mandatoryAt:Date.now()+3600000,minimumVersion:62000,stopped:false};
const input={app:'sona3',platform:'android',channel:'pilot',versionCode:asset.versionCode,url:asset.url,policy,confirm:true,expectedRevision:0};

test('pilot draft → publish → read → stop, protects revision and public access',async()=>{
  const service=centralReleaseStore({...deps(),publicOrigin:()=>false});
  await service('prepare',input);
  assert.equal(await service('read',input),null);
  assert.equal((await service('readDraft',input)).state,'prepared');
  await service('publish',input);
  await assertFails(firebase.getDoc(firebase.doc(guest,'simpleReleases','sona3_android_pilot')));
  await assertFails(firebase.setDoc(firebase.doc(guest,'simpleDeviceAliases','sona3','items','installation:example'),{name:'Fake',updatedAt:firebase.serverTimestamp()}));
  assert.equal((await service('read',input)).mode,'deadline');
  await assert.rejects(service('publish',input),/Revision conflict/);
  await assert.rejects(service('publish',{...input,channel:'production'}),/not permitted/);
  await service('publish',{...input,expectedRevision:1,policy:{mode:'optional',minimumVersion:0,stopped:true}});
  assert.equal((await service('read',input)).stopped,true);
  const legitimate=(await firebase.getDoc(firebase.doc(db,'simpleReleases','sona3_android_pilot'))).data();
  await assertFails(firebase.setDoc(firebase.doc(db,'simpleReleases','sona3_android_pilot'),{...legitimate,revision:3,sha256:'a'.repeat(64),updatedAt:firebase.serverTimestamp()}));
});

test('Web publication checks the exact deployed version again',async()=>{
  let code=17;
  const service=centralReleaseStore({...deps(),publicOrigin:()=>false,webVerifier:async()=>({versionCode:code,versionName:'1.7',url:'https://sona3.pages.dev/version.json'})});
  const web={...input,platform:'web',versionCode:17,policy:{mode:'silent',minimumVersion:0,stopped:false}};
  await service('prepare',web);
  code=18;
  await assert.rejects(service('publish',web),/version changed/);
  code=17;
  assert.equal((await service('publish',web)).mode,'silent');
});

test('request and receipt survive concurrency and unknown dispatch without any real send',async()=>{
  let calls=0;
  const service=centralNotifications({...deps(),dispatch:async()=>{calls++;throw Error('reply lost')}});
  const notice={app:'exmore',platform:'android',target:'test',confirm:true,title:'Fixture',body:'Emulator only'};
  const ids=await Promise.all([service.submit(notice),service.submit(notice)]);
  assert.equal(ids[0],ids[1]);assert.equal(calls,1);
  await assert.rejects(service.submit({...notice,body:'Different'}),/pending/);
  const reopened=centralNotifications({...deps(),dispatch:async()=>{calls++;return 'a'.repeat(40)}});
  assert.equal((await reopened.list())[0].phase,'uncertain');
  await reopened.run(ids[0]);assert.equal(calls,1);
  await reopened.cancel(ids[0]);
  assert.equal((await reopened.list())[0].providerStatus,'cancelled');
  const next=await reopened.submit({...notice,body:'New'});
  assert.notEqual(next,ids[0]);assert.equal(calls,2);
  await assertFails(firebase.getDoc(firebase.doc(guest,'simpleOperations',next)));
});

test('signed release discovery rejects other hosts and marker rejects HTML fallback',async()=>{
  const candidates=await discoverReleases('sona3',async()=>new Response(JSON.stringify([{tag_name:asset.tag,assets:[
    {name:asset.url.split('/').at(-1),state:'uploaded',browser_download_url:asset.url,size:asset.size,digest:'sha256:'+asset.sha256},
    {name:'spoof.apk',state:'uploaded',browser_download_url:'https://example.com/spoof.apk'}
  ]}])));
  assert.equal(candidates.length,1);
  assert.equal(matchAttestation(candidates[0],approvedApks),asset);
  await assert.rejects(verifyWebMarker('sona3',async()=>new Response('<html/>',{headers:{'Content-Type':'text/html'}})));
  assert.equal((await verifyWebMarker('sona3',async()=>Response.json({schemaVersion:2,projectId:'sona3',platform:'web',versionCode:7,versionName:'1.7'}))).versionCode,7);
});

test('file matcher accepts the independently checked release and rejects tampering',{skip:!process.env.APPCORE_SIGNED_APK},async()=>{
  const bytes=fs.readFileSync(process.env.APPCORE_SIGNED_APK);
  assert.equal(await inspectSelectedApk(new File([bytes],'signed.apk'),approvedApks),asset);
  bytes[bytes.length-70]^=1;
  await assert.rejects(inspectSelectedApk(new File([bytes],'signed.apk'),approvedApks),/does not match/);
});

test('confirmed busy response allows resume of the same operation only',async()=>{
  let calls=0;
  const service=centralNotifications({...deps(),dispatch:async()=>{
    calls++;
    if(calls===1)throw Object.assign(Error('busy before write'),{safeToRetry:true});
    return 'b'.repeat(40);
  }});
  const current=(await service.list())[0];
  await service.cancel(current.id);
  const id=await service.submit({app:'exmore',platform:'android',target:'test',confirm:true,title:'Busy fixture',body:'Resume test'});
  assert.equal((await service.list())[0].phase,'queued');
  await Promise.all([service.run(id),service.run(id)]);
  assert.equal(calls,2);
  assert.equal((await service.list())[0].phase,'dispatched');
});

test('v2 clients fail open for local access and honor the Web activation capability',async()=>{
  const {resolveReleasePolicy}=await import('../sdk/web/release-policy-v2.mjs');
  const f={};
  for(const [k,v] of Object.entries({schemaVersion:2,projectId:'sona3',platform:'web',channel:'production',state:'published',
    versionCode:7,versionName:'1.7',mode:'silent',minimumVersion:0,availableAt:0,mandatoryAt:0,stopped:false}))
    f[k]=typeof v==='string'?{stringValue:v}:typeof v==='number'?{integerValue:String(v)}:{booleanValue:v};
  const fetchImpl=async()=>Response.json({fields:f});
  assert.equal((await resolveReleasePolicy('sona3','web',6,{fetchImpl})).state,'client-update-required');
  assert.equal((await resolveReleasePolicy('sona3','web',6,{fetchImpl,capabilities:['safe-web-activation-v2']})).state,'activate-web');
  assert.deepEqual(await resolveReleasePolicy('sona3','web',6,{fetchImpl:async()=>{throw Error('offline')}}),{state:'unavailable',localAccess:true});
});

test('dynamic attestation is trusted only from privileged runner and matches every release field',async()=>{
  const sha='b'.repeat(64),signer='c'.repeat(64),key='exmore_'+sha;
  const att={schemaVersion:2,projectId:'exmore',applicationId:'com.exmore.app',versionCode:900,versionName:'9.0',
    url:'https://github.com/drkarimelshenawy/todo-shift-android/releases/download/v9/signed.apk',sha256:sha,signerSha256:signer,size:120,verification:'verified'};
  const ref=firebase.doc(db,'simpleApkAttestations',key);
  await assertFails(firebase.setDoc(ref,att));
  await assertFails(firebase.setDoc(firebase.doc(db,'simpleApkTrust','exmore'),{applicationId:att.applicationId,signerSha256:signer}));
  const service=centralReleaseStore({...deps(),publicOrigin:()=>false});
  const request={app:'exmore',platform:'android',channel:'pilot',versionCode:att.versionCode,url:att.url,sha256:sha,policy:{mode:'optional',minimumVersion:0,stopped:false},confirm:true,expectedRevision:0};
  await assert.rejects(service('publish',request),/Verified release/);
  await assert.rejects(service('publish',{...request,policy:{mode:'scheduled',availableAt:Date.now()+3600000,minimumVersion:0,stopped:false}}),/ExMore SIMPLE/);
  await assert.rejects(service('publish',{...request,policy:{mode:'required',minimumVersion:0,stopped:false}}),/ExMore SIMPLE/);
  await environment.withSecurityRulesDisabled(async c=>firebase.setDoc(firebase.doc(c.firestore(),'simpleApkAttestations',key),att));
  await assertFails(firebase.getDoc(firebase.doc(guest,'simpleApkAttestations',key)));
  const published=await service('publish',request);
  assert.equal(published.sha256,sha);
  const live=firebase.doc(db,'simpleReleases','exmore_android_pilot');
  const saved=(await firebase.getDoc(live)).data();
  await assertFails(firebase.setDoc(live,{...saved,revision:2,signerSha256:'d'.repeat(64),updatedAt:firebase.serverTimestamp()}));
  await assertFails(firebase.setDoc(live,{...saved,revision:2,size:999,updatedAt:firebase.serverTimestamp()}));
});

test('capability report is advisory, scoped to linked anonymous installation and never readable publicly',async()=>{
  const uid='test-capability-installation', client=environment.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore();
  const ref=firebase.doc(client,'simpleCapabilityReports','exmore_android','items',uid);
  const report={schemaVersion:2,projectId:'exmore',platform:'android',versionCode:81,capabilities:['registration-v2'],reportedAt:firebase.serverTimestamp()};
  await assertFails(firebase.setDoc(ref,report));
  await environment.withSecurityRulesDisabled(async c=>firebase.setDoc(firebase.doc(c.firestore(),'registeredDevices','exmore','items',uid),{platform:'android',versionCode:81,lastSeen:firebase.serverTimestamp()}));
  await assertFails(firebase.setDoc(ref,{...report,capabilities:['unknown']}));
  await assertFails(firebase.setDoc(ref,{...report,capabilities:['safe-web-activation-v2']}));
  await firebase.setDoc(ref,report);
  await assertFails(firebase.getDoc(ref));
  assert.equal((await firebase.getDoc(firebase.doc(db,'simpleCapabilityReports','exmore_android','items',uid))).data().versionCode,81);
  await assertFails(firebase.setDoc(ref,report)); // hourly throttle
});

test('maintenance receipt survives concurrent sessions and is completed only after matching workflow status',async()=>{
 const {maintenanceOperations}=await import('../dashboard/maintenance-operations.mjs');
 let calls=0,receipt='f'.repeat(40),completed=false;
 const deps2={...deps(),dispatch:async()=>{calls++;return receipt},status:async commit=>({commit,status:completed?'completed':'in_progress',conclusion:completed?'success':null})};
 const service=maintenanceOperations(deps2);
 const [a,b]=await Promise.all([service.submit('health',true),service.submit('health',true)]);
 assert.equal(a,b);assert.equal(calls,1);
 await assert.rejects(service.submit('analytics',true),/pending/);
 assert.equal((await service.refresh(a)).phase,'dispatched');
 completed=true;assert.equal((await service.refresh(a)).phase,'completed');
 const next=await service.submit('analytics',true);assert.notEqual(a,next);
 await assertFails(firebase.getDoc(firebase.doc(guest,'simpleMaintenanceOperations',next)));
});

test('central distribution accepts an attested project-specific APK only, never a v1 publication',async()=>{
 const {centralAsset}=await import('../dashboard/apk-trust.mjs');
 const sha='e'.repeat(64),key='sona3_'+sha,spec=centralAsset('sona3',sha);
 const record={schemaVersion:2,projectId:'sona3',applicationId:'com.sona3.app',versionCode:62008,versionName:'6.2.7',url:spec.url,sha256:sha,signerSha256:asset.signerSha256,size:120,verification:'verified'};
 const request={projectId:'sona3',url:spec.url,sha256:sha,size:120,releaseId:123,assetId:456,status:'queued',createdAt:firebase.serverTimestamp()};
 await firebase.setDoc(firebase.doc(db,'simpleApkRequests',key),request);
 await assertFails(firebase.getDoc(firebase.doc(guest,'simpleApkRequests',key)));
 await assertFails(firebase.setDoc(firebase.doc(db,'simpleApkAttestations',key),record));
 const service=centralReleaseStore({...deps(),publicOrigin:()=>true});
 const input={app:'sona3',platform:'android',channel:'production',url:spec.url,versionCode:62008,sha256:sha,policy:{mode:'optional',minimumVersion:0,stopped:false},expectedRevision:0,confirm:true};
 await assert.rejects(service('publish',input),/Verified release/);
 await environment.withSecurityRulesDisabled(async c=>firebase.setDoc(firebase.doc(c.firestore(),'simpleApkAttestations',key),record));
 await assert.rejects(service('publish',{...input,legacy:true}),/Legacy channel/);
 assert.equal((await service('publish',input)).url,spec.url);
 assert.equal((await firebase.getDocs(firebase.query(firebase.collection(db,'simpleApkRequests'),firebase.where('projectId','==','sona3'),firebase.limit(50)))).size,1);
});

test('release messages are bilingual, bounded and backward-compatible',async()=>{
 const {normalizePresentation,localizedPresentation}=await import('../dashboard/release-presentation.mjs');
 assert.throws(()=>normalizePresentation({titleAr:'x'.repeat(101)}));
 assert.equal(localizedPresentation({notes:'عربي'},'ar').title,'إصدار جديد متاح');
 const service=centralReleaseStore({...deps(),publicOrigin:()=>false});
 const ref=firebase.doc(db,'simpleReleases','sona3_android_pilot'),prior=(await firebase.getDoc(ref)).data();
 const result=await service('publish',{...input,expectedRevision:prior.revision,presentation:{titleAr:'إصدار أحدث',titleEn:'New build',messageEn:'Improvements',notesEn:'Fixes'}});
 assert.equal(result.titleAr,'إصدار أحدث');assert.equal(localizedPresentation(result,'en').notes,'Fixes');
 await assertFails(firebase.setDoc(ref,{...(await firebase.getDoc(ref)).data(),revision:result.revision+1,titleAr:'x'.repeat(101),updatedAt:firebase.serverTimestamp()}));
});

test('general broadcast is denied without verified capabilities, and all platforms require both',async()=>{
 const service=centralNotifications({...deps(),dispatch:async(op)=>{assert.equal(op,'broadcast');return 'a'.repeat(40)}});
 const target={app:'sona3',platform:'all',audience:'all',versionCode:0,title:'General fixture',body:'Emulator only',confirm:true};
 await environment.withSecurityRulesDisabled(async c=>{
  const store=c.firestore();await firebase.setDoc(firebase.doc(store,'apps','sona3'),{modules:['notifications']});
  const lock=await firebase.getDoc(firebase.doc(store,'simpleOperationLocks','notification'));
  if(lock.exists()){const id=lock.data().operationId,op=(await firebase.getDoc(firebase.doc(store,'simpleOperations',id))).data();await firebase.updateDoc(firebase.doc(store,op.jobCollection,id),{status:'cancelled'});}
 });
 await assert.rejects(service.submit(target),/not available/);
 const cap={state:'verified',broadcastV2:true,versionTargetingV2:true};
 await assertFails(firebase.setDoc(firebase.doc(db,'simpleTrustedCapabilities','sona3_android'),cap));
 await environment.withSecurityRulesDisabled(async c=>firebase.setDoc(firebase.doc(c.firestore(),'simpleTrustedCapabilities','sona3_android'),cap));
 await assert.rejects(service.submit(target),/not available/);
 await environment.withSecurityRulesDisabled(async c=>firebase.setDoc(firebase.doc(c.firestore(),'simpleTrustedCapabilities','sona3_web'),cap));
 const id=await service.submit(target);
 const job=(await firebase.getDoc(firebase.doc(db,'simpleBroadcastJobs',id))).data();
 assert.equal(job.platform,'all');assert.equal(job.audience,'all');
 await service.cancel(id);
});

test('ExMore registers without push consent; subscription is linked and owner-only',async()=>{
 const uid='exmore-simple-test',other='exmore-other-test';
 const client=environment.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore();
 const outsider=environment.authenticatedContext(other,{firebase:{sign_in_provider:'anonymous'}}).firestore();
 const reg=firebase.doc(client,'registeredDevices','exmore','items',uid);
 const sub=firebase.doc(client,'exmorePushSubscriptions',uid);
 const push={token:'synthetic-exmore-token-12345678',updatedAt:firebase.serverTimestamp()};
 await assertFails(firebase.setDoc(sub,push));
 await firebase.setDoc(reg,{platform:'android',versionCode:84,lastSeen:firebase.serverTimestamp()});
 await assertFails(firebase.setDoc(firebase.doc(outsider,'exmorePushSubscriptions',uid),push));
 await firebase.setDoc(sub,push);
 await assertFails(firebase.getDoc(sub));
 await assertFails(firebase.getDoc(firebase.doc(guest,'exmorePushSubscriptions',uid)));
 assert.equal((await firebase.getDoc(firebase.doc(db,'exmorePushSubscriptions',uid))).exists(),true);
 await firebase.deleteDoc(sub);
 assert.equal((await firebase.getDoc(firebase.doc(db,'registeredDevices','exmore','items',uid))).exists(),true);
 await firebase.deleteDoc(reg);
});
