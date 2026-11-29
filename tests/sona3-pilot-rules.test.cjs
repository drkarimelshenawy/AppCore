const {test,before,after}=require('node:test');
const {readFileSync}=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,getDoc,serverTimestamp}=require('firebase/firestore');
const rules=readFileSync('firestore.rules','utf8');
const owner=rules.match(/request.auth.uid == '([^']+)'/)[1];
let env;
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-appcore',firestore:{rules}});});
after(async()=>env?.cleanup());

test('Sona3 owner has platform-specific pilot write, production denied',async()=>{
 const admin=env.authenticatedContext(owner).firestore();
 const publicClient=env.unauthenticatedContext().firestore();
 const build=(platform,revision=1)=>({schemaVersion:1,projectId:'sona3',platform,revision,
  expiresAt:Date.now()+600000,maintenance:true,flags:{service_notice:true}});
 for(const platform of ['web','android']){
  const key='sona3_'+platform;
  await assertFails(setDoc(doc(publicClient,'pilotConfigs',key),build(platform)));
  await assertFails(setDoc(doc(admin,'publicConfigs',key),build(platform)));
  await assertFails(setDoc(doc(admin,'pilotConfigs',key),build(platform==='web'?'android':'web')));
  await assertSucceeds(setDoc(doc(admin,'pilotConfigs',key),build(platform)));
  await assertSucceeds(getDoc(doc(publicClient,'pilotConfigs',key)));
  await assertFails(setDoc(doc(admin,'pilotConfigs',key),build(platform)));
 }
 await assertSucceeds(setDoc(doc(admin,'controlAudit','sona3-pilot-fixture'),{
  appId:'sona3',action:'pilot.config.publish',createdAt:serverTimestamp()
 }));
 await assertFails(setDoc(doc(admin,'controlAudit','sona3-production-fixture'),{
  appId:'sona3',action:'config.publish',createdAt:serverTimestamp()
 }));
});

test('Sona3 owner manual installation record cannot switch project or platform',async()=>{
 const admin=env.authenticatedContext(owner).firestore();
 const guest=env.authenticatedContext('guest').firestore();
 const path=['deviceRegistry','sona3','devices','11111111-1111-4111-8111-111111111111'];
 const data=platform=>({projectId:'sona3',platform,versionCode:62001,lastSeen:serverTimestamp(),source:'manual-test'});
 await assertFails(setDoc(doc(guest,...path),data('web')));
 await assertFails(setDoc(doc(admin,...path),{...data('web'),projectId:'exmore'}));
 await assertSucceeds(setDoc(doc(admin,...path),data('web')));
 await assertFails(setDoc(doc(admin,...path),data('android')));
 await assertFails(getDoc(doc(guest,...path)));
});

test('Sona3 pairing creates only as owner, then queues an existing device heartbeat',async()=>{
 const admin=env.authenticatedContext(owner).firestore();
 const guest=env.unauthenticatedContext().firestore();
 const token='c'.repeat(64);
 const path=['pairedDevices','sona3','items',token];
 const data={platform:'android',versionCode:0,lastSeen:serverTimestamp()};
 await assertFails(setDoc(doc(guest,...path),data));
 await assertSucceeds(setDoc(doc(admin,...path),data));
 const {updateDoc}=require('firebase/firestore');
 await assertFails(getDoc(doc(guest,...path)));
 await assertFails(updateDoc(doc(guest,...path),{platform:'web',versionCode:62001,lastSeen:serverTimestamp()}));
 await assertSucceeds(updateDoc(doc(guest,...path),{versionCode:62001,lastSeen:serverTimestamp()}));
 await assertFails(updateDoc(doc(guest,...path),{versionCode:62002,lastSeen:serverTimestamp()}));
});

