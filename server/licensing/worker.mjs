// Standalone Worker. No production route changes. All access is fail-closed.
import {verifyAccountApp,verifyAccountUser} from '../registered-accounts.js';
import {issueLicense,grant,administer,effectiveStatus,emailKey,validEmail,fail,autoTrialPolicy,autoTrialRevoked} from './model.mjs';
import {digest,random,signLease,verifyProof,unb64} from './crypto.mjs';
import {verifyStatusProof,licenseStatus} from './status.mjs';
import {sealCode,openCode,codeVaultReady} from './code-vault.mjs';
const APPS={cashtracker:'1:316863421809:android:606949df6ce237754f2ad0',exmore:'1:316863421809:android:65ce4eb0f7ea7bd34f2ad0'};
const ORIGINS=new Set(['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com','https://appcore-licensing.dr-karimelshenawy.workers.dev']);
const idPattern=/^[A-Za-z0-9_-]{32}$/;
const collection=(kind,id)=>'licensing'+kind+'/'+id;
const licenses=id=>collection('Licenses',id);
const codes=(app,hash)=>collection('Codes',app+'_'+hash);
const codeSecret=id=>collection('Secrets',id);
const emails=async(app,email)=>collection('Emails',app+'_'+await digest(emailKey(email)));
const policies=app=>collection('Policies',app);
const trialClaim=async(app,kind,value)=>collection('Trialclaims',app+'_'+kind+'_'+await digest(value));
const challenges=id=>collection('Challenges',id);
const templates=(app,id)=>collection('Templates',app+'_'+id);
async function audit(tx,app,id,action,actor,now,detail={}){
  await tx.put(collection('Audit',String(now).padStart(13,'0')+'_'+random()),{app,licenseId:id,action,actor,at:now,...detail});
}
const bearer=req=>{const h=req.headers.get('Authorization')||'';if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(h)||h.length>8192)fail('identity_required',401);return h.slice(7)};
async function body(req){
  if(!(req.headers.get('Content-Type')||'').startsWith('application/json'))fail('invalid_content_type',400);
  const reader=req.body?.getReader();if(!reader)fail('invalid_body',400);
  let size=0;const dec=new TextDecoder();let s='';
  try{while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();fail('body_too_large',413);}s+=dec.decode(value,{stream:true});}s+=dec.decode();}
  finally{reader.releaseLock()}
  let d;try{d=JSON.parse(s)}catch{fail('invalid_body',400)}
  if(!d||Array.isArray(d)||typeof d!=='object')fail('invalid_body',400);return d;
}
function safeId(id){if(!idPattern.test(id||''))fail('invalid_id',400);return id;}
function visible(l,now,policy){return {...l,effectiveStatus:effectiveStatus(l,now,policy)};}
async function verifyDevice(env,d,c,app,uid,appCheck){
  // An internal service binding, NOT a public user-supplied assertion. It must
  // verify Android hardware attestation and return the attested, persistent key.
  if(!env.ATTESTATION_VERIFIER?.fetch)fail('attestation_unconfigured',503);
  if(typeof d.publicKey!=='string'||typeof d.signature!=='string'||typeof d.attestation!=='object'||!d.attestation)fail('attestation_required',403);
  const r=await env.ATTESTATION_VERIFIER.fetch('https://attestation.internal/verify',{method:'POST',headers:{'Content-Type':'application/json','X-Firebase-AppCheck':appCheck},body:JSON.stringify({app,appId:APPS[app],uid,challenge:c.challenge,version:c.version,publicKey:d.publicKey,attestation:d.attestation})});
  if(!r.ok)fail(r.status>=500?'attestation_unavailable':'device_untrusted',r.status>=500?503:403);
  const a=await r.json();
  const deviceId=await digest(unb64(d.publicKey));
  if(a.verified!==true||a.challenge!==c.challenge||a.deviceId!==deviceId||a.appId!==APPS[app]||a.version!==c.version||a.hardwareBacked!==true||a.deviceLocked!==true||a.verifiedBoot!==true||a.deviceIntegrity!==true)fail('device_untrusted',403);
  await verifyProof({publicKey:d.publicKey,signature:d.signature,challenge:c.challenge},deviceId);
  return deviceId;
}
async function admin({store,app,action,d,identity,now,env}){
  if(['history','security','templates','licenses'].includes(action)){
    if(typeof store.list!=='function')fail('query_unavailable',503);
    const page=await store.list({history:'Audit',security:'Security',templates:'Templates',licenses:'Licenses'}[action],app,d.cursor??null);
    if(action!=='licenses')return page;
    const policy=await store.transaction(tx=>tx.get(policies(app)));
    return {...page,rows:page.rows.map(l=>visible(l,now,policy))};
  }
  if(action==='policy-read')return store.transaction(async tx=>({minimumVersion:(await tx.get(policies(app)))?.minimumVersion??null}));
  if(action==='trial-policy-read')return store.transaction(async tx=>({autoTrial:autoTrialPolicy(await tx.get(policies(app)))}));
  if(action==='trial-policy'){
    if(typeof d.enabled!=='boolean'||!Number.isSafeInteger(d.durationMs)||d.durationMs<60000||d.durationMs>365*86400000||(!d.enabled&&!['new-only','all'].includes(d.stopMode))||(d.enabled&&d.stopMode!==undefined)||d.stopMode==='all'&&d.confirm!==true)fail('invalid_options',400);
    return store.transaction(async tx=>{
      const prior=await tx.get(policies(app));if(!prior)fail('policy_unconfigured',503);
      const t=autoTrialPolicy(prior);
      // A cutoff is an irreversible generation barrier, including offline leases once checked.
      const next={...t,enabled:d.enabled,durationMs:d.durationMs};
      if(d.stopMode==='all'){if(t.generation>=2100000000)fail('invalid_options',400);next.revokedThrough=t.generation;next.generation=t.generation+1;}
      await tx.put(policies(app),{...prior,autoTrial:next});
      await audit(tx,app,null,'trial-policy',identity.uid,now,{enabled:next.enabled,durationMs:next.durationMs,stopMode:d.stopMode??null});
      return {autoTrial:next};
    });
  }
  if(action==='issue'){
    const id=random(),code=d.method==='code'?random():null;
    const l=issueLicense(id,app,d,now);
    // A code is generated only once; its hash remains the sole redemption index.
    // Do not issue a recoverable code unless its encryption is ready.
    const sealed=code?await sealCode(env,app,id,code):null;
    if(sealed)l.codeSaved=true;
    return store.transaction(async tx=>{
      if(l.method==='gmail'){
        const targets=(l.maxAccounts??1)>1?l.targetEmails:[l.targetEmail];
        for(const email of targets){
          const p=await emails(app,email),existing=await tx.get(p);
          if(existing?.licenseId)fail('gmail_license_exists');
          await tx.put(p,{licenseId:id});
        }
      }else{
        await tx.put(codes(app,await digest(code)),{licenseId:id});
        await tx.put(codeSecret(id),{app,licenseId:id,sealed});
      }
      await tx.put(licenses(id),l);await audit(tx,app,id,'issue',identity.uid,now);
      return {license:visible(l,now),...(code?{code}:{})};
    });
  }
  if(action==='policy'){
    if(!Number.isSafeInteger(d.minimumVersion)||d.minimumVersion<1||d.minimumVersion>2100000000)fail('invalid_version',400);
    return store.transaction(async tx=>{await tx.put(policies(app),{...await tx.get(policies(app)),minimumVersion:d.minimumVersion});await audit(tx,app,null,'policy',identity.uid,now,{minimumVersion:d.minimumVersion});return {minimumVersion:d.minimumVersion};});
  }
  if(action==='template-save'||action==='template-read'){
    const id=d.id?safeId(d.id):action==='template-save'?random():fail('invalid_id',400);
    const p=templates(app,id);
    return store.transaction(async tx=>{
      if(action==='template-read'){const t=await tx.get(p);if(!t)fail('not_found',404);return {id,template:t};}
      // Validate reusable policy through the same issue validator. No target identity stored.
      const count=d.options?.maxAccounts??1;
      const options={...d.options,email:count===1&&d.options?.method==='gmail'?'template@example.invalid':'',emails:d.options?.method==='gmail'&&Number.isSafeInteger(count)&&count>1&&count<=50?Array.from({length:count},(_,i)=>'template'+i+'@example.invalid'):[]};
      issueLicense(random(),app,options,now);
      if(typeof d.name!=='string'||!d.name.trim()||d.name.length>80)fail('invalid_name',400);
      const template={id,app,name:d.name,method:options.method,policy:options.policy,maxDevices:options.maxDevices,maxAccounts:count,...(options.permanent===true?{permanent:true}:{}),durationMs:options.durationMs,offlineMs:options.offlineMs,activationMs:options.activationMs,start:options.start??'activation',tier:options.tier??'trial'};
      await tx.put(p,template);await audit(tx,app,null,action,identity.uid,now);return {id,template};
    });
  }
  const id=safeId(d.licenseId);
  return store.transaction(async tx=>{
    const l=await tx.get(licenses(id));if(!l||l.app!==app||l.deleted===true)fail('not_found',404);
    const policy=await tx.get(policies(app));
    if(action==='delete'){
      // Never turn a live/suspended/expired-but-renewable entitlement into a
      // hidden record. Revocation must be an explicit prior action.
      if(effectiveStatus(l,now,policy)!=='revoked'||d.confirm!==true)fail('delete_requires_revocation',409);
      // Keep a minimal revoked tombstone for existing signed offline leases
      // and immutable redemption hashes; no customer/device/secret metadata.
      if(l.method==='gmail'){
        for(const email of ((l.maxAccounts??1)>1?l.targetEmails:[l.targetEmail]).filter(Boolean)){
          const path=await emails(app,email),current=await tx.get(path);
          if(current?.licenseId===id)await tx.put(path,{licenseId:null});
        }
      }
      const secret=await tx.get(codeSecret(id));
      if(secret)await tx.put(codeSecret(id),{app,licenseId:id,deleted:true});
      await tx.put(licenses(id),{app,id,status:'revoked',deleted:true});
      await audit(tx,app,id,'delete',identity.uid,now);
      return {deleted:true,id};
    }
    if(action==='read')return {license:visible(l,now,policy)};
    if(autoTrialRevoked(l,policy))fail('revoked',403);
    if(l.tier==='trial'&&l.autoTrialGeneration&&['reset-device','reset-gmail'].includes(action))fail('trial_binding_fixed',403);
    if(action==='code-reveal'||action==='code-import'){
      if(l.method!=='code')fail('code_not_applicable',400);
      if(action==='code-import'){
        if(typeof d.code!=='string'||!idPattern.test(d.code))fail('invalid_code',400);
        const match=await tx.get(codes(app,await digest(d.code)));
        if(match?.licenseId!==id)fail('code_does_not_match',403);
        if(await tx.get(codeSecret(id)))fail('code_already_saved',409);
        const sealed=await sealCode(env,app,id,d.code);
        await tx.put(codeSecret(id),{app,licenseId:id,sealed});
        // Metadata only. Never change revision, entitlement, dates or device slots.
        await tx.put(licenses(id),{...l,codeSaved:true});
        await audit(tx,app,id,'code-import',identity.uid,now);
        return {license:visible({...l,codeSaved:true},now)};
      }
      const record=await tx.get(codeSecret(id));
      if(!record)fail('code_not_saved',404);
      if(record.app!==app||record.licenseId!==id)fail('code_vault_unavailable',503);
      const code=await openCode(env,app,id,record.sealed);
      const match=await tx.get(codes(app,await digest(code)));
      if(match?.licenseId!==id)fail('code_vault_unavailable',503);
      // The code is sent only to the verified owner and must have an audit event.
      // Neither the record nor audit includes plaintext.
      await audit(tx,app,id,'code-reveal',identity.uid,now);
      return {license:visible(l,now),code};
    }
    const next=administer(l,action,d,now);
    if(action==='reset-gmail'&&l.method==='gmail'){
      const oldEmail=(l.maxAccounts??1)>1?emailKey(d.accountEmail):l.targetEmail;
      const newEmail=(l.maxAccounts??1)>1?emailKey(d.email):next.targetEmail;
      if(newEmail!==oldEmail){
        const newPath=await emails(app,newEmail),existing=await tx.get(newPath);
        if(existing?.licenseId&&existing.licenseId!==id)fail('gmail_license_exists');
        const oldPath=await emails(app,oldEmail),prior=await tx.get(oldPath);
        if(prior?.licenseId===id)await tx.put(oldPath,{licenseId:null});
        await tx.put(newPath,{licenseId:id});
      }
    }
    await tx.put(licenses(id),next);await audit(tx,app,id,action,identity.uid,now,{...(d.overrideFixed===true&&typeof d.reason==='string'&&d.reason.trim()&&d.reason.length<=200?{overrideFixed:true,reason:d.reason}:{}),...(action==='reset-device'?{deviceId:d.deviceId}:{}),...(action==='reset-gmail'?{accountChangeAt:next.accountChangeAt}: {})});
    return {license:visible(next,now,policy)};
  });
}
export function createWorker(deps={}){
 const fetchImpl=deps.fetchImpl??((...a)=>fetch(...a)),clock=deps.now??Date.now;
 return {async fetch(req,env){
  const origin=req.headers.get('Origin');
  const headers={'Cache-Control':'no-store','Vary':'Origin',...(ORIGINS.has(origin)?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'Authorization, Content-Type, X-Firebase-AppCheck','Access-Control-Allow-Methods':'POST, OPTIONS'}:{})};
  const reply=(data,status=200)=>Response.json(data,{status,headers});
  let app=null,action=null,store=null,identity=null,isAdmin=false;
  try{
    const m=/^\/v1\/(admin\/)?apps\/([a-z0-9-]+)\/([a-z-]+)$/.exec(new URL(req.url).pathname);
    if(!m||!Object.hasOwn(APPS,m[2]))return reply({error:'not_found'},404);
    app=m[2];action=m[3];isAdmin=!!m[1];
    const allowed=isAdmin?['issue','read','licenses','policy','policy-read','readiness','suspend','resume','revoke','extend','upgrade','reset-device','reset-gmail','template-save','template-read','templates','history','security','code-reveal','code-import','delete','trial-policy','trial-policy-read']:['challenge','activate','renew','status'];
    if(!allowed.includes(action))return reply({error:'not_found'},404);
    if(origin&&(!isAdmin||!ORIGINS.has(origin)))fail('origin_denied',403);
    if(req.method==='OPTIONS'&&isAdmin&&ORIGINS.has(origin))return new Response(null,{status:204,headers});
    if(req.method!=='POST')fail('method_not_allowed',405);
    // Optional strictly owner-only acceptance window; no test verdict, no
    // client-side bypass. Non-owner clients cannot exercise any operation while
    // the general service is disabled. Default flags remain false.
    const enabled=app==='exmore'?env.EXMORE_LICENSING_ENABLED==='true':env.LICENSING_ENABLED==='true';
    const statusEnabled=app==='exmore'?env.EXMORE_LICENSING_STATUS_ENABLED==='true':env.LICENSING_STATUS_ENABLED==='true';
    const ownerTest=!enabled&&(app==='exmore'?env.EXMORE_LICENSING_OWNER_TEST_ENABLED==='true':env.LICENSING_OWNER_TEST_ENABLED==='true')&&typeof env.LICENSING_OWNER_UID==='string'&&env.LICENSING_OWNER_UID.length>0;
    if(!enabled&&!ownerTest&&!(isAdmin&&action==='readiness'))fail('licensing_disabled',503);
    if(!isAdmin&&action==='status'&&!statusEnabled)fail('status_disabled',503);
    const d=await body(req),now=clock();
    identity=await (deps.verifyUser??verifyAccountUser)(bearer(req),env.LICENSING_FIREBASE_API_KEY,fetchImpl,Math.floor(now/1000));
    let appCheck;
    if(isAdmin){if(!env.LICENSING_OWNER_UID||identity.uid!==env.LICENSING_OWNER_UID)fail('owner_required',403);}
    else{
      if(ownerTest&&identity.uid!==env.LICENSING_OWNER_UID)fail('licensing_disabled',503);
      appCheck=req.headers.get('X-Firebase-AppCheck');
      if(await (deps.verifyApp??verifyAccountApp)(appCheck,fetchImpl,Math.floor(now/1000))!==APPS[app])fail('wrong_application',403);
    }
    if(!isAdmin||action==='code-reveal'||action==='code-import'){
      const limiter=deps.limiter??env.LICENSING_RATE_LIMITER;
      if(!limiter?.limit)fail('rate_limiter_unconfigured',503);
      if((await limiter.limit({key:app+':'+(isAdmin?'owner-code:':'')+identity.uid})).success!==true)fail('rate_limited',429);
    }
    store=deps.store;
    if(!store?.transaction)fail('storage_unavailable',503);
    if(isAdmin&&action==='readiness'){
      const policy=await store.transaction(tx=>tx.get(policies(app)));
      const codeVaultConfigured=await codeVaultReady(env);
      let signing=false;try{await signLease({diagnostic:true},env);signing=true;}catch{}
      const attestationBinding=typeof env.ATTESTATION_VERIFIER?.fetch==='function';
      let attestationRuntime=false,attestationConfigured=false,attestationEnabled=false;
      if(attestationBinding){try{
        const r=await env.ATTESTATION_VERIFIER.fetch('https://attestation.internal/readiness',{method:'POST',signal:AbortSignal.timeout(5000)});
        if(r.ok){const a=await r.json();attestationRuntime=a?.runtime===true;attestationConfigured=a?.configured===true;attestationEnabled=a?.enabled===true;}
      }catch{}}
      return reply({enabled,ownerTestEnabled:ownerTest,statusEnabled,storage:true,minimumVersion:policy?.minimumVersion??null,signing,attestationBinding,attestationRuntime,attestationConfigured,attestationEnabled,rateLimitBinding:typeof env.LICENSING_RATE_LIMITER?.limit==='function',codeVaultConfigured});
    }
    if(isAdmin)return reply(await admin({store,app,action,d,identity,now,env}));
    if(action==='status'){
      const claims=await verifyStatusProof(d,app,identity,env,now);
      const result=typeof store.snapshot==="function"
        ?await store.snapshot([licenses(claims.licenseId),policies(app)]).then(([license,policy])=>licenseStatus(license,policy,claims,identity,clock(),d.nonce))
        :await store.transaction(async tx=>licenseStatus(await tx.get(licenses(claims.licenseId)),await tx.get(policies(app)),claims,identity,clock(),d.nonce));
      return reply(result);
    }
    if(action==='challenge'){
      if(!Number.isSafeInteger(d.version)||d.version<1||d.version>2100000000)fail('invalid_version',400);
      const id=random(),challenge='appcore-licensing-v1:'+app+':'+identity.uid+':'+d.version+':'+id;
      await store.transaction(async tx=>{
        const policy=await tx.get(policies(app));if(!policy)fail('policy_unconfigured',503);
        if(d.version<policy.minimumVersion)fail('update_required',403);
        await tx.put(challenges(id),{challenge,uid:identity.uid,app,version:d.version,expiresAt:now+120000,used:false});
      });
      return reply({id,challenge,expiresAt:now+120000});
    }
    if(!['activate','renew'].includes(action))fail('not_found',404);
    const challengePath=challenges(safeId(d.challengeId));
    const c=await store.transaction(tx=>tx.get(challengePath));
    const valid=c=>c&&!c.used&&c.expiresAt>clock()&&c.uid===identity.uid&&c.app===app;
    if(!valid(c))fail('challenge_invalid',403);
    const deviceId=await (deps.verifyDevice??verifyDevice)(env,d,c,app,identity.uid,appCheck);
    const result=await store.transaction(async tx=>{
      const current=await tx.get(challengePath);if(!valid(current)||current.challenge!==c.challenge)fail('challenge_invalid',403);
      const policy=await tx.get(policies(app));if(!policy)fail('policy_unconfigured',503);
      let id,license;
      if(action==='renew')id=safeId(d.licenseId);
      else if(d.code){if(!idPattern.test(d.code))fail('invalid_code',403);id=(await tx.get(codes(app,await digest(d.code))))?.licenseId;}
      else {
        id=(await tx.get(await emails(app,identity.email)))?.licenseId;
        // Only a new client explicitly asking for auto-trial can create one.
        // Existing manually assigned Gmail licenses retain priority.
        if(!id&&d.autoTrial===true&&c.version>=(app==="exmore"?101:13)){
          const e=emailKey(identity.email);
          if(!identity.uid||!validEmail(e)||!/^[a-f0-9]{64}$/.test(deviceId))fail('invalid_binding',400);
          const paths=await Promise.all([trialClaim(app,'uid',identity.uid),trialClaim(app,'email',e),trialClaim(app,'key',deviceId)]);
          const [u,m,k]=await Promise.all(paths.map(p=>tx.get(p)));
          if(u||m||k){
            if(!u||!m||!k||u.licenseId!==m.licenseId||u.licenseId!==k.licenseId)fail('trial_already_used',403);
            id=u.licenseId;
          }else{
            const t=autoTrialPolicy(policy);
            if(!t.enabled)fail('trial_disabled',403);
            id=random();
            license={...issueLicense(id,app,{method:'gmail',email:e,policy:'fixed',maxDevices:1,maxAccounts:1,tier:'trial',durationMs:t.durationMs,offlineMs:Math.min(t.durationMs,72*3600000),activationMs:86400000},clock()),autoTrialGeneration:t.generation};
            for(const p of paths)await tx.put(p,{app,licenseId:id});
            await audit(tx,app,id,'auto-trial-issue',identity.uid,clock());
          }
        }
      }
      if(!id)fail('license_not_found',403);
      license=license??await tx.get(licenses(id));if(!license||license.app!==app)fail('license_not_found',403);
      if(autoTrialRevoked(license,policy))fail('revoked',403);
      if(license.deleted===true)fail('revoked',403);
      if(action==='renew'&&(license.activatedAt===null||((license.maxAccounts??1)>1&&!license.accounts.some(a=>a.uid===identity.uid&&a.email===emailKey(identity.email)))))fail('activation_required',403);
      if(action==='activate'&&((!!d.code)!==(license.method==='code')))fail('wrong_activation_method',403);
      // Code redemption deadline also applies to subsequent code requests;
      // existing bound accounts can renew by license ID without the code.
      const time=clock();
      if(action==='activate'&&d.code&&time>=license.activateBy){
        const email=emailKey(identity.email);
        const approvedReplacement=(license.maxAccounts??1)>1?license.accounts.some(a=>a.uid===null&&a.email===email&&a.notBefore!==null):license.accountChangeAt!==null&&license.targetEmail===email;
        // An explicit owner-reserved replacement may redeem after the first
        // activation deadline. Unregistered code holders still cannot.
        if(!approvedReplacement)fail('activation_expired',403);
      }
      const g=grant(license,{uid:identity.uid,email:identity.email,deviceId,version:c.version},time,policy.minimumVersion);
      const lease=await (deps.sign??signLease)({...g.claims,challengeId:d.challengeId},env);
      await tx.put(licenses(id),g.license);await tx.put(challengePath,{...current,used:true});
      await audit(tx,app,id,action,identity.uid,time,{deviceId,leaseUntil:g.claims.expiresAt});
      return {lease,licenseId:id,serverTime:time,expiresAt:g.claims.expiresAt};
    });
    return reply(result);
  }catch(e){
    const code=typeof e.code==='string'&&/^[a-z_]+$/.test(e.code)?e.code:'service_unavailable';
    const status=Number.isInteger(e.status)&&e.status>=400&&e.status<=599?e.status:503;
    // Never log bearer, codes, e-mails, attestation, or private material.
    console.warn(JSON.stringify({event:'licensing_rejected',app,action,code,status}));
    // Durable events only after verified identity + scoped gateway setup. Skip
    // throttled requests to avoid amplification; logs still capture those.
    if(store&&identity&&!isAdmin&&action!=='status'&&status===403){
      try{const at=clock();await store.transaction(tx=>tx.put(collection('Security',String(at).padStart(13,'0')+'_'+random()),{app,action,code,status,at,uid:identity.uid}));}catch{console.warn(JSON.stringify({event:'licensing_security_log_unavailable',app,code}));}
    }
    return reply({error:code},status);
  }
 }};
}
export default createWorker();
