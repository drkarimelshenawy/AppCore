// Isolated local-only runtime smoke test. NEVER deploy this file.
import {DurableObject} from "cloudflare:workers";
import {X509Certificate} from "node:crypto";
import {Buffer} from "node:buffer";
import oldPem from "./fixtures/google-chain-0.pem";
import newPem from "./fixtures/google-chain-1.pem";
import {verifyCertificateChain} from "../certificate-policy.mjs";
import gateway,{IsolatedAttestation} from "../worker.mjs";
import {verifyFreshProof} from "../verify-attestation.mjs";
export {IsolatedAttestation};
export class LocalFixtureVerifier extends DurableObject {
 async fetch(){
  let passed=0;const checks=[];
  if([...this.ctx.storage.sql.exec("SELECT 1 AS value")][0].value!==1)throw Error("sqlite_unavailable");
  const ok=(name,fn)=>{try{fn();passed++;checks.push({name,ok:true});}catch(e){checks.push({name,ok:false,code:String(e.message)});}};
  const reject=(name,fn)=>ok(name,()=>{let rejected=false;try{fn();}catch{rejected=true;}if(!rejected)throw Error("not_rejected");});
  for(const [i,pem] of [oldPem,newPem].entries()){
   const certs=pem.match(/-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g).map(x=>new X509Certificate(x));
   const encoded=certs.map(x=>x.raw.toString("base64url")),at=Math.max(...certs.map(x=>Date.parse(x.validFrom)))+60000;
   const expected={pkg:"com.google.android.attestation",version:0,minVersion:0n,fresh:true,signer:Buffer.from("103938ee4537e59e8ee792f654504fb8346fc6b346d0bbc4415fc339fcfc8ec1","hex"),challenge:Buffer.from(["64363838643736332d363131382d346361362d393462322d653663643965643765346534","36343137663932632d646165662d346363312d383832382d356262333933333866666435"][i],"hex")};
   const verify=(chain=encoded,revoked=new Set(),e=expected,date=at)=>verifyCertificateChain(chain,revoked,e,date);
   ok("trusted-chain-"+i,()=>verify());
   reject("expired-"+i,()=>verify(encoded,new Set(),expected,Date.UTC(2026,11,26)));
   reject("revoked-"+i,()=>verify(encoded,new Set([certs[0].serialNumber.toLowerCase().replace(/^0+(?!$)/,"")])));
   reject("wrong-app-"+i,()=>verify(encoded,new Set(),{...expected,pkg:"com.cashtracker.app"}));
   const broken=encoded.slice();const b=Buffer.from(broken[0],"base64url");b[b.length-1]^=1;broken[0]=b.toString("base64url");
   reject("signature-"+i,()=>verify(broken));
  }
  const key=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]),msg=Buffer.from("local-test-fresh-proof");
  const spki=await crypto.subtle.exportKey("spki",key.publicKey),proof=new Uint8Array(await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},key.privateKey,msg));
  try{await verifyFreshProof(spki,proof,msg);passed++;checks.push({name:"fresh-proof",ok:true});}catch(e){checks.push({name:"fresh-proof",ok:false,code:String(e.message)});}
  try{await verifyFreshProof(spki,proof,Buffer.from("tampered"));checks.push({name:"tampered-proof",ok:false});}catch{passed++;checks.push({name:"tampered-proof",ok:true});}
  return Response.json({passed,total:checks.length,checks});
 }
}
const runtime={async fetch(req,env){
 if(new URL(req.url).pathname!=="/local-test"||env.LOCAL_TEST_ONLY!=="yes")return new Response("Not Found",{status:404});
 const deployedEnv={VERIFIER:env.PRODUCTION,ATTESTATION_ENABLED:"false"};
 const disabled=await gateway.fetch(new Request("https://attestation.internal/verify",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"}),deployedEnv);
 const wrong=await gateway.fetch(new Request("https://public.example/verify",{method:"POST"}),deployedEnv);
 const ready=await gateway.fetch(new Request("https://attestation.internal/readiness",{method:"POST"}),deployedEnv);
 const readiness=await ready.json();
 const r=await env.FIXTURES.get(env.FIXTURES.idFromName("local")).fetch(new Request("https://fixture.internal/run"));
 return Response.json({productionDisabled:disabled.status,wrongRoute:wrong.status,readiness,...await r.json()});
}};

export default {fetch:runtime.fetch,async test(_ctrl,env){
 const result=await runtime.fetch(new Request("https://local.test/local-test"),env);
 const data=await result.json();console.log(JSON.stringify(data));
 if(data.productionDisabled!==503||data.wrongRoute!==403||data.readiness.runtime!==true||data.readiness.configured!==false||data.readiness.enabled!==false||data.passed!==data.total||data.total!==12)throw Error("runtime_test_failed");
}};