test('Sona3 push and telemetry require the existing capability and reject payloads',async()=>{
 const {updateDoc}=require('firebase/firestore');
 const admin=env.authenticatedContext(owner).firestore();
 const guest=env.unauthenticatedContext().firestore();
 const key='d'.repeat(64),path=['pairedDevices','sona3','items',key];
 const metrics={launches:1,errors:0,nativeCrashes:0,startupBucket:2};
 const pushToken='test-token-for-isolated-emulator-only';
 await assertSucceeds(setDoc(doc(admin,...path),{platform:'web',versionCode:0,lastSeen:serverTimestamp()}));
 await assertFails(updateDoc(doc(guest,'pairedDevices','sona3','items','e'.repeat(64)),{pushToken,pushUpdatedAt:serverTimestamp()}));
 await assertFails(updateDoc(doc(guest,...path),{pushToken,pushUpdatedAt:serverTimestamp(),platform:'android'}));
 await assertSucceeds(updateDoc(doc(guest,...path),{pushToken,pushUpdatedAt:serverTimestamp()}));
 await assertFails(updateDoc(doc(guest,...path),{pushToken,pushUpdatedAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(doc(guest,...path),{pushToken:'',pushUpdatedAt:serverTimestamp()}));
 await assertFails(updateDoc(doc(guest,...path),{metrics:{...metrics,user:'fixture'},metricsAt:serverTimestamp()}));
 await assertSucceeds(updateDoc(doc(guest,...path),{metrics,metricsAt:serverTimestamp()}));
 await assertFails(updateDoc(doc(guest,...path),{metrics,metricsAt:serverTimestamp()}));
 await assertFails(getDoc(doc(guest,...path)));
});

test('general Sona3 notice requires owner, existing device and bounded text',async()=>{
 const admin=env.authenticatedContext(owner).firestore(),guest=env.unauthenticatedContext().firestore();
 const pair='f'.repeat(64);
 await assertSucceeds(setDoc(doc(admin,'pairedDevices','sona3','items',pair),{platform:'web',versionCode:0,lastSeen:serverTimestamp()}));
 const target=doc(admin,'webPushJobs','22222222-2222-4222-8222-222222222222');
 const shape=()=>({appId:'sona3',pairing:pair,title:'Notice',body:'General public service message',status:'queued',createdAt:serverTimestamp()});
 await assertFails(setDoc(doc(guest,'webPushJobs',target.id),shape()));
 await assertFails(setDoc(target,{...shape(),body:'x'.repeat(401)}));
 await assertFails(setDoc(target,{...shape(),patient:'not allowed'}));
 await assertSucceeds(setDoc(target,shape()));
});

test('automatic Sona3 registration is self-anonymous, rate-limited and owner-readable only',async()=>{
 const {updateDoc}=require('firebase/firestore');
 const uid='sona3AutoFixture',context=env.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore(),admin=env.authenticatedContext(owner).firestore(),guest=env.unauthenticatedContext().firestore();
 const data=()=>({platform:'android',versionCode:62007,pushToken:'fixture-token-1234567890',lastSeen:serverTimestamp()});
 await assertFails(setDoc(doc(guest,'sona3Installations',uid),data()));
 await assertFails(setDoc(doc(context,'sona3Installations','another'),data()));
 await assertFails(setDoc(doc(context,'sona3Installations',uid),{...data(),caseId:'forbidden'}));
 await assertSucceeds(setDoc(doc(context,'sona3Installations',uid),data()));
 await assertFails(getDoc(doc(context,'sona3Installations',uid)));
 await assertSucceeds(getDoc(doc(admin,'sona3Installations',uid)));
 await assertFails(setDoc(doc(context,'sona3Installations',uid),data()));
 await assertFails(updateDoc(doc(context,'sona3Installations',uid),{platform:'web',versionCode:62008,lastSeen:serverTimestamp()}));
 await assertSucceeds(updateDoc(doc(context,'sona3Installations',uid),{versionCode:62008,lastSeen:serverTimestamp()}));
 const job=()=>({appId:'sona3',installation:uid,title:'Update',body:'General notice',status:'queued',createdAt:serverTimestamp()});
 await assertFails(setDoc(doc(context,'webPushJobs','33333333-3333-4333-8333-333333333333'),job()));
 await assertSucceeds(setDoc(doc(admin,'webPushJobs','33333333-3333-4333-8333-333333333333'),job()));
});
