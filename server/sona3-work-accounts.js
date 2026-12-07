// Server-to-server Sona3 account bridge. No Supabase JWT reaches this Worker.
const firebaseProject='appcore-2026';
const database='projects/'+firebaseProject+'/databases/(default)';
const documentBase='https://firestore.googleapis.com/v1/'+database+'/documents';
const approvalPath='sona3WorkAccountApprovals/sona3';
const audience='appcore:sona3:work-account';
const issuer='sona3-supabase-broker';
const uidPattern=/^[A-Za-z0-9_-]{1,128}$/;
const digestPattern=/^[A-Za-z0-9_-]{43}$/;
const tokenPattern=/^[A-Za-z0-9_-]+$/;
const enc=new TextEncoder(), dec=new TextDecoder('utf-8',{fatal:true});
const seconds=()=>Math.floor(Date.now()/1000);
const exact=(value,keys)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&
 Object.keys(value).length===keys.length&&keys.every(key=>Object.hasOwn(value,key));
const port=async(fetchImpl,url,opts={})=>fetchImpl(url,{...opts,redirect:'error',signal:AbortSignal.timeout(8000)});
const bytes=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),char=>char.charCodeAt(0));
const decode=value=>JSON.parse(dec.decode(bytes(value)));
const field=(doc,key)=>doc?.fields?.[key];
const hexKey=value=>typeof value==='string'&&/^[\da-f]{64}$/i.test(value)
 ?Uint8Array.from(value.match(/../g),x=>Number.parseInt(x,16)):null;

export async function verifySona3WorkEnvelope(raw,secret,now=seconds()){
 const key=hexKey(secret);
 if(!key||typeof raw!=='string'||raw.length>2048)return null;
 const parts=raw.split('.');
 if(parts.length!==3||!parts.every(segment=>tokenPattern.test(segment))||!digestPattern.test(parts[2]))return null;
 try{
  const signature=bytes(parts[2]);
  const canonical=btoa(String.fromCharCode(...signature)).replace(/=+$/,'').replace(/\+/g,'-').replace(/\//g,'_');
  if(canonical!==parts[2])return null;
  const imported=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('HMAC',imported,signature,enc.encode(parts[0]+'.'+parts[1])))return null;
  const header=decode(parts[0]), claims=decode(parts[1]);
  if(!exact(header,['alg','typ'])||header.alg!=='HS256'||header.typ!=='JWT'||
     !exact(claims,['iss','aud','sub','iat','exp','jti','displayName','platform','versionCode'])||
     claims.iss!==issuer||claims.aud!==audience||
     typeof claims.sub!=='string'||!digestPattern.test(claims.sub)||
     typeof claims.jti!=='string'||!digestPattern.test(claims.jti)||claims.sub===claims.jti||
     !Number.isSafeInteger(claims.iat)||claims.iat<now-60||claims.iat>now+5||
     !Number.isSafeInteger(claims.exp)||claims.exp!==claims.iat+60||claims.exp<=now||
     typeof claims.displayName!=='string'||!claims.displayName.length||Array.from(claims.displayName).length>120||
     claims.displayName!==claims.displayName.trim().normalize('NFC')||/[\p{Cc}\p{Cf}\p{Cs}]/u.test(claims.displayName)||
     !['web','android'].includes(claims.platform)||!Number.isSafeInteger(claims.versionCode)||
     claims.versionCode<1||claims.versionCode>2147483647)return null;
  return claims;
 }catch{return null}
}

async function gatewayIdentity(env,fetchImpl,now){
 const response=await port(fetchImpl,'https://securetoken.googleapis.com/v1/token?key='+encodeURIComponent(env.SONA3_WORK_ACCOUNT_FIREBASE_API_KEY),{
  method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},
  body:new URLSearchParams({grant_type:'refresh_token',refresh_token:env.SONA3_WORK_ACCOUNT_FIREBASE_REFRESH_TOKEN}),
 });
 if(!response.ok)throw Error('credential unavailable');
 const token=(await response.json()).id_token;
 if(typeof token!=='string'||token.length>8192)throw Error('credential unavailable');
 const claims=decode(token.split('.')[1]);
 // This credential comes only from Firebase over TLS. Firestore verifies the token again.
 if(claims.aud!==firebaseProject||claims.iss!=='https://securetoken.google.com/'+firebaseProject||
    claims.firebase?.sign_in_provider!=='custom'||claims.sona3WorkAccountsGateway!==true||
    claims.registeredAccountsGateway===true||typeof claims.sub!=='string'||!uidPattern.test(claims.sub)||
    !Number.isSafeInteger(claims.exp)||claims.exp<=now)throw Error('credential unavailable');
 return {token,uid:claims.sub};
}

