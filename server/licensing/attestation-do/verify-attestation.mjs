// Production request policy equivalent to AppCore AttestationVerifier.java;
// no synthetic verdict, test key, historical clock, or user-selected anchors.
import {Buffer} from "node:buffer";
import {createHash} from "node:crypto";
import {b64url,requireValue as check} from "./der.mjs";
import {verifyCertificateChain} from "./certificate-policy.mjs";
import {createGoogleApis} from "./google-apis.mjs";
export const PACKAGE="com.cashtracker.app", APP_ID="1:316863421809:android:606949df6ce237754f2ad0";
const SIGNER=Buffer.from("ac23771d589349972ed73c37fe3793c5c22b57484d5d1dfbf3c18ab963827349","hex");
const profiles={cashtracker:{pkg:PACKAGE,id:APP_ID,signer:SIGNER},exmore:{pkg:"com.exmore.app",id:"1:316863421809:android:65ce4eb0f7ea7bd34f2ad0",signer:Buffer.from("aecf41e372d7204dacf6ebb93f02414b265c8d97fd5508023287aa2fc6da6ea9","hex")}};
const hash=b=>createHash("sha256").update(b).digest();
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const str=(x,k)=>{check(obj(x)&&typeof x[k]==="string","invalid_identity");return x[k];};
function number(x){check((typeof x==="string"&&/^[0-9]{1,19}$/.test(x))||typeof x==="number","invalid_number");const n=Number(x);check(Number.isSafeInteger(n)&&n>=0,"invalid_number");return n;}
export function verifyVerdict(answer,expectedHash,version,now,profile=profiles.cashtracker){
 const t=answer?.tokenPayloadExternal,req=t?.requestDetails,app=t?.appIntegrity,labels=t?.deviceIntegrity?.deviceRecognitionVerdict;
 check(obj(t)&&obj(req)&&req.requestPackageName===profile.pkg&&req.requestHash===expectedHash,"integrity_request_mismatch");
 const ts=number(req.timestampMillis);check(ts>=now-120000&&ts<=now+5000,"integrity_stale");
 check(Array.isArray(labels)&&labels.includes("MEETS_DEVICE_INTEGRITY")&&!labels.includes("MEETS_VIRTUAL_INTEGRITY"),"device_untrusted");
 check(obj(app)&&["PLAY_RECOGNIZED","UNRECOGNIZED_VERSION"].includes(app.appRecognitionVerdict),"app_integrity_unevaluated");
 if(app.appRecognitionVerdict==="PLAY_RECOGNIZED"){
  check(app.packageName===profile.pkg&&number(app.versionCode)===version,"play_app_mismatch");
  check(Array.isArray(app.certificateSha256Digest)&&app.certificateSha256Digest.length===1&&b64url(app.certificateSha256Digest[0],128).equals(profile.signer),"play_signer_mismatch");
 }
}
// P1363 proof with the fresh, independently attested P-256 public key.
export async function verifyFreshProof(spki,signature,message){
 check(signature instanceof Uint8Array&&signature.length===64,"invalid_key_proof");
 const key=await crypto.subtle.importKey("spki",spki,{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
 check(await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},key,signature,message),"invalid_key_proof");
}
function parseRequest(d){
 check(obj(d)&&Object.hasOwn(profiles,d.app)&&d.appId===profiles[d.app].id,"wrong_app");
 const profile=profiles[d.app];
 const uid=str(d,"uid"),challenge=str(d,"challenge"),version=number(d.version);
 check(/^[A-Za-z0-9_-]{1,128}$/.test(uid)&&version>=1&&version<=2100000000,"invalid_identity");
 const prefix="appcore-licensing-v1:"+d.app+":"+uid+":"+version+":";
 check(challenge.startsWith(prefix)&&/^[A-Za-z0-9_-]{32}$/.test(challenge.slice(prefix.length)),"invalid_challenge");
 const spki=b64url(str(d,"publicKey"),2048),deviceId=hash(spki).toString("hex");
 const evidence=d.attestation;check(obj(evidence),"attestation_required");
 const token=str(evidence,"integrityToken");check(token.trim().length>0&&token.length<=32768,"integrity_required");
 const freshSignature=b64url(str(evidence,"freshSignature"),256);check(freshSignature.length===64,"invalid_key_proof");
 return {profile,challenge,version,spki,deviceId,evidence,token,freshSignature};
}
export function makeAttestationHandler(env){
 const google=createGoogleApis(env);
 const reply=(data,status)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
 return async function verifyRequest(req){
  if(req.method!=="POST"||req.url!=="https://attestation.internal/verify")return reply({error:"device_untrusted"},403);
  if(env.ATTESTATION_ENABLED!=="true"||typeof env.PLAY_INTEGRITY_GCP?.fetch!=="function")return reply({error:"verification_unavailable"},503);
  let d;
  try{
   if(!(req.headers.get("Content-Type")||"").startsWith("application/json"))throw Error("invalid_content_type");
   const reader=req.body?.getReader();check(reader,"invalid_body");let len=0;const chunks=[];
   try{while(true){const {done,value}=await reader.read();if(done)break;len+=value.byteLength;check(len<=65536,"body_too_large");chunks.push(Buffer.from(value));}}
   finally{await reader.cancel().catch(()=>{});}
   d=parseRequest(JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks))));
  }catch{return reply({error:"device_untrusted"},403);}
  let revoked;
  try{revoked=await google.revocations();}catch{return reply({error:"verification_unavailable"},503);}
  const bound=Buffer.from(d.challenge+":"+d.deviceId,"utf8");
  try{
   const expected={pkg:d.profile.pkg,signer:d.profile.signer,version:d.version};
   const persistent=verifyCertificateChain(d.evidence.persistentChain,revoked,{...expected,fresh:false},Date.now());
   check(persistent.equals(d.spki),"persistent_key_mismatch");
   const fresh=verifyCertificateChain(d.evidence.freshChain,revoked,{...expected,fresh:true,challenge:hash(bound)},Date.now());
   check(!fresh.equals(d.spki),"fresh_key_required");
   await verifyFreshProof(fresh,d.freshSignature,bound);
  }catch{return reply({error:"device_untrusted"},403);}
  let verdict;
  try{verdict=await google.decodeIntegrity(d.token,d.profile.pkg);}catch{return reply({error:"verification_unavailable"},503);}
  try{verifyVerdict(verdict,hash(bound).toString("base64url"),d.version,Date.now(),d.profile);}catch{return reply({error:"device_untrusted"},403);}
  return reply({verified:true,challenge:d.challenge,deviceId:d.deviceId,appId:d.profile.id,version:d.version,hardwareBacked:true,deviceLocked:true,verifiedBoot:true,deviceIntegrity:true},200);
 };
}
