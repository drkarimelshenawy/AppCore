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
  await update(name,{status:s('sending'),claimedAt:ts(new Date(clock()).toISOString())},{updateTime:doc.updateTime});
  let receipt;
  try{
   receipt=await request('https://fcm.googleapis.com/v1/projects/appcore-2026/messages:send','POST',{message:{...providerTarget(v.project,v.platform,v.audience,v.versionCode),...(v.project==='exmore'?{data:{appcoreNotificationId:id,projectId:v.project,title:v.title,body:v.body,...(v.audience==='version'?{targetVersion:String(v.versionCode)}:{})},android:{ttl:'300s',priority:'HIGH'}}:{notification:{title:v.title,body:v.body},data:{appcoreNotificationId:id,projectId:v.project}})}});
   if(typeof receipt.name!=='string'||!receipt.name.startsWith('projects/appcore-2026/messages/'))throw Error('Missing FCM receipt');
  }catch(error){
   await update(name,{status:s('unknown_or_failed'),finishedAt:ts(new Date(clock()).toISOString())},{exists:true}).catch(()=>{});
   throw Error('Provider result uncertain; never auto-resend');
  }
  await update(name,{status:s('accepted_by_fcm'),messageId:s(receipt.name),finishedAt:ts(new Date(clock()).toISOString())},{exists:true});
  return {status:'accepted_by_fcm'};
 };
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.env.OPERATIONS_CONFIRM!=='true')throw Error('Explicit approval required');
 createBroadcastRunner({token:process.env.GOOGLE_ACCESS_TOKEN})(process.argv[2]).then(v=>console.log(JSON.stringify(v))).catch(e=>{console.error(e.message);process.exitCode=1});
}
