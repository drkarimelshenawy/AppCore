// Read-only service-account proof. Existing GitHub OIDC -> WIF gate; no owner write bypass.
import {delegatedProof} from './delegated-proof.js';
import {githubStatus} from './integration-status.js';
export async function githubConnectionProof(request,env,{authorize=delegatedProof,fetchImpl=(...a)=>globalThis.fetch(...a)}={}){
 const auth=await authorize(request);if(!auth.ok)return new Response(null,{status:auth.status});await auth.body?.cancel();
 const url='https://api.github.com/repos/drkarimelshenawy/AppCore/contents/.appcore/operation-request.json?ref=feat%2Fappcore-command-center';
 let legacyMode='supported';try{new Request(url,{redirect:'error'})}catch{legacyMode='rejected'}
 const status=await githubStatus(env,fetchImpl);
 let operationRead={status:'not-configured'};
 if(env.APPCORE_OPERATION_TOKEN){
  try{const r=await fetchImpl(url,{headers:{Authorization:'Bearer '+env.APPCORE_OPERATION_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'AppCore-connection-proof'},redirect:'manual',signal:AbortSignal.timeout(10000)});
   if(r.ok){const doc=await r.json();operationRead={status:doc.path==='.appcore/operation-request.json'&&/^[a-f0-9]{40}$/.test(doc.sha??'')?'available':'invalid-contract',http:r.status}}
   else{operationRead={status:'unavailable',http:r.status};await r.body?.cancel()}
  }catch{operationRead={status:'transport-or-decode-failure'}}
 }
 return Response.json({legacyMode,github:status.status,projects:(status.projects??[]).map(p=>({id:p.id,status:p.status,reason:p.reason??null,http:p.upstreamStatus??(p.status==='available'?200:null),runs:p.runs?.length??0})),operationRead,writeTested:false},{headers:{'Cache-Control':'no-store'}});
}
