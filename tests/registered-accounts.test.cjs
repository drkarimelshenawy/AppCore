const {test,before,after}=require('node:test');const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,collection,query,limit,getDocs,setDoc,updateDoc,getDoc,deleteDoc,serverTimestamp,writeBatch}=require('firebase/firestore');
let env;const rules=fs.readFileSync('firestore.rules','utf8'),owner=rules.match(/request.auth.uid == '([^']+)'/)[1];
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-appcore',firestore:{rules}})});after(async()=>env?.cleanup());
const ref=(db,id='google-a',app='hatchtracker')=>doc(db,'registeredAccounts',app,'items',id);
const marker=(db,id='google-a',app='hatchtracker')=>doc(db,'registeredAccountDeletionMarkers',app,'items',id);
const setting=(db,app='hatchtracker')=>doc(db,'registeredAccountSettings',app);
const approval=(db,app='hatchtracker')=>doc(db,'registeredAccountApprovals',app);
const data=()=>({email:'qa@example.test',displayName:'QA Engineer',platform:'android',versionCode:1,firstSeen:serverTimestamp(),lastSeen:serverTimestamp()});
const identity={email:'qa@example.test',email_verified:true,name:'QA Engineer',firebase:{sign_in_provider:'google.com'}};
const gateway={registeredAccountsGateway:true,firebase:{sign_in_provider:'custom'}};
test('gateway-only writes, separate approval, immutable firstSeen, atomic deletion and isolation',async()=>{
 const a=env.authenticatedContext('google-a',identity).firestore(),b=env.authenticatedContext('google-b',identity).firestore(),g=env.authenticatedContext('gateway',gateway).firestore(),fake=env.authenticatedContext('fake',gateway).firestore(),guest=env.unauthenticatedContext().firestore(),o=env.authenticatedContext(owner).firestore();
 await assertFails(setDoc(ref(a),data()));await assertFails(setDoc(ref(g),data()));await assertFails(setDoc(setting(a),{enabled:true,updatedAt:serverTimestamp()}));await assertSucceeds(setDoc(setting(o),{enabled:true,updatedAt:serverTimestamp()}));
 await assertFails(setDoc(approval(o),{approved:true,mode:'attested-gateway',gatewayUid:'gateway'}));
 await assertFails(setDoc(setting(o,'sona3'),{enabled:true,updatedAt:serverTimestamp()}));await assertSucceeds(setDoc(setting(o,'sona3'),{enabled:false,updatedAt:serverTimestamp()}));
 await env.withSecurityRulesDisabled(async ctx=>{await setDoc(approval(ctx.firestore()),{approved:true,mode:'attested-gateway',gatewayUid:'gateway',androidAppId:'1:316863421809:android:aa'})});
 await assertFails(setDoc(ref(a),data()));await assertFails(setDoc(ref(guest),data()));await assertFails(setDoc(ref(fake),data()));await assertFails(setDoc(ref(g,'google-a','sona3'),data()));await assertFails(setDoc(ref(g,'google-a','exmore'),data()));await assertFails(setDoc(ref(g),{...data(),token:'private'}));
 await assertSucceeds(getDoc(setting(g)));await assertSucceeds(getDoc(approval(g)));await assertFails(getDocs(query(collection(g,'registeredAccounts','hatchtracker','items'),limit(50))));
 await assertSucceeds(setDoc(ref(g),data()));const first=(await getDoc(ref(o))).data().firstSeen;await assertFails(getDoc(ref(a)));await assertFails(getDoc(ref(b)));await assertFails(getDocs(query(collection(a,'registeredAccounts','hatchtracker','items'),limit(50))));await assertSucceeds(getDocs(query(collection(o,'registeredAccounts','hatchtracker','items'),limit(50))));await assertFails(getDocs(collection(o,'registeredAccounts','hatchtracker','items')));
 await assertSucceeds(updateDoc(ref(g),{versionCode:2,lastSeen:serverTimestamp()}));if(!(await getDoc(ref(o))).data().firstSeen.isEqual(first))throw Error('firstSeen changed');await assertFails(updateDoc(ref(g),{firstSeen:serverTimestamp(),lastSeen:serverTimestamp()}));
 await assertFails(deleteDoc(ref(o)));await assertFails(deleteDoc(ref(a)));await assertFails(setDoc(marker(a),{deletedAt:serverTimestamp()}));
 const batch=writeBatch(a);batch.set(marker(a),{deletedAt:serverTimestamp()});batch.delete(ref(a));await assertFails(batch.commit());
 if(!(await getDoc(ref(o))).exists())throw Error('Client deletion changed existing record');
 await assertFails(getDoc(marker(a)));
 const ownerDelete=writeBatch(o);ownerDelete.set(marker(o),{deletedAt:serverTimestamp()});ownerDelete.delete(ref(o));await assertSucceeds(ownerDelete.commit());
 await assertSucceeds(getDoc(marker(g)));await assertFails(getDoc(marker(b)));await assertFails(deleteDoc(marker(o)));await assertFails(deleteDoc(marker(g)));await assertFails(setDoc(ref(a),data()));
 const restore=writeBatch(g);restore.set(ref(g),data());restore.delete(marker(g));await assertSucceeds(restore.commit());
 if((await getDoc(marker(o))).exists())throw Error('Deletion marker not removed on approved new registration');
 const remove=writeBatch(o);remove.set(marker(o),{deletedAt:serverTimestamp()});remove.delete(ref(o));await assertSucceeds(remove.commit());
 await assertSucceeds(setDoc(setting(o),{enabled:false,updatedAt:serverTimestamp()}));await assertFails(setDoc(ref(g),data()));
});

