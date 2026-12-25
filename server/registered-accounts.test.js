import {test} from 'node:test';import assert from 'node:assert/strict';import {accountRegistrationPlan,platformForApproval,registeredAccountRequest,verifyAccountApp,accountGatewayProof} from './registered-accounts.js';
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
 const existing={fields:{lastSeen:{timestampValue:new Date(1050000).toISOString()}}};assert.equal(accountRegistrationPlan({...args,existing,consent:false}),null);assert.equal(accountRegistrationPlan({...args,existing,consent:true}),null);
});

test('gateway request validates identity, app mapping, settings and atomic fresh registration',async()=>{
 const time=2000,pid='appcore-2026',number='316863421809',appId='1:'+number+':android:65ce4eb0f7ea7bd34f2ad0',user='synthetic-user',gateway='synthetic-gateway';
 const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const token=c=>b64({alg:'RS256',typ:'JWT'})+'.'+b64(c)+'.AA';
 const userToken=token({iss:'https://securetoken.google.com/'+pid,aud:pid,iat:1900,exp:2500,auth_time:1900,sub:user,email:'synthetic@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}});
 const gatewayToken=token({iss:'https://securetoken.google.com/'+pid,aud:pid,iat:1900,exp:2500,sub:gateway,registeredAccountsGateway:true,firebase:{sign_in_provider:'custom'}});
 const keyPair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const key=await crypto.subtle.exportKey('jwk',keyPair.publicKey);key.kid='qa-e2e';
 const input=b64({alg:'RS256',typ:'JWT',kid:key.kid})+'.'+b64({iss:'https://firebaseappcheck.googleapis.com/'+number,aud:['projects/'+number],sub:appId,iat:1900,exp:2500});
 const appToken=input+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keyPair.privateKey,new TextEncoder().encode(input))).toString('base64url');
 let enabled=true,verified=true,marker=true,commits=[],rollback=0;
 const json=x=>Response.json(x),missing=()=>new Response(null,{status:404});
 const fetchImpl=async(url,init={})=>{
  assert.equal(init.redirect,'manual');
  const u=new URL(url);
  if(u.hostname==='firebaseappcheck.googleapis.com')return json({keys:[key]});
  if(u.hostname==='identitytoolkit.googleapis.com'){assert.equal(JSON.parse(init.body).idToken,userToken);return verified?json({users:[{localId:user,email:'synthetic@example.test',emailVerified:true,displayName:'Synthetic QA',validSince:'1800',providerUserInfo:[{providerId:'google.com'}]}]}):new Response(null,{status:400});}
  if(u.hostname==='securetoken.googleapis.com')return json({id_token:gatewayToken});
  assert.equal(u.hostname,'firestore.googleapis.com');assert.equal(init.headers.Authorization,'Bearer '+gatewayToken);assert.equal(init.headers['X-Firebase-AppCheck'],undefined);
  if(u.pathname.endsWith(':beginTransaction'))return json({transaction:'synthetic-tx'});
  if(u.pathname.endsWith(':rollback')){rollback++;return json({});}
  if(u.pathname.endsWith(':commit')){const body=JSON.parse(init.body);assert.equal(body.transaction,'synthetic-tx');commits.push(body.writes);return json({writeResults:[]});}
  assert.equal(u.searchParams.get('transaction'),'synthetic-tx');
  if(u.pathname.endsWith('/registeredAccountApprovals/exmore'))return json({fields:{approved:{booleanValue:true},mode:field('attested-gateway'),androidAppId:field(appId)}});
  if(u.pathname.endsWith('/registeredAccountSettings/exmore'))return json({fields:{enabled:{booleanValue:enabled}}});
  if(u.pathname.endsWith('/registeredAccounts/exmore/items/'+user))return missing();
  if(u.pathname.endsWith('/registeredAccountDeletionMarkers/exmore/items/'+user))return marker?json({updateTime:new Date(1800000).toISOString(),fields:{deletedAt:{timestampValue:new Date(1800000).toISOString()}}}):missing();
  throw Error('Unexpected synthetic route');
 };
 const env={ACCOUNTS_GATEWAY_ENABLED:'true',ACCOUNTS_FIREBASE_API_KEY:'qa-only',ACCOUNTS_GATEWAY_REFRESH_TOKEN:'qa-only'};
 const report=(consent,extra={})=>registeredAccountRequest(new Request('https://example.test/api/v1/apps/exmore/registered-account',{method:'POST',headers:{Authorization:'Bearer '+userToken,'X-Firebase-AppCheck':appToken,'Content-Type':'application/json'},body:JSON.stringify({versionCode:5,consent,...extra})}),env,'exmore',{fetchImpl,now:()=>time});
 assert.equal((await report(false)).status,409);assert.equal(commits.length,0);
 assert.equal((await report(true,{email:'forged@example.test'})).status,400);assert.equal(commits.length,0);
 enabled=false;assert.equal((await report(true)).status,403);assert.equal(commits.length,0);enabled=true;
 verified=false;assert.equal((await report(true)).status,401);assert.equal(commits.length,0);verified=true;
 assert.equal((await report(true)).status,200);assert.equal(commits.length,1);assert.equal(commits[0].length,2);
 assert.equal(commits[0][0].update.fields.email.stringValue,'synthetic@example.test');assert.equal(commits[0][0].update.fields.platform.stringValue,'android');
 assert.equal(commits[0][0].update.fields.versionCode.integerValue,'5');assert.equal(commits[0][1].delete.endsWith('/registeredAccountDeletionMarkers/exmore/items/'+user),true);
 assert.deepEqual(commits[0][0].updateTransforms.map(t=>t.fieldPath),['firstSeen','lastSeen']);assert.ok(rollback>=2);
 marker=false;assert.equal((await report(true)).status,200);assert.equal(commits[1].length,1);
});

