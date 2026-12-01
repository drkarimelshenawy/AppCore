import {pathToFileURL} from 'node:url';
const project='appcore-2026',root=`projects/${project}/databases/(default)/documents`,base=`https://firestore.googleapis.com/v1/${root}`,s=stringValue=>({stringValue}),ts=timestampValue=>({timestampValue});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,uidPattern=/^[A-Za-z0-9_-]{1,128}$/;
export function webJob(fields,now){const uid=fields?.uid?.stringValue,title=fields?.title?.stringValue,body=fields?.body?.stringValue,created=Date.parse(fields?.createdAt?.timestampValue);if(!uidPattern.test(uid??'')||fields?.status?.stringValue!=='queued'||typeof title!=='string'||!title.trim()||title.length>100||typeof body!=='string'||!body.trim()||body.length>1000||!Number.isFinite(created)||created>now||now-created>86400000)throw Error('Invalid or expired job');return {uid,title,body};}
const packages={exmore:'com_exmore_app_ANDROID',altabloh:'com_altabloh_app_ANDROID'};
export function queries(app,perfTable){if(!Object.hasOwn(packages,app)||!/^appcore-2026\.[A-Za-z0-9_]{1,100}\.[A-Za-z0-9_]{1,150}$/.test(perfTable??''))throw Error('Missing or invalid verified Performance table');const c=`appcore-2026.firebase_crashlytics.${packages[app]}`;const range="event_timestamp >= TIMESTAMP(DATE_SUB(CURRENT_DATE(),INTERVAL 7 DAY)) AND event_timestamp < TIMESTAMP(CURRENT_DATE())";return [
 `SELECT issue_id,COUNT(DISTINCT event_id) AS events FROM \`${c}\` WHERE ${range} AND error_type='FATAL' AND issue_id IS NOT NULL GROUP BY issue_id ORDER BY events DESC LIMIT 30`,
 `SELECT CAST(DATE(event_timestamp) AS STRING) AS day, COUNT(*) AS samples, CAST(ROUND(APPROX_QUANTILES(trace_info.duration_us,100)[OFFSET(90)]/1000) AS INT64) AS p90_ms FROM \`${perfTable}\` WHERE ${range} AND event_type='DURATION_TRACE' AND event_name='_app_start' AND trace_info.duration_us>=0 GROUP BY day ORDER BY day LIMIT 7`];}
