const {test,before,after}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,getDoc,setDoc,writeBatch,serverTimestamp,collection,getDocs}=require('firebase/firestore');
let env;const rules=fs.readFileSync('firestore.rules','utf8'),owner=rules.match(/request.auth.uid == '([^']+)'/)[1];
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-appcore',firestore:{rules}});await env.clearFirestore()});
after(async()=>{if(env){try{await env.clearFirestore()}finally{await env.cleanup()}}});
test('exact published CashTracker build notice is public-get-only and bound to atomic owner publication',async()=>{
 const admin=env.authenticatedContext(owner).firestore(),guest=env.unauthenticatedContext().firestore(),other=env.authenticatedContext('other-user').firestore();
 const sha='d'.repeat(64),signer='ac23771d589349972ed73c37fe3793c5c22b57484d5d1dfbf3c18ab963827349',url='https://github.com/drkarimelshenawy/CashTracker/releases/download/v1.0.9/CashTracker-1.0.9.apk';
 await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'simpleApkAttestations','cashtracker_'+sha),{projectId:'cashtracker',applicationId:'com.cashtracker.app',sha256:sha,signerSha256:signer,verification:'verified',url,size:100,versionCode:10,versionName:'1.0.9'}));
 const release=db=>doc(db,'simpleReleases','cashtracker_android_production');
 const notice=(db,id='10')=>doc(db,'cashtrackerPostUpdateNotices',id);
 const r={schemaVersion:2,projectId:'cashtracker',platform:'android',channel:'production',revision:1,state:'published',versionCode:10,versionName:'1.0.9',url,sha256:sha,signerSha256:signer,size:100,mode:'optional',minimumVersion:0,availableAt:0,mandatoryAt:0,stopped:false,notes:'Synthetic',updatedAt:serverTimestamp()};
 const n={schemaVersion:1,projectId:'cashtracker',platform:'android',channel:'production',versionCode:10,versionName:'1.0.9',releaseRevision:1,enabled:true,body:'Synthetic notice',developerIntro:true,updatedAt:serverTimestamp()};
 await assertSucceeds(getDoc(notice(guest)));
 await assertFails(setDoc(notice(other),n));
 await assertFails(setDoc(notice(admin),n)); // no matching publication in this transaction
 const publish=(noticeRecord,id='10')=>{const b=writeBatch(admin);b.set(release(admin),r);b.set(notice(admin,id),noticeRecord);return b.commit()};
 await assertFails(publish({...n,versionCode:11},'11'));
 await assertFails(publish({...n,enabled:false,body:'',developerIntro:true}));
 await assertFails(publish({...n,body:'x'.repeat(2001)}));
 await assertSucceeds(publish(n));
 const result=await assertSucceeds(getDoc(notice(guest)));
 assert.equal(result.data().body,'Synthetic notice');assert.equal(result.data().versionCode,10);
 await assertFails(getDocs(collection(guest,'cashtrackerPostUpdateNotices')));
 await assertFails(setDoc(notice(admin),{...n,body:'change without publication',updatedAt:serverTimestamp()}));
});
