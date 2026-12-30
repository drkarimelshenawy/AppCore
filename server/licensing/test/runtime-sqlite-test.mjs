// Local-only real SQLite runtime acceptance. Never include in deployed bundle.
import {DurableObject} from "cloudflare:workers";
import {createWorker} from "../worker.mjs";
import {sqliteLicenseStore} from "../sqlite-store.mjs";
import production,{CashTrackerLicenses} from "../runtime-worker.mjs";
import {b64,digest,unb64} from "../crypto.mjs";
export {CashTrackerLicenses};
const enc=new TextEncoder(),DAY=86400000;
const appIds={cashtracker:"1:316863421809:android:606949df6ce237754f2ad0",exmore:"1:316863421809:android:65ce4eb0f7ea7bd34f2ad0"};
const key=()=>crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
const exported=async(k,fmt)=>b64(await crypto.subtle.exportKey(fmt,k));
const sign=async(k,msg)=>b64(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},k,enc.encode(msg)));
function assert(x,code){if(!x)throw Error(code);}
export class SqliteFixture extends DurableObject{
 async fetch(req){
  const path=new URL(req.url).pathname;
  const app=path.endsWith("-exmore")?"exmore":"cashtracker",appId=appIds[app];
  const store=sqliteLicenseStore(this.ctx.storage,app),checks=[];
  const ok=(label,v)=>{assert(v,label);checks.push(label)};
  if(path.startsWith("/persist")){
   const p=await store.snapshot(["licensingPolicies/"+app]);
   const other=app==="cashtracker"?"exmore":"cashtracker";
   const [foreign]=await store.snapshot(["licensingPolicies/"+other]);
   return Response.json({persisted:p[0]?.minimumVersion===10,isolated:foreign===null,app});
  }
  const signer=await key(),device=await key(),other=await key();
  const pub=await exported(device.publicKey,"spki");
  const deviceId=await digest(new Uint8Array(await crypto.subtle.exportKey("spki",device.publicKey)));
  let now=1760000000000,attestations=0;
  const env={LICENSING_ENABLED:app==="cashtracker"?"true":"false",LICENSING_STATUS_ENABLED:app==="cashtracker"?"true":"false",EXMORE_LICENSING_ENABLED:app==="exmore"?"true":"false",EXMORE_LICENSING_STATUS_ENABLED:app==="exmore"?"true":"false",LICENSING_OWNER_UID:"owner",LICENSING_CODE_VAULT_KEY:b64(new Uint8Array(32).fill(7)),LICENSING_SIGNING_KID:"local-fixture",LICENSING_SIGNING_PKCS8:await exported(signer.privateKey,"pkcs8"),LICENSING_SIGNING_SPKI:await exported(signer.publicKey,"spki"),
   ATTESTATION_VERIFIER:{fetch:async(url,options)=>{
    attestations++;assert(url==="https://attestation.internal/verify","exact_attestation_route");
    const d=JSON.parse(options.body);
    if(d.attestation?.deny)return Response.json({error:"device_untrusted"},{status:403});
    return Response.json({verified:true,challenge:d.challenge,deviceId:await digest(unb64(d.publicKey)),appId,version:d.version,hardwareBacked:true,deviceLocked:true,verifiedBoot:true,deviceIntegrity:true});
   }}};
  const w=createWorker({store,now:()=>now,verifyUser:async token=>({uid:token.split(".")[0],email:token.split(".")[0]+"@example.invalid"}),verifyApp:async token=>token==="local-app"?appId:"wrong",limiter:{limit:async()=>({success:true})}});
  const call=async(op,data={},uid="owner",admin=true,appCheck="local-app")=>{
   const r=await w.fetch(new Request("https://local.test/v1/"+(admin?"admin/":"")+"apps/"+app+"/"+op,{method:"POST",headers:{Authorization:"Bearer "+uid+".test.test","Content-Type":"application/json","X-Firebase-AppCheck":appCheck},body:JSON.stringify(data)}),env);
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
  const proof=async(k=device,nonce="n".repeat(32))=>({lease:lease.lease,publicKey:await exported(k.publicKey,"spki"),nonce,timestamp:now,signature:await sign(k.privateKey,["appcore-licensing-status-v1",app,"customer",id,await digest(lease.lease),nonce,now].join(":"))});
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
  let wrong=false;try{await store.transaction(tx=>tx.put("customers/forbidden",{app}));}catch{wrong=true;}ok("other collections impossible",wrong);
  let locked=false;const codePath=[...this.ctx.storage.sql.exec("SELECT path FROM licensing_records WHERE kind='Codes'")][0].path;
  try{await store.transaction(tx=>tx.put(codePath,{licenseId:"bad"}));}catch{locked=true;}ok("code records immutable",locked);
  // Deletion requires revocation, explicit owner confirmation and leaves
  // only a minimal revoked tombstone; a signed old lease still gets denial.
  const [otherIssued,otherRecord]=await admin("issue",{method:"gmail",email:"another@example.invalid",policy:"fixed",maxDevices:1,durationMs:DAY,offlineMs:DAY,activationMs:DAY,tier:"full"});
  ok("active license cannot be deleted",otherIssued===200&&(await admin("delete",{licenseId:otherRecord.license.id,confirm:true}))[0]===409);
  ok("nonowner cannot delete",(await call("delete",{licenseId:id,confirm:true},"customer"))[0]===403);
  ok("delete requires explicit confirmation",(await admin("delete",{licenseId:id}))[0]===409);
  ok("revoked license deleted",(await admin("delete",{licenseId:id,confirm:true}))[1].deleted===true);
  ok("deleted record hidden and unrelated record unchanged",(await admin("read",{licenseId:id}))[0]===404&&!(await admin("licenses"))[1].rows.some(l=>l.id===id)&&(await admin("licenses"))[1].rows.some(l=>l.id===otherRecord.license.id&&l.status==="active"));
  const tomb=await store.snapshot(["licensingLicenses/"+id,"licensingSecrets/"+id]);
  ok("tombstones contain no personal data or encrypted code",tomb[0].deleted===true&&Object.keys(tomb[0]).sort().join(",")==="app,deleted,id,status"&&tomb[1].deleted===true&&!tomb[1].sealed);
  ok("deleted lease still receives confirmed revoked status",(await user("status",await proof()))[1].status==="revoked");
  ok("deleted code cannot be revealed or imported",(await admin("code-reveal",{licenseId:id}))[0]===404&&(await admin("code-import",{licenseId:id,code:record.code}))[0]===404);
  [,c]=await user("challenge",{version:10});
  ok("deleted code cannot be activated",(await user("activate",await evidence(c)))[1].error==="revoked");
  ok("minimal deletion audit retained",(await admin("history"))[1].rows.some(x=>x.action==="delete"&&x.licenseId===id));
  const gp={method:"gmail",email:"renewable@example.invalid",policy:"fixed",maxDevices:1,durationMs:DAY,offlineMs:DAY,activationMs:DAY,tier:"full"};
  const [,gmailRecord]=await admin("issue",gp);
  await admin("revoke",{licenseId:gmailRecord.license.id});
  await admin("delete",{licenseId:gmailRecord.license.id,confirm:true});
  ok("deleted gmail may be issued a new distinct license",(await admin("issue",gp))[0]===200);
  const [lifeCode,life]=await admin("issue",{method:"code",policy:"fixed",tier:"full",permanent:true,maxDevices:1,durationMs:null,offlineMs:DAY,activationMs:DAY});
  ok("permanent record is explicit and has no expiry",lifeCode===200&&life.license.permanent===true&&life.license.expiresAt===null);
  [,c]=await user("challenge",{version:10});
  const lifeActivation={...await evidence(c),code:life.code};
  const [lifeStatus,lifeGrant]=await user("activate",lifeActivation);
  ok("permanent activation has bounded offline lease",lifeStatus===200&&lifeGrant.expiresAt===now+DAY);
  const [multiCode,multi]=await admin("issue",{method:"code",policy:"fixed",tier:"full",maxAccounts:2,maxDevices:1,durationMs:7*DAY,offlineMs:DAY,activationMs:DAY});
  ok("multi-account code issued",multiCode===200&&multi.license.maxAccounts===2);
  async function activateMulti(uid,renew=false){
   const [,ch]=await user("challenge",{version:10},uid);
   return user(renew?"renew":"activate",{challengeId:ch.id,...(renew?{licenseId:multi.license.id}:{code:multi.code}),publicKey:pub,signature:await sign(device.privateKey,ch.challenge),attestation:{}},uid);
  }
  ok("unregistered UID cannot renew a multi-account license by ID",(await activateMulti("notregistered",true))[1].error==="activation_required");
  const [m1,mLease1]=await activateMulti("multi-one"),[m2,mLease2]=await activateMulti("multi-two");
  const lr=(await admin("read",{licenseId:multi.license.id}))[1].license;
  ok("two accounts activate on same hardware with separate signed leases",m1===200&&m2===200&&mLease1.lease!==mLease2.lease&&lr.accounts.length===2&&lr.devices.length===1);
  ok("third account rejected",(await activateMulti("multi-three"))[1].error==="account_limit");
  const mproof=async(uid,lease)=>({lease:lease.lease,publicKey:pub,nonce:"m".repeat(32),timestamp:now,signature:await sign(device.privateKey,["appcore-licensing-status-v1",app,uid,multi.license.id,await digest(lease.lease),"m".repeat(32),now].join(":"))});
  ok("both accounts get their own active status",(await user("status",await mproof("multi-one",mLease1),"multi-one"))[1].status==="active"&&(await user("status",await mproof("multi-two",mLease2),"multi-two"))[1].status==="active");
  ok("different UID cannot reuse the other account lease",(await user("status",await mproof("multi-one",mLease1),"multi-two"))[0]===403);
  const [rep]=await admin("reset-gmail",{licenseId:multi.license.id,accountEmail:"multi-two@example.invalid",email:"multi-new@example.invalid",overrideFixed:true,reason:"approved"});
  ok("one account replacement is independent",rep===200&&(await user("status",await mproof("multi-two",mLease2),"multi-two"))[1].status==="account_changed"&&(await user("status",await mproof("multi-one",mLease1),"multi-one"))[1].status==="active");
  ok("replacement cannot activate during prior offline lease",(await activateMulti("multi-new"))[1].error==="account_drain_pending");
  now+=DAY;
  ok("replacement activates after drain",(await activateMulti("multi-new"))[0]===200);
  const mailMulti={method:"gmail",policy:"fixed",tier:"full",maxAccounts:2,maxDevices:1,durationMs:7*DAY,offlineMs:DAY,activationMs:DAY,emails:["mail-one@example.invalid","mail-two@example.invalid"]};
  const [mailIssued,mailLicense]=await admin("issue",mailMulti);
  ok("explicit email allowlist indexed atomically",mailIssued===200&&(await admin("issue",mailMulti))[1].error==="gmail_license_exists");
  async function mailActivate(uid){const [,ch]=await user("challenge",{version:10},uid);return user("activate",{challengeId:ch.id,publicKey:pub,signature:await sign(device.privateKey,ch.challenge),attestation:{}},uid);}
  ok("authorized mail accounts work without code",(await mailActivate("mail-one"))[0]===200&&(await mailActivate("mail-two"))[0]===200&&(await mailActivate("mail-three"))[1].error==="license_not_found");
  await admin("revoke",{licenseId:mailLicense.license.id});await admin("delete",{licenseId:mailLicense.license.id,confirm:true});
  ok("deletion clears only matching mail indexes", (await admin("issue",mailMulti))[0]===200);
  // Automatic trials use an immutable per-UID, email and attested-key journal;
  // manual licensing is never in the generation cutoff.
  const td=7*DAY,trialKey=await key(),anotherTrialKey=await key(),newKey=await key();
  const trialVersion=app==="exmore"?101:13;
  async function trial(uid,k=trialKey,version=trialVersion,extra={autoTrial:true}){
    const [cs,ch]=await user("challenge",{version},uid);
    if(cs!==200)return [cs,ch];
    return user("activate",{...extra,challengeId:ch.id,publicKey:await exported(k.publicKey,"spki"),signature:await sign(k.privateKey,ch.challenge),attestation:{}},uid);
  }
  const tp=async(uid,lease,k)=>({lease:lease.lease,publicKey:await exported(k.publicKey,"spki"),nonce:"t".repeat(32),timestamp:now,signature:await sign(k.privateKey,["appcore-licensing-status-v1",app,uid,lease.licenseId,await digest(lease.lease),"t".repeat(32),now].join(":"))});
  ok("automatic trial disabled by default",(await admin("trial-policy-read"))[1].autoTrial.enabled===false&&(await trial("trial-a"))[1].error==="trial_disabled");
  ok("nonowner cannot change trial policy",(await call("trial-policy",{enabled:true,durationMs:td},"customer"))[0]===403);
  ok("enable trial policy",(await admin("trial-policy",{enabled:true,durationMs:td}))[0]===200);
  ok("legacy client or no explicit request never issues",(await trial("trial-a",trialKey,trialVersion-1))[1].error==="license_not_found"&&(await trial("trial-a",trialKey,trialVersion,{}))[1].error==="license_not_found");
  const race=await Promise.all([trial("trial-a"),trial("trial-a")]);
  const a=race[0][1],a2=race[1][1];
  ok("concurrent trial activation creates exactly one license",race.every(x=>x[0]===200)&&a.licenseId===a2.licenseId);
  const aRecord=(await admin("read",{licenseId:a.licenseId}))[1].license;
  ok("trial signed and bounded by original entitlement",JSON.parse(new TextDecoder().decode(unb64(a.lease.split(".")[1]))).autoTrial===true&&aRecord.tier==="trial"&&aRecord.autoTrialGeneration===1&&aRecord.expiresAt===now+td&&a.expiresAt===now+3*DAY);
  ok("different UID same attested device key refused",(await trial("trial-other"))[1].error==="trial_already_used");
  ok("same UID different attested key refused",(await trial("trial-a",newKey))[1].error==="trial_already_used");
  await admin("policy",{minimumVersion:10});
  ok("version policy edits preserve trial setting",(await admin("trial-policy-read"))[1].autoTrial.enabled===true);
  await admin("trial-policy",{enabled:false,durationMs:td,stopMode:"new-only"});
  ok("new-only stop denies genuinely new claims",(await trial("trial-b",anotherTrialKey))[1].error==="trial_disabled");
  ok("new-only stop preserves existing signed lease",(await user("status",await tp("trial-a",a,trialKey),"trial-a"))[1].status==="active");
  now+=1000;
  const [re,renewTrial]=await trial("trial-a");
  ok("existing trial may retry without extending entitlement",re===200&&renewTrial.licenseId===a.licenseId&&(await admin("read",{licenseId:a.licenseId}))[1].license.expiresAt===aRecord.expiresAt);
  await admin("trial-policy",{enabled:true,durationMs:td});
  const [bs,b]=await trial("trial-b",anotherTrialKey);
  ok("enable admits new eligible account",bs===200);
  const [,manualFresh]=await admin("issue",{...gp,email:"trial-manual@example.invalid"});
  const [,manualTrial]=await admin("issue",{...gp,tier:"trial",email:"manual-trial@example.invalid"});
  const [,manualTrialLease]=await trial("manual-trial",trialKey);
  ok("manual direct mail has priority over trial",(await trial("trial-manual",trialKey))[1].licenseId===manualFresh.license.id);
  ok("trial all-stop requires explicit confirmation",(await admin("trial-policy",{enabled:false,durationMs:td,stopMode:"all"}))[0]===400);
  ok("upgrade retains normal full access",(await admin("upgrade",{licenseId:a.licenseId,durationMs:DAY}))[1].license.tier==="full");
  await admin("trial-policy",{enabled:false,durationMs:td,stopMode:"all",confirm:true});
  ok("all-stop revokes only automatic trial tier",(await user("status",await tp("trial-b",b,anotherTrialKey),"trial-b"))[1].status==="revoked"&&(await user("status",await tp("trial-a",a,trialKey),"trial-a"))[1].status==="active"&&(await admin("read",{licenseId:manualFresh.license.id}))[1].license.effectiveStatus==="active"&&(await user("status",await tp("manual-trial",manualTrialLease,trialKey),"manual-trial"))[1].status==="active"&&(await admin("read",{licenseId:manualTrial.license.id}))[1].license.effectiveStatus==="active");
  ok("all-stop visible in management",(await admin("read",{licenseId:b.licenseId}))[1].license.effectiveStatus==="revoked");
  ok("all-stop blocks activation and upgrade",(await trial("trial-b",anotherTrialKey))[1].error==="revoked"&&(await admin("upgrade",{licenseId:b.licenseId,durationMs:DAY}))[0]===403);
  ok("bulk-revoked record can be explicitly deleted",(await admin("delete",{licenseId:b.licenseId,confirm:true}))[1].deleted===true);
  await admin("trial-policy",{enabled:true,durationMs:DAY});
  ok("re-enabling never revives deleted trial",(await trial("trial-b",anotherTrialKey))[1].error==="revoked");
  const [ns,n]=await trial("trial-new",newKey);
  ok("new generation works with newly selected duration",ns===200&&(await admin("read",{licenseId:n.licenseId}))[1].license.expiresAt===now+DAY);
  now+=DAY;
  ok("expired trial never starts another entitlement",(await trial("trial-new",newKey))[1].error==="expired");
  // Pagination and fixed app partition, real SQLite index.
  await store.transaction(async tx=>{for(let n=0;n<53;n++)await tx.put("licensingTemplates/"+app+"_"+String(n).padStart(3,"0"),{app,name:String(n)});});
  const page=await store.list("Templates",app),next=await store.list("Templates",app,page.next);
  ok("stable bounded pagination",page.rows.length===50&&next.rows.length===3&&new Set([...page.rows,...next.rows].map(x=>x.id)).size===53);
  const foreignApp=app==="cashtracker"?"exmore":"cashtracker";
  let foreignRejected=false;try{await store.transaction(tx=>tx.put("licensingTemplates/foreign",{app:foreignApp}));}catch{foreignRejected=true;}
  ok("foreign application record rejected by real SQLite storage",foreignRejected);
  return Response.json({passed:checks.length,checks,sqlite:true,app});
 }
}
export default {async fetch(req,env){
 const p=new URL(req.url).pathname;
 if(env.LOCAL_TEST_ONLY!=="yes")return new Response(null,{status:404});
 const isEx=p.endsWith("-exmore"),app=isEx?"exmore":"cashtracker";
 const fixture=env.FIXTURE.get(env.FIXTURE.idFromName("local-"+app));
 if(p==="/persist"||p==="/persist-exmore")return fixture.fetch(req);
 if(p!=="/local-test"&&p!=="/local-test-exmore")return new Response(null,{status:404});
 const disabled=await production.fetch(new Request("https://local.test/v1/apps/"+app+"/challenge",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"}),{LICENSING_DATABASE:env.PRODUCTION});
 const wrong=await production.fetch(new Request("https://local.test/records",{method:"POST"}),{LICENSING_DATABASE:env.PRODUCTION});
 const asset=await production.fetch(new Request("https://local.test/admin/"),{ADMIN_ASSETS:{fetch:()=>new Response("admin",{headers:{"Content-Type":"text/html"}})}});
 const assetProtected=asset.status===200&&asset.headers.get("Cache-Control")==="no-store"&&asset.headers.get("X-Frame-Options")==="DENY"&&asset.headers.get("Content-Security-Policy").includes("frame-ancestors 'none'");
 const r=await fixture.fetch(req);
 return Response.json({productionDisabled:disabled.status,privatePathDenied:wrong.status,assetProtected,...await r.json()});
}};
