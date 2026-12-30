import test from "node:test";
import assert from "node:assert/strict";
import {createWorker} from "./worker.mjs";
import {b64,digest} from "./crypto.mjs";
const app="exmore",appId="1:316863421809:android:65ce4eb0f7ea7bd34f2ad0",enc=new TextEncoder();
const DAY=86400000;
const createKey=()=>crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
const exportKey=async (format,key)=>b64(await crypto.subtle.exportKey(format,key));
const sign=async (k,msg)=>b64(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},k,enc.encode(msg)));
function memory(){
 const data=new Map();let writes=0,broken=false;
 return {data,get writes(){return writes;},set broken(v){broken=v;},async transaction(fn){
  if(broken)throw Error("simulated storage failure");
  const draft=structuredClone(data);let count=0;
  const r=await fn({get:async p=>draft.get(p)??null,put:async(p,v)=>{draft.set(p,structuredClone(v));count++;}});
  if(count){writes+=count;data.clear();for(const [k,v] of draft)data.set(k,v);}
  return r;
 }};
}
test("ExMore lifecycle with real lease signing and device proof; isolated status read-only",async()=>{
 let now=1760000000000,verifications=0;
 const store=memory(),key=await createKey(),device=await createKey(),other=await createKey();
 const publicKey=await exportKey("spki",device.publicKey),deviceId=await digest(new Uint8Array(await crypto.subtle.exportKey("spki",device.publicKey)));
 const env={LICENSING_ENABLED:"true",EXMORE_LICENSING_ENABLED:"true",EXMORE_LICENSING_STATUS_ENABLED:"true",LICENSING_STATUS_ENABLED:"true",LICENSING_OWNER_UID:"owner",LICENSING_CODE_VAULT_KEY:b64(new Uint8Array(32).fill(7)),LICENSING_SIGNING_KID:"test-kid",LICENSING_SIGNING_PKCS8:await exportKey("pkcs8",key.privateKey),LICENSING_SIGNING_SPKI:await exportKey("spki",key.publicKey),
  // Test-only service response; never imported by production code. The public
  // worker still checks exact contract and the device signature itself.
  ATTESTATION_VERIFIER:{fetch:async(url,opt)=>{
   verifications++;assert.equal(url,"https://attestation.internal/verify");const d=JSON.parse(opt.body);
   if(d.attestation?.deny)return Response.json({error:"device_untrusted"},{status:403});
   return Response.json({verified:true,challenge:d.challenge,deviceId,appId,version:d.version,hardwareBacked:true,deviceLocked:true,verifiedBoot:true,deviceIntegrity:true});
  }}};
 const deps={store,now:()=>now,limiter:{limit:async()=>({success:true})},verifyApp:async()=>appId,verifyUser:async t=>({uid:t.split(".")[0],email:t.split(".")[0]+"@example.com"})};
 const w=createWorker(deps);
 const call=async(action,body,uid="user",admin=false)=>{
  const r=await w.fetch(new Request("https://isolated.test/v1/"+(admin?"admin/":"")+"apps/"+app+"/"+action,{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+uid+".x.x","X-Firebase-AppCheck":"test-only"},body:JSON.stringify(body)}),env);
  return [r.status,await r.json()];
 };
 const admin=(action,body)=>call(action,body,"owner",true);
 const cross=await w.fetch(new Request("https://isolated.test/v1/apps/cashtracker/challenge",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer user.x.x","X-Firebase-AppCheck":"test-only"},body:JSON.stringify({version:101})}),env);
 assert.equal(cross.status,403);
 assert.equal((await admin("policy",{minimumVersion:10}))[0],200);
 env.EXMORE_LICENSING_ENABLED="false";
 assert.equal((await call("challenge",{version:10}))[0],503);
 env.EXMORE_LICENSING_ENABLED="true";
 env.LICENSING_ENABLED="false"; // CashTracker may be stopped independently.
 const [issue,{license,code}]=await admin("issue",{method:"code",policy:"fixed",maxDevices:1,durationMs:7*DAY,offlineMs:DAY,activationMs:DAY});
 assert.equal(issue,200);
 async function redeem(action,deny=false){
  const [status,c]=await call("challenge",{version:10});assert.equal(status,200);
  return call(action,{licenseId:license.id,...(action==="activate"?{code}:{}),challengeId:c.id,publicKey,signature:await sign(device.privateKey,c.challenge),attestation:{deny}});
 }
 assert.equal((await redeem("activate",true))[0],403);
 const [activated,a]=await redeem("activate");assert.equal(activated,200);assert.ok(a.lease);
 now+=1000;
 const [renewed,b]=await redeem("renew");assert.equal(renewed,200);assert.ok(b.expiresAt>a.expiresAt);
 async function proof(lease=b.lease,k=device,uid="user",timestamp=now,nonce="a".repeat(32)){
  const pub=await exportKey("spki",k.publicKey),message=["appcore-licensing-status-v1",app,uid,license.id,await digest(lease),nonce,timestamp].join(":");
  return {lease,publicKey:pub,signature:await sign(k.privateKey,message),nonce,timestamp};
 }
 const initial=store.writes,v=verifications;
 const active=await call("status",await proof());assert.deepEqual(active,[200,{confirmed:true,status:"active",nonce:"a".repeat(32),serverTime:now,leaseExpiresAt:b.expiresAt}]);
 assert.equal(store.writes,initial);assert.equal(verifications,v);assert.equal(active[1].lease,undefined);
 assert.equal((await call("status",await proof(b.lease,other)))[0],403);
 assert.equal((await call("status",await proof(b.lease,device,"another"),"another"))[0],403);
 assert.equal((await call("status",await proof(b.lease,device,"user",now-120001)))[0],403);
 const tampered=b.lease.slice(0,-6)+"AAAAAA";assert.equal((await call("status",await proof(tampered)))[0],403);
 assert.equal(store.writes,initial);assert.equal(verifications,v);
 assert.equal((await admin("suspend",{licenseId:license.id}))[0],200);
 assert.equal((await call("status",await proof()))[1].status,"suspended");
 assert.equal((await admin("resume",{licenseId:license.id}))[0],200);
 assert.equal((await call("status",await proof()))[1].status,"active");
 const previous=now;now=b.expiresAt+1;
 assert.equal((await call("status",await proof()))[1].status,"renewal_required");
 now=previous;
 assert.equal((await admin("policy",{minimumVersion:11}))[0],200);
 assert.equal((await call("status",await proof()))[1].status,"update_required");
 assert.equal((await admin("policy",{minimumVersion:10}))[0],200);
 assert.equal((await admin("revoke",{licenseId:license.id}))[0],200);
 const writes=store.writes;
 assert.equal((await call("status",await proof()))[1].status,"revoked");
 assert.equal(store.writes,writes);assert.equal(verifications,v);
 store.broken=true;
 const unavailable=await call("status",await proof());assert.equal(unavailable[0],503);assert.notEqual(unavailable[1].confirmed,true);
 store.broken=false;env.EXMORE_LICENSING_STATUS_ENABLED="false";
 assert.equal((await call("status",await proof()))[0],503);
});
