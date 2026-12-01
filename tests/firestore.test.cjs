const {test,before,after}=require("node:test");
const fs=require("node:fs");
const {initializeTestEnvironment,assertSucceeds,assertFails}=require("@firebase/rules-unit-testing");
const {doc,getDoc,setDoc,deleteDoc,serverTimestamp}=require("firebase/firestore");
let env;
const rules=fs.readFileSync("firestore.rules","utf8");
const owner=rules.match(/request.auth.uid == '([^']+)'/)[1];
before(async()=>{env=await initializeTestEnvironment({projectId:"demo-appcore",firestore:{rules}});});
after(async()=>{await env?.cleanup();});
for(const collection of ["apps","releaseDrafts","notificationDrafts"]){
 test(collection+" rejects anonymous and other accounts",async()=>{
 for(const ctx of [env.unauthenticatedContext(),env.authenticatedContext("other")]){
 const ref=doc(ctx.firestore(),collection,"sample");
 await assertFails(getDoc(ref));await assertFails(setDoc(ref,{status:"draft"}));
 }
 });
 test(collection+" permits owner draft access",async()=>{
 const ref=doc(env.authenticatedContext(owner).firestore(),collection,"sample");
 await assertSucceeds(setDoc(ref,{status:"draft",appId:"exmore",audience:"test"}));
 await assertSucceeds(getDoc(ref));
 });
}
for(const collection of ["publishedReleases","auditLogs","remoteConfigs","notificationTestTargets","managedDrafts"]){
 test(collection+" denies direct owner client writes",async()=>{
 await assertFails(setDoc(doc(env.authenticatedContext(owner).firestore(),collection,"sample"),{status:"published"}));
 });
}

for(const collection of ["releaseDrafts","notificationDrafts"]){
 test(collection+" published records cannot be rewritten by client",async()=>{
 const id="protected-"+collection;
 await env.withSecurityRulesDisabled(async ctx=>{await setDoc(doc(ctx.firestore(),collection,id),{appId:"exmore",status:"published",audience:"test"});});
 const ref=doc(env.authenticatedContext(owner).firestore(),collection,id);
 await assertFails(setDoc(ref,{appId:"exmore",status:"draft",audience:"test"}));
 });
}

test('ExMore V84 registers without push and protects linked push subscription',async()=>{
 const uid='exmore-v84-fixture',client=env.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore();
 const other=env.authenticatedContext('other-v84',{firebase:{sign_in_provider:'anonymous'}}).firestore();
 const admin=env.authenticatedContext(owner).firestore();
 const reg=doc(client,'registeredDevices','exmore','items',uid),sub=doc(client,'exmorePushSubscriptions',uid);
 const row={platform:'android',versionCode:84,lastSeen:serverTimestamp()},push={token:'synthetic-exmore-token-12345678',updatedAt:serverTimestamp()};
 await assertFails(setDoc(sub,push));await assertSucceeds(setDoc(reg,row));
 await assertFails(setDoc(doc(other,'exmorePushSubscriptions',uid),push));
 await assertSucceeds(setDoc(sub,push));await assertFails(getDoc(sub));await assertSucceeds(getDoc(doc(admin,'exmorePushSubscriptions',uid)));
 await assertSucceeds(deleteDoc(sub));await assertSucceeds(getDoc(doc(admin,'registeredDevices','exmore','items',uid)));
 await assertSucceeds(deleteDoc(reg));
});

test('ExMore accepts only optional immediate V2 policies, even from owner direct writes, and preserves emergency stop',async()=>{
 const admin=env.authenticatedContext(owner).firestore(),guest=env.unauthenticatedContext().firestore();
 const sha='9'.repeat(64),signer='8'.repeat(64),url='https://github.com/drkarimelshenawy/todo-shift-android/releases/download/fixture/signed.apk';
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'simpleApkAttestations','exmore_'+sha),{schemaVersion:2,projectId:'exmore',applicationId:'com.exmore.app',versionCode:85,versionName:'4.4.6',url,size:123,sha256:sha,signerSha256:signer,verification:'verified'}));
 const record=(extra={})=>({schemaVersion:2,projectId:'exmore',channel:'pilot',platform:'android',revision:1,state:'published',versionCode:85,versionName:'4.4.6',url,sha256:sha,signerSha256:signer,size:123,mode:'optional',minimumVersion:0,availableAt:0,mandatoryAt:0,stopped:false,notes:'',updatedAt:serverTimestamp(),...extra});
 const live=doc(admin,'simpleReleases','exmore_android_pilot'),draft=doc(admin,'simpleReleaseDrafts','exmore_android_pilot');
 for(const bad of [{mode:'required'},{mode:'scheduled',availableAt:123},{mode:'deadline',mandatoryAt:123},{minimumVersion:85},{availableAt:123},{mandatoryAt:123}]){
   await assertFails(setDoc(live,record(bad)));
   await assertFails(setDoc(draft,record({state:'prepared',...bad})));
 }
 await assertSucceeds(setDoc(draft,record({state:'prepared'})));
 await assertSucceeds(setDoc(live,record()));
 await assertFails(setDoc(live,record({revision:2,mode:'required'})));
 await assertSucceeds(setDoc(live,record({revision:2,stopped:true})));
 await assertFails(getDoc(doc(guest,'simpleReleases','exmore_android_pilot')));
 // An older required policy can be stopped, but not edited to introduce new enforcement.
 await env.withSecurityRulesDisabled(async ctx=>setDoc(doc(ctx.firestore(),'simpleReleases','exmore_android_pilot'),record({mode:'required',availableAt:123})));
 await assertFails(setDoc(live,record({revision:2,mode:'required',availableAt:124,stopped:true})));
 await assertSucceeds(setDoc(live,record({revision:2,mode:'required',availableAt:123,stopped:true})));
 await assertSucceeds(setDoc(live,record({revision:3,stopped:true})));
});
