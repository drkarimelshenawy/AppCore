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
 const x=administer(g(l()).license,'reset-device',{deviceId:a.deviceId,overrideFixed:true,reason:'Approved device replacement'},now+10);
 assert.throws(()=>g(x,b,now+day),/device_limit/);
 const next=g(x,b,now+3*day).license;
 assert.throws(()=>g(next,a,now+3*day),/device_retired/);
});
test('gmail reset drains every issued lease and keeps fixed devices',()=>{
 const x=administer(g(l()).license,'reset-gmail',{email:'new@example.com',overrideFixed:true,reason:'Approved account change'},now+10);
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
test('fixed policy requires explicit override and audit reason',()=>{
 const x=g(l()).license;
 assert.throws(()=>administer(x,'reset-device',{deviceId:a.deviceId},now),/fixed_binding_override_required/);
 assert.throws(()=>administer(x,'reset-gmail',{email:'new@example.com'},now),/fixed_binding_override_required/);
 const mutable=issueLicense('test','cashtracker',{...cfg,policy:'replace-device'},now);
 assert.doesNotThrow(()=>administer(g(mutable).license,'reset-device',{deviceId:a.deviceId},now));
});
test('both mutable rejected; gmail target required; duration constraints',()=>{
 assert.throws(()=>issueLicense('x','cashtracker',{...cfg,policy:'both'},now),/invalid_options/);
 assert.throws(()=>issueLicense('x','cashtracker',{...cfg,method:'gmail'},now),/invalid_email/);
 assert.throws(()=>issueLicense('x','cashtracker',{...cfg,offlineMs:31*day},now),/invalid_options/);
});
test('signed lease and device proof verify cryptographically',async()=>{
 const key=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const pkcs8=b64(await crypto.subtle.exportKey('pkcs8',key.privateKey)),spki=b64(await crypto.subtle.exportKey('spki',key.publicKey));
 const token=await signLease(g(l()).claims,{LICENSING_SIGNING_KID:'test',LICENSING_SIGNING_PKCS8:pkcs8,LICENSING_SIGNING_SPKI:spki});
 const [h,p,s]=token.split('.');assert.equal(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key.publicKey,unb64(s),new TextEncoder().encode(h+'.'+p)),true);
 const challenge='challenge',signature=b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,new TextEncoder().encode(challenge)));
 await verifyProof({publicKey:spki,signature,challenge},await digest(unb64(spki)));
 const fingerprint=await digest(unb64(spki));
 await assert.rejects(()=>verifyProof({publicKey:spki,signature,challenge:'tampered'},fingerprint),/invalid_device_proof/);
 await assert.rejects(()=>signLease({},{}),/signing_unconfigured/);
 const other=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const wrongSpki=b64(await crypto.subtle.exportKey('spki',other.publicKey));
 await assert.rejects(()=>signLease({},{LICENSING_SIGNING_KID:'test',LICENSING_SIGNING_PKCS8:pkcs8,LICENSING_SIGNING_SPKI:wrongSpki}),/signing_key_mismatch/);
 await assert.rejects(()=>signLease({},{LICENSING_SIGNING_KID:'test',LICENSING_SIGNING_PKCS8:pkcs8}),/signing_unavailable/);
});
function memory(){
 let data=new Map(),tail=Promise.resolve();
 return {data,transaction(fn){const job=tail.then(async()=>{const next=structuredClone(data);const result=await fn({get:async p=>next.get(p)??null,put:async(p,v)=>next.set(p,structuredClone(v))});data.clear();for(const [k,v] of next)data.set(k,v);return result});tail=job.catch(()=>{});return job;}};
}
test('worker issues, activates, rejects replay and parallel extra device, refuses missing attestation',async()=>{
 const store=memory(),env={LICENSING_ENABLED:'true',LICENSING_OWNER_UID:'owner',LICENSING_CODE_VAULT_KEY:b64(new Uint8Array(32).fill(7))};
 const verifyUser=async token=>token==='owner.t.t'?{uid:'owner',email:'owner@example.com'}:{uid:a.uid,email:a.email};
 const deps={store,limiter:{limit:async()=>({success:true})},now:()=>now,verifyUser,verifyApp:async()=> '1:316863421809:android:606949df6ce237754f2ad0',verifyDevice:async()=>a.deviceId,sign:async claims=>{assert.match(claims.challengeId,/^[A-Za-z0-9_-]{32}$/);return 'signed'}};
 const worker=createWorker(deps);
 async function call(path,d,owner=false,w=worker){const r=await w.fetch(new Request('https://x/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+(owner?'owner':'user')+'.t.t','Content-Type':'application/json'},body:JSON.stringify(d)}),env);return [r.status,await r.json()];}
 assert.equal((await call('admin/apps/cashtracker/policy',{minimumVersion:10}))[0],403);
 assert.equal((await call('admin/apps/cashtracker/policy',{minimumVersion:10},true))[0],200);
 const [issued,{license,code}]=await call('admin/apps/cashtracker/issue',cfg,true);assert.equal(issued,200);assert.ok(code);assert.ok(!JSON.stringify([...store.data]).includes(code));
 assert.equal((await call('apps/cashtracker/challenge',{version:10},false,createWorker({...deps,limiter:undefined})))[0],503);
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

test('Firestore adapter uses read versions, retries conflicts, and scopes history query',async()=>{
 const {firestoreStore}=await import('./firestore.mjs');let reads=0,commits=0;
 const fake=async(url,opt)=>{
   if(url.endsWith(':commit')){
     commits++;const w=JSON.parse(opt.body).writes;
     assert.equal(w[0].currentDocument.updateTime,'version-'+reads);
     assert.equal(w[0].update.fields.scope.stringValue,'cashtracker');
     return commits===1?Response.json({error:{status:'ABORTED'}},{status:409}):Response.json({});
   }
   if(url.endsWith(':runQuery')){
     const q=JSON.parse(opt.body).structuredQuery;
     assert.equal(q.from[0].collectionId,'licensingAudit');assert.equal(q.where.fieldFilter.value.stringValue,'cashtracker');assert.equal(q.limit,51);
     return Response.json([{document:{name:'projects/appcore-2026/databases/(default)/documents/licensingAudit/123_A',fields:{data:{stringValue:'{"app":"cashtracker","action":"issue"}'}}}}]);
   }
   reads++;return Response.json({updateTime:'version-'+reads,fields:{data:{stringValue:'{"app":"cashtracker","n":1}'}}});
 };
 const store=firestoreStore({token:'dummy',fetchImpl:fake});
 const value=await store.transaction(async tx=>{const x=await tx.get('licensingLicenses/test');x.n++;await tx.put('licensingLicenses/test',x);return x.n;});
 assert.equal(value,2);assert.equal(commits,2);assert.equal(reads,2);
 assert.equal((await store.list('Audit','cashtracker')).rows[0].action,'issue');
 await assert.rejects(()=>store.transaction(tx=>tx.get('apps/private')),/invalid_storage_path/);
});

test('owner can list licenses with computed expiration and read policy; non-owner denied',async()=>{
 const store=memory(),env={LICENSING_ENABLED:'true',LICENSING_OWNER_UID:'owner'};
 const expired=issueLicense('x'.repeat(32),'cashtracker',cfg,now);
 store.list=async(kind,app,cursor)=>{assert.equal(kind,'Licenses');assert.equal(app,'cashtracker');assert.equal(cursor,null);return {rows:[expired],next:null};};
 const worker=createWorker({store,now:()=>now+day,verifyUser:async t=>({uid:t.startsWith('owner')?'owner':'user',email:'owner@example.com'})});
 const call=async(op,body={},owner=true)=>{const r=await worker.fetch(new Request('https://x/v1/admin/apps/cashtracker/'+op,{method:'POST',headers:{Authorization:'Bearer '+(owner?'owner':'user')+'.t.t','Content-Type':'application/json'},body:JSON.stringify(body)}),env);return [r.status,await r.json()]};
 assert.deepEqual(await call('policy-read'),[200,{minimumVersion:null}]);
 assert.equal((await call('policy',{minimumVersion:10}))[0],200);
 assert.deepEqual(await call('policy-read'),[200,{minimumVersion:10}]);
 assert.equal((await call('licenses'))[1].rows[0].effectiveStatus,'activation_expired');
 assert.equal((await call('licenses',{},false))[0],403);
});

test('owner-only readiness works while disabled and does not issue a lease or modify state',async()=>{
 const store=memory(),env={LICENSING_ENABLED:'false',LICENSING_OWNER_UID:'owner'};
 const w=createWorker({store,verifyUser:async t=>({uid:t.startsWith('owner')?'owner':'user',email:'owner@example.com'})});
 async function call(op,owner=true){const r=await w.fetch(new Request('https://x/v1/admin/apps/cashtracker/'+op,{method:'POST',headers:{Authorization:'Bearer '+(owner?'owner':'user')+'.t.t','Content-Type':'application/json'},body:'{}'}),env);return [r.status,await r.json()]}
 assert.deepEqual(await call('readiness'),[200,{enabled:false,ownerTestEnabled:false,statusEnabled:false,storage:true,minimumVersion:null,signing:false,attestationBinding:false,attestationRuntime:false,attestationConfigured:false,attestationEnabled:false,rateLimitBinding:false,codeVaultConfigured:false}]);
 env.ATTESTATION_VERIFIER={fetch:async(url,opts)=>{assert.equal(url,'https://attestation.internal/readiness');assert.equal(opts.method,'POST');return Response.json({runtime:true,configured:true,enabled:false});}};
 const [status,ready]=await call('readiness');assert.equal(status,200);assert.equal(ready.attestationRuntime,true);assert.equal(ready.attestationConfigured,true);assert.equal(ready.attestationEnabled,false);
 assert.equal((await call('readiness',false))[0],403);assert.equal((await call('issue'))[0],503);assert.equal(store.data.size,0);
});


test('dedicated gateway token checks exact UID, project, custom claim and provider; cached narrowly',async()=>{
 const {gatewayToken}=await import('./firestore.mjs');
 let now=1760000000000,calls=0;
 const env={LICENSING_FIREBASE_API_KEY:'test-api',LICENSING_GATEWAY_REFRESH_TOKEN:'test-only-refresh',LICENSING_GATEWAY_UID:'gateway',LICENSING_OWNER_UID:'owner'};
 const claims={sub:'gateway',aud:'appcore-2026',iss:'https://securetoken.google.com/appcore-2026',firebase:{sign_in_provider:'custom'},licensingGateway:true,iat:now/1000,exp:now/1000+3600};
 const jwt=c=>b64(new TextEncoder().encode(JSON.stringify({alg:'RS256'})))+'.'+b64(new TextEncoder().encode(JSON.stringify(c)))+'.test';
 const fetcher=async(url,opts)=>{calls++;assert.equal(url,'https://securetoken.googleapis.com/v1/token?key=test-api');assert.equal(opts.redirect,'error');assert.equal(opts.body.get('refresh_token'),'test-only-refresh');return Response.json({project_id:'316863421809',user_id:'gateway',id_token:jwt(claims)});};
 assert.equal(await gatewayToken(env,fetcher,()=>now),jwt(claims));assert.equal(await gatewayToken(env,fetcher,()=>now),jwt(claims));assert.equal(calls,1);
 for(const patch of [{sub:'owner'},{aud:'other'},{licensingGateway:false},{registeredAccountsGateway:true},{firebase:{sign_in_provider:'google.com'}},{exp:now/1000-1}]){
   await assert.rejects(()=>gatewayToken(env,async()=>Response.json({project_id:'316863421809',user_id:'gateway',id_token:jwt({...claims,...patch})}),()=>now),/gateway_unavailable/);
 }
 await assert.rejects(()=>gatewayToken({...env,LICENSING_GATEWAY_UID:'owner'},fetcher,()=>now),/gateway_unconfigured/);
 await assert.rejects(()=>gatewayToken(env,async()=>Response.json({project_id:'316863421809',user_id:'another',id_token:jwt(claims)}),()=>now),/gateway_unavailable/);
});


test('owner-only acceptance never permits other clients and still requires real verifier',async()=>{
 const store=memory(),env={LICENSING_ENABLED:'false',LICENSING_OWNER_TEST_ENABLED:'true',LICENSING_STATUS_ENABLED:'true',LICENSING_OWNER_UID:'owner'};
 let attested=0;
 const w=createWorker({store,verifyUser:async t=>({uid:t.split('.')[0],email:t.split('.')[0]+'@example.invalid'}),verifyApp:async()=>{attested++;return '1:316863421809:android:606949df6ce237754f2ad0'},limiter:{limit:async()=>({success:true})}});
 async function call(path,d,uid){const r=await w.fetch(new Request('https://x/v1/'+path,{method:'POST',headers:{Authorization:'Bearer '+uid+'.a.b','Content-Type':'application/json'},body:JSON.stringify(d)}),env);return [r.status,await r.json()]}
 assert.equal((await call('admin/apps/cashtracker/policy',{minimumVersion:10},'owner'))[0],200);
 assert.equal((await call('apps/cashtracker/challenge',{version:10},'customer'))[0],503);
 assert.equal(attested,0);
 const [ok,c]=await call('apps/cashtracker/challenge',{version:10},'owner');assert.equal(ok,200);assert.equal(attested,1);
 assert.equal((await call('apps/cashtracker/activate',{challengeId:c.id,code:'a'.repeat(32)},'owner'))[0],503);
 env.LICENSING_OWNER_TEST_ENABLED='false';
 assert.equal((await call('apps/cashtracker/challenge',{version:10},'owner'))[0],503);
});

test('one-minute, hourly, monthly and annual licenses keep exact millisecond expiry',()=>{
 for(const durationMs of [60000,3600000,30*day,365*day]){
  const record=issueLicense('x','cashtracker',{...cfg,tier:'full',durationMs,offlineMs:Math.min(durationMs,3*day)},now);
  const granted=g(record);
  assert.equal(granted.license.expiresAt,now+durationMs);
  assert.equal(granted.claims.expiresAt,now+Math.min(durationMs,3*day));
  assert.throws(()=>g(granted.license,a,now+durationMs),/expired/);
 }
});
test('permanent entitlement has no stored expiration, bounded offline lease and legacy numeric claim',()=>{
 const record=issueLicense('x','cashtracker',{...cfg,tier:'full',permanent:true,durationMs:null},now);
 const granted=g(record);
 assert.equal(granted.license.permanent,true);assert.equal(granted.license.expiresAt,null);
 assert.equal(granted.claims.permanent,true);assert.equal(granted.claims.licenseExpiresAt,253402300799000);
 assert.equal(granted.claims.expiresAt,now+cfg.offlineMs);
 const later=g(granted.license,a,now+3650*day*2);assert.equal(later.license.expiresAt,null);
 assert.equal(later.claims.expiresAt,now+3650*day*2+cfg.offlineMs);
 assert.throws(()=>g(administer(granted.license,'revoke',{},now)),/revoked/);
 assert.throws(()=>g(administer(granted.license,'suspend',{},now)),/suspended/);
 assert.throws(()=>administer(granted.license,'extend',{durationMs:day},now),/invalid_duration/);
 assert.throws(()=>issueLicense('x','cashtracker',{...cfg,tier:'trial',permanent:true,durationMs:null},now),/invalid_options/);
 assert.throws(()=>issueLicense('x','cashtracker',{...cfg,tier:'full',permanent:true,durationMs:day},now),/invalid_options/);
});

test('one account can occupy up to five distinct devices without multiplying accounts',()=>{
 const record=issueLicense('x','cashtracker',{...cfg,maxAccounts:1,maxDevices:5},now);
 const r=g(record).license;
 let x=r;for(const ch of ['b','c','d','e'])x=g(x,{...a,deviceId:ch.repeat(64)}).license;
 assert.equal(x.devices.length,5);assert.throws(()=>g(x,{...a,deviceId:'f'.repeat(64)}),/device_limit/);
 assert.throws(()=>g(x,{...a,uid:'u2',email:'other@example.com'}),/account_mismatch/);
});
test('multiple accounts share one device; account/device quotas are independent and stable',()=>{
 const record=issueLicense('x','cashtracker',{...cfg,maxAccounts:2,maxDevices:1},now);
 const second={uid:'u2',email:'b@example.com',deviceId:a.deviceId,version:10};
 const x=g(g(record).license,second).license;
 assert.equal(x.accounts.length,2);assert.equal(x.devices.length,1);
 assert.throws(()=>g(x,{...second,uid:'u3',email:'c@example.com'}),/account_limit/);
 assert.throws(()=>g(x,{...second,deviceId:b.deviceId}),/device_limit/);
 assert.throws(()=>g(x,{...second,uid:'attacker'}),/account_mismatch/);
 assert.equal(x.targetEmail,'!multi-account-v2!'); // older worker fails closed on rollback
});
test('two accounts and two devices use global distinct device slots, not a cross-product allowance',()=>{
 const record=issueLicense('x','cashtracker',{...cfg,maxAccounts:2,maxDevices:2},now);
 const second={uid:'u2',email:'b@example.com',deviceId:a.deviceId,version:10};
 let x=g(g(record).license,second).license;x=g(x,{...second,deviceId:b.deviceId}).license;x=g(x,b).license;
 assert.equal(x.accounts.length,2);assert.equal(x.devices.length,2);
 assert.throws(()=>g(x,{...a,deviceId:'c'.repeat(64)}),/device_limit/);
});
test('multi-account whitelist is exact and account replacement reserves one slot until old leases drain',()=>{
 const record=issueLicense('x','cashtracker',{...cfg,maxAccounts:2,maxDevices:1,emails:['a@example.com','b@example.com']},now);
 assert.throws(()=>g(record,{...a,email:'stranger@example.com'}),/account_mismatch/);
 assert.throws(()=>issueLicense('x','cashtracker',{...cfg,maxAccounts:2,method:'gmail',emails:['a@example.com']},now),/invalid_email/);
 assert.throws(()=>issueLicense('x','cashtracker',{...cfg,maxAccounts:2,emails:['a@example.com','A@example.com']},now),/invalid_email/);
 const second={uid:'u2',email:'b@example.com',deviceId:a.deviceId,version:10};
 const next={uid:'u3',email:'new@example.com',deviceId:a.deviceId,version:10};
 const x=g(g(record).license,second).license;
 const replaced=administer(x,'reset-gmail',{accountEmail:second.email,email:next.email,overrideFixed:true,reason:'approved'},now+1);
 assert.equal(replaced.accounts.length,2);assert.ok(replaced.targetEmails.includes(next.email));assert.ok(!replaced.targetEmails.includes(second.email));
 assert.throws(()=>g(replaced,next,now+1),/account_drain_pending/);
 const y=g(replaced,next,now+3*day).license;assert.equal(y.accounts.length,2);
 assert.throws(()=>g(y,second,now+3*day),/account_mismatch|account_retired/);assert.doesNotThrow(()=>g(y,a,now+3*day));
});
test('open code replacement reserves the specific new email rather than creating a free slot',()=>{
 const record=issueLicense('x','cashtracker',{...cfg,maxAccounts:2,maxDevices:1},now);
 const second={uid:'u2',email:'b@example.com',deviceId:a.deviceId,version:10};
 const x=g(g(record).license,second).license;
 const replaced=administer(x,'reset-gmail',{accountEmail:second.email,email:'new@example.com',overrideFixed:true,reason:'approved'},now+1);
 assert.throws(()=>g(replaced,{...second,uid:'u3',email:'stranger@example.com'},now+3*day),/account_limit/);
 assert.throws(()=>g(replaced,second,now+3*day),/account_retired/);
 assert.doesNotThrow(()=>g(replaced,{...second,uid:'u3',email:'new@example.com'},now+3*day));
});