// Migration fixture represents an existing owner record, not a real Firebase user.
test('legacy HatchTracker record survives gateway-only cutover',async()=>{
 const id='precutover-fixture',gatewayUid='migration-gateway';
 const o=env.authenticatedContext(owner).firestore();
 const direct=env.authenticatedContext(id,{...identity}).firestore();
 const g=env.authenticatedContext(gatewayUid,gateway).firestore();
 const oldDate=new Date('2026-01-02T00:00:00.000Z');
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  await setDoc(ref(db,id),{email:'qa@example.test',displayName:'QA Engineer',platform:'android',versionCode:1,firstSeen:oldDate,lastSeen:oldDate});
  await setDoc(setting(db),{enabled:true,updatedAt:serverTimestamp()});
  await setDoc(approval(db),{approved:true,mode:'attested-gateway',gatewayUid,androidAppId:'1:316863421809:android:aa'});
 });
 const previous=(await assertSucceeds(getDoc(ref(o,id)))).data();
 await assertFails(updateDoc(ref(direct,id),{versionCode:3,lastSeen:serverTimestamp()}));
 const unchanged=(await assertSucceeds(getDoc(ref(o,id)))).data();
 if(unchanged.email!==previous.email||unchanged.versionCode!==1||!unchanged.firstSeen.isEqual(previous.firstSeen))throw Error('Legacy record changed or became inaccessible');
 await assertSucceeds(updateDoc(ref(g,id),{versionCode:3,lastSeen:serverTimestamp()}));
 const migrated=(await assertSucceeds(getDoc(ref(o,id)))).data();
 if(migrated.email!==previous.email||migrated.versionCode!==3||!migrated.firstSeen.isEqual(previous.firstSeen))throw Error('Gateway update did not preserve account identity and firstSeen');
});

test('CashTracker settings and records require approved gateway; client identities cannot write or read',async()=>{
 const app='cashtracker',uid='cash-qa',gUid='cash-gateway';
 const o=env.authenticatedContext(owner).firestore(),a=env.authenticatedContext(uid,identity).firestore(),g=env.authenticatedContext(gUid,gateway).firestore(),fake=env.authenticatedContext('other-gateway',gateway).firestore();
 await assertFails(setDoc(ref(a,uid,app),data()));
 await assertFails(setDoc(ref(g,uid,app),data()));
 await assertSucceeds(setDoc(setting(o,app),{enabled:true,updatedAt:serverTimestamp()}));
 await assertFails(setDoc(approval(o,app),{approved:true,mode:'attested-gateway',gatewayUid:gUid}));
 await env.withSecurityRulesDisabled(async ctx=>setDoc(approval(ctx.firestore(),app),{approved:true,mode:'attested-gateway',gatewayUid:gUid,androidAppId:'1:316863421809:android:606949df6ce237754f2ad0'}));
 await assertFails(setDoc(ref(fake,uid,app),data()));
 await assertFails(setDoc(ref(g,uid,app),{...data(),platform:'web'}));
 await assertFails(setDoc(ref(g,uid,app),{...data(),invoice:'private'}));
 await assertSucceeds(setDoc(ref(g,uid,app),data()));
 await assertFails(getDoc(ref(a,uid,app)));
 await assertFails(getDocs(query(collection(g,'registeredAccounts',app,'items'),limit(50))));
 await assertSucceeds(getDocs(query(collection(o,'registeredAccounts',app,'items'),limit(50))));
 await assertFails(setDoc(ref(g,uid,'exmore'),data()));
 await assertSucceeds(setDoc(setting(o,app),{enabled:false,updatedAt:serverTimestamp()}));
 await assertFails(updateDoc(ref(g,uid,app),{versionCode:2,lastSeen:serverTimestamp()}));
});
