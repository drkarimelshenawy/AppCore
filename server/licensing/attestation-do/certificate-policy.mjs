// Conservative port of the Google Android Key Attestation v0.4 path/attribute
// policy. Unsupported certificate extensions fail closed; this is not a
// general-purpose RFC 5280 path builder. Real time and trust roots are fixed
// in the production entrypoint; test time is supplied only by test callers.
import {X509Certificate} from "node:crypto";
import {Buffer} from "node:buffer";
import {GOOGLE_ROOTS} from "./google-roots.mjs";
import {parseDer,seq,set,oct,integer,bool,oid,explicit,utf8,is,b64url,requireValue as check} from "./der.mjs";
const ATTEST="1.3.6.1.4.1.11129.2.1.17",PROVISION="1.3.6.1.4.1.11129.2.1.30";
const BC="2.5.29.19",KU="2.5.29.15",SKI="2.5.29.14",AKI="2.5.29.35",AIA="1.3.6.1.5.5.7.1.1",CRL="2.5.29.31";
const ALGORITHMS=new Set(["1.2.840.113549.1.1.11","1.2.840.113549.1.1.12","1.2.840.113549.1.1.13","1.2.840.10045.4.3.2","1.2.840.10045.4.3.3","1.2.840.10045.4.3.4"]);
const roots=GOOGLE_ROOTS.map(p=>new X509Certificate(p));
function dn(n){
 const entries=new Map();
 for(const rdn of seq(n))for(const item of set(rdn)){
  const [id,value,...extra]=seq(item);check(!extra.length&&value&&!value.constructed);
  const name=oid(id);let str;
  if(is(value,12))str=new TextDecoder("utf-8",{fatal:true}).decode(value.v);
  else if(is(value,19)||is(value,22)){check(value.v.every(x=>x<128));str=value.v.toString("ascii");}
  else throw Error("unsupported_name_encoding");
  const values=entries.get(name)||[];values.push(str);entries.set(name,values);
 }
 return entries;
}
function parseCert(raw){
 const cert=new X509Certificate(raw);check(cert.raw.equals(raw),"invalid_certificate");
 const [tbs,sigalg,sig,...extra]=seq(parseDer(raw));check(!extra.length&&is(sig,3)&&sig.v[0]===0);
 const fields=seq(tbs);let i=0;
 if(is(fields[0],0,2)){check(integer(explicit(fields[i++],0))===2n);}
 const serial=integer(fields[i++]);check(serial>0n,"invalid_serial");
 const alg=fields[i++];check(alg.raw.equals(sigalg.raw));const parts=seq(alg),algorithm=oid(parts[0]);check(ALGORITHMS.has(algorithm));
 if(algorithm.startsWith("1.2.840.113549."))check(parts.length===1||(parts.length===2&&is(parts[1],5)));else check(parts.length===1);
 const issuer=fields[i++],validity=fields[i++],subject=fields[i++],spki=fields[i++];
 check(seq(validity).length===2&&seq(spki).length===2);
 const exts=new Map();
 if(i<fields.length){
  check(i===fields.length-1&&is(fields[i],3,2),"unsupported_certificate_fields");
  for(const e of seq(explicit(fields[i],3))){
   const v=seq(e);check(v.length===2||v.length===3);const id=oid(v[0]);
   check(!exts.has(id),"duplicate_extension");let critical=false;
   if(v.length===3){critical=bool(v[1]);check(critical);}
   const value=oct(v[v.length-1]);
   check([BC,KU,SKI,AKI,ATTEST,PROVISION,AIA,CRL].includes(id),"unsupported_extension");
   if([ATTEST,PROVISION,SKI,AKI,AIA,CRL].includes(id))check(!critical,"unknown_critical_extension");
   exts.set(id,value);
  }
 }
 let ca=false,pathLen=null;
 if(exts.has(BC)){const a=seq(parseDer(exts.get(BC)));let ix=0;if(is(a[0],1)){ca=bool(a[ix++]);check(ca);}
  if(ix<a.length){pathLen=integer(a[ix++]);check(ca&&pathLen<=8n);}check(ix===a.length);}
 let usage=null;if(exts.has(KU)){const n=parseDer(exts.get(KU));check(is(n,3)&&n.v.length>=2&&n.v.length<=3);usage=n.v[1];}
 // AIA/CRL are noncritical and never followed; Google status list is authoritative.
 for(const id of [AIA,CRL])if(exts.has(id))check(seq(parseDer(exts.get(id))).length>0);
 if(exts.has(SKI))check(oct(parseDer(exts.get(SKI))).length>0);
 if(exts.has(AKI)){const a=seq(parseDer(exts.get(AKI)));let last=-1;for(const n of a){check(n.cls===2&&n.tag>last&&n.tag<=2);last=n.tag;if(n.tag===0)check(!n.constructed&&n.v.length>0);else throw Error("unsupported_authority_identifier");}}
 return {cert,serial:serial.toString(16),issuer:issuer.raw,subject:subject.raw,subjectDN:dn(subject),spki:spki.raw,exts,ca,pathLen,usage};
}
function getDN(c,id){const vals=c.subjectDN.get(id)||[];check(vals.length<=1,"ambiguous_subject");return vals[0];}
function provisioning(chain){
 const intermediate=chain[chain.length-2];
 if(getDN(intermediate,"2.5.4.5")!==undefined)return {type:"factory",claim:chain.slice(1,-1).some(c=>[...c.subjectDN.values()].flat().some(s=>s.toLowerCase().includes("strongbox")))?2:null};
 if(getDN(intermediate,"2.5.4.3")==="Droid CA2"&&getDN(intermediate,"2.5.4.10")==="Google LLC"){
  const o=getDN(chain[1],"2.5.4.10");return {type:"remote",claim:o==="TEE"?1:o==="StrongBox"?2:0};
 }
 return {type:"unknown",claim:null};
}
const sets=new Set([1,4,5,6,203]), ints=new Set([2,3,10,11,200,400,401,402,405,504,505,701,702,705,706,718,719]), nulls=new Set([503,506,507,508,509,703]), strings=new Set([710,711,712,713,714,715,716,717,723]);
function parseAuth(node){
 const out=new Map();let last=-1;
 for(const n of seq(node)){
  check(n.cls===2&&n.tag>last,"invalid_authorization_order");last=n.tag;
  const tag=n.tag,v=explicit(n,tag);
  if(sets.has(tag)){const a=set(v);check(a.length<=32);for(const x of a)integer(x);}
  else if(ints.has(tag))integer(v);
  else if(nulls.has(tag))check(is(v,5));
  else if(strings.has(tag))utf8(v);
  else if(tag===704)parseRoot(v);
  else if(tag===709)parseApp(v);
  else if(tag===724)oct(v);
  else throw Error("unsupported_authorization_tag");
  out.set(tag,v);
 }
 return out;
}
function parseRoot(node){const a=seq(node);check(a.length===3||a.length===4);check(oct(a[0]).length>0);const locked=bool(a[1]),boot=integer(a[2],10);check(boot<=3n);if(a.length===4)check(oct(a[3]).length>0);return {locked,boot};}
function parseApp(n){const a=seq(parseDer(oct(n)));check(a.length===2);const pkgs=set(a[0]),signers=set(a[1]);check(pkgs.length===1&&signers.length===1,"application_identity");const p=seq(pkgs[0]);check(p.length===2);const pkg=utf8(p[0]),version=integer(p[1]),signer=oct(signers[0]);check(signer.length===32);return {pkg,version,signer};}
function validateAttestation(leaf,expected,claim){
 const a=seq(parseDer(leaf.exts.get(ATTEST)));check(a.length===8);
 integer(a[0]);integer(a[2]);const att=integer(a[1],10),key=integer(a[3],10);
 check((key===1n||key===2n)&&key===att,"hardware_required");
 check((key===1n&&(claim===null||claim===1))||(key===2n&&claim===2),"security_level_mismatch");
 const challenge=oct(a[4]);oct(a[5]);
 check(expected.challenge?challenge.equals(expected.challenge):challenge.length===32,"challenge_mismatch");
 const soft=parseAuth(a[6]),hardware=parseAuth(a[7]);
 check(integer(hardware.get(702))===0n,"key_origin");
 const root=parseRoot(hardware.get(704));check(root.locked&&root.boot===0n,"boot_untrusted");
 const app=parseApp(soft.get(709));check(app.pkg===expected.pkg&&app.version>=(expected.minVersion??1n)&&(!expected.fresh||app.version===BigInt(expected.version))&&app.signer.equals(expected.signer),"application_identity");
 // Enforce actual P-256 SPKI and the generation characteristics from the app.
 const spki=seq(parseDer(leaf.spki)),alg=seq(spki[0]);check(alg.length===2&&oid(alg[0])==="1.2.840.10045.2.1"&&oid(alg[1])==="1.2.840.10045.3.1.7"&&is(spki[1],3)&&spki[1].v.length===66&&spki[1].v[0]===0&&spki[1].v[1]===4,"invalid_device_key");
 check(integer(hardware.get(2))===3n&&integer(hardware.get(3))===256n&&integer(hardware.get(10))===1n&&set(hardware.get(1)).some(x=>integer(x)===2n)&&set(hardware.get(5)).some(x=>integer(x)===4n),"key_properties");
 return leaf.spki;
}
export function verifyCertificateChain(encoded,revoked,expected,now){
 check(Array.isArray(encoded)&&encoded.length>=3&&encoded.length<=5&&revoked instanceof Set&&Number.isFinite(now),"invalid_chain");
 const chain=encoded.map(s=>parseCert(b64url(s)));
 check(new Set(chain.map(c=>c.cert.raw.toString("base64"))).size===chain.length,"duplicate_certificate");
 const root=chain.at(-1);
 check(roots.some(x=>x.subject===root.cert.subject&&x.publicKey.export({type:"spki",format:"der"}).equals(root.spki))&&root.issuer.equals(root.subject)&&root.ca&&root.cert.verify(root.cert.publicKey),"untrusted_root");
 const p=provisioning(chain);
 check(chain.length===(p.type==="remote"?5:p.type==="factory"?4:chain.length===4?4:3),"invalid_chain_shape");
 for(let i=0;i<chain.length;i++){
  const c=chain[i];check(!revoked.has(c.serial),"revoked_certificate");
  // Official verifier ignores leaf validity/factory expiry; production is
  // deliberately stricter and uses actual current time for every certificate.
  check(now>=Date.parse(c.cert.validFrom)&&now<=Date.parse(c.cert.validTo),"certificate_time");
  if(i===0){check(c.exts.has(ATTEST)&&!c.ca&&c.usage!==null&&(c.usage&128)!==0,"invalid_leaf");}
  else {check(!c.exts.has(ATTEST)&&c.ca&&c.usage!==null&&(c.usage&4)!==0,"invalid_ca");if(c.pathLen!==null)check(BigInt(i-1)<=c.pathLen,"path_length");}
  if(i<chain.length-1){const parent=chain[i+1];check(c.issuer.equals(parent.subject)&&c.cert.checkIssued(parent.cert)&&c.cert.verify(parent.cert.publicKey),"signature_or_issuer");}
  if(c.exts.has(PROVISION))check(i===1&&p.type==="remote","unexpected_provisioning_extension");
 }
 return validateAttestation(chain[0],expected,p.claim);
}
