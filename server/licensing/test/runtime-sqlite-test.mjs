// Local-only real SQLite runtime acceptance. Never include in deployed bundle.
import {DurableObject} from "cloudflare:workers";
import {createWorker} from "../worker.mjs";
import {sqliteLicenseStore} from "../sqlite-store.mjs";
import production,{CashTrackerLicenses} from "../runtime-worker.mjs";
import {b64,digest} from "../crypto.mjs";
export {CashTrackerLicenses};
const enc=new TextEncoder(),DAY=86400000;
const appId="1:316863421809:android:606949df6ce237754f2ad0";
const key=()=>crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
const exported=async(k,fmt)=>b64(await crypto.subtle.exportKey(fmt,k));
const sign=async(k,msg)=>b64(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},k,enc.encode(msg)));
function assert(x,code){if(!x)throw Error(code);}
export class SqliteFixture extends DurableObject{
 async fetch(req){
  const store=sqliteLicenseStore(this.ctx.storage),checks=[];
  const ok=(label,v)=>{assert(v,label);checks.push(label)};
  if(new URL(req.url).pathname==="/persist"){
   const p=await store.snapshot(["licensingPolicies/cashtracker"]);
   return Response.json({persisted:p[0]?.minimumVersion===10});
  }
  const signer=await key(),device=await key(),other=await key();
  const pub=await exported(device.publicKey,"spki");
  const deviceId=await digest(new Uint8Array(await crypto.subtle.exportKey("spki",device.publicKey)));
  let now=1760000000000,attestations=0;
  const env={LICENSING_ENABLED:"true",LICENSING_STATUS_ENABLED:"true",LICENSING_OWNER_UID:"owner",LICENSING_CODE_VAULT_KEY:b64(new Uint8Array(32).fill(7)),LICENSING_SIGNING_KID:"local-fixture",LICENSING_SIGNING_PKCS8:await exported(signer.privateKey,"pkcs8"),LICENSING_SIGNING_SPKI:await exported(signer.publicKey,"spki"),
   ATTESTATION_VERIFIER:{fetch:async(url,options)=>{
    attestations++;assert(url==="https://attestation.internal/verify","exact_attestation_route");
    const d=JSON.parse(options.body);
    if(d.attestation?.deny)return Response.json({error:"device_untrusted"},{status:403});
    return Response.json({verified:true,challenge:d.challenge,deviceId,appId,version:d.version,hardwareBacked:true,deviceLocked:true,verifiedBoot:true,deviceIntegrity:true});
   }}};
  const w=createWorker({store,now:()=>now,verifyUser:async token=>({uid:token.split(".")[0],email:token.split(".")[0]+"@example.invalid"}),verifyApp:async token=>token==="local-app"?appId:"wrong",limiter:{limit:async()=>({success:true})}});
  const call=async(op,data={},uid="owner",admin=true,appCheck="local-app")=>{
   const r=await w.fetch(new Request("https://local.test/v1/"+(admin?"admin/":"")+"apps/cashtracker/"+op,{method:"POST",headers:{Authorization:"Bearer "+uid+".test.test","Content-Type":"application/json","X-Firebase-AppCheck":appCheck},body:JSON.stringify(data)}),env);
   return [r.status,await r.json()];
  };
  const admin=(op,data={})=>call(op,data);
  const user=(op,data={},uid="customer",appCheck="local-app")=>call(op,data,uid,false,appCheck);
  ok("owner-only admin", (await call("policy",{minimumVersion:10},"customer"))[0]===403);
  ok("app check wrong app rejected", (await user("challenge",{version:10},"customer","wrong"))[0]===403);
  ok("set policy", (await admin("policy",{minimumVersion:10}))[0]===200);
  const [issued,record]=await admin("issue",{method:"code",policy:"fixed",maxDevices:1,durationMs:7*DAY,offlineMs:DAY,activationMs:DAY});
  ok("issue code without plaintext storage",issued===200&&record.code?.length===32&&![...this.ctx.storage.sql.exec("SELECT value FROM licensing_records")].some(r=>r.value.includes(record.code)));
  const id=record.license.id;
  ok("encrypted escrow owner reveal", (await admin("code-reveal",{licenseId:id}))[1].code===record.code);
  ok("encrypted escrow denied to nonowner",(await call("code-reveal",{licenseId:id},"customer"))[0]===403);
  ok("list stored license",(await admin("licenses"))[1].rows.some(l=>l.id===id));
  let [,c]=await user("challenge",{version:10});
  const evidence=async(c,deny=false)=>({challengeId:c.id,code:record.code,publicKey:pub,signature:await sign(device.privateKey,c.challenge),attestation:{deny}});
  ok("reject denied attestation",(await user("activate",await evidence(c,true)))[0]===403);
  const activation=await evidence(c);
  const parallel=await Promise.all([user("activate",activation),user("activate",activation)]);
  ok("atomic challenge redemption once",parallel.filter(r=>r[0]===200).length===1&&parallel.filter(r=>r[0]===403).length===1);
  const active=parallel.find(r=>r[0]===200)[1];
  ok("lease issued with real signature",active.lease.split(".").length===3);
  now+=1000;[,c]=await user("challenge",{version:10});
  const [renewed,lease]=await user("renew",{licenseId:id,challengeId:c.id,publicKey:pub,signature:await sign(device.privateKey,c.challenge),attestation:{}});
  ok("renew extends original lease",renewed===200&&lease.expiresAt>active.expiresAt);
  const proof=async(k=device,nonce="n".repeat(32))=>({lease:lease.lease,publicKey:await exported(k.publicKey,"spki"),nonce,timestamp:now,signature:await sign(k.privateKey,["appcore-licensing-status-v1","cashtracker","customer",id,await digest(lease.lease),nonce,now].join(":"))});
  const dbVersions=()=>JSON.stringify([...this.ctx.storage.sql.exec("SELECT path,version FROM licensing_records ORDER BY path")]);
  const versions=dbVersions(),attestationCount=attestations;
  const [status,details]=await user("status",await proof());
  ok("read-only status no new attestation/no DB write",status===200&&details.confirmed&&details.status==="active"&&details.leaseExpiresAt===lease.expiresAt&&!details.lease&&dbVersions()===versions&&attestations===attestationCount);
  ok("other key denied",(await user("status",await proof(other)))[0]===403);
  await admin("suspend",{licenseId:id});
  ok("suspend reaches status",(await user("status",await proof()))[1].status==="suspended");
  await admin("resume",{licenseId:id});
  ok("resume reaches status",(await user("status",await proof()))[1].status==="active");
  await admin("revoke",{licenseId:id});
  ok("revocation reaches status",(await user("status",await proof()))[1].status==="revoked");
  [,c]=await user("challenge",{version:10});
  ok("revoked user cannot renew",(await user("renew",{licenseId:id,challengeId:c.id,publicKey:pub,signature:await sign(device.privateKey,c.challenge),attestation:{}}))[0]===403);
  ok("history persisted",(await admin("history"))[1].rows.some(x=>x.action==="revoke"&&x.licenseId===id));
  let wrong=false;try{await store.transaction(tx=>tx.put("customers/forbidden",{app:"cashtracker"}));}catch{wrong=true;}ok("other collections impossible",wrong);
  let locked=false;const codePath=[...this.ctx.storage.sql.exec("SELECT path FROM licensing_records WHERE kind='Codes'")][0].path;
  try{await store.transaction(tx=>tx.put(codePath,{licenseId:"bad"}));}catch{locked=true;}ok("code records immutable",locked);
  // Pagination and fixed app partition, real SQLite index.
  await store.transaction(async tx=>{for(let n=0;n<53;n++)await tx.put("licensingTemplates/cashtracker_"+String(n).padStart(3,"0"),{app:"cashtracker",name:String(n)});});
  const page=await store.list("Templates","cashtracker"),next=await store.list("Templates","cashtracker",page.next);
  ok("stable bounded pagination",page.rows.length===50&&next.rows.length===3&&new Set([...page.rows,...next.rows].map(x=>x.id)).size===53);
  return Response.json({passed:checks.length,checks,sqlite:true});
 }
}
export default {async fetch(req,env){
 const p=new URL(req.url).pathname;
 if(env.LOCAL_TEST_ONLY!=="yes")return new Response(null,{status:404});
 if(p==="/persist")return env.FIXTURE.get(env.FIXTURE.idFromName("local")).fetch(req);
 if(p!=="/local-test")return new Response(null,{status:404});
 const disabled=await production.fetch(new Request("https://local.test/v1/apps/cashtracker/challenge",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"}),{LICENSING_DATABASE:env.PRODUCTION});
 const wrong=await production.fetch(new Request("https://local.test/records",{method:"POST"}),{LICENSING_DATABASE:env.PRODUCTION});
 const asset=await production.fetch(new Request("https://local.test/admin/"),{ADMIN_ASSETS:{fetch:()=>new Response("admin",{headers:{"Content-Type":"text/html"}})}});
 const assetProtected=asset.status===200&&asset.headers.get("Cache-Control")==="no-store"&&asset.headers.get("X-Frame-Options")==="DENY"&&asset.headers.get("Content-Security-Policy").includes("frame-ancestors 'none'");
 const r=await env.FIXTURE.get(env.FIXTURE.idFromName("local")).fetch(req);
 return Response.json({productionDisabled:disabled.status,privatePathDenied:wrong.status,assetProtected,...await r.json()});
}};
