import {test} from "node:test";
import assert from "node:assert/strict";
import {generateKeyPairSync,verify} from "node:crypto";
import {createGoogleApis,parseRevocations} from "./google-apis.mjs";
const {privateKey,publicKey}=generateKeyPairSync("rsa",{modulusLength:2048});
const env={PLAY_INTEGRITY_SERVICE_ACCOUNT_EMAIL:"isolated-test@example-test.iam.gserviceaccount.com",PLAY_INTEGRITY_PRIVATE_KEY_PKCS8_B64:privateKey.export({type:"pkcs8",format:"der"}).toString("base64")};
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
test("OAuth assertion is signed, scope fixed and decode destination fixed; cache reused",async()=>{
  let auth=0,decoded=0;
  const api=createGoogleApis(env,async(url,options)=>{
    assert.equal(options.redirect,"error");
    if(url==="https://oauth2.googleapis.com/token"){
      auth++;
      assert.equal(options.body.get("grant_type"),"urn:ietf:params:oauth:grant-type:jwt-bearer");
      const [head,payload,sig]=options.body.get("assertion").split(".");
      assert.ok(verify("RSA-SHA256",Buffer.from(head+"."+payload),publicKey,Buffer.from(sig,"base64url")));
      const claims=JSON.parse(Buffer.from(payload,"base64url"));
      assert.equal(claims.scope,"https://www.googleapis.com/auth/playintegrity");
      assert.equal(claims.aud,url);assert.equal(claims.iss,env.PLAY_INTEGRITY_SERVICE_ACCOUNT_EMAIL);assert.equal(claims.exp-claims.iat,300);
      return Response.json({access_token:"TEST_ONLY",token_type:"Bearer",expires_in:3600});
    }
    assert.equal(url,"https://playintegrity.googleapis.com/v1/com.cashtracker.app:decodeIntegrityToken");
    assert.equal(options.headers.Authorization,"Bearer TEST_ONLY");
    assert.equal(JSON.parse(options.body).integrityToken,"test-only-token");
    decoded++;return Response.json({tokenPayloadExternal:{requestDetails:{}}});
  });
  await Promise.all([api.decodeIntegrity("test-only-token"),api.decodeIntegrity("test-only-token")]);
  assert.equal(auth,1);assert.equal(decoded,2);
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
