// Internal service-binding gateway. No HTTPS public route or preview URL.
import {DurableObject} from "cloudflare:workers";
import {makeAttestationHandler} from "./verify-attestation.mjs";
const respond=(body,status)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
const unavailable=()=>respond({error:"verification_unavailable"},503);
const rejected=()=>respond({error:"device_untrusted"},403);
const READY="https://attestation.internal/readiness";
const VERIFY="https://attestation.internal/verify";
// Match the already-existing SQLite class and v1 migration; do not recreate the trusted Worker.
export class IsolatedAttestation extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.handle=makeAttestationHandler(env);}
 async fetch(req){
  if(req.method==="POST"&&req.url===READY){
   try{
    const runtime=[...this.ctx.storage.sql.exec("SELECT 1 AS available")][0].available===1;
    return respond({runtime,configured:typeof this.env.PLAY_INTEGRITY_GCP?.fetch==="function",enabled:this.env.ATTESTATION_ENABLED==="true"},200);
   }catch{return unavailable();}
  }
  return this.handle(req);
 }
}
export default {async fetch(req,env){
 if(req.method!=="POST"||![VERIFY,READY].includes(req.url))return rejected();
 if(!env.VERIFIER||req.url===VERIFY&&env.ATTESTATION_ENABLED!=="true")return unavailable();
 try{
  // Fixed-size pool bounds namespaces/cache; no caller-controlled object IDs.
  const bucket=crypto.getRandomValues(new Uint8Array(1))[0]%4;
  return await env.VERIFIER.get(env.VERIFIER.idFromName("appcore-verifier-"+bucket)).fetch(req);
 }catch{return unavailable();}
}};