const remoteStore=(fetchImpl,token)=>{
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
 async function post(op,data){
  const r=await port(fetchImpl,documentBase+':'+op,{method:'POST',headers,body:JSON.stringify(data)});
  if(!r.ok)throw Error('transaction unavailable');
  return r.json();
 }
 return {
  async begin(){const result=await post('beginTransaction',{options:{readWrite:{}}});if(typeof result.transaction!=='string'||!result.transaction)throw Error('transaction unavailable');return result.transaction},
  async get(path,tx){const r=await port(fetchImpl,documentBase+'/'+path+'?transaction='+encodeURIComponent(tx),{headers});if(r.status===404)return null;if(!r.ok)throw Error('read unavailable');return r.json()},
  commit:(transaction,writes)=>post('commit',{transaction,writes}),
  async rollback(transaction){try{await post('rollback',{transaction})}catch{}},
 };
};
const timestamp=seconds=>({timestampValue:new Date(seconds*1000).toISOString()});
const serverTime=fieldPath=>({fieldPath,setToServerValue:'REQUEST_TIME'});

export async function sona3WorkAccountRequest(request,env,{fetchImpl=globalThis.fetch,now=seconds}={}){
 const send=(status,code)=>Response.json({status:code},{status,headers:{'Cache-Control':'no-store'}});
 if(env.SONA3_WORK_ACCOUNT_RECEIVER_ENABLED!=='true'||!hexKey(env.SONA3_WORK_ACCOUNT_SIGNING_KEY_HEX)||
    !env.SONA3_WORK_ACCOUNT_FIREBASE_API_KEY||!env.SONA3_WORK_ACCOUNT_FIREBASE_REFRESH_TOKEN)
  return send(404,'integration_disabled');
 if(request.method!=='POST')return send(405,'method_not_allowed');
 if(request.headers.has('Origin')||request.body!==null)return send(403,'broker_required');
 const authorization=request.headers.get('Authorization');
 const checked=now();
 const claims=await verifySona3WorkEnvelope(authorization?.startsWith('Bearer ')?authorization.slice(7):null,env.SONA3_WORK_ACCOUNT_SIGNING_KEY_HEX,checked);
 if(!claims)return send(401,'invalid_broker_envelope');
 let store,tx;
 try{
  const {token,uid}=await gatewayIdentity(env,fetchImpl,checked);
  store=remoteStore(fetchImpl,token);tx=await store.begin();
  const approval=await store.get(approvalPath,tx);
  if(field(approval,'enabled')?.booleanValue!==true||field(approval,'mode')?.stringValue!=='verified-supabase-broker'||
     field(approval,'gatewayUid')?.stringValue!==uid||field(approval,'issuer')?.stringValue!==issuer)
   return send(403,'integration_not_approved');
  const accountPath='sona3WorkAccounts/'+claims.sub;
  const receiptPath='sona3WorkAccountReceipts/'+claims.jti;
  const [receipt,existing]=await Promise.all([store.get(receiptPath,tx),store.get(accountPath,tx)]);
  if(claims.exp<=now())return send(401,'expired_broker_envelope');
  if(receipt)return send(200,'already_registered');
  const record={displayName:{stringValue:claims.displayName},platform:{stringValue:claims.platform},versionCode:{integerValue:String(claims.versionCode)}};
  const writes=[{update:{name:database+'/documents/'+receiptPath,fields:{expiresAt:timestamp(checked+600)}},currentDocument:{exists:false}}];
  const lastSeen=Date.parse(field(existing,'lastSeen')?.timestampValue??'');
  // A delayed sign-in receipt must not replace an account snapshot that was already newer.
  if(!existing||!Number.isFinite(lastSeen)||lastSeen<claims.iat*1000){
   if(existing&&typeof existing.updateTime!=='string')return send(503,'registration_not_confirmed');
   writes.push({
    update:{name:database+'/documents/'+accountPath,fields:record},updateMask:{fieldPaths:Object.keys(record)},
    updateTransforms:existing?[serverTime('lastSeen')]:[serverTime('firstSeen'),serverTime('lastSeen')],
    currentDocument:existing?{updateTime:existing.updateTime}:{exists:false},
   });
  }
  await store.commit(tx,writes);tx=null;return send(200,'registered');
 }catch{return send(503,'registration_not_confirmed')}
 finally{if(tx&&store)await store.rollback(tx)}
}
