// Pure server-side licensing state machine. All timestamps are Unix milliseconds.
export class LicenseError extends Error {
  constructor(code, status=409) { super(code); this.code=code; this.status=status; }
}
export const fail=(code,status)=>{throw new LicenseError(code,status)};
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const DAY=86400000, MAX=3650*DAY;
export const emailKey=v=>typeof v==='string'?v.trim().toLowerCase():'';
export const validEmail=v=>v.length<=320&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
export const policies=['fixed','replace-device','replace-account'];
export function issueLicense(id,app,options,now) {
  const {method,policy,maxDevices,durationMs,offlineMs,activationMs,start='activation',email='',tier='trial'}=options;
  if(!['code','gmail'].includes(method)||!policies.includes(policy)||!int(maxDevices,1,100)||!int(durationMs,60000,MAX)||!int(offlineMs,60000,30*DAY)||offlineMs>durationMs||!int(activationMs,60000,365*DAY)||!['activation','issue'].includes(start)||!['trial','full'].includes(tier))fail('invalid_options',400);
  const target=emailKey(email);
  if((target&&!validEmail(target))||(method==='gmail'&&!target))fail('invalid_email',400);
  return {schema:1,id,app,method,policy,maxDevices,durationMs,offlineMs,start,tier,targetEmail:target,
    uid:null,email:null,issuedAt:now,activateBy:now+activationMs,activatedAt:null,
    expiresAt:start==='issue'?now+durationMs:null,status:'active',devices:[],retiredDevices:[],revision:1,accountChangeAt:null};
}
export function effectiveStatus(l,now) {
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
  if(l.accountChangeAt!==null) {
    if(now<l.accountChangeAt)fail('account_drain_pending');
    l.uid=null;l.email=null;l.accountChangeAt=null;
  }
  if(l.targetEmail&&l.targetEmail!==e)fail('account_mismatch',403);
  if(l.uid&&l.uid!==uid)fail('account_mismatch',403);
  l.uid=uid;l.email=e;
  // A draining slot remains occupied until its last signed lease has expired.
  l.devices=l.devices.filter(d=>d.releaseAt===null||d.releaseAt>now);
  if(l.retiredDevices.includes(deviceId))fail('device_retired',403);
  let d=l.devices.find(d=>d.id===deviceId);
  if(d?.releaseAt!==undefined&&d.releaseAt!==null)fail('device_reset_pending',403);
  if(!d){
    if(l.devices.length>=l.maxDevices)fail('device_limit',403);
    d={id:deviceId,firstSeen:now,lastSeen:now,leaseUntil:0,releaseAt:null};l.devices.push(d);
  }
  if(l.activatedAt===null){l.activatedAt=now;if(l.start==='activation')l.expiresAt=now+l.durationMs;}
  const until=Math.min(l.expiresAt,now+l.offlineMs);
  if(until<=now)fail('expired',403);
  d.lastSeen=now;d.leaseUntil=Math.max(d.leaseUntil,until);l.revision++;
  return {license:l,claims:{schema:1,app:l.app,licenseId:l.id,uid,deviceId,version,tier:l.tier,issuedAt:now,expiresAt:until,licenseExpiresAt:l.expiresAt,revision:l.revision}};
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
      if(!int(args.durationMs,60000,MAX))fail('invalid_duration',400);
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
      // Keep devices fixed; new identity cannot get a lease until all old leases expire.
      l.accountChangeAt=Math.max(now,...l.devices.map(d=>d.leaseUntil));l.targetEmail=next;break;
    }
    default:fail('unknown_action',400);
  }
  l.revision++;return l;
}