test('CashTracker forwards verified App Check to protected Firestore on every transaction operation',async()=>{
 const time=2000,pid='appcore-2026',number='316863421809',appId='1:'+number+':android:606949df6ce237754f2ad0',user='synthetic-user',gateway='synthetic-gateway';
 const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const token=c=>b64({alg:'RS256',typ:'JWT'})+'.'+b64(c)+'.AA';
 const userToken=token({iss:'https://securetoken.google.com/'+pid,aud:pid,iat:1900,exp:2500,auth_time:1900,sub:user,email:'synthetic@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}});
 const gatewayToken=token({iss:'https://securetoken.google.com/'+pid,aud:pid,iat:1900,exp:2500,sub:gateway,registeredAccountsGateway:true,firebase:{sign_in_provider:'custom'}});
 const keyPair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
 const key=await crypto.subtle.exportKey('jwk',keyPair.publicKey);key.kid='qa-e2e';
 const input=b64({alg:'RS256',typ:'JWT',kid:key.kid})+'.'+b64({iss:'https://firebaseappcheck.googleapis.com/'+number,aud:['projects/'+number],sub:appId,iat:1900,exp:2500});
 const appToken=input+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keyPair.privateKey,new TextEncoder().encode(input))).toString('base64url');
 let enabled=true,verified=true,marker=true,commits=[],conflict=false,existing=null;
 const stamp=new Date(1800000).toISOString();
 const json=x=>Response.json(x),missing=()=>new Response(null,{status:404});
 const fetchImpl=async(url,init={})=>{
  assert.equal(init.redirect,'manual');
  const u=new URL(url);
  if(u.hostname!=='firestore.googleapis.com')assert.equal(init.headers?.['X-Firebase-AppCheck'],undefined);
  if(u.hostname==='firebaseappcheck.googleapis.com')return json({keys:[key]});
  if(u.hostname==='identitytoolkit.googleapis.com'){assert.equal(JSON.parse(init.body).idToken,userToken);return verified?json({users:[{localId:user,email:'synthetic@example.test',emailVerified:true,displayName:'Synthetic QA',validSince:'1800',providerUserInfo:[{providerId:'google.com'}]}]}):new Response(null,{status:400});}
  if(u.hostname==='securetoken.googleapis.com')return json({id_token:gatewayToken});
  assert.equal(u.hostname,'firestore.googleapis.com');assert.equal(init.headers.Authorization,'Bearer '+gatewayToken);assert.equal(init.headers['X-Firebase-AppCheck'],appToken);
  if(u.pathname.endsWith(':beginTransaction'))throw Error('CashTracker must not use server transaction begin');
  if(u.pathname.endsWith(':rollback'))throw Error('CashTracker must not need rollback');
  if(u.pathname.endsWith(':commit')){const body=JSON.parse(init.body);assert.equal(body.transaction,undefined);if(conflict)return new Response(null,{status:412});commits.push(body.writes);return json({writeResults:[]});}
  assert.equal(u.searchParams.get('transaction'),null);
  if(u.pathname.endsWith('/registeredAccountApprovals/cashtracker'))return json({updateTime:stamp,fields:{approved:{booleanValue:true},mode:field('attested-gateway'),androidAppId:field(appId)}});
  if(u.pathname.endsWith('/registeredAccountSettings/cashtracker'))return json({updateTime:stamp,fields:{enabled:{booleanValue:enabled}}});
  if(u.pathname.endsWith('/registeredAccounts/cashtracker/items/'+user))return existing?json(existing):missing();
  if(u.pathname.endsWith('/registeredAccountDeletionMarkers/cashtracker/items/'+user))return marker?json({updateTime:new Date(1800000).toISOString(),fields:{deletedAt:{timestampValue:new Date(1800000).toISOString()}}}):missing();
  throw Error('Unexpected synthetic route');
 };
 const env={ACCOUNTS_GATEWAY_ENABLED:'true',ACCOUNTS_FIREBASE_API_KEY:'qa-only',ACCOUNTS_GATEWAY_REFRESH_TOKEN:'qa-only'};
 const report=(consent,extra={})=>registeredAccountRequest(new Request('https://example.test/api/v1/apps/cashtracker/registered-account',{method:'POST',headers:{Authorization:'Bearer '+userToken,'X-Firebase-AppCheck':appToken,'Content-Type':'application/json'},body:JSON.stringify({versionCode:5,consent,...extra})}),env,'cashtracker',{fetchImpl,now:()=>time});
 assert.equal((await report(false)).status,409);assert.equal(commits.length,0);
 assert.equal((await report(true,{email:'forged@example.test'})).status,400);assert.equal(commits.length,0);
 enabled=false;assert.equal((await report(true)).status,403);assert.equal(commits.length,0);enabled=true;
 verified=false;assert.equal((await report(true)).status,401);assert.equal(commits.length,0);verified=true;
 assert.equal((await report(true)).status,200);assert.equal(commits.length,1);assert.equal(commits[0].length,4);assert.deepEqual(commits[0].slice(2).map(w=>w.currentDocument),[{updateTime:stamp},{updateTime:stamp}]);
 assert.equal(commits[0][0].update.fields.email.stringValue,'synthetic@example.test');assert.equal(commits[0][0].update.fields.platform.stringValue,'android');
 assert.equal(commits[0][0].update.fields.versionCode.integerValue,'5');assert.equal(commits[0][1].delete.endsWith('/registeredAccountDeletionMarkers/cashtracker/items/'+user),true);
 assert.deepEqual(commits[0][0].updateTransforms.map(t=>t.fieldPath),['firstSeen','lastSeen']);assert.deepEqual(commits[0][0].currentDocument,{exists:false});
 marker=false;assert.equal((await report(true)).status,200);assert.equal(commits[1].length,4);assert.ok(commits[1][3].verify.includes('registeredAccountDeletionMarkers/cashtracker/items/'));assert.deepEqual(commits[1][3].currentDocument,{exists:false});
 conflict=true;assert.equal((await report(true)).status,409);assert.equal(commits.length,2);conflict=false;
 existing={updateTime:stamp,fields:{lastSeen:{timestampValue:new Date(2000000).toISOString()}}};assert.equal((await report(true)).status,200);assert.equal(commits[2].length,4);assert.ok(commits[2].every(w=>w.verify&&!w.update&&!w.delete));
});

