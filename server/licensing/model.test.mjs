import test from 'node:test';
import assert from 'node:assert/strict';
import {issueLicense,grant,administer} from './model.mjs';
import {createWorker} from './worker.mjs';
import {signLease,unb64,b64,digest,verifyProof} from './crypto.mjs';
const now=1000000000,day=86400000;
const cfg={method:'code',policy:'fixed',durationMs:30*day,offlineMs:3*day,activationMs:day,maxDevices:1};
const a={uid:'u1',email:'a@example.com',deviceId:'a'.repeat(64),version:10};
const b={...a,deviceId:'b'.repeat(64)};
const l=()=>issueLicense('test','cashtracker',cfg,now);
const g=(x,who=a,at=now,min=10)=>grant(x,who,at,min);
test('duration starts on activation; lease is capped',()=>{
 const r=g(l(),a,now+day-1);assert.equal(r.license.expiresAt,now+31*day-1);assert.equal(r.claims.expiresAt,now+4*day-1);
 assert.equal(g(r.license,a,r.license.expiresAt-5).claims.expiresAt,r.license.expiresAt);
});
test('rejects expired activation, expired license, identity and version',()=>{
 assert.throws(()=>g(l(),a,now+day),/activation_expired/);
 const x=g(l()).license;
 assert.throws(()=>g(x,{...a,uid:'u2'}),/account_mismatch/);
 assert.throws(()=>g(x,b),/device_limit/);
 assert.throws(()=>g(x,a,now,11),/update_required/);
 assert.throws(()=>g(x,a,x.expiresAt),/expired/);
});
test('fixed devices cannot be replaced before prior lease drains; retired device cannot return',()=>{
 const x=administer(g(l()).license,'reset-device',{deviceId:a.deviceId},now+10);
 assert.throws(()=>g(x,b,now+day),/device_limit/);
 const next=g(x,b,now+3*day).license;
 assert.throws(()=>g(next,a,now+3*day),/device_retired/);
});
test('gmail reset drains every issued lease and keeps fixed devices',()=>{
 const x=administer(g(l()).license,'reset-gmail',{email:'new@example.com'},now+10);
 const next={...a,uid:'u2',email:'new@example.com'};
 assert.throws(()=>g(x,next,now+day),/account_drain_pending/);
 assert.throws(()=>g(x,a,now+3*day),/account_mismatch/);
 assert.equal(g(x,next,now+3*day).license.uid,'u2');
 assert.throws(()=>g(x,{...next,deviceId:b.deviceId},now+3*day),/device_limit/);
});
test('revocation terminal; suspension, resume, extension and upgrade',()=>{
 const x=g(l()).license, suspended=administer(x,'suspend',{},now);
 assert.throws(()=>g(suspended),/suspended/);
 assert.equal(g(administer(suspended,'resume',{},now)).license.status,'active');
 const revoked=administer(x,'revoke',{},now);assert.throws(()=>administer(revoked,'resume',{},now),/revoked/);
 assert.equal(administer(x,'upgrade',{durationMs:day},now).tier,'full');
});
test('both mutable rejected; gmail target required; duration constraints',()=>{
 assert.throws(()=>issueLicense('x','cashtracker',{...cfg,policy:'both'},now),/invalid_options/);
 assert.throws(()=>issueLicense('x','cashtracker',{...cfg,method:'gmail'},now),/invalid_email/);
 assert.throws(()=>issueLicense('x','cashtracker',{...cfg,offlineMs:31*day},now),/invalid_options/);
});
test('signed lease and device proof verify cryptographically',async()=>{
 const key=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const pkcs8=b64(await crypto.subtle.exportKey('pkcs8',key.privateKey)),spki=b64(await crypto.subtle.exportKey('spki',key.publicKey));
 const token=await signLease(g(l()).claims,{LICENSING_SIGNING_KID:'test',LICENSING_SIGNING_PKCS8:pkcs8});
 const [h,p,s]=token.split('.');assert.equal(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key.publicKey,unb64(s),new TextEncoder().encode(h+'.'+p)),true);
 const challenge='challenge',signature=b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,new TextEncoder().encode(challenge)));
 await verifyProof({publicKey:spki,signature,challenge},await digest(unb64(spki)));
 const fingerprint=await digest(unb64(spki));
 await assert.rejects(()=>verifyProof({publicKey:spki,signature,challenge:'tampered'},fingerprint),/invalid_device_proof/);
 await assert.rejects(()=>signLease({},{}),/signing_unconfigured/);
});
function memory(){
 let data=new Map(),tail=Promise.resolve();
 return {data,transaction(fn){const job=tail.then(async()=>{const next=structuredClone(data);const result=await fn({get:async p=>next.get(p)??null,put:async(p,v)=>next.set(p,structuredClone(v))});data.clear();for(const [k,v] of next)data.set(k,v);return result});tail=job.catch(()=>{});return job;}};
}
test('worker issues, activates, rejects replay and parallel extra device, refuses missing attestation',async()=>{
 const store=memory(),env={LICENSING_ENABLED:'true',LICENSING_OWNER_UID:'owner'};
 const verifyUser=async token=>token==='owner.t.t'?{uid:'owner',email:'owner@example.com'}:{uid:a.uid,email:a.email};
 const deps={store,now:()=>now,verifyUser,verifyApp:async()=> '1:316863421809:android:606949df6ce237754f2ad0',verifyDevice:async()=>a.deviceId,sign:async()=> 'signed'};
 const worker=createWorker(deps);
 async function call(path,d,owner=false,w=worker){const r=await w.fetch(new Request('https://x/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+(owner?'owner':'user')+'.t.t','Content-Type':'application/json'},body:JSON.stringify(d)}),env);return [r.status,await r.json()];}
 assert.equal((await call('admin/apps/cashtracker/policy',{minimumVersion:10}))[0],403);
 assert.equal((await call('admin/apps/cashtracker/policy',{minimumVersion:10},true))[0],200);
 const [issued,{license,code}]=await call('admin/apps/cashtracker/issue',cfg,true);assert.equal(issued,200);assert.ok(code);assert.ok(!JSON.stringify([...store.data]).includes(code));
 const [,c]=await call('apps/cashtracker/challenge',{version:10});
 const noVerifier=createWorker({...deps,verifyDevice:undefined});
 assert.equal((await call('apps/cashtracker/activate',{challengeId:c.id,code},false,noVerifier))[0],503);
 const attempts=await Promise.all([call('apps/cashtracker/activate',{challengeId:c.id,code}),call('apps/cashtracker/activate',{challengeId:c.id,code})]);
 assert.deepEqual(attempts.map(x=>x[0]).sort(),[200,403]);assert.equal(attempts.find(x=>x[0]===200)[1].licenseId,license.id);
 assert.equal((await call('apps/cashtracker/activate',{challengeId:c.id,code}))[0],403);
 const [,c2]=await call('apps/cashtracker/challenge',{version:10});
 const other=createWorker({...deps,verifyDevice:async()=>b.deviceId});
 assert.equal((await call('apps/cashtracker/renew',{challengeId:c2.id,licenseId:license.id},false,other))[0],403);
});
