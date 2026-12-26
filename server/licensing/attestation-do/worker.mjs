// Internal service-binding gateway. No HTTPS public route or preview URL.
import {DurableObject} from "cloudflare:workers";
import {makeAttestationHandler} from "./verify-attestation.mjs";
const unavailable=()=>Response.json({error:"verification_unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
export class AttestationVerifier extends DurableObject{
 constructor(ctx,env){super(ctx,env);this.handle=makeAttestationHandler(env);}
 async fetch(req){return this.handle(req);}
}
export default {async fetch(req,env){
 if(req.method!=="POST"||req.url!=="https://attestation.internal/verify")return Response.json({error:"device_untrusted"},{status:403});
 if(env.ATTESTATION_ENABLED!=="true"||!env.VERIFIER)return unavailable();
 try{
  // Fixed-size pool to bound namespaces/cache; no caller-controlled object IDs.
  const bucket=crypto.getRandomValues(new Uint8Array(1))[0]%4;
  return await env.VERIFIER.get(env.VERIFIER.idFromName("appcore-verifier-"+bucket)).fetch(req);
 }catch{return unavailable();}
}};