test('gateway credential proof is WIF-gated, confirms actual identity and never returns tokens',async()=>{
 const url='https://example.test/internal/registered-accounts-proof',now=2000,uid='appcore-accounts-gateway-47f0d1bd3a';
 const env={ACCOUNTS_GATEWAY_ENABLED:'true',ACCOUNTS_FIREBASE_API_KEY:'qa-key',ACCOUNTS_GATEWAY_REFRESH_TOKEN:'qa-proof-only'};
 const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const token=b64({alg:'RS256'})+'.'+b64({sub:uid,aud:'appcore-2026',iss:'https://securetoken.google.com/appcore-2026',iat:1900,exp:2500,firebase:{sign_in_provider:'custom'},registeredAccountsGateway:true})+'.AA';
 let calls=0;
 const fetchImpl=async u=>{calls++;if(u.startsWith('https://securetoken.googleapis.com/'))return Response.json({id_token:token});if(u.startsWith('https://identitytoolkit.googleapis.com/'))return Response.json({users:[{localId:uid}]});throw Error('unexpected network')};
 const req=()=>new Request(url,{method:'POST',headers:{Authorization:'Bearer a.b.c'}});
 assert.equal((await accountGatewayProof(new Request(url,{method:'POST'}),env,{fetchImpl,acquire:async()=>{}})).status,401);
 assert.equal((await accountGatewayProof(req(),env,{fetchImpl,acquire:async()=>{throw Error('denied')}})).status,403);
 assert.equal(calls,0);
 const r=await accountGatewayProof(req(),env,{fetchImpl,now:()=>now,acquire:async()=>{}});
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{status:'gateway_verified',writeTested:false});assert.equal(calls,2);
});

