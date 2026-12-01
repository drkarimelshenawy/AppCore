import {test} from 'node:test';import assert from 'node:assert/strict';import {accountRegistrationPlan,platformForApproval,registeredAccountRequest,verifyAccountApp} from './registered-accounts.js';
const identity={uid:'user',email:'qa@example.test',displayName:'QA',authTime:1000};const field=(stringValue)=>({stringValue});
test('first registration and re-registration require recent consent; firstSeen only on create',()=>{const args={identity,platform:'android',versionCode:2,now:1100};assert.throws(()=>accountRegistrationPlan({...args,consent:false}),/fresh_consent_required/);assert.throws(()=>accountRegistrationPlan({...args,consent:true,marker:{fields:{deletedAt:{timestampValue:new Date(1000001).toISOString()}}}}),/fresh_consent_required/);assert.equal(accountRegistrationPlan({...args,consent:true}).updateTransforms[0].fieldPath,'firstSeen');const existing={fields:{lastSeen:{timestampValue:new Date(900000).toISOString()}}};assert.deepEqual(accountRegistrationPlan({...args,existing,consent:false}).updateTransforms.map(t=>t.fieldPath),['lastSeen']);assert.throws(()=>accountRegistrationPlan({...args,consent:true,now:1400}),/fresh_consent_required/)});
test('attested app must map to approved project and platform',()=>{const id='1:316863421809:android:aa';const a={fields:{approved:{booleanValue:true},mode:field('attested-gateway'),androidAppId:field(id)}};assert.equal(platformForApproval(a,id,'hatchtracker'),'android');assert.throws(()=>platformForApproval(a,'1:316863421809:android:bb','hatchtracker'),/wrong_application/);assert.throws(()=>platformForApproval(a,id,'sona3'),/integration_not_approved/)});
test('disabled endpoint and unsupported origins fail closed before network',async()=>{const url='https://example.test/api/v1/apps/hatchtracker/registered-account';const fetchImpl=()=>{throw Error('must not call network')};assert.equal((await registeredAccountRequest(new Request(url,{method:'POST'}),{},'hatchtracker',{fetchImpl})).status,503);assert.equal((await registeredAccountRequest(new Request(url,{method:'POST',headers:{Origin:'https://evil.test'}}),{},'hatchtracker',{fetchImpl})).status,403);await assert.rejects(verifyAccountApp('not-a-token',fetchImpl),/invalid_app_check/)});

test('valid RSA App Check token, tampering, wrong project and expiry',async()=>{
 const now=2000,appId='1:316863421809:android:aa';
 const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const key=await crypto.subtle.exportKey('jwk',pair.publicKey);key.kid='qa-key';
 const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const claims={iss:'https://firebaseappcheck.googleapis.com/316863421809',aud:['projects/316863421809'],sub:appId,iat:1900,exp:2500};
 const sign=async(c,h={alg:'RS256',typ:'JWT',kid:'qa-key'})=>{const input=b64(h)+'.'+b64(c);const signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',pair.privateKey,new TextEncoder().encode(input));return input+'.'+Buffer.from(signature).toString('base64url')};
 const fetchImpl=async(url)=>{assert.equal(url,'https://firebaseappcheck.googleapis.com/v1/jwks');return Response.json({keys:[key]})};
 const good=await sign(claims);assert.equal(await verifyAccountApp(good,fetchImpl,now),appId);
 const [h,p,sig]=good.split('.');await assert.rejects(verifyAccountApp(h+'.'+b64({...claims,sub:'1:316863421809:android:bb'})+'.'+sig,fetchImpl,now),/invalid_app_check/);
 await assert.rejects(verifyAccountApp(await sign({...claims,aud:['projects/123']}),fetchImpl,now),/invalid_app_check/);
 await assert.rejects(verifyAccountApp(await sign({...claims,exp:now}),fetchImpl,now),/invalid_app_check/);
 await assert.rejects(verifyAccountApp(await sign(claims,{alg:'none',typ:'JWT',kid:'qa-key'}),fetchImpl,now),/invalid_app_check/);
});
test('invalid login times never register; stale sessions cannot update metadata without explicit consent',()=>{
 const args={identity,platform:'android',versionCode:2,now:1100,consent:true};assert.throws(()=>accountRegistrationPlan({...args,identity:{...identity,authTime:1101}}),/invalid_identity/);
 assert.throws(()=>accountRegistrationPlan({...args,identity:{...identity,authTime:NaN}}),/invalid_identity/);
 const existing={fields:{lastSeen:{timestampValue:new Date(1050000).toISOString()}}};assert.equal(accountRegistrationPlan({...args,existing,consent:false}),null);
});
