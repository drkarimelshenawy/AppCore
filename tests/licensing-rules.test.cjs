// Run only against a local Firestore emulator, with demo project and no live credentials.
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {initializeTestEnvironment,assertSucceeds,assertFails}=require('@firebase/rules-unit-testing');
const {doc,getDoc,setDoc,updateDoc,deleteDoc,collection,query,limit,getDocs,where,orderBy,documentId}=require('firebase/firestore');
let env,service,owner,client,anonymous;
const record={data:'{"app":"cashtracker","status":"active"}',scope:'cashtracker'};
before(async()=>{
 if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('local emulator required');
 env=await initializeTestEnvironment({projectId:'demo-appcore-licensing',firestore:{rules:fs.readFileSync(process.env.APPCORE_RULES||'firestore.rules','utf8')}});
 service=env.authenticatedContext('license-gateway',{firebase:{sign_in_provider:'custom'},licensingGateway:true}).firestore();
 owner=env.authenticatedContext('bnPCGBPKIcT0zbMlOcd6Z6ttGr22',{firebase:{sign_in_provider:'google.com'}}).firestore();
 client=env.authenticatedContext('client',{firebase:{sign_in_provider:'google.com'}}).firestore();
 anonymous=env.unauthenticatedContext().firestore();
});
after(async()=>{if(env)await env.cleanup();});
test('only dedicated custom principal may create and read licenses',async()=>{
 const path='licensingLicenses/test';
 await assertSucceeds(setDoc(doc(service,path),record));await assertSucceeds(getDoc(doc(service,path)));
 for(const db of [owner,client,anonymous]){await assertFails(getDoc(doc(db,path)));await assertFails(setDoc(doc(db,path),record));}
 const spoof=env.authenticatedContext('spoof',{firebase:{sign_in_provider:'google.com'},licensingGateway:true}).firestore();
 await assertFails(getDoc(doc(spoof,path)));
 await assertFails(setDoc(doc(service,'apps/forbidden'),record));
});
test('audit and code records immutable; bounded list; malformed writes denied',async()=>{
 for(const kind of ['licensingAudit','licensingCodes']){
  const p=kind+'/one';await assertSucceeds(setDoc(doc(service,p),record));await assertFails(updateDoc(doc(service,p),{data:'changed'}));await assertFails(deleteDoc(doc(service,p)));
 }
 await assertSucceeds(getDocs(query(collection(service,'licensingLicenses'),where('scope','==','cashtracker'),orderBy(documentId(),'desc'),limit(51))));
 await assertFails(getDocs(query(collection(service,'licensingLicenses'),limit(52))));
 await assertFails(getDocs(collection(service,'licensingLicenses')));
 await assertFails(getDocs(query(collection(owner,'licensingLicenses'),limit(10))));
 await assertFails(setDoc(doc(service,'licensingPolicies/bad'),{...record,unexpected:true}));
 assert.equal((await assertSucceeds(getDoc(doc(service,'licensingLicenses/test')))).data().scope,'cashtracker');
});

test('real REST adapter against emulator: issue, list, suspend, resume, grant, renew and revoke',async()=>{
 const {createMockUserToken}=require('@firebase/util');
 const {firestoreStore}=await import(process.env.APPCORE_FIRESTORE_MODULE||'../server/licensing/firestore.mjs');
 const {createWorker}=await import(process.env.APPCORE_WORKER_MODULE||'../server/licensing/worker.mjs');
 const {b64,digest}=await import(process.env.APPCORE_CRYPTO_MODULE||'../server/licensing/crypto.mjs');
 const emulator=process.env.FIRESTORE_EMULATOR_HOST;
 if(!/^127\.0\.0\.1:\d+$/.test(emulator))throw Error('nonlocal emulator forbidden');
 const token=createMockUserToken({sub:'license-gateway',licensingGateway:true,iat:Math.floor(Date.now()/1000),firebase:{sign_in_provider:'custom'}},'demo-appcore-licensing');
 const fetchImpl=(url,opts)=>{if(!url.startsWith('https://firestore.googleapis.com/v1/projects/appcore-2026/'))throw Error('unexpected request');return fetch(url.replace('https://firestore.googleapis.com','http://'+emulator).replace('/projects/appcore-2026/','/projects/demo-appcore-licensing/'),{...opts,body:typeof opts.body==='string'?opts.body.replaceAll('projects/appcore-2026/','projects/demo-appcore-licensing/'):opts.body});};
 const store=firestoreStore({token,fetchImpl});
 const signing=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const now=Date.now(),day=86400000;
 const device=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const raw=await crypto.subtle.exportKey('spki',device.publicKey),publicKey=b64(raw),deviceId=await digest(new Uint8Array(raw));
 const worker=createWorker({store,now:()=>now,verifyUser:async t=>({uid:t.startsWith('owner')?'owner':'client',email:t.startsWith('owner')?'owner@example.com':'client@example.com'}),verifyApp:async()=> '1:316863421809:android:606949df6ce237754f2ad0',verifyDevice:async()=> deviceId,limiter:{limit:async()=>({success:true})}});
 const configuration={LICENSING_ENABLED:'true',LICENSING_STATUS_ENABLED:'true',LICENSING_OWNER_UID:'owner',LICENSING_SIGNING_KID:'emulator-test',LICENSING_SIGNING_PKCS8:b64(await crypto.subtle.exportKey('pkcs8',signing.privateKey)),LICENSING_SIGNING_SPKI:b64(await crypto.subtle.exportKey('spki',signing.publicKey))};
 async function call(op,d={},admin=true){
  const res=await worker.fetch(new Request('https://example.test/v1/'+(admin?'admin/':'')+'apps/cashtracker/'+op,{method:'POST',headers:{Authorization:'Bearer '+(admin?'owner':'client')+'.t.t','Content-Type':'application/json'},body:JSON.stringify(d)}),configuration);
  const json=await res.json();assert.equal(res.status,200,op+': '+JSON.stringify(json));return json;
 }
 await call('policy',{minimumVersion:10});
 const {license,code}=await call('issue',{method:'code',policy:'fixed',tier:'trial',maxDevices:1,durationMs:30*day,offlineMs:day,activationMs:day});
 const id={licenseId:license.id};
 assert.equal((await call('read',id)).license.id,license.id);
 assert.ok((await call('licenses')).rows.some(l=>l.id===license.id));
 assert.equal((await call('suspend',id)).license.status,'suspended');
 assert.equal((await call('resume',id)).license.status,'active');
 const c=await call('challenge',{version:10},false);
 const lease=await call('activate',{challengeId:c.id,code},false);
 assert.equal(lease.licenseId,license.id);assert.equal(lease.lease.split('.').length,3);
 const c2=await call('challenge',{version:10},false);
 const renewed=await call('renew',{challengeId:c2.id,...id},false);
 const nonce='n'.repeat(32);const statusProof={lease:renewed.lease,publicKey,nonce,timestamp:now,signature:b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},device.privateKey,new TextEncoder().encode(['appcore-licensing-status-v1','cashtracker','client',id.licenseId,await digest(renewed.lease),nonce,now].join(':'))))};
 assert.deepEqual(await call('status',statusProof,false),{confirmed:true,status:'active',nonce,serverTime:now,leaseExpiresAt:renewed.expiresAt});
 assert.equal((await call('revoke',id)).license.status,'revoked');
 assert.equal((await call('status',statusProof,false)).status,'revoked');
 assert.ok((await call('history')).rows.some(l=>l.licenseId===license.id&&l.action==='revoke'));
});
