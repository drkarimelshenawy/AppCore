// Trusted runner. General, opt-in topics only. No delivery/open claims.
import {pathToFileURL} from 'node:url';
import {broadcastTarget,providerTarget,supportsBroadcast} from '../dashboard/broadcast-contract.mjs';
const root='projects/appcore-2026/databases/(default)/documents',fsBase='https://firestore.googleapis.com/v1/'+root;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const text=(f,k)=>f?.[k]?.stringValue;
const s=stringValue=>({stringValue}),ts=timestampValue=>({timestampValue});
export function readBroadcast(fields,now){
 const project=text(fields,'projectId'),platform=text(fields,'platform'),audience=text(fields,'audience'),versionCode=Number(fields?.versionCode?.integerValue),title=text(fields,'title'),body=text(fields,'body'),created=Date.parse(fields?.createdAt?.timestampValue);
 const scope=broadcastTarget(project,platform,audience,versionCode);
 if(text(fields,'status')!=='queued'||!title?.trim()||title.length>80||!body?.trim()||body.length>400||!Number.isFinite(created)||created>now||now-created>86400000)throw Error('Invalid or expired broadcast');
 return {project,platform,audience,versionCode,title,body,scope};
}

// A bounded, consent-based Web token fan-out. No topics assumed for Web SDK.
export function altablohWebQuery(audience,versionCode){
 if(!['all','version'].includes(audience)||!Number.isSafeInteger(versionCode)||versionCode<0||versionCode>2100000000||(audience==='version'?versionCode===0:versionCode!==0))throw Error('Invalid web audience');
 return {structuredQuery:{from:[{collectionId:'webPushSubscriptions'}],where:{fieldFilter:{field:{fieldPath:'versionCode'},op:audience==='version'?'EQUAL':'GREATER_THAN',value:{integerValue:String(versionCode)}}},limit:101}};
}
export function webRecipients(rows,audience,versionCode,now){
 if(!Array.isArray(rows))throw Error('Invalid Web subscription query');
 const docs=rows.filter(r=>r?.document).map(r=>r.document);
 // Fail before claim instead of silently sending to a truncated audience.
 if(docs.length>100)throw Error('Web audience exceeds safe batch limit');
 const unique=new Map();
 for(const doc of docs){
  const f=doc.fields,token=text(f,'token'),code=Number(f?.versionCode?.integerValue),updated=Date.parse(f?.updatedAt?.timestampValue);
  if(typeof doc.name!=='string'||!doc.name.startsWith(root+'/webPushSubscriptions/')||!/^[A-Za-z0-9_-]{1,128}$/.test(doc.name.slice((root+'/webPushSubscriptions/').length))||!Number.isSafeInteger(code)||code<1||code>2100000000||typeof token!=='string'||token.length<20||token.length>4096||!Number.isFinite(updated))throw Error('Invalid Web subscription');
  if(updated>now||now-updated>7*86400000||audience==='version'&&code!==versionCode)continue;
  const previous=unique.get(token);
  if(!previous||updated>previous.updated)unique.set(token,{token,updated});
 }
 return [...unique.values()].map(r=>r.token);
}

export function createBroadcastRunner({token,fetchImpl=fetch,clock=()=>Date.now()}){
 if(!token)throw Error('Google credential required');
 async function request(url,method='GET',body){
  const r=await fetchImpl(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(20000)});
  if(!r.ok){await r.body?.cancel();throw Error('Provider request failed');}return r.json();
 }
 const update=(name,fields,currentDocument)=>request(fsBase+':commit','POST',{writes:[{update:{name,fields},updateMask:{fieldPaths:Object.keys(fields)},currentDocument}]});
 return async id=>{
  if(!uuid.test(id||''))throw Error('Invalid broadcast ID');
  const path='simpleBroadcastJobs/'+id,name=root+'/'+path,doc=await request(fsBase+'/'+path);
  if(doc.name!==name||!doc.updateTime)throw Error('Unexpected broadcast document');
  const v=readBroadcast(doc.fields,clock()),legacy=v.project==='altabloh'?'3al-tabloh':v.project;
  const app=await request(fsBase+'/apps/'+legacy),modules=app.fields?.modules?.arrayValue?.values;
  if(app.name!==root+'/apps/'+legacy||!modules?.some(m=>m.stringValue==='notifications'))throw Error('Notifications disabled');
  for(const key of v.scope.capabilities){
   const cap=await request(fsBase+'/simpleTrustedCapabilities/'+key);
   if(cap.name!==root+'/simpleTrustedCapabilities/'+key||!supportsBroadcast({state:text(cap.fields,'state'),broadcastV2:cap.fields?.broadcastV2?.booleanValue,versionTargetingV2:cap.fields?.versionTargetingV2?.booleanValue},v.audience))throw Error('Broadcast capability not verified');
  }
  const web=v.project==='altabloh'&&v.platform!=='android';
  const android=!web||v.platform==='all';
  const tokens=web?webRecipients(await request(fsBase+':runQuery','POST',altablohWebQuery(v.audience,v.versionCode)),v.audience,v.versionCode,clock()):[];
  if(web&&!android&&!tokens.length)throw Error('No eligible Web subscriptions');
  await update(name,{status:s('sending'),claimedAt:ts(new Date(clock()).toISOString())},{updateTime:doc.updateTime});
  let accepted=0,lastReceipt;
  const send=async target=>{
   const receipt=await request('https://fcm.googleapis.com/v1/projects/appcore-2026/messages:send','POST',{message:{...target,notification:{title:v.title,body:v.body},data:{appcoreNotificationId:id,projectId:v.project}}});
   if(typeof receipt.name!=='string'||!receipt.name.startsWith('projects/appcore-2026/messages/'))throw Error('Missing FCM receipt');
   accepted++;lastReceipt=receipt.name;
  };
  try{
   if(android)await send(providerTarget(v.project,web?'android':v.platform,v.audience,v.versionCode));
   for(const target of tokens)await send({token:target,webpush:{headers:{TTL:'300'},fcm_options:{link:'https://al-tabloh.web.app/'}}});
  }catch(error){
   await update(name,{status:s('unknown_or_failed'),...(web?{acceptedRequests:{integerValue:String(accepted)}}:{}),finishedAt:ts(new Date(clock()).toISOString())},{exists:true}).catch(()=>{});
   throw Error('Provider result uncertain; never auto-resend');
  }
  await update(name,{status:s('accepted_by_fcm'),messageId:s(lastReceipt),...(web?{acceptedRequests:{integerValue:String(accepted)}}:{}),finishedAt:ts(new Date(clock()).toISOString())},{exists:true});
  return {status:'accepted_by_fcm'};
 };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.env.OPERATIONS_CONFIRM!=='true')throw Error('Explicit approval required');
 createBroadcastRunner({token:process.env.GOOGLE_ACCESS_TOKEN})(process.argv[2]).then(v=>console.log(JSON.stringify(v))).catch(e=>{console.error(e.message);process.exitCode=1});
}
