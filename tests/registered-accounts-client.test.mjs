import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRegisteredAccountClient} from '../sdk/web/registered-accounts.mjs';
const options={projectId:'altabloh',versionCode:12,getIdentityToken:async()=> 'synthetic-user',getAppCheckToken:async()=> 'synthetic-app'};
test('report uses only version and consent; credentials in request headers; no redirects',async()=>{
 let calls=0;const c=createRegisteredAccountClient({...options,fetchImpl:async(url,init)=>{calls++;assert.match(url,/\/altabloh\/registered-account$/);assert.deepEqual(JSON.parse(init.body),{versionCode:12,consent:true});assert.equal(init.headers.Authorization,'Bearer synthetic-user');assert.equal(init.headers['X-Firebase-AppCheck'],'synthetic-app');assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');return Response.json({status:'registered'})}});
 assert.deepEqual(await c.report({consent:true}),{state:'registered',localAccess:true});assert.equal(calls,1)
});
test('unsupported projects, missing tokens, offline and fresh consent preserve local access',async()=>{
 assert.throws(()=>createRegisteredAccountClient({...options,projectId:'sona3'}));
 const absent=createRegisteredAccountClient({...options,getIdentityToken:async()=>null,fetchImpl:()=>{throw Error('must not request')}});assert.equal((await absent.report({consent:true})).state,'verification-unavailable');
 const offline=createRegisteredAccountClient({...options,fetchImpl:async()=>{throw Error('offline')}});assert.deepEqual(await offline.report({consent:true}),{state:'registration-unconfirmed',localAccess:true});
 const deleted=createRegisteredAccountClient({...options,fetchImpl:async()=>Response.json({status:'fresh_consent_required'},{status:409})});assert.equal((await deleted.report({consent:true})).state,'fresh-consent-required');
});

test('default and explicit opt-out never read credentials, obtain App Check or send a request',async()=>{
 let effects=0;
 const attempt=async()=>{effects++;throw Error('unexpected call')};
 const c=createRegisteredAccountClient({...options,getIdentityToken:attempt,getAppCheckToken:attempt,fetchImpl:attempt});
 assert.deepEqual(await c.report(),{state:'not-shared',localAccess:true});
 assert.deepEqual(await c.report({consent:false}),{state:'not-shared',localAccess:true});
 assert.deepEqual(await c.report({consent:'true'}),{state:'invalid-request',localAccess:true});
 assert.equal(effects,0);
});
