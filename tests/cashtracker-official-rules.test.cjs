const {test,before,after}=require('node:test');const fs=require('node:fs');const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');const {doc,getDoc,setDoc,deleteDoc,serverTimestamp}=require('firebase/firestore');let env;const rules=fs.readFileSync('firestore.rules','utf8'),owner=rules.match(/request.auth.uid == '([^']+)'/)[1];before(async()=>{env=await initializeTestEnvironment({projectId:'demo-appcore',firestore:{rules}})});after(async()=>env?.cleanup());
test('official CashTracker: owner-only delivery, approved signer and immutable build',async()=>{
 const admin=env.authenticatedContext(owner).firestore(),anon=env.authenticatedContext('ct-official',{firebase:{sign_in_provider:'anonymous'}}).firestore(),guest=env.unauthenticatedContext().firestore();
 const uid='ct-official',sha='d'.repeat(64),signer='ac23771d589349972ed73c37fe3793c5c22b57484d5d1dfbf3c18ab963827349',url='https://github.com/drkarimelshenawy/CashTracker/releases/download/v1.0.0/CashTracker-1.0.0.apk';
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  await setDoc(doc(db,'apps','cashtracker'),{modules:['notifications','releases']});
  await setDoc(doc(db,'simpleApkAttestations','cashtracker_'+sha),{projectId:'cashtracker',applicationId:'com.cashtracker.app',sha256:sha,signerSha256:signer,verification:'verified',url,size:100,versionCode:1,versionName:'1.0.0'});
 });
 await assertFails(setDoc(doc(anon,'registeredDevices','cashtracker','items','not-self'),{platform:'android',versionCode:1,lastSeen:serverTimestamp()}));
 await assertFails(setDoc(doc(anon,'registeredDevices','cashtracker','items',uid),{platform:'android',versionCode:1,lastSeen:serverTimestamp(),customer:'forbidden'}));
 await assertSucceeds(setDoc(doc(anon,'registeredDevices','cashtracker','items',uid),{platform:'android',versionCode:1,lastSeen:serverTimestamp()}));
 await assertSucceeds(setDoc(doc(anon,'cashtrackerPushSubscriptions',uid),{platform:'android',versionCode:1,token:'synthetic-token-for-rules-only',updatedAt:serverTimestamp()}));
 await assertFails(getDoc(doc(anon,'cashtrackerPushSubscriptions',uid)));
 await assertSucceeds(getDoc(doc(admin,'cashtrackerPushSubscriptions',uid)));
 const job={appId:'cashtracker',installation:uid,title:'Synthetic',body:'Only emulator',status:'queued',createdAt:serverTimestamp()};
 const single=db=>doc(db,'webPushJobs','cf000000-0000-4000-8000-000000000001');
 await assertFails(setDoc(single(anon),job));await assertFails(setDoc(single(admin),{...job,installation:'missing'}));await assertSucceeds(setDoc(single(admin),job));
 const broad=db=>doc(db,'simpleBroadcastJobs','cf000000-0000-4000-8000-000000000002'),broadcast={projectId:'cashtracker',platform:'android',audience:'version',versionCode:1,title:'Synthetic',body:'Only emulator',status:'queued',createdAt:serverTimestamp()};
 await assertFails(setDoc(broad(anon),broadcast));await assertFails(setDoc(broad(admin),{...broadcast,platform:'web'}));await assertSucceeds(setDoc(broad(admin),broadcast));
 const release=db=>doc(db,'simpleReleases','cashtracker_android_production'),policy={schemaVersion:2,projectId:'cashtracker',platform:'android',channel:'production',revision:1,state:'published',versionCode:1,versionName:'1.0.0',url,sha256:sha,signerSha256:signer,size:100,mode:'optional',minimumVersion:0,availableAt:0,mandatoryAt:0,stopped:false,notes:'Synthetic',updatedAt:serverTimestamp()};
 await assertSucceeds(getDoc(release(guest)));await assertFails(setDoc(release(anon),policy));await assertFails(setDoc(release(admin),{...policy,mode:'required'}));await assertFails(setDoc(release(admin),{...policy,signerSha256:'a'.repeat(64)}));await assertSucceeds(setDoc(release(admin),policy));await assertSucceeds(getDoc(release(guest)));
 await assertFails(setDoc(release(admin),{...policy,revision:2,sha256:'e'.repeat(64)}));await assertSucceeds(setDoc(release(admin),{...policy,revision:2,stopped:true,updatedAt:serverTimestamp()}));
});

test('CashTracker presentation is owner-only, scoped to ordinary Android jobs and immutable',async()=>{
 const admin=env.authenticatedContext(owner).firestore(),anon=env.authenticatedContext('ct-presentation-fixture',{firebase:{sign_in_provider:'anonymous'}}).firestore();
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();for(const app of ['cashtracker','exmore','hatchtracker','sona3','3al-tabloh'])await setDoc(doc(db,'apps',app),{modules:['notifications','releases']});});
 let counter=100;
 const payload={projectId:'cashtracker',platform:'android',audience:'all',versionCode:0,title:'Synthetic',body:'Not sent',status:'queued',createdAt:serverTimestamp()};
 const next=db=>doc(db,'simpleBroadcastJobs','cf000000-0000-4000-8000-'+String(counter++).padStart(12,'0'));
 for(const presentation of ['both','internal','external']){
  await assertSucceeds(setDoc(next(admin),{...payload,presentation}));
  await assertSucceeds(setDoc(next(admin),{...payload,platform:'all',audience:'version',versionCode:7,presentation}));
  await assertFails(setDoc(next(anon),{...payload,presentation}));
  await assertFails(setDoc(next(admin),{...payload,platform:'web',presentation}));
  await assertFails(setDoc(next(admin),{...payload,audience:'update',versionCode:7,presentation}));
  for(const projectId of ['exmore','hatchtracker','sona3','altabloh'])await assertFails(setDoc(next(admin),{...payload,projectId,presentation}));
 }
 await assertSucceeds(setDoc(next(admin),payload));
 for(const presentation of ['',null,'toast',7,['both'],{value:'internal'}])await assertFails(setDoc(next(admin),{...payload,presentation}));
 const job=next(admin);
 await assertSucceeds(setDoc(job,{...payload,presentation:'internal'}));
 await assertFails(setDoc(job,{...payload,presentation:'both',status:'cancelled'},{merge:true}));
 await assertSucceeds(setDoc(job,{status:'cancelled'},{merge:true}));
});
