const {test,before,after}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,getDoc,setDoc,writeBatch,serverTimestamp,collection,getDocs}=require('firebase/firestore');
let env;const rules=fs.readFileSync('firestore.rules','utf8'),owner=rules.match(/request.auth.uid == '([^']+)'/)[1];
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-appcore',firestore:{rules}});await env.clearFirestore()});
after(async()=>{if(env){try{await env.clearFirestore()}finally{await env.cleanup()}}});
for(const [app,packageId,signer,versionCode,versionName,url] of [
 ['cashtracker','com.cashtracker.app','ac23771d589349972ed73c37fe3793c5c22b57484d5d1dfbf3c18ab963827349',10,'1.0.9','https://github.com/drkarimelshenawy/CashTracker/releases/download/v1.0.9/CashTracker-1.0.9.apk'],
 ['exmore','com.exmore.app','aecf41e372d7204dacf6ebb93f02414b265c8d97fd5508023287aa2fc6da6ea9',101,'4.4.5','https://github.com/drkarimelshenawy/todo-shift-android/releases/download/test-synthetic/ExMore.apk']
])test('exact published '+app+' build notice is public-get-only, app-scoped and bound to atomic owner publication',async()=>{
 const admin=env.authenticatedContext(owner).firestore(),guest=env.unauthenticatedContext().firestore(),other=env.authenticatedContext('other-user').firestore();
 const sha=(app==='exmore'?'e':'d').repeat(64),noticeCollection=app+'PostUpdateNotices',otherApp=app==='exmore'?'cashtracker':'exmore';
 await env.withSecurityRulesDisabled(async c=>setDoc(doc(c.firestore(),'simpleApkAttestations',app+'_'+sha),{projectId:app,applicationId:packageId,sha256:sha,signerSha256:signer,verification:'verified',url,size:100,versionCode,versionName}));
 const release=db=>doc(db,'simpleReleases',app+'_android_production');
 const notice=(db,id=String(versionCode))=>doc(db,noticeCollection,id);
 const r={schemaVersion:2,projectId:app,platform:'android',channel:'production',revision:1,state:'published',versionCode,versionName,url,sha256:sha,signerSha256:signer,size:100,mode:'optional',minimumVersion:0,availableAt:0,mandatoryAt:0,stopped:false,notes:'Synthetic',updatedAt:serverTimestamp()};
 const n={schemaVersion:1,projectId:app,platform:'android',channel:'production',versionCode,versionName,releaseRevision:1,enabled:true,body:'Synthetic notice',developerIntro:true,updatedAt:serverTimestamp()};
 await assertSucceeds(getDoc(notice(guest)));
 await assertFails(setDoc(notice(other),n));
 await assertFails(setDoc(notice(admin),n)); // no matching publication in this transaction
 const publish=(noticeRecord,id=String(versionCode))=>{const b=writeBatch(admin);b.set(release(admin),r);b.set(notice(admin,id),noticeRecord);return b.commit()};
 await assertFails(publish({...n,versionCode:versionCode+1},String(versionCode+1)));
 await assertFails(publish({...n,projectId:otherApp}));
 await assertFails(getDoc(notice(guest,'invalid-test')));
 await assertFails(publish({...n,enabled:false,body:'',developerIntro:true}));
 await assertFails(publish({...n,body:'x'.repeat(2001)}));
 await assertSucceeds(publish(n));
 const result=await assertSucceeds(getDoc(notice(guest)));
 assert.equal(result.data().body,'Synthetic notice');assert.equal(result.data().versionCode,versionCode);
 await assertFails(getDocs(collection(guest,noticeCollection)));
 await assertFails(setDoc(notice(admin),{...n,body:'change without publication',updatedAt:serverTimestamp()}));
});
