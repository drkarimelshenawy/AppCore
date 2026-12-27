// Read-only status check: existing signed lease + authenticated Gmail/AppCheck
// + proof of the already-attested persistent key. No Play decode, no renewal,
// no challenge document, no writes. Replay within the freshness window has no
// side effects; the client must correlate the returned nonce.
import {digest,unb64,verifyProof} from "./crypto.mjs";
import {fail,effectiveStatus,emailKey} from "./model.mjs";
const enc=new TextEncoder(),decode=new TextDecoder("utf-8",{fatal:true});
const ident=/^[A-Za-z0-9_-]{32}$/;
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
function parse(s){try{return JSON.parse(decode.decode(unb64(s)));}catch{fail("invalid_lease",403);}}
export async function verifyStatusProof(d,app,identity,env,now){
 if(typeof d.lease!=="string"||d.lease.length>8192||typeof d.publicKey!=="string"||d.publicKey.length>2048||typeof d.signature!=="string"||d.signature.length>256||!ident.test(d.nonce??"")||!Number.isSafeInteger(d.timestamp)||Math.abs(now-d.timestamp)>120000)fail("invalid_status_proof",403);
 const parts=d.lease.split(".");if(parts.length!==3||parts.some(x=>!/^[A-Za-z0-9_-]+$/.test(x)))fail("invalid_lease",403);
 const [h,p,s]=parts,header=parse(h),claims=parse(p);
 if(!obj(header)||header.alg!=="ES256"||header.typ!=="APPCORE-LEASE"||typeof header.kid!=="string"||header.kid!==env.LICENSING_SIGNING_KID||!obj(claims))fail("invalid_lease",403);
 let key;try{key=await crypto.subtle.importKey("spki",unb64(env.LICENSING_SIGNING_SPKI),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);}catch{fail("status_signing_unconfigured",503);}
 let valid=false;try{valid=await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,unb64(s),enc.encode(h+"."+p));}catch{}
 if(!valid||claims.schema!==1||claims.app!==app||claims.uid!==identity.uid||!ident.test(claims.licenseId??"")||!/^[a-f0-9]{64}$/.test(claims.deviceId??"")||!Number.isSafeInteger(claims.version)||claims.version<1||claims.version>2100000000||!Number.isSafeInteger(claims.issuedAt)||!Number.isSafeInteger(claims.expiresAt)||claims.issuedAt>now+5000||claims.expiresAt<=claims.issuedAt||!Number.isSafeInteger(claims.licenseExpiresAt)||claims.expiresAt>claims.licenseExpiresAt)fail("invalid_lease",403);
 const challenge=["appcore-licensing-status-v1",app,identity.uid,claims.licenseId,await digest(d.lease),d.nonce,d.timestamp].join(":");
 await verifyProof({publicKey:d.publicKey,signature:d.signature,challenge},claims.deviceId);
 return claims;
}
export function licenseStatus(l,policy,claims,identity,now,nonce){
 if(!l||l.app!==claims.app||l.id!==claims.licenseId||!policy||!Number.isSafeInteger(policy.minimumVersion))fail("status_unavailable",503);
 let status=effectiveStatus(l,now,policy);
 if(status==="active"){
  const d=l.devices.find(x=>x.id===claims.deviceId);
  const multi=(l.maxAccounts??1)>1,email=emailKey(identity.email);
  const a=multi?l.accounts?.find(a=>a.uid===claims.uid&&a.email===email):null;
  const accountValid=multi?Boolean(a&&(!l.targetEmails.length||l.targetEmails.includes(email))&&!(a.notBefore>now)&&!l.retiredAccounts.some(x=>x.uid===claims.uid||x.email===email)):
    l.uid===claims.uid&&l.email===email&&(!l.targetEmail||l.targetEmail===email)&&l.accountChangeAt===null;
  if(!accountValid)status="account_changed";
  else if(l.retiredDevices.includes(claims.deviceId)||!d||d.releaseAt!==null)status="device_retired";
  else if(claims.version<policy.minimumVersion)status="update_required";
  else if(claims.expiresAt<=now||d.leaseUntil<=now||multi&&a.leaseUntil<=now)status="renewal_required";
 }
 // Do not signal a confirmed status for malformed/unknown persisted states.
 if(!["active","revoked","suspended","expired","activation_expired","account_changed","device_retired","update_required","renewal_required"].includes(status))fail("status_unavailable",503);
 return {confirmed:true,status,nonce,serverTime:now,leaseExpiresAt:claims.expiresAt};
}
