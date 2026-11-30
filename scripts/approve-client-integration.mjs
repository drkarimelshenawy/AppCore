import {pathToFileURL} from 'node:url';
const repos=Object.freeze({exmore:'todo-shift-android',altabloh:'3al-Tabloh',sona3:'Sona3'});
export function approvedEvidence(input){
 const {projectId,platform,versionCode,runId,commit,broadcastV2,versionTargetingV2,remoteConfigV2,confirm}=input;
 if(confirm!==true||!Object.hasOwn(repos,projectId)||!['android','web'].includes(platform)||projectId==='exmore'&&platform!=='android'||!Number.isSafeInteger(versionCode)||versionCode<1||versionCode>2100000000||!/^\d{1,20}$/.test(runId)||!(/^[a-f0-9]{40}$/).test(commit)||[broadcastV2,versionTargetingV2,remoteConfigV2].some(v=>typeof v!=='boolean')||versionTargetingV2&&!broadcastV2)throw Error('Invalid explicit acceptance');
 return {projectId,platform,versionCode,runId,commit,broadcastV2,versionTargetingV2,remoteConfigV2,repo:'drkarimelshenawy/'+repos[projectId]};
}
export async function approveClient(input,{googleToken,githubToken='',fetchImpl=fetch,clock=()=>Date.now()}={}){
 const v=approvedEvidence(input);if(!googleToken)throw Error('Missing trusted credential');
 const url='https://api.github.com/repos/'+v.repo+'/actions/runs/'+v.runId;
 const r=await fetchImpl(url,{headers:{Accept:'application/vnd.github+json',...(githubToken?{Authorization:'Bearer '+githubToken}:{})},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('Evidence run inaccessible');
 const run=await r.json();
 if(String(run.id)!==v.runId||run.head_sha!==v.commit||run.conclusion!=='success'||run.status!=='completed'||run.name!=='AppCore V2 Device Acceptance'||run.head_repository?.full_name?.toLowerCase()!==v.repo.toLowerCase())throw Error('Evidence not accepted');
 // Explicit owner acceptance includes real-device and consent/unsubscribe evidence. CI alone is not sufficient.
 const root='projects/appcore-2026/databases/(default)/documents/simpleTrustedCapabilities/'+v.projectId+'_'+v.platform;
 const encode=x=>typeof x==='boolean'?{booleanValue:x}:typeof x==='number'?{integerValue:String(x)}:{stringValue:x};
 const fields=Object.fromEntries(Object.entries({state:'verified',projectId:v.projectId,platform:v.platform,versionCode:v.versionCode,broadcastV2:v.broadcastV2,versionTargetingV2:v.versionTargetingV2,remoteConfigV2:v.remoteConfigV2,evidenceRun:'https://github.com/'+v.repo+'/actions/runs/'+v.runId,commit:v.commit}).map(([k,x])=>[k,encode(x)]));fields.verifiedAt={timestampValue:new Date(clock()).toISOString()};
 const put=await fetchImpl('https://firestore.googleapis.com/v1/'+root,{method:'PATCH',headers:{Authorization:'Bearer '+googleToken,'Content-Type':'application/json'},body:JSON.stringify({fields}),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!put.ok)throw Error('Trusted acceptance not saved');return {target:v.projectId+'_'+v.platform,status:'verified'};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const e=process.env;approveClient({projectId:e.PROJECT,platform:e.PLATFORM,versionCode:Number(e.VERSION_CODE),runId:e.RUN_ID,commit:e.CLIENT_COMMIT,broadcastV2:e.BROADCAST==='true',versionTargetingV2:e.VERSION_TARGETING==='true',remoteConfigV2:e.REMOTE_CONFIG==='true',confirm:e.OWNER_CONFIRMS_REAL_DEVICE==='true'},{googleToken:e.GOOGLE_ACCESS_TOKEN,githubToken:e.APPCORE_CLIENT_EVIDENCE_TOKEN}).then(r=>console.log(JSON.stringify(r))).catch(e=>{console.error(e.message);process.exitCode=1})
}
