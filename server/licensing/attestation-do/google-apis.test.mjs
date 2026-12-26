import {test} from "node:test";
import assert from "node:assert/strict";
import {createGoogleApis,parseRevocations} from "./google-apis.mjs";
test("all revocation statuses denied; serials canonicalized",()=>{
  assert.deepEqual([...parseRevocations({entries:{"000AB":{status:"REVOKED"},"00CD":{status:"SUSPENDED"},"EF":{status:"FUTURE"}}})],["ab","cd","ef"]);
  for(const invalid of [{},{entries:[]},{entries:{z:{status:"REVOKED"}}},{entries:{ab:{status:" "}}},{entries:{ab:{status:1}}}]) assert.throws(()=>parseRevocations(invalid));
});
test("revocations cache expires, never uses stale on transport errors",async()=>{
  let now=1e6,calls=0;
  const api=createGoogleApis({},async(url,options)=>{
    assert.equal(url,"https://android.googleapis.com/attestation/status");assert.equal(options.redirect,"error");
    calls++;return calls===1?Response.json({entries:{ab:{status:"REVOKED"}}}):new Response("",{status:503});
  },()=>now);
  const results=await Promise.all([api.revocations(),api.revocations()]);
  assert.equal(calls,1);results[0].clear();assert.deepEqual([...await api.revocations()],["ab"]);
  now+=300000;await assert.rejects(api.revocations(),/revocation_unavailable/);await assert.rejects(api.revocations(),/revocation_unavailable/);assert.equal(calls,3);
});
test("managed binding authenticates outside code; fixed destination, no bearer header",async()=>{
  let decoded=0;
  const env={PLAY_INTEGRITY_GCP:{async fetch(url,options){
    assert.equal(this,env.PLAY_INTEGRITY_GCP);
    assert.equal(url,"https://playintegrity.googleapis.com/v1/com.cashtracker.app:decodeIntegrityToken");
    assert.equal(options.method,"POST");
    assert.equal(options.redirect,"error");
    assert.deepEqual(options.headers,{"Content-Type":"application/json"});
    assert.equal(JSON.parse(options.body).integrityToken,"test-only-token");
    decoded++;return Response.json({tokenPayloadExternal:{requestDetails:{}}});
  }}};
  const api=createGoogleApis(env,()=>{throw Error("ordinary fetch must never decode or mint a token")});
  await Promise.all([api.decodeIntegrity("test-only-token"),api.decodeIntegrity("test-only-token")]);
  assert.equal(decoded,2);
});
test("legacy static credential environment cannot bypass missing managed binding",async()=>{
  const api=createGoogleApis({PLAY_INTEGRITY_SERVICE_ACCOUNT_EMAIL:"unit-test@example.invalid",PLAY_INTEGRITY_PRIVATE_KEY_PKCS8_B64:"test-only"},()=>{throw Error("unexpected traffic")});
  await assert.rejects(api.decodeIntegrity("token"),/integrity_auth_unavailable/);
});
test("all managed-binding rejections and malformed or oversized verdicts deny",async()=>{
  for(const response of [
    ()=>new Response("",{status:401}),()=>new Response("",{status:403}),
    ()=>new Response(null,{status:302,headers:{location:"https://example.invalid/"}}),
    ()=>new Response("not-json"),()=>new Response("x".repeat(262145)),
    ()=>{throw Error("gcp_impersonation_denied")}
  ]){
    const api=createGoogleApis({PLAY_INTEGRITY_GCP:{fetch:async()=>response()}});
    await assert.rejects(api.decodeIntegrity("test"),/integrity_decode_unavailable/);
  }
});
test("missing credentials and bad inputs fail before any traffic",async()=>{
  let count=0;const api=createGoogleApis({},()=>{count++;throw Error("unexpected")});
  await assert.rejects(api.decodeIntegrity(""),/integrity_required/);
  await assert.rejects(api.decodeIntegrity("x"),/integrity_auth_unavailable/);
  assert.equal(count,0);
});
test("redirect, malformed response and oversized data deny",async()=>{
  for(const response of [()=>new Response(null,{status:302,headers:{location:"https://example.com"}}),()=>new Response("not-json"),()=>new Response("x".repeat(8*1024*1024+1))]){
    const api=createGoogleApis({},async()=>response());
    await assert.rejects(api.revocations(),/revocation_unavailable/);
  }
});
