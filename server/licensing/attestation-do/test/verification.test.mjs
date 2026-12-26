import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {X509Certificate,generateKeyPairSync,sign} from "node:crypto";
import {verifyCertificateChain} from "../certificate-policy.mjs";
import {verifyVerdict,verifyFreshProof,makeAttestationHandler,APP_ID,PACKAGE} from "../verify-attestation.mjs";
import {parseDer} from "../der.mjs";
const load=i=>readFileSync(new URL("fixtures/google-chain-"+i+".pem",import.meta.url),"utf8").match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g).map(x=>new X509Certificate(x));
const expect=(i)=>({pkg:"com.google.android.attestation",version:0,minVersion:0n,fresh:true,signer:Buffer.from("103938ee4537e59e8ee792f654504fb8346fc6b346d0bbc4415fc339fcfc8ec1","hex"),challenge:Buffer.from(["64363838643736332d363131382d346361362d393462322d653663643965643765346534","36343137663932632d646165662d346363312d383832382d356262333933333866666435"][i],"hex")});
const data=i=>{const certs=load(i),encoded=certs.map(x=>x.raw.toString("base64url")),at=Math.max(...certs.map(c=>Date.parse(c.validFrom)))+60000;return {certs,encoded,at};};
const check=(i,options={})=>{const {encoded,at}=data(i);return verifyCertificateChain(options.encoded??encoded,options.revoked??new Set(),options.expected??expect(i),options.at??at);};
for(const i of [0,1]){
 test("official Google RKP chain "+i+" validates at historical fixture time only",()=>assert.ok(check(i).length>0));
 test("expired current Google fixture "+i+" denied",()=>assert.throws(()=>check(i,{at:Date.UTC(2026,11,26)}),/certificate_time/));
 test("revoked leaf and all intermediate serials "+i,()=>{const {certs}=data(i);for(const c of certs)assert.throws(()=>check(i,{revoked:new Set([c.serialNumber.toLowerCase().replace(/^0+(?!$)/,"")])}),/revoked_certificate/);});
 test("wrong package, version, challenge, signer and production minimum "+i,()=>{
  for(const override of [{pkg:PACKAGE},{version:1},{signer:Buffer.alloc(32)},{challenge:Buffer.alloc(32)},{minVersion:1n}])assert.throws(()=>check(i,{expected:{...expect(i),...override}}));
 });
 test("certificate path tampering "+i,()=>{
  const {encoded,certs}=data(i);
  for(let n=0;n<encoded.length;n++){const bytes=Buffer.from(certs[n].raw);bytes[bytes.length-1]^=1;const copy=encoded.slice();copy[n]=bytes.toString("base64url");assert.throws(()=>check(i,{encoded:copy}));}
  for(const copy of [encoded.slice(1),encoded.filter((_,n)=>n!==1),[encoded[0],encoded[0],...encoded.slice(1)],[...encoded.slice(0,-1),data(1-i).encoded.at(-1)],encoded.slice().reverse()])assert.throws(()=>check(i,{encoded:copy}));
 });
}
test("non-DER and ambiguous encodings rejected",()=>{
 for(const hex of ["30800000","02020001","010101","30810100","3000020100","1f1e00","3106020102020101","03020701","06028001"])assert.throws(()=>parseDer(Buffer.from(hex,"hex")));
});
test("other historical malformed chains denied",()=>{for(const i of [2,3]){const {encoded,at}=data(i);assert.throws(()=>verifyCertificateChain(encoded,new Set(),expect(0),at));}});
const now=1720000000000,hash="test-hash",signer=Buffer.from("ac23771d589349972ed73c37fe3793c5c22b57484d5d1dfbf3c18ab963827349","hex").toString("base64url");
function verdict(recognition="PLAY_RECOGNIZED"){return {tokenPayloadExternal:{requestDetails:{requestPackageName:PACKAGE,requestHash:hash,timestampMillis:String(now)},deviceIntegrity:{deviceRecognitionVerdict:["MEETS_DEVICE_INTEGRITY"]},appIntegrity:{appRecognitionVerdict:recognition,packageName:PACKAGE,versionCode:"10",certificateSha256Digest:[signer]}}};}
test("Google verdict recognized and cryptographically bound sideload policy",()=>{verifyVerdict(verdict(),hash,10,now);verifyVerdict(verdict("UNRECOGNIZED_VERSION"),hash,10,now);});
test("Google verdict negative policy",()=>{
 for(const edit of [
  x=>x.requestDetails.requestPackageName="other",x=>x.requestDetails.requestHash="other",x=>x.requestDetails.timestampMillis=now-120001,x=>x.requestDetails.timestampMillis=now+5001,
  x=>x.deviceIntegrity.deviceRecognitionVerdict=["MEETS_BASIC_INTEGRITY"],x=>x.deviceIntegrity.deviceRecognitionVerdict.push("MEETS_VIRTUAL_INTEGRITY"),
  x=>x.appIntegrity.appRecognitionVerdict="UNEVALUATED",x=>x.appIntegrity.versionCode="11",x=>x.appIntegrity.packageName="other",x=>x.appIntegrity.certificateSha256Digest=["AAAA"],x=>x.appIntegrity.certificateSha256Digest.push(signer)]){const v=verdict();edit(v.tokenPayloadExternal);assert.throws(()=>verifyVerdict(v,hash,10,now));}
});
test("production verifier remains disabled and rejects malformed input before upstream",async()=>{
 const req=(body,url="https://attestation.internal/verify")=>new Request(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
 assert.equal((await makeAttestationHandler({})(req({}))).status,503);
 assert.equal((await makeAttestationHandler({ATTESTATION_ENABLED:"true",PLAY_INTEGRITY_SERVICE_ACCOUNT_EMAIL:"legacy",PLAY_INTEGRITY_PRIVATE_KEY_PKCS8_B64:"test"})(req({}))).status,503);
 const h=makeAttestationHandler({ATTESTATION_ENABLED:"true",PLAY_INTEGRITY_GCP:{fetch:()=>{throw Error("unexpected upstream")}}});
 assert.equal((await h(req({app:"cashtracker",appId:APP_ID}))).status,403);
 assert.equal((await h(req({},"https://public.example/verify"))).status,403);
});
for(const [i,challenge] of ["N2NjYWMxZWEtNDg0NS00ODJlLTg1OGQtZjZmYTlhYThjMjk1","OTA1NzhlMWQtZjViZi00Y2NmLWEyN2YtYTRmNGQ4OWVlMjFm","Y2hhbGxlbmdl","OTEyODk1ZTAtM2UxOS00MzI3LWEwZmItOTFlMmYzZjQ2Y2Ri"].entries()){
 test("official "+(i<2?"StrongBox trusted chain":"unlocked/unverified boot chain")+" "+i,()=>{
  const certs=readFileSync(new URL("fixtures/official-extra-"+i+".pem",import.meta.url),"utf8").match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g).map(x=>new X509Certificate(x));
  const expected={...expect(0),challenge:Buffer.from(challenge,"base64"),pkg:i===2?"com.google.wireless.android.security.attestationverifier.collector":"com.google.android.attestation"};
  const run=()=>verifyCertificateChain(certs.map(x=>x.raw.toString("base64url")),new Set(),expected,Math.max(...certs.map(x=>Date.parse(x.validFrom)))+60000);
  if(i<2)assert.ok(run().length>0);else assert.throws(run);
 });
}

test("fresh P1363 proof cryptographically verified; tampering and alternate keys denied",async()=>{
 const key=generateKeyPairSync("ec",{namedCurve:"prime256v1"}),other=generateKeyPairSync("ec",{namedCurve:"prime256v1"});
 const spki=key.publicKey.export({type:"spki",format:"der"}),message=Buffer.from("challenge:device");
 const proof=sign("sha256",message,{key:key.privateKey,dsaEncoding:"ieee-p1363"});
 await verifyFreshProof(spki,proof,message);
 await assert.rejects(()=>verifyFreshProof(spki,proof,Buffer.from("changed")));
 await assert.rejects(()=>verifyFreshProof(other.publicKey.export({type:"spki",format:"der"}),proof,message));
 await assert.rejects(()=>verifyFreshProof(spki,proof.subarray(0,63),message));
});
