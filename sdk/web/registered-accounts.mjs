// Verified app account registration, independent of cloud storage and device registration.
const endpoint='https://appcore-poc.dr-karimelshenawy.workers.dev/api/v1/apps/altabloh/registered-account';
const accepted=new Set(['registered','already_registered']);
export function createRegisteredAccountClient({projectId,versionCode,getIdentityToken,getAppCheckToken,fetchImpl=globalThis.fetch}){
 if(projectId!=='altabloh'||!Number.isSafeInteger(versionCode)||versionCode<1||versionCode>2100000000||typeof getIdentityToken!=='function'||typeof getAppCheckToken!=='function')throw Error('Unsupported account integration');
 let running=false;
 async function reportPayload(authorization){
  if(running)return {state:'busy',localAccess:true};
  running=true;
  try{
   const id=await getIdentityToken(),check=await getAppCheckToken();
   if(typeof id!=='string'||!id||typeof check!=='string'||!check)return {state:'verification-unavailable',localAccess:true};
   const r=await fetchImpl(endpoint,{method:'POST',headers:{Authorization:'Bearer '+id,'X-Firebase-AppCheck':check,'Content-Type':'application/json'},body:JSON.stringify({versionCode,...authorization}),redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(10000)});
   const body=await r.json();
   if(r.ok&&accepted.has(body?.status))return {state:body.status,localAccess:true};
   if(r.status===409&&body?.status==='fresh_consent_required')return {state:'fresh-consent-required',localAccess:true};
   if(r.status===409&&body?.status==='fresh_app_sign_in_required')return {state:'fresh-app-sign-in-required',localAccess:true};
   if(r.status===403||r.status===503&&body?.status==='integration_disabled')return {state:'not-enabled',localAccess:true};
   return {state:'registration-unconfirmed',localAccess:true};
  }catch{return {state:'registration-unconfirmed',localAccess:true}}
  finally{running=false}
 }
 return {
  report({consent=false}={}){return typeof consent==='boolean'?reportPayload({consent}):Promise.resolve({state:'invalid-request',localAccess:true});},
  // Call only after completing an explicit app-account sign-in, never from an auth-state observer.
  reportAppSignIn(){return reportPayload({registrationAction:'app-account-sign-in'});},
 };
}