test('authenticated proof classifies failed refresh without disclosing credentials',async()=>{
 const req=new Request('https://example.test/internal/registered-accounts-proof',{method:'POST',headers:{Authorization:'Bearer a.b.c'}});
 const r=await accountGatewayProof(req,{ACCOUNTS_GATEWAY_ENABLED:'true',ACCOUNTS_FIREBASE_API_KEY:'private-qa',ACCOUNTS_GATEWAY_REFRESH_TOKEN:'private-qa-refresh'},{acquire:async()=>{},fetchImpl:async()=>Response.json({error:{message:'INVALID_REFRESH_TOKEN'}},{status:400})});
 assert.equal(r.status,503);assert.deepEqual(await r.json(),{status:'gateway_refresh_invalid'});
});

test('gateway refresh never follows upstream redirects',async()=>{
 const request=new Request('https://example.test/internal/registered-accounts-proof',{method:'POST',headers:{Authorization:'Bearer a.b.c'}});
 let calls=0;
 const r=await accountGatewayProof(request,{ACCOUNTS_GATEWAY_ENABLED:'true',ACCOUNTS_FIREBASE_API_KEY:'private-qa',ACCOUNTS_GATEWAY_REFRESH_TOKEN:'private-qa-redirect'},{acquire:async()=>{},fetchImpl:async(u,init)=>{calls++;assert.equal(init.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://example.test/redirect'}})}});
 assert.equal(calls,1);assert.equal(r.status,503);assert.deepEqual(await r.json(),{status:'gateway_refresh_transport_error'});
});

test('CashTracker registry accepts only its exact approved Android app identity',async()=>{
 const cash='1:316863421809:android:606949df6ce237754f2ad0';
 const hatch='1:316863421809:android:aa';
 const approval=id=>({fields:{approved:{booleanValue:true},mode:field('attested-gateway'),androidAppId:field(id)}});
 assert.equal(platformForApproval(approval(cash),cash,'cashtracker'),'android');
 assert.throws(()=>platformForApproval(approval(hatch),hatch,'cashtracker'),/wrong_application/);
 assert.throws(()=>platformForApproval(approval(cash),hatch,'cashtracker'),/wrong_application/);
 const route='https://example.test/api/v1/apps/cashtracker/registered-account';
 const env={ACCOUNTS_GATEWAY_ENABLED:'true',ACCOUNTS_FIREBASE_API_KEY:'qa',ACCOUNTS_GATEWAY_REFRESH_TOKEN:'qa'};
 const fetchImpl=()=>{throw Error('No network for rejected requests')};
 assert.equal((await registeredAccountRequest(new Request(route,{method:'POST'}),env,'cashtracker',{fetchImpl})).status,401);
 assert.equal((await registeredAccountRequest(new Request(route,{method:'POST',headers:{Origin:'https://al-tabloh.web.app'}}),env,'cashtracker',{fetchImpl})).status,403);
});

test('CashTracker 503 emits only sanitized stage/status diagnostics; other apps unchanged',async()=>{
 const logs=[],original=console.warn;console.warn=value=>logs.push(JSON.parse(value));
 try{
  const rq=(app,headers={},body={versionCode:8,consent:true})=>new Request('https://example.test/api/v1/apps/'+app+'/registered-account',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  assert.equal((await registeredAccountRequest(rq('cashtracker'),{},'cashtracker')).status,503);
  assert.deepEqual(logs,[{event:'cashtracker-account-failure',stage:'configuration',status:503,code:'integration_disabled'}]);
  const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
  const fakeToken=b64({alg:'RS256',typ:'JWT',kid:'fake-secret-key'})+'.'+b64({iss:'https://firebaseappcheck.googleapis.com/316863421809',aud:['projects/316863421809'],sub:'1:316863421809:android:606949df6ce237754f2ad0',iat:1900,exp:2500})+'.AA';
  const env={ACCOUNTS_GATEWAY_ENABLED:'true',ACCOUNTS_FIREBASE_API_KEY:'personal-test-secret',ACCOUNTS_GATEWAY_REFRESH_TOKEN:'refresh-test-secret'};
  const res=await registeredAccountRequest(rq('cashtracker',{Authorization:'Bearer sensitive-user-token','X-Firebase-AppCheck':fakeToken}),env,'cashtracker',{now:()=>2000,fetchImpl:async()=>new Response(null,{status:503})});
  assert.equal(res.status,503);
  assert.deepEqual(await res.json(),{status:'attestation_unavailable'});
  assert.deepEqual(logs.at(-1),{event:'cashtracker-account-failure',stage:'app-check',status:503,code:'attestation_unavailable',upstreamStatus:503});
  assert.equal(logs.length,2);
  assert.equal((await registeredAccountRequest(rq('hatchtracker'),{},'hatchtracker')).status,503);
  assert.equal(logs.length,2);
 }finally{console.warn=original}
});

test('CashTracker WIF storage probe reads only fixed settings and approval and verifies without mutations',async()=>{
 const url='https://example.test/internal/registered-accounts-proof',now=2000,uid='appcore-accounts-gateway-47f0d1bd3a';
 const env={ACCOUNTS_GATEWAY_ENABLED:'true',ACCOUNTS_FIREBASE_API_KEY:'qa-key',ACCOUNTS_GATEWAY_REFRESH_TOKEN:'qa-proof-storage'};
 const b64=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const token=b64({alg:'RS256'})+'.'+b64({sub:uid,aud:'appcore-2026',iss:'https://securetoken.google.com/appcore-2026',iat:1900,exp:2500,firebase:{sign_in_provider:'custom'},registeredAccountsGateway:true})+'.AA';
 let calls=0;
 const fetchImpl=async(u,init)=>{calls++;if(u.startsWith('https://securetoken.googleapis.com/'))return Response.json({id_token:token});if(u.startsWith('https://identitytoolkit.googleapis.com/'))return Response.json({users:[{localId:uid}]});
  assert.equal(init.headers.Authorization,'Bearer '+token);
  if(u.endsWith('/registeredAccountApprovals/cashtracker')||u.endsWith('/registeredAccountSettings/cashtracker'))return Response.json({updateTime:'2026-12-25T00:00:00Z',fields:{private:'do-not-return'}});
  if(u.endsWith(':beginTransaction'))return Response.json({error:{message:'Missing or insufficient permissions'}},{status:403});
  if(u.endsWith('/cashtracker-storage-probe-do-not-create'))return new Response(null,{status:404});
  if(u.endsWith(':commit')){let writes=JSON.parse(init.body).writes;assert.equal(writes.length,4);assert.deepEqual(writes.slice(2).map(x=>x.currentDocument),[{exists:false},{exists:false}]);assert.ok(writes.every(w=>Object.keys(w).sort().join(',')==='currentDocument,verify'));return Response.json({writeResults:[]});}
  throw Error('unexpected route');
 };
 const req=()=>new Request(url,{method:'POST',headers:{Authorization:'Bearer a.b.c','X-AppCore-CashTracker-Probe':'1'}});
 assert.equal((await accountGatewayProof(req(),env,{fetchImpl,acquire:async()=>{throw Error('denied')}})).status,403);assert.equal(calls,0);
 const response=await accountGatewayProof(req(),env,{fetchImpl,now:()=>now,acquire:async()=>{}});
 assert.equal(response.status,200);const result=await response.json();assert.equal(result.summary.begin.http,403);assert.equal(result.summary.verify.http,200);assert.equal(result.writeTested,false);assert.ok(!JSON.stringify(result).includes('do-not-return'));
});
