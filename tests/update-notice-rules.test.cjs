const {test,before,after}=require('node:test');
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,setDoc,serverTimestamp}=require('firebase/firestore');
let env;
const rules=fs.readFileSync('firestore.rules','utf8'),owner=rules.match(/request.auth.uid == '([^']+)'/)[1],project='hatchtracker';
before(async()=>{env=await initializeTestEnvironment({projectId:'demo-appcore-update-notice',firestore:{rules}});await env.clearFirestore()});
after(async()=>env?.cleanup());
test('owner may queue only an active matching production Android release',async()=>{
 const admin=env.authenticatedContext(owner).firestore(),other=env.authenticatedContext('other').firestore(),guest=env.unauthenticatedContext().firestore();
 const live={projectId:project,platform:'android',channel:'production',state:'published',versionCode:5,stopped:false,availableAt:0};
 const seed=async(record)=>env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await setDoc(doc(db,'apps',project),{modules:['notifications','releases']});await setDoc(doc(db,'simpleReleases',project+'_android_production'),record)});
 const job={projectId:project,platform:'android',audience:'update',versionCode:5,title:'Update',body:'Fixture',status:'queued',createdAt:serverTimestamp()};
 const put=(db,i,changes={})=>setDoc(doc(db,'simpleBroadcastJobs','00000000-0000-4000-8000-'+String(i).padStart(12,'0')),{...job,...changes});
 await seed(live);await assertSucceeds(put(admin,1));await assertFails(put(other,2));await assertFails(put(guest,3));await assertFails(put(admin,4,{versionCode:6}));await assertFails(put(admin,5,{platform:'all'}));
 await seed({...live,stopped:true});await assertFails(put(admin,6));await seed({...live,availableAt:Date.now()+600000});await assertFails(put(admin,7));
 await assertSucceeds(put(admin,8,{audience:'all',versionCode:0}));
});
