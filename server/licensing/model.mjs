// Pure server-side licensing state machine. All timestamps are Unix milliseconds.
export class LicenseError extends Error {
  constructor(code, status=409) { super(code); this.code=code; this.status=status; }
}
export const fail=(code,status)=>{throw new LicenseError(code,status)};
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const DAY=86400000, MAX=3650*DAY;
// Numeric compatibility for schema-1 clients that require a finite timestamp.
// The stored permanent entitlement itself has NO expiration; signed offline
// leases still expire at the configured short interval.
export const PERMANENT_COMPAT_EXPIRY=253402300799000;
export const emailKey=v=>typeof v==='string'?v.trim().toLowerCase():'';
export const validEmail=v=>v.length<=320&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export const policies=['fixed','replace-device','replace-account'];
export function issueLicense(id,app,options,now) {
  const {method,policy,maxDevices,durationMs,offlineMs,activationMs,start='activation',email='',tier='trial',permanent=false,maxAccounts=1,emails:requestedEmails=[]}=options;
  if(!['code','gmail'].includes(method)||!policies.includes(policy)||!int(maxDevices,1,100)||!int(maxAccounts,1,50)||typeof permanent!=='boolean'||(permanent?(tier!=='full'||durationMs!==null):!int(durationMs,60000,MAX))||!int(offlineMs,60000,30*DAY)||(!permanent&&offlineMs>durationMs)||!int(activationMs,60000,365*DAY)||!['activation','issue'].includes(start)||!['trial','full'].includes(tier))fail('invalid_options',400);
  const target=emailKey(email);
  if(!Array.isArray(requestedEmails)||requestedEmails.length>50||requestedEmails.some(x=>typeof x!=='string'))fail('invalid_email',400);
  const targets=requestedEmails.map(emailKey);
  if(new Set(targets).size!==targets.length||targets.some(x=>!validEmail(x)))fail('invalid_email',400);
  if(maxAccounts===1){
    if(targets.length||target&&!validEmail(target)||method==='gmail'&&!target)fail('invalid_email',400);
  }else if(target||targets.length!==0&&targets.length!==maxAccounts||method==='gmail'&&targets.length!==maxAccounts)fail('invalid_email',400);
  return {schema:1,id,app,method,policy,maxDevices,maxAccounts,durationMs,offlineMs,start,tier,targetEmail:maxAccounts>1?'!multi-account-v2!':target,...(maxAccounts>1?{targetEmails:targets,accounts:[],retiredAccounts:[]}:{}),
    uid:null,email:null,issuedAt:now,activateBy:now+activationMs,activatedAt:null,
    expiresAt:!permanent&&start==='issue'?now+durationMs:null,...(permanent?{permanent:true}:{}),status:'active',devices:[],retiredDevices:[],revision:1,accountChangeAt:null};
}
export function autoTrialPolicy(policy) {
  const t=policy?.autoTrial;
  if(t===undefined)return {enabled:false,durationMs:7*DAY,generation:1,revokedThrough:0};
  if(typeof t.enabled!=='boolean'||!int(t.durationMs,60000,365*DAY)||!int(t.generation,1,2100000000)||!int(t.revokedThrough,0,t.generation-1))fail('invalid_record',503);
  return t;
}
export function autoTrialRevoked(l,policy){
  return l.tier==='trial'&&Number.isSafeInteger(l.autoTrialGeneration)&&l.autoTrialGeneration<=autoTrialPolicy(policy).revokedThrough;
}
export function effectiveStatus(l,now,policy) {
  if(autoTrialRevoked(l,policy))return 'revoked';
  if(l.status!=='active')return l.status;
  if(l.expiresAt!==null&&l.expiresAt<=now)return 'expired';
  if(l.activatedAt===null&&l.activateBy<=now)return 'activation_expired';
  return 'active';
}
export function grant(original,{uid,email,deviceId,version},now,minVersion) {
  const l=structuredClone(original), e=emailKey(email);
  const state=effectiveStatus(l,now);
  if(state!=='active')fail(state,403);
  if(!int(version,1,2100000000)||version<minVersion)fail('update_required',403);
  if(!uid||!validEmail(e)||!/^[a-f0-9]{64}$/.test(deviceId))fail('invalid_binding',400);
  let account=null;
  if((l.maxAccounts??1)>1){
    if(!Array.isArray(l.accounts)||!Array.isArray(l.targetEmails)||!Array.isArray(l.retiredAccounts))fail('invalid_record',503);
    if(l.targetEmails.length&&!l.targetEmails.includes(e))fail('account_mismatch',403);
    if(l.retiredAccounts.some(a=>a.uid===uid||a.email===e))fail('account_retired',403);
    account=l.accounts.find(a=>a.uid===uid||a.email===e);
    if(account){
      if(account.email!==e||account.uid!==null&&account.uid!==uid)fail('account_mismatch',403);
      if(now<(account.notBefore??0))fail('account_drain_pending',403);
      if(account.uid===null){account.uid=uid;account.firstSeen=now;account.notBefore=null;}
    }else{
      if(l.accounts.length>=l.maxAccounts)fail('account_limit',403);
      account={uid,email:e,firstSeen:now,lastSeen:now,leaseUntil:0,notBefore:null};l.accounts.push(account);
    }
  }else{
    if(l.accountChangeAt!==null) {
      if(now<l.accountChangeAt)fail('account_drain_pending');
      l.uid=null;l.email=null;l.accountChangeAt=null;
    }
    if(l.targetEmail&&l.targetEmail!==e)fail('account_mismatch',403);
    if(l.uid&&l.uid!==uid)fail('account_mismatch',403);
    l.uid=uid;l.email=e;
  }
  // A draining slot remains occupied until its last signed lease has expired.
  l.devices=l.devices.filter(d=>d.releaseAt===null||d.releaseAt>now);
  if(l.retiredDevices.includes(deviceId))fail('device_retired',403);
  let d=l.devices.find(d=>d.id===deviceId);
  if(d?.releaseAt!==undefined&&d.releaseAt!==null)fail('device_reset_pending',403);
  if(!d){
    if(l.devices.length>=l.maxDevices)fail('device_limit',403);
    d={id:deviceId,firstSeen:now,lastSeen:now,leaseUntil:0,releaseAt:null};l.devices.push(d);
  }
  if(l.activatedAt===null){l.activatedAt=now;if(l.start==='activation'&&!l.permanent)l.expiresAt=now+l.durationMs;}
  const entitlementEnd=l.permanent===true?PERMANENT_COMPAT_EXPIRY:l.expiresAt;
  const until=Math.min(entitlementEnd,now+l.offlineMs);
  if(until<=now)fail('expired',403);
  d.lastSeen=now;d.leaseUntil=Math.max(d.leaseUntil,until);if(account){account.lastSeen=now;account.leaseUntil=Math.max(account.leaseUntil,until);}l.revision++;
  return {license:l,claims:{schema:1,app:l.app,licenseId:l.id,uid,deviceId,version,tier:l.tier,issuedAt:now,expiresAt:until,licenseExpiresAt:entitlementEnd,...(l.permanent===true?{permanent:true}:{}),...(l.tier==='trial'&&l.autoTrialGeneration?{autoTrial:true}:{}),revision:l.revision}};
}
export function administer(original,action,args,now) {
  const l=structuredClone(original);
  if(l.status==='revoked')fail('revoked');
  switch(action){
    case 'suspend':l.status='suspended';break;
    case 'resume':if(l.status!=='suspended')fail('invalid_status');l.status='active';break;
    case 'revoke':l.status='revoked';break;
    case 'extend':
    case 'upgrade':{
      if(l.permanent===true||!int(args.durationMs,60000,MAX))fail('invalid_duration',400);
      if(l.expiresAt===null){if(l.durationMs+args.durationMs>MAX)fail('invalid_duration');l.durationMs+=args.durationMs;}
      else l.expiresAt=Math.max(now,l.expiresAt)+args.durationMs;
      if(action==='upgrade')l.tier='full';break;
    }
    case 'reset-device':{
      if(l.policy!=='replace-device'&&(args.overrideFixed!==true||typeof args.reason!=='string'||!args.reason.trim()||args.reason.length>200))fail('fixed_binding_override_required',403);
      const d=l.devices.find(d=>d.id===args.deviceId);if(!d)fail('unknown_device',404);
      if(!l.retiredDevices.includes(d.id)){if(l.retiredDevices.length>=256)fail('reset_limit');l.retiredDevices.push(d.id);}
      d.releaseAt=Math.max(now,d.leaseUntil);break;
    }
    case 'reset-gmail':{
      if(l.policy!=='replace-account'&&(args.overrideFixed!==true||typeof args.reason!=='string'||!args.reason.trim()||args.reason.length>200))fail('fixed_binding_override_required',403);
      const next=emailKey(args.email);
      if(!validEmail(next))fail('invalid_email',400);
      if((l.maxAccounts??1)>1){
        const oldEmail=emailKey(args.accountEmail),index=l.accounts.findIndex(a=>a.email===oldEmail);
        if(index<0)fail('unknown_account',404);
        if(next===oldEmail||l.accounts.some(a=>a.email===next)||l.targetEmails.includes(next)||l.retiredAccounts.some(a=>a.email===next))fail('account_mismatch',409);
        const old=l.accounts[index];if(l.retiredAccounts.length>=256)fail('reset_limit',409);
        l.retiredAccounts.push({uid:old.uid,email:old.email});
        // Reserve this exact slot for the approved replacement. No other
        // code holder can take the slot while the previous lease drains.
        l.accounts[index]={uid:null,email:next,firstSeen:null,lastSeen:null,leaseUntil:0,notBefore:Math.max(now,old.leaseUntil,old.notBefore??0)};
        if(l.targetEmails.length)l.targetEmails=l.targetEmails.map(e=>e===oldEmail?next:e);
      }else{
        // Keep devices fixed; new identity cannot get a lease until all old leases expire.
        l.accountChangeAt=Math.max(now,...l.devices.map(d=>d.leaseUntil));l.targetEmail=next;
      }
      break;
    }
    default:fail('unknown_action',400);
  }
  l.revision++;return l;
}
