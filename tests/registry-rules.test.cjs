const {test,before,after}=require('node:test');const fs=require('node:fs');const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');const {doc,setDoc,updateDoc,getDoc,deleteDoc,serverTimestamp}=require('firebase/firestore');let env;const rules=fs.readFileSync('firestore.rules','utf8'),owner=rules.match(/request.auth.uid == '([^']+)'/)[1];before(async()=>{env=await initializeTestEnvironment({projectId:'demo-appcore',firestore:{rules}})});after(async()=>env?.cleanup());
const ref=(db,id='install-a',app='exmore')=>doc(db,'registeredDevices',app,'items',id), data=()=>({platform:'android',versionCode:81,lastSeen:serverTimestamp()});
test('anonymous installation isolated, rate limited, owner read only',async()=>{const a=env.authenticatedContext('install-a',{firebase:{sign_in_provider:'anonymous'}}).firestore(),b=env.authenticatedContext('install-b',{firebase:{sign_in_provider:'anonymous'}}).firestore(),g=env.unauthenticatedContext().firestore(),o=env.authenticatedContext(owner).firestore();await assertFails(setDoc(ref(g),data()));await assertFails(setDoc(ref(b),data()));await assertFails(setDoc(ref(a,'install-a','unknown'),data()));await assertFails(setDoc(ref(a),{...data(),private:'no'}));await assertFails(setDoc(ref(a),{...data(),platform:'web'}));await assertSucceeds(setDoc(ref(a),data()));await assertFails(getDoc(ref(a)));await assertSucceeds(getDoc(ref(o)));await assertFails(updateDoc(ref(a),{versionCode:82,lastSeen:serverTimestamp()}));await assertFails(deleteDoc(ref(b)));await assertSucceeds(deleteDoc(ref(a)));});

test('AlTabloh Web registration is isolated from push and other apps',async()=>{
 const a=env.authenticatedContext('alt-web-a',{firebase:{sign_in_provider:'anonymous'}}).firestore(),b=env.authenticatedContext('alt-web-b',{firebase:{sign_in_provider:'anonymous'}}).firestore(),o=env.authenticatedContext(owner).firestore(),g=env.unauthenticatedContext().firestore();
 const row={platform:'web',versionCode:1000502,lastSeen:serverTimestamp()},web=db=>ref(db,'alt-web-a','altabloh');
 await assertFails(setDoc(web(g),row));await assertFails(setDoc(web(b),row));
 await assertFails(setDoc(ref(a,'alt-web-a','exmore'),row));
 await assertFails(setDoc(web(a),{...row,token:'private'}));
 await assertSucceeds(setDoc(web(a),row));
 await assertFails(getDoc(web(a)));await assertSucceeds(getDoc(web(o)));
 await assertFails(setDoc(web(a),row));
 await assertFails(updateDoc(web(a),{platform:'android',versionCode:1000503,lastSeen:serverTimestamp()}));
 await assertSucceeds(updateDoc(web(a),{versionCode:1000503,lastSeen:serverTimestamp()}));
 await assertFails(updateDoc(web(a),{versionCode:1000502,lastSeen:serverTimestamp()}));
 await assertFails(deleteDoc(web(b)));await assertSucceeds(deleteDoc(web(a)));
});
