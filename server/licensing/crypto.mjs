import {fail} from './model.mjs';
const enc=new TextEncoder();
export const b64=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
export function unb64(s){if(typeof s!=='string'||s.length>16384||!/^[A-Za-z0-9_-]+$/.test(s))fail('invalid_encoding',400);return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));}
export const random=()=>b64(crypto.getRandomValues(new Uint8Array(24)));
export const digest=async s=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',typeof s==='string'?enc.encode(s):s)),b=>b.toString(16).padStart(2,'0')).join('');
export async function signLease(claims,env){
  if(!/^[A-Za-z0-9_-]{1,64}$/.test(env.LICENSING_SIGNING_KID??''))fail('signing_unconfigured',503);
  let k,publicKey;try{
    k=await crypto.subtle.importKey('pkcs8',unb64(env.LICENSING_SIGNING_PKCS8),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
    publicKey=await crypto.subtle.importKey('spki',unb64(env.LICENSING_SIGNING_SPKI),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
  }catch{fail('signing_unavailable',503);}
  const data=b64(enc.encode(JSON.stringify({alg:'ES256',typ:'APPCORE-LEASE',kid:env.LICENSING_SIGNING_KID})))+'.'+b64(enc.encode(JSON.stringify(claims)));
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},k,enc.encode(data));
  // Never issue a lease that the configured status signer (and pinned client) cannot verify.
  if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},publicKey,signature,enc.encode(data)))fail('signing_key_mismatch',503);
  return data+'.'+b64(signature);
}
export async function verifyProof({publicKey,signature,challenge},key){
  let imported;try{imported=await crypto.subtle.importKey('spki',unb64(publicKey),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);}catch{fail('invalid_device_key',403);}
  if(await digest(unb64(publicKey))!==key)fail('invalid_device_key',403);
  if(!await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},imported,unb64(signature),enc.encode(challenge)))fail('invalid_device_proof',403);
}
