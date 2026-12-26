import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from './attestation-bridge.mjs';
const pair=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const env={ATTESTATION_ENABLED:'true',VERIFIER_URL:'https://appcore-verifier-demo.run.app',GOOGLE_INVOKER_EMAIL:'invoker@appcore-2026.iam.gserviceaccount.com',GOOGLE_INVOKER_PKCS8_B64:Buffer.from(await crypto.subtle.exportKey('pkcs8',pair.privateKey)).toString('base64'),APPCORE_INTERNAL_SECRET:'a'.repeat(43)};
const req=()=>new Request('https://attestation.internal/verify',{method:'POST',body:'{"test":true}'});
test('private bridge uses signed target audience assertion and forwards only internally',async()=>{
 let calls=0;
 const fetcher=async(url,opt)=>{
   calls++;assert.equal(opt.redirect,'error');
   if(calls===1){
     assert.equal(url,'https://oauth2.googleapis.com/token');
     const jwt=opt.body.get('assertion').split('.');
     const claims=JSON.parse(Buffer.from(jwt[1],'base64url'));
     assert.equal(claims.target_audience,env.VERIFIER_URL);assert.equal(claims.iss,env.GOOGLE_INVOKER_EMAIL);
     assert.ok(await crypto.subtle.verify('RSASSA-PKCS1-v1_5',pair.publicKey,Buffer.from(jwt[2],'base64url'),new TextEncoder().encode(jwt.slice(0,2).join('.'))));
     return Response.json({id_token:'a.b.c'});
   }
   assert.equal(url,env.VERIFIER_URL+'/verify');assert.equal(opt.headers.Authorization,'Bearer a.b.c');assert.equal(opt.headers['X-AppCore-Internal'],env.APPCORE_INTERNAL_SECRET);
   assert.equal(opt.body,'{"test":true}');return Response.json({verified:true});
 };
 assert.deepEqual(await (await handle(req(),env,fetcher)).json(),{verified:true});assert.equal(calls,2);
});
test('disabled, invalid target, unknown route fail closed',async()=>{
 let calls=0;const f=()=>{calls++;throw Error()};
 assert.equal((await handle(req(),{...env,ATTESTATION_ENABLED:'false'},f)).status,503);
 assert.equal((await handle(req(),{...env,VERIFIER_URL:'https://evil.example'},f)).status,503);
 assert.equal((await handle(new Request('https://attestation.internal/other',{method:'POST'}),env,f)).status,403);assert.equal(calls,0);
});
test('remote denial and transport failure fail closed',async()=>{
 assert.equal((await handle(req(),env,async()=>new Response('',{status:403}))).status,403);
 assert.equal((await handle(req(),env,async()=>{throw Error()})).status,503);
});