function integer(v){if(!/^\d+$/.test(v??'')||!Number.isSafeInteger(Number(v)))throw Error('Invalid aggregate');return Number(v);}
export function decodeRows(result,kind){const headers=kind==='crashes'?['issue_id','events']:['day','samples','p90_ms'];const cap=kind==='crashes'?30:7;if(result?.jobComplete!==true||result.pageToken||Number(result.totalRows??0)>cap||!Array.isArray(result.rows??[])||JSON.stringify(result.schema?.fields?.map(f=>f.name))!==JSON.stringify(headers)||result.rows?.length>cap)throw Error('Incomplete or invalid BigQuery result');const seen=new Set();return (result.rows??[]).map(r=>{const v=r.f?.map(x=>x.v);if(!v||v.length!==headers.length||seen.has(v[0]))throw Error('Invalid result');seen.add(v[0]);if(kind==='crashes'){if(!/^[A-Za-z0-9_-]{1,128}$/.test(v[0]??''))throw Error('Invalid issue');return {issueId:v[0],events:integer(v[1])};}if(!/^\d{4}-\d{2}-\d{2}$/.test(v[0]??''))throw Error('Invalid date');return {day:v[0],samples:integer(v[1]),p90Ms:integer(v[2])};});}
export function fields(v){if(typeof v==='string')return s(v);if(Number.isSafeInteger(v))return {integerValue:String(v)};if(Array.isArray(v))return {arrayValue:{values:v.map(fields)}};if(v&&typeof v==='object')return {mapValue:{fields:Object.fromEntries(Object.entries(v).map(([k,x])=>[k,fields(x)]))}};throw Error('Invalid snapshot');}
export function createFinalOperations({token,fetchImpl=globalThis.fetch,clock=()=>Date.now()}){if(!token)throw Error('Google token required');async function req(url,method='GET',body){const r=await fetchImpl(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000),redirect:'error'});if(!r.ok){await r.body?.cancel();throw Object.assign(Error('Google API HTTP '+r.status),{status:r.status})}return r.json();}const commit=writes=>req(base+':commit','POST',{writes});const patch=(name,fields,currentDocument)=>({update:{name,fields},updateMask:{fieldPaths:Object.keys(fields)},currentDocument});
 async function webnotify(id){if(!uuid.test(id??''))throw Error('Invalid job ID');const name=root+'/webPushJobs/'+id,job=await req(base+'/webPushJobs/'+id);if(job.name!==name||!job.updateTime)throw Error('Unexpected job');if(job.fields?.appId?.stringValue==='sona3')return sonanotify(id,job);if(job.fields?.appId?.stringValue==='altabloh')return altablohAndroidNotify(id,job);const {uid,title,body}=webJob(job.fields,clock());const app=await req(base+'/apps/3al-tabloh');if(app.name!==root+'/apps/3al-tabloh'||(app.fields?.modules?.arrayValue?.values&&!app.fields.modules.arrayValue.values.some(v=>v.stringValue==='notifications')))throw Error('Notifications disabled');const sub=await req(base+'/webPushSubscriptions/'+uid),token=sub.fields?.token?.stringValue;if(sub.name!==root+'/webPushSubscriptions/'+uid||typeof token!=='string'||token.length<20||token.length>4096)throw Error('Subscription unavailable');await commit([patch(name,{status:s('sending'),claimedAt:ts(new Date(clock()).toISOString())},{updateTime:job.updateTime})]);try{const r=await req(`https://fcm.googleapis.com/v1/projects/${project}/messages:send`,'POST',{message:{token,notification:{title,body},webpush:{headers:{TTL:'300'},fcm_options:{link:'https://al-tabloh.web.app/'}}}});if(!r.name?.startsWith(`projects/${project}/messages/`))throw Error('No receipt');await commit([patch(name,{status:s('accepted_by_fcm'),finishedAt:ts(new Date(clock()).toISOString())},{exists:true})]);}catch{await commit([patch(name,{status:s('unknown_or_failed'),finishedAt:ts(new Date(clock()).toISOString())},{exists:true})]).catch(()=>{});throw Error('Send not confirmed; never retry claimed job')};return {status:'accepted_by_fcm'};}

 async function altablohAndroidNotify(id,job){
  const path='/webPushJobs/'+id,name=root+path,f=job.fields;
  if(job.name!==name||!job.updateTime||f?.appId?.stringValue!=='altabloh')throw Error('Invalid AlTabloh job');
  const {uid,title,body}=webJob({...f,uid:f.installation},clock());
  if(title.length>80||body.length>400)throw Error('Invalid AlTabloh notice');
  const app=await req(base+'/apps/3al-tabloh');
  if(app.name!==root+'/apps/3al-tabloh'||!app.fields?.modules?.arrayValue?.values?.some(v=>v.stringValue==='notifications'))throw Error('Notifications disabled');
  const subPath='/altablohAndroidPushSubscriptions/'+uid,sub=await req(base+subPath),target=sub.fields?.token?.stringValue;
  const version=Number(sub.fields?.versionCode?.integerValue),updated=Date.parse(sub.fields?.updatedAt?.timestampValue);
  if(sub.name!==root+subPath||sub.fields?.platform?.stringValue!=='android'||!Number.isSafeInteger(version)||version<1||version>2100000000||typeof target!=='string'||target.length<20||target.length>4096||!Number.isFinite(updated)||updated>clock()||clock()-updated>7*86400000)throw Error('Subscription unavailable');
  await commit([patch(name,{status:s('sending'),claimedAt:ts(new Date(clock()).toISOString())},{updateTime:job.updateTime})]);
  try{
   const receipt=await req('https://fcm.googleapis.com/v1/projects/'+project+'/messages:send','POST',{message:{token:target,notification:{title,body},android:{ttl:'300s',notification:{channel_id:'tabloh-alerts-v1'}},data:{appcoreNotificationId:id,projectId:'altabloh'}}});
   if(!receipt.name?.startsWith('projects/'+project+'/messages/'))throw Error('No receipt');
   await commit([patch(name,{status:s('accepted_by_fcm'),finishedAt:ts(new Date(clock()).toISOString())},{exists:true})]);
  }catch{
   await commit([patch(name,{status:s('unknown_or_failed'),finishedAt:ts(new Date(clock()).toISOString())},{exists:true})]).catch(()=>{});
   throw Error('Send not confirmed; never retry claimed job');
  }
  return {status:'accepted_by_fcm'};
 }
 async function sonanotify(id,existingJob=null){
  if(!uuid.test(id??''))throw Error('Invalid job ID');
  const path='/webPushJobs/'+id,name=root+path,job=existingJob??await req(base+path);
  const f=job.fields,pair=f?.pairing?.stringValue,installation=f?.installation?.stringValue,created=Date.parse(f?.createdAt?.timestampValue);
  const paired=/^[a-f0-9]{64}$/.test(pair??''),registered=/^[A-Za-z0-9_-]{1,128}$/.test(installation??'');
  if(job.name!==name||!job.updateTime||f?.appId?.stringValue!=='sona3'||f.status?.stringValue!=='queued'||
   (paired===registered)||!Number.isFinite(created)||created>clock()||clock()-created>900000)throw Error('Invalid Sona3 test request');
  let data={type:'sona3_test'};
  if(Object.hasOwn(f,'title')||Object.hasOwn(f,'body')){
   const title=f.title?.stringValue,body=f.body?.stringValue;
   if(typeof title!=='string'||!title.trim()||title.length>80||typeof body!=='string'||!body.trim()||body.length>400)throw Error('Invalid Sona3 notice');
   data={type:'sona3_notice',title,body};
  }
  const app=await req(base+'/apps/sona3');
  if(app.name!==root+'/apps/sona3'||!app.fields?.modules?.arrayValue?.values?.some(v=>v.stringValue==='notifications'))throw Error('Notifications disabled');
  if(registered&&data.type!=='sona3_notice')throw Error('Notice required for installation');
  const devicePath=registered?'/sona3Installations/'+installation:'/pairedDevices/sona3/items/'+pair;
  const sub=await req(base+devicePath),target=sub.fields?.pushToken?.stringValue,platform=sub.fields?.platform?.stringValue;
  if(sub.name!==root+devicePath||!['web','android'].includes(platform)||typeof target!=='string'||target.length<20||target.length>4096)throw Error('Subscription unavailable');
  if(data.type==='sona3_notice'&&Number(sub.fields?.versionCode?.integerValue)<62006)throw Error('Device needs final notice-capable build');
  if(data.type==='sona3_notice'&&!/^[0-9]+$/.test(sub.fields?.versionCode?.integerValue??''))throw Error('Device version unavailable');
  await commit([patch(name,{status:s('sending')},{updateTime:job.updateTime})]);
  try{
   const result=await req('https://fcm.googleapis.com/v1/projects/'+project+'/messages:send','POST',{
    message:{token:target,data,android:{ttl:'300s'},webpush:{headers:{TTL:'300'}}}
   });
   if(!result.name?.startsWith('projects/'+project+'/messages/'))throw Error('No receipt');
   await commit([patch(name,{status:s('accepted_by_fcm')},{exists:true})]);
  }catch{
   await commit([patch(name,{status:s('unknown_or_failed')},{exists:true})]).catch(()=>{});
   throw Error('Send not confirmed; never retry claimed job');
  }
  return {status:'accepted_by_fcm'};
 }
 async function diagnostics(app,table,location){
  if(!Object.hasOwn(packages,app)||table!=='appcore-2026.firebase_performance.'+packages[app]||location!=='US')throw Error('Expected verified AppCore table and US location');
  const [c,p]=queries(app,table),url='https://bigquery.googleapis.com/bigquery/v2/projects/'+project+'/queries';
  async function source(kind,dataset,sql){
   let stage='metadata';
   try{
    const meta=await req('https://bigquery.googleapis.com/bigquery/v2/projects/'+project+'/datasets/'+dataset+'/tables/'+packages[app]);
    if(meta.tableReference?.projectId!==project||meta.tableReference?.datasetId!==dataset||meta.tableReference?.tableId!==packages[app]||meta.location!==location||meta.type!=='TABLE')return {status:'invalid-table',rows:[]};
    stage='query';
    const result=await req(url,'POST',{query:sql,useLegacySql:false,location,maximumBytesBilled:'52428800',timeoutMs:20000,maxResults:30});
    const rows=decodeRows(result,kind);return {status:rows.length?'imported':'no-data-returned',rows};
   }catch(e){return {status:stage==='metadata'&&e.status===404?'table-not-created':'failed-'+stage,rows:[],http:Number.isInteger(e.status)?e.status:0}}
  }
  const crash=await source('crashes','firebase_crashlytics',c),perf=await source('performance','firebase_performance',p);
  const snapshot={source:'Firebase BigQuery batch, UTC, previous 7 complete days',crashes:crash.rows,performance:perf.rows,crashStatus:crash.status,performanceStatus:perf.status,crashHttp:crash.http??200,performanceHttp:perf.http??200};
  await commit([{update:{name:root+'/diagnosticSnapshots/'+app,fields:{...fields(snapshot).mapValue.fields,importedAt:ts(new Date(clock()).toISOString())}}}]);
  return {app,crashStatus:crash.status,performanceStatus:perf.status,crashHttp:crash.http??200,performanceHttp:perf.http??200,crashIssues:crash.rows.length,performanceDays:perf.rows.length};
 }
 return {webnotify,sonanotify,diagnostics};}
async function main(){if(process.env.OPERATIONS_CONFIRM!=='true')throw Error('Confirmation required');const api=createFinalOperations({token:process.env.GOOGLE_ACCESS_TOKEN});if(process.argv[2]==='webnotify')console.log(JSON.stringify(await api.webnotify(process.env.NOTIFICATION_ID)));else if(process.argv[2]==='sonanotify')console.log(JSON.stringify(await api.sonanotify(process.env.NOTIFICATION_ID)));else if(process.argv[2]==='diagnostics'){let failed=false;for(const app of Object.keys(packages)){try{const result=await api.diagnostics(app,'appcore-2026.firebase_performance.'+packages[app],'US');console.log(JSON.stringify(result));if([result.crashStatus,result.performanceStatus].some(s=>!['imported','no-data-returned','table-not-created'].includes(s)))failed=true}catch{console.error(JSON.stringify({app,status:'snapshot-write-or-configuration-failed'}));failed=true}}if(failed)process.exitCode=1;}else throw Error('Unknown operation');}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
