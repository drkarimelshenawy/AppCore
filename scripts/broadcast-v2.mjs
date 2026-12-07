// Android opt-in topics; Web reuses existing private tokens with explicit general-message consent.
import {fuelNoticeJobId,fuelNoticeTitle,fuelNoticeBody} from '../dashboard/altabloh-management.mjs';
import {pathToFileURL} from 'node:url';
import {broadcastTarget,providerTarget,matchesPublishedUpdate,updateNoticeMessage,validUpdateNoticeJobId} from '../dashboard/broadcast-contract.mjs';
const root='projects/appcore-2026/databases/(default)/documents',fsBase='https://firestore.googleapis.com/v1/'+root;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const uidPattern=/^[A-Za-z0-9_-]{1,128}$/;
const text=(f,k)=>f?.[k]?.stringValue;
const s=stringValue=>({stringValue}),ts=timestampValue=>({timestampValue}),n=value=>({integerValue:String(value)});
export const WEB_BROADCAST_LIMIT=200;
// Shared production and explicitly selected single-installation V2 probe payload.
export function sona3BroadcastMessage(target,id,v,ttl=86400){return {...target,data:{type:'appcore_broadcast_v2',appcoreNotificationId:id,projectId:'sona3',audience:v.audience,versionCode:String(v.versionCode),title:v.title,body:v.body},android:{priority:'HIGH',ttl:String(ttl)+'s'},webpush:{headers:{TTL:String(ttl)}}};}
export function fuelPricesMessage(id,revision){
 if(id!==fuelNoticeJobId(revision))throw Error('Invalid fuel notice ID');
 return {topic:'appcore_v2_altabloh_android_fuel_prices_v1',data:{type:'appcore_fuel_prices_v1',appcoreNotificationId:id,projectId:'altabloh',fuelRevision:String(revision),route:'#/settings/fuel',title:fuelNoticeTitle,body:fuelNoticeBody},
 android:{priority:'HIGH',ttl:'86400s',collapseKey:'altabloh-fuel-prices'}};
}
export const ALTABLOH_NATIVE_NOTICE_TOPIC='appcore_v2_altabloh_android_native_v2';
export function altablohAndroidMessages(id,v){
 const {topic}=providerTarget('altabloh','android',v.audience,v.versionCode);
 const scope="'"+topic+"' in topics",mode="'"+ALTABLOH_NATIVE_NOTICE_TOPIC+"' in topics";
 // Mutually exclusive on the subscription snapshot. App-managed delivery goes first so
 // an installation joining the capability topic mid-send cannot receive both paths.
 return [
  {condition:'('+scope+') && ('+mode+')',data:{type:'appcore_general_v2',notificationId:id,appcoreNotificationId:id,appId:'altabloh',projectId:'altabloh',title:v.title,body:v.body},android:{priority:'HIGH',ttl:'300s'}},
  {condition:'('+scope+') && !('+mode+')',notification:{title:v.title,body:v.body},data:{appcoreNotificationId:id,projectId:'altabloh'},android:{notification:{tag:id},ttl:'300s'}},
 ];
}
export function altablohWebMessage(target,id,v,ttl=300){
 const origin='https://al-tabloh.web.app';
 return {...target,notification:{title:v.title,body:v.body},data:{appcoreNotificationId:id,notificationId:id,projectId:'altabloh'},
 webpush:{headers:{TTL:String(ttl)},notification:{icon:origin+'/assets/logo-round.png',tag:id},fcm_options:{link:origin+'/'}}};
}
export function readBroadcast(fields,now){
 const project=text(fields,'projectId'),platform=text(fields,'platform'),audience=text(fields,'audience'),versionCode=Number(fields?.versionCode?.integerValue),title=text(fields,'title'),body=text(fields,'body'),created=Date.parse(fields?.createdAt?.timestampValue);
 const scope=broadcastTarget(project,platform,audience,versionCode);
 if(text(fields,'status')!=='queued'||!title?.trim()||title.length>80||!body?.trim()||body.length>400||!Number.isFinite(created)||created>now||now-created>86400000)throw Error('Invalid or expired broadcast');
 const fuelRevision=Object.hasOwn(fields,'fuelRevision')?Number(fields.fuelRevision?.integerValue):null;
 if(fuelRevision!==null&&(!Number.isSafeInteger(fuelRevision)||fuelRevision<1||fuelRevision>2147483647||project!=='altabloh'||platform!=='android'||audience!=='all'||versionCode!==0||title!==fuelNoticeTitle||body!==fuelNoticeBody))throw Error('Invalid fuel broadcast');
 return {project,platform,audience,versionCode,title,body,scope,...(fuelRevision!==null?{fuelRevision}:{})};
}
export function eligibleWeb(fields,v,now){
 const code=Number(fields?.versionCode?.integerValue),seen=Date.parse(fields?.lastSeen?.timestampValue);
 return Number(fields?.schemaVersion?.integerValue)===2&&text(fields,'projectId')===v.project&&text(fields,'platform')==='web'&&fields?.broadcastConsent?.booleanValue===true&&fields?.pushEnabled?.booleanValue===true&&Number.isSafeInteger(code)&&code>0&&code<=2100000000&&Number.isFinite(seen)&&seen<=now&&seen>=now-30*86400000&&(v.audience==='all'||code===v.versionCode);
}
export function createBroadcastRunner({token,fetchImpl=fetch,clock=()=>Date.now()}){
 if(!token)throw Error('Google credential required');
 async function request(url,method='GET',body,optional=false,provider=false){
  const r=await fetchImpl(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});
  if(optional&&r.status===404){await r.body?.cancel();return null}
  if(!r.ok){
   await r.body?.cancel();
   const error=Error('Provider request failed');
   // These HTTP responses explicitly reject the request. Timeouts/5xx/429 remain
   // uncertain and must never be retried automatically.
   error.rejected=provider&&[400,401,403,404].includes(r.status);throw error;
  }return r.json();
 }
 const update=(name,fields,currentDocument)=>request(fsBase+':commit','POST',{writes:[{update:{name,fields},updateMask:{fieldPaths:Object.keys(fields)},currentDocument}]});
 return async id=>{
  if(!uuid.test(id||''))throw Error('Invalid broadcast ID');
  const path='simpleBroadcastJobs/'+id,name=root+'/'+path,doc=await request(fsBase+'/'+path);
  if(doc.name!==name||!doc.updateTime)throw Error('Unexpected broadcast document');
  const v=readBroadcast(doc.fields,clock()),legacy=v.project==='altabloh'?'3al-tabloh':v.project;
  const app=await request(fsBase+'/apps/'+legacy),modules=app.fields?.modules?.arrayValue?.values;
  if(app.name!==root+'/apps/'+legacy||!modules?.some(m=>m.stringValue==='notifications'))throw Error('Notifications disabled');
  // Owner-approved broadcasts do not require prior acceptance evidence. Do not modify the evidence registry.
  if(v.fuelRevision){
   if(id!==fuelNoticeJobId(v.fuelRevision))throw Error('Invalid fuel notification approval');
   const config=await request(fsBase+'/alTablohManagement/production','GET',undefined,true);
   const f=config?.fields?.fuel?.mapValue?.fields;
   if(config?.name!==root+'/alTablohManagement/production'||Number(f?.revision?.integerValue)!==v.fuelRevision||text(f,'notificationId')!==id){
    await update(name,{status:s('stale_fuel_prices'),finishedAt:ts(new Date(clock()).toISOString())},{updateTime:doc.updateTime});
    return {status:'stale_fuel_prices'};
   }
  }
  if(v.audience==='update'){
   if(!await validUpdateNoticeJobId(id,v.project,v.versionCode)||!modules.some(m=>m.stringValue==='releases'))throw Error('Invalid update notification approval');
   const latest=await request(fsBase+'/simpleReleases/'+v.project+'_android_production','GET',undefined,true);
   const f=latest?.fields,record=f&&{projectId:text(f,'projectId'),platform:text(f,'platform'),channel:text(f,'channel'),state:text(f,'state'),versionCode:Number(f.versionCode?.integerValue),stopped:f.stopped?.booleanValue,availableAt:Number(f.availableAt?.integerValue)};
   if(!matchesPublishedUpdate(record,v.project,v.versionCode,clock())){await update(name,{status:s('cancelled'),finishedAt:ts(new Date(clock()).toISOString())},{updateTime:doc.updateTime});return {status:'cancelled',reason:'release no longer available'};}
  }
  const wantsWeb=v.scope.capabilities.includes(v.project+'_web'),wantsAndroid=v.scope.capabilities.includes(v.project+'_android');
  let ids=[];const registry='universalInstallations/'+v.project+'_web/items/';
  if(wantsWeb){
   const rows=await request(fsBase+'/universalInstallations/'+v.project+'_web:runQuery','POST',{structuredQuery:{from:[{collectionId:'items'}],where:{fieldFilter:{field:{fieldPath:'broadcastConsent'},op:'EQUAL',value:{booleanValue:true}}},limit:WEB_BROADCAST_LIMIT+1}});
   if(!Array.isArray(rows))throw Error('Invalid Web registry response');
   const docs=rows.filter(r=>r.document).map(r=>r.document);
   if(docs.length>WEB_BROADCAST_LIMIT){await update(name,{status:s('blocked_capacity'),finishedAt:ts(new Date(clock()).toISOString())},{updateTime:doc.updateTime});throw Error('Web broadcast exceeds safe batch limit; nothing sent');}
   const prefix=root+'/'+registry;
   ids=[...new Set(docs.filter(d=>d.name?.startsWith(prefix)&&eligibleWeb(d.fields,v,clock())).map(d=>d.name.slice(prefix.length)).filter(uid=>uidPattern.test(uid)))];
  }
  await update(name,{status:s('sending'),claimedAt:ts(new Date(clock()).toISOString())},{updateTime:doc.updateTime});
  let androidAccepted=false,webAccepted=0,webSkipped=0,uncertain=0,rejected=0,androidReceipts=[],seenTokens=new Set();
  const send=async(target,override)=>{
   // Sona3 handles explicit consent, exact-build targeting, deduplication and observed
   // notification metrics in the client. Do not let FCM auto-display before those checks.
   // Other applications retain their existing transport contract.
   const message=override||(v.project==='altabloh'&&target.token?altablohWebMessage(target,id,v):v.fuelRevision?fuelPricesMessage(id,v.fuelRevision):v.audience==='update'?updateNoticeMessage(target,id,v):v.project==='sona3'?sona3BroadcastMessage(target,id,v):v.project==='hatchtracker'?{...target,data:{type:'appcore_broadcast_v2',appcoreNotificationId:id,projectId:'hatchtracker',audience:v.audience,versionCode:String(v.versionCode),title:v.title,body:v.body},android:{priority:'HIGH',ttl:'300s'}}:v.project==='exmore'?{...target,data:{appcoreNotificationId:id,projectId:'exmore',title:v.title,body:v.body,...(v.audience==='version'?{targetVersion:String(v.versionCode)}:{})},android:{ttl:'300s',priority:'HIGH'}}:{...target,notification:{title:v.title,body:v.body},data:{appcoreNotificationId:id,projectId:v.project}});
   const receipt=await request('https://fcm.googleapis.com/v1/projects/appcore-2026/messages:send','POST',{message},false,true);
   if(typeof receipt.name!=='string'||!receipt.name.startsWith('projects/appcore-2026/messages/'))throw Error('Missing FCM receipt');return receipt.name;
  };
  const recordOutcome=e=>{if(e?.rejected)rejected++;else uncertain++};
  if(wantsAndroid){
   const messages=v.project==='altabloh'&&!v.fuelRevision&&v.audience!=='update'?altablohAndroidMessages(id,v):[null];
   for(const message of messages){
    try{androidReceipts.push(await send(v.fuelRevision||message?{}:providerTarget(v.project,'android',v.audience,v.versionCode),message));androidAccepted=true}catch(e){recordOutcome(e)}
   }
  }
  async function sendWeb(uid){
   try{
    const latest=await request(fsBase+'/'+registry+uid,'GET',undefined,true);
    if(!latest||latest.name!==root+'/'+registry+uid||!eligibleWeb(latest.fields,v,clock())){webSkipped++;return}
    const tokenPath=v.project==='sona3'?'sona3Installations/'+uid:'webPushSubscriptions/'+uid;
    const subscription=await request(fsBase+'/'+tokenPath,'GET',undefined,true),t=text(subscription?.fields,v.project==='sona3'?'pushToken':'token');
    if(!subscription||subscription.name!==root+'/'+tokenPath||typeof t!=='string'||t.length<20||t.length>4096||v.project==='sona3'&&(text(subscription.fields,'platform')!=='web'||Number(subscription.fields.versionCode?.integerValue)!==Number(latest.fields.versionCode.integerValue))||seenTokens.has(t)){webSkipped++;return}
    seenTokens.add(t);await send({token:t});webAccepted++;
   }catch(e){recordOutcome(e)}
  }
  for(let i=0;i<ids.length;i+=8)await Promise.all(ids.slice(i,i+8).map(sendWeb));
  const accepted=androidAccepted||webAccepted>0;
  const status=uncertain?'unknown_or_failed':rejected?(accepted?'partially_accepted':'failed_by_fcm'):accepted?'accepted_by_fcm':'no_eligible_recipients';
  await update(name,{status:s(status),androidAccepted:{booleanValue:androidAccepted},webAccepted:n(webAccepted),webSkipped:n(webSkipped),uncertain:n(uncertain),...(rejected?{rejected:n(rejected)}:{}),...(androidReceipts.length?{messageId:s(androidReceipts[0]),androidAcceptedRequests:n(androidReceipts.length)}:{}),finishedAt:ts(new Date(clock()).toISOString())},{exists:true});
  if(uncertain||rejected)throw Error('FCM rejected some requests or the result was uncertain; never auto-resend');
  return {status,androidAccepted,webAccepted,webSkipped,uncertain};
 };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.env.OPERATIONS_CONFIRM!=='true')throw Error('Explicit approval required');
 createBroadcastRunner({token:process.env.GOOGLE_ACCESS_TOKEN})(process.argv[2]).then(v=>console.log(JSON.stringify(v))).catch(e=>{console.error(e.message);process.exitCode=1});
}
