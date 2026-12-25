// Fail-closed account gateway; restricted Firebase Auth identity, not IAM/admin.
const projectId='appcore-2026',projectNumber='316863421809';
const database='projects/'+projectId+'/databases/(default)';
const base='https://firestore.googleapis.com/v1/'+database+'/documents';
const known=new Set(['hatchtracker','exmore','altabloh','cashtracker']);
const uidPattern=/^[A-Za-z0-9_-]{1,128}$/;
const appIdPattern=/^1:316863421809:(android|web):[a-f0-9]+$/i;
const encoder=new TextEncoder(),decoder=new TextDecoder();
const nowSeconds=()=>Math.floor(Date.now()/1000);
class Rejected extends Error{constructor(status,code,upstreamStatus){super(code);this.status=status;this.code=code;this.upstreamStatus=upstreamStatus}}
const reject=(status,code,upstreamStatus)=>{throw new Rejected(status,code,upstreamStatus)};
function bytes(s){if(!/^[A-Za-z0-9_-]+$/.test(s))throw Error('invalid encoding');return Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0))}
function jwt(token){if(typeof token!=='string'||token.length>8192)throw Error('invalid token');const p=token.split('.');if(p.length!==3)throw Error('invalid token');return {header:JSON.parse(decoder.decode(bytes(p[0]))),claims:JSON.parse(decoder.decode(bytes(p[1]))),input:encoder.encode(p[0]+'.'+p[1]),signature:bytes(p[2])}}
function live(c,now){return Number.isSafeInteger(c.exp)&&c.exp>now&&Number.isSafeInteger(c.iat)&&c.iat<=now+5&&(c.nbf===undefined||(Number.isSafeInteger(c.nbf)&&c.nbf<=now))}
async function jsonFetch(fetchImpl,url,options={}){
 // Worker compatibility: manual redirect mode plus explicit rejection is fail-closed.
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
 try{const r=await fetchImpl(url,{...options,redirect:'manual',signal:controller.signal});
 if(r.status>=300&&r.status<400){await r.body?.cancel();throw Error('Unexpected upstream redirect');}
 return r;}finally{clearTimeout(timer);}
}
let jwksCache;
async function getJwks(fetchImpl,now,force=false){if(!force&&jwksCache?.until>now&&jwksCache.fetchImpl===fetchImpl)return jwksCache.keys;const r=await jsonFetch(fetchImpl,'https://firebaseappcheck.googleapis.com/v1/jwks');if(!r.ok)reject(503,'attestation_unavailable',r.status);const j=await r.json();if(!Array.isArray(j.keys)||j.keys.length>30)reject(503,'attestation_unavailable');jwksCache={keys:j.keys,until:now+1800,fetchImpl};return j.keys}
export async function verifyAccountApp(token,fetchImpl=(...args)=>globalThis.fetch(...args),now=nowSeconds()){
 let j;try{j=jwt(token)}catch{reject(401,'invalid_app_check')}
 const {header:h,claims:c}=j;
 if(h.alg!=='RS256'||h.typ!=='JWT'||typeof h.kid!=='string'||!live(c,now)||c.iss!=='https://firebaseappcheck.googleapis.com/'+projectNumber||!Array.isArray(c.aud)||!c.aud.includes('projects/'+projectNumber)||!appIdPattern.test(c.sub??''))reject(401,'invalid_app_check');
 let keys=await getJwks(fetchImpl,now);let key=keys.find(k=>k.kid===h.kid&&k.kty==='RSA');if(!key){keys=await getJwks(fetchImpl,now,true);key=keys.find(k=>k.kid===h.kid&&k.kty==='RSA')}if(!key)reject(401,'invalid_app_check');
 try{const imported=await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',imported,j.signature,j.input))reject(401,'invalid_app_check')}catch{reject(401,'invalid_app_check')}
 return c.sub;
}
export async function verifyAccountUser(token,apiKey,fetchImpl=(...args)=>globalThis.fetch(...args),now=nowSeconds()){
 let j;try{j=jwt(token)}catch{reject(401,'invalid_identity')}
 const c=j.claims;
 if(j.header.alg!=='RS256'||c.iss!=='https://securetoken.google.com/'+projectId||c.aud!==projectId||!live(c,now)||!uidPattern.test(c.sub??'')||!Number.isSafeInteger(c.auth_time)||c.auth_time>now||c.firebase?.sign_in_provider!=='google.com'||c.email_verified!==true||typeof c.email!=='string')reject(401,'invalid_identity');
 // Identity Toolkit verifies the supplied Firebase ID token and returns the actual user.
 const r=await jsonFetch(fetchImpl,'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})});
 if(!r.ok)reject(r.status>=500||r.status===429?503:401,'identity_not_confirmed',r.status);
 const u=(await r.json()).users?.[0];
 if(!u||u.localId!==c.sub||u.disabled===true||u.emailVerified!==true||u.email!==c.email||!u.providerUserInfo?.some(p=>p.providerId==='google.com')||!Number.isFinite(Number(u.validSince))||c.auth_time<Number(u.validSince))reject(401,'identity_not_confirmed');
 const name=typeof u.displayName==='string'?u.displayName:'';
 if(typeof u.email!=='string'||typeof u.validSince!=='string'||!/^\d+$/.test(u.validSince))reject(401,'identity_not_confirmed');
 if(u.email.length>320||u.email.length<1||name.length>256)reject(422,'unsupported_identity');
 return {uid:u.localId,email:u.email,displayName:name,authTime:c.auth_time};
}
let credentialCache;
async function gatewayToken(env,fetchImpl,now,diagnostic=false){
 const unavailable=code=>reject(503,diagnostic?code:'gateway_unavailable');
 if(credentialCache?.secret===env.ACCOUNTS_GATEWAY_REFRESH_TOKEN&&credentialCache.fetchImpl===fetchImpl&&credentialCache.until>now+60)return credentialCache.token;
 let r;try{r=await jsonFetch(fetchImpl,'https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(env.ACCOUNTS_FIREBASE_API_KEY),{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:env.ACCOUNTS_GATEWAY_REFRESH_TOKEN}).toString()});}catch{unavailable('gateway_refresh_transport_error')}
 if(!r.ok){
  let message='';try{message=(await r.json()).error?.message??''}catch{}
  const known={'TOKEN_EXPIRED':'gateway_refresh_expired','USER_DISABLED':'gateway_user_disabled','USER_NOT_FOUND':'gateway_user_missing','INVALID_REFRESH_TOKEN':'gateway_refresh_invalid','INVALID_GRANT':'gateway_refresh_invalid','PROJECT_NUMBER_MISMATCH':'gateway_project_mismatch','API_KEY_INVALID':'gateway_api_key_invalid','INVALID_API_KEY':'gateway_api_key_invalid','API_KEY_SERVICE_BLOCKED':'gateway_api_key_restricted','MISSING_REFRESH_TOKEN':'gateway_refresh_missing'};
  unavailable(known[message]??(r.status===403?'gateway_refresh_forbidden':r.status===400?'gateway_refresh_bad_request':'gateway_refresh_upstream_error'));
 }
 let d,c;try{d=await r.json();c=jwt(d.id_token).claims}catch{unavailable('gateway_refresh_response_invalid')}
 if(c.aud!==projectId||c.iss!=='https://securetoken.google.com/'+projectId)unavailable('gateway_token_project_mismatch');
 if(c.firebase?.sign_in_provider!=='custom')unavailable('gateway_token_provider_mismatch');
 if(c.registeredAccountsGateway!==true)unavailable('gateway_token_claim_missing');
 if(!uidPattern.test(c.sub??'')||!live(c,now))unavailable('gateway_token_identity_or_time_invalid');
 credentialCache={secret:env.ACCOUNTS_GATEWAY_REFRESH_TOKEN,fetchImpl,until:c.exp,token:d.id_token};return d.id_token;
}
function store(token,fetchImpl,appCheckToken){
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 // Preserve the verified CashTracker attestation on requests to the protected Firestore API.
 if(appCheckToken)headers['X-Firebase-AppCheck']=appCheckToken;
 async function request(url,body){const r=await jsonFetch(fetchImpl,url,{method:'POST',headers,body:JSON.stringify(body)});if(!r.ok)reject([409,412].includes(r.status)?409:503,'storage_not_confirmed',r.status);return r.json()}
 return {async begin(){const v=await request(base+':beginTransaction',{options:{readWrite:{}}});if(typeof v.transaction!=='string')reject(503,'storage_not_confirmed');return v.transaction},
 async get(path,tx){const r=await jsonFetch(fetchImpl,base+'/'+path+(tx?'?transaction='+encodeURIComponent(tx):''),{headers});if(r.status===404)return null;if(!r.ok)reject(r.status===403?403:503,'storage_not_confirmed',r.status);return r.json()},
 async commit(tx,writes){return request(base+':commit',tx?{transaction:tx,writes}:{writes})},async rollback(tx){try{await request(base+':rollback',{transaction:tx})}catch{}}};
}
// Match the Firebase client SDK optimistic transaction: version preconditions plus
// verify operations for every document read but not written, in one atomic commit.
function readPrecondition(doc){
 if(!doc)return {exists:false};
 if(typeof doc.updateTime!=='string'||!doc.updateTime)reject(503,'storage_not_confirmed');
 return {updateTime:doc.updateTime};
}
function verifyRead(path,doc){return {verify:database+'/documents/'+path,currentDocument:readPrecondition(doc)};}
const field=(d,k)=>d?.fields?.[k];
export function accountRegistrationPlan({existing,marker,identity,platform,versionCode,consent,now=nowSeconds()}){
 if(!Number.isSafeInteger(identity.authTime)||identity.authTime<=0||identity.authTime>now)reject(401,'invalid_identity');
 if(!existing){if(consent!==true||identity.authTime<now-300)reject(409,'fresh_consent_required');
 const deleted=field(marker,'deletedAt')?.timestampValue;if(marker&&(!deleted||!Number.isFinite(Date.parse(deleted))||identity.authTime*1000<=Date.parse(deleted)))reject(409,'fresh_consent_required');}
 const last=Date.parse(field(existing,'lastSeen')?.timestampValue??'');
 // An older login must not overwrite metadata recorded for a newer session.
 if(existing&&Number.isFinite(last)&&identity.authTime*1000<last)return null;
 if(existing&&Number.isFinite(last)&&last>=identity.authTime*1000&&field(existing,'email')?.stringValue===identity.email&&field(existing,'displayName')?.stringValue===identity.displayName&&field(existing,'platform')?.stringValue===platform&&Number(field(existing,'versionCode')?.integerValue)===versionCode)return null;
 const fields={email:{stringValue:identity.email},displayName:{stringValue:identity.displayName},platform:{stringValue:platform},versionCode:{integerValue:String(versionCode)}};
 const updateTransforms=[{fieldPath:'lastSeen',setToServerValue:'REQUEST_TIME'}];if(!existing)updateTransforms.unshift({fieldPath:'firstSeen',setToServerValue:'REQUEST_TIME'});return {fields,updateTransforms};
}
export function platformForApproval(approval,appId,project){
 if(!known.has(project)||field(approval,'approved')?.booleanValue!==true||field(approval,'mode')?.stringValue!=='attested-gateway')reject(403,'integration_not_approved');
 if(typeof appId!=='string'||!appIdPattern.test(appId))reject(403,'wrong_application');
 if(project==='cashtracker'&&appId!=='1:316863421809:android:606949df6ce237754f2ad0')reject(403,'wrong_application');
 if(field(approval,'androidAppId')?.stringValue===appId&&appId.includes(':android:'))return 'android';
 if(project==='altabloh'&&field(approval,'webAppId')?.stringValue===appId&&appId.includes(':web:'))return 'web';reject(403,'wrong_application');
}
export async function registeredAccountRequest(request,env,project,{fetchImpl=(...args)=>globalThis.fetch(...args),now=nowSeconds}={}){
 const origin=request.headers.get('Origin'),webOrigin=origin==='https://al-tabloh.web.app'||origin==='https://al-tabloh.firebaseapp.com';
 const headers={'Cache-Control':'no-store','Vary':'Origin',...(webOrigin&&project==='altabloh'?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Firebase-AppCheck'}:{})};
 let stage='configuration';
 const respond=(status,code,upstreamStatus)=>{
  if(project==='cashtracker'&&status>=500){
   const entry={event:'cashtracker-account-failure',stage,status,code};
   if(Number.isInteger(upstreamStatus)&&upstreamStatus>=100&&upstreamStatus<=599)entry.upstreamStatus=upstreamStatus;
   console.warn(JSON.stringify(entry));
  }
  return Response.json({status:code},{status,headers});
 };
 if(!known.has(project)||origin&&(!webOrigin||project!=='altabloh'))return respond(403,'forbidden');
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});if(request.method!=='POST')return respond(405,'method_not_allowed');
 if(env.ACCOUNTS_GATEWAY_ENABLED!=='true'||!env.ACCOUNTS_FIREBASE_API_KEY||!env.ACCOUNTS_GATEWAY_REFRESH_TOKEN)return respond(503,'integration_disabled');
 let transaction,db;
 try{stage='request';const bearer=request.headers.get('Authorization')||'';if(!bearer.startsWith('Bearer '))reject(401,'invalid_identity');
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')||''))reject(415,'json_required');
 const reader=request.body?.getReader();if(!reader)reject(400,'invalid_request');let size=0,chunks=[];for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>1024){await reader.cancel();reject(413,'request_too_large')}chunks.push(value)}const raw=new Uint8Array(size);let offset=0;for(const chunk of chunks){raw.set(chunk,offset);offset+=chunk.length}
 let data;try{data=JSON.parse(decoder.decode(raw))}catch{reject(400,'invalid_request')}
 if(!data||Array.isArray(data)||typeof data!=='object'||Object.keys(data).some(k=>!['versionCode','consent'].includes(k))||!Number.isSafeInteger(data.versionCode)||data.versionCode<1||data.versionCode>2100000000||typeof data.consent!=='boolean')reject(400,'invalid_request');
 const time=now();stage='app-check';const appCheckToken=request.headers.get('X-Firebase-AppCheck');const appId=await verifyAccountApp(appCheckToken,fetchImpl,time);if(project==='cashtracker'&&appId!=='1:316863421809:android:606949df6ce237754f2ad0')reject(403,'wrong_application');stage='google-identity';const identity=await verifyAccountUser(bearer.slice(7),env.ACCOUNTS_FIREBASE_API_KEY,fetchImpl,time);
 stage='gateway-credential';db=store(await gatewayToken(env,fetchImpl,time),fetchImpl,project==='cashtracker'?appCheckToken:undefined);stage='transaction-begin';if(project!=='cashtracker')transaction=await db.begin();
 stage='approval';const approval=await db.get('registeredAccountApprovals/'+project,transaction),platform=platformForApproval(approval,appId,project);
 stage='settings';const settings=await db.get('registeredAccountSettings/'+project,transaction);if(field(settings,'enabled')?.booleanValue!==true)reject(403,'registration_disabled');
 const path='registeredAccounts/'+project+'/items/'+identity.uid,markerPath='registeredAccountDeletionMarkers/'+project+'/items/'+identity.uid;
 stage='account-lookup';const [existing,marker]=await Promise.all([db.get(path,transaction),db.get(markerPath,transaction)]);
 stage='registration-plan';const plan=accountRegistrationPlan({existing,marker,identity,platform,versionCode:data.versionCode,consent:data.consent,now:time});
 const optimistic=project==='cashtracker';
 const verifies=optimistic?[verifyRead('registeredAccountApprovals/'+project,approval),verifyRead('registeredAccountSettings/'+project,settings)]:[];
 if(!plan){
  if(optimistic){stage='transaction-commit';await db.commit(null,[...verifies,verifyRead(path,existing),verifyRead(markerPath,marker)]);}
  else{await db.rollback(transaction);transaction=null;}
  return respond(200,'already_registered');
 }
 const write={update:{name:database+'/documents/'+path,fields:plan.fields},updateMask:{fieldPaths:Object.keys(plan.fields)},updateTransforms:plan.updateTransforms,currentDocument:optimistic?readPrecondition(existing):existing?{updateTime:existing.updateTime}:{exists:false}};
 const writes=[write];
 // Remove the minimal deletion marker only when a fresh, newly consented registration succeeds.
 if(!existing&&marker){if(typeof marker.updateTime!=='string')reject(503,'storage_not_confirmed');writes.push({delete:database+'/documents/'+markerPath,currentDocument:{updateTime:marker.updateTime}});}
 if(optimistic){writes.push(...verifies);if(existing||!marker)writes.push(verifyRead(markerPath,marker));}
 stage='transaction-commit';await db.commit(transaction,writes);transaction=null;return respond(200,'registered');
 }catch(e){return respond(e instanceof Rejected?e.status:503,e instanceof Rejected?e.code:'request_not_confirmed',e instanceof Rejected?e.upstreamStatus:undefined)}finally{if(transaction&&db)await db.rollback(transaction)}
}

/** Read-only proof through the existing trusted GitHub WIF gate. Never returns a credential or user data. */
export async function accountGatewayProof(request,env,{acquire,fetchImpl=(...args)=>globalThis.fetch(...args),now=nowSeconds}={}){
 const auth=request.headers.get('Authorization')||'';
 if(request.method!=='POST'||request.headers.has('Origin')||!/^Bearer [-\w]+\.[-\w]+\.[-\w]+$/.test(auth)||auth.length>16400)return new Response(null,{status:401});
 try{await acquire(auth.slice(7));}catch{return new Response(null,{status:403});}
 try{
  if(env.ACCOUNTS_GATEWAY_ENABLED!=='true'||!env.ACCOUNTS_FIREBASE_API_KEY||!env.ACCOUNTS_GATEWAY_REFRESH_TOKEN)reject(503,'integration_disabled');
  const token=await gatewayToken(env,fetchImpl,now(),true);
  if(jwt(token).claims.sub!=='appcore-accounts-gateway-47f0d1bd3a')reject(503,'gateway_identity_mismatch');
  const status=await jsonFetch(fetchImpl,'https://identitytoolkit.googleapis.com/v1/accounts:lookup?key='+encodeURIComponent(env.ACCOUNTS_FIREBASE_API_KEY),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({idToken:token})});
  if(!status.ok)reject(503,'gateway_identity_not_confirmed');
  const u=(await status.json()).users?.[0];
  if(u?.localId!=='appcore-accounts-gateway-47f0d1bd3a'||u.disabled===true)reject(503,'gateway_identity_not_confirmed');
  if(request.headers.get('X-AppCore-CashTracker-Probe')==='1'){
   const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
   const summary={};
   async function check(label,url,options={}){
    const r=await jsonFetch(fetchImpl,url,{headers,...options});const d=await r.json().catch(()=>null);
    const e=d?.error??{};const message=typeof e.message==='string'?e.message:'';
    const reason=e.details?.find(x=>x?.['@type']==='type.googleapis.com/google.rpc.ErrorInfo')?.reason;
    const allowedReasons=['SERVICE_DISABLED','IAM_PERMISSION_DENIED','ACCESS_TOKEN_SCOPE_INSUFFICIENT','API_KEY_SERVICE_BLOCKED','CONSUMER_INVALID','BILLING_DISABLED','API_KEY_INVALID'];
    summary[label]={http:r.status,reason:allowedReasons.includes(reason)?reason:/app.?check/i.test(message)?'APP_CHECK':/missing or insufficient permissions/i.test(message)?'RULES_OR_ACCESS':/permission .* denied/i.test(message)?'PERMISSION_DENIED':'OTHER'};
    return {ok:r.ok,data:d};
   }
   const approval=await check('approval',base+'/registeredAccountApprovals/cashtracker');
   const settings=await check('settings',base+'/registeredAccountSettings/cashtracker');
   const tx=await check('begin',base+':beginTransaction',{method:'POST',body:JSON.stringify({options:{readWrite:{}}})});
   if(tx.ok&&typeof tx.data?.transaction==='string')await check('rollback',base+':rollback',{method:'POST',body:JSON.stringify({transaction:tx.data.transaction})});
   if(approval.ok&&settings.ok&&typeof approval.data?.updateTime==='string'&&typeof settings.data?.updateTime==='string'){
    // Verify-only commit does not modify any record. Tests the mobile SDK optimistic transaction primitive.
    const accountPath='registeredAccounts/cashtracker/items/cashtracker-storage-probe-do-not-create',markerPath='registeredAccountDeletionMarkers/cashtracker/items/cashtracker-storage-probe-do-not-create';
    await check('account_absence',base+'/'+accountPath);
    await check('marker_absence',base+'/'+markerPath);
    const writes=[verifyRead('registeredAccountApprovals/cashtracker',approval.data),verifyRead('registeredAccountSettings/cashtracker',settings.data)];
    if(summary.account_absence.http===404&&summary.marker_absence.http===404)writes.push(verifyRead(accountPath,null),verifyRead(markerPath,null));
    await check('verify',base+':commit',{method:'POST',body:JSON.stringify({writes})});
   }
   return Response.json({status:'cashtracker_storage_probe',summary,writeTested:false},{headers:{'Cache-Control':'no-store'}});
  }
  return Response.json({status:'gateway_verified',writeTested:false},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return Response.json({status:e instanceof Rejected?e.code:'gateway_unavailable'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
