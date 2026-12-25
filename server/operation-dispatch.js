// Fixed-path, owner-authorized bridge to existing push-triggered Actions.
const repo='https://api.github.com/repos/drkarimelshenawy/AppCore';
const branch='feat/appcore-command-center';
const path='.appcore/operation-request.json';
const operations=new Set(['notify','webnotify','health','analytics','diagnostics','cycle','verifyapk','broadcast']);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
class UpstreamError extends Error { constructor(stage,status=null){super('GitHub request failed');this.stage=stage;this.upstreamStatus=status} }
async function githubRequest(fetchImpl,url,options,stage){
 let r;try{r=await fetchImpl(url,{...options,redirect:'manual',signal:AbortSignal.timeout(10000)})}catch{throw new UpstreamError(stage+'_transport')}
 if(!r.ok){try{await r.body?.cancel()}catch{}throw new UpstreamError(stage,r.status)}
 try{return await r.json()}catch{throw new UpstreamError(stage+'_decode',r.status)}
}
export function operationRequest(input,invocation=crypto.randomUUID()){
 if(!input||input.confirm!==true||!operations.has(input.operation))throw Error('Invalid operation');
 const notify=['notify','webnotify','broadcast'].includes(input.operation);
 if(notify&&!uuid.test(input.notificationId??''))throw Error('Invalid job ID');
 const verify=input.operation==='verifyapk';
 if(verify&&!/^(exmore|altabloh|sona3|hatchtracker|cashtracker)_[a-f0-9]{64}$/.test(input.notificationId??''))throw Error('Invalid verification ID');
 if(!notify&&!verify&&input.notificationId)throw Error('Unexpected job ID');
 return {operation:input.operation,notificationId:notify||verify?input.notificationId:'',confirm:true,invocation};
}
export async function dispatchOperation(input,{token,readToken=token,fetchImpl=(...a)=>fetch(...a),invocation}={}){
 const value=operationRequest(input,invocation);
 if(typeof token!=='string'||!token.trim())throw Error('Operation bridge not activated');
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'AppCore-operations','Content-Type':'application/json'};
 const url=repo+'/contents/'+path;
 const old=await githubRequest(fetchImpl,url+'?ref='+encodeURIComponent(branch),{headers},'read_request');
 if(old.path!==path||!/^[0-9a-f]{40}$/.test(old.sha??''))throw new UpstreamError('read_request_contract',200);
 if(typeof old.content==='string'&&old.encoding==='base64'){
  let previous;try{previous=JSON.parse(atob(old.content.replace(/\s/g,'')))}catch{}
  if(previous?.confirm===true&&operations.has(previous.operation)){
   // GitHub evaluates the actual path-touching commit, not its title. Human
   // retries must be checked against their own run rather than an older receipt.
   const history=await githubRequest(fetchImpl,repo+'/commits?sha='+encodeURIComponent(branch)+'&path='+encodeURIComponent(path)+'&per_page=1',{headers:readHeaders(readToken)},'prior_request_history');
   const commit=Array.isArray(history)&&history.length===1?history[0]?.sha:null;
   if(!receiptSha.test(commit??''))throw new UpstreamError('prior_request_unavailable',409);
   const saved=await githubRequest(fetchImpl,url+'?ref='+commit,{headers},'prior_request_content');
   if(saved.path!==path||saved.sha!==old.sha)throw new UpstreamError('prior_request_changed',409);
   if(previous.invocation===value.invocation){if(previous.operation!==value.operation||previous.notificationId!==value.notificationId)throw new UpstreamError('idempotency_conflict',409);return {status:'requested',commit}}
   const prior=await latestRequestRun(commit,readToken,fetchImpl);
   if(prior.status!=='completed'||!prior.conclusion)throw new UpstreamError('prior_request_pending',409);
  }
 }
 const result=await githubRequest(fetchImpl,url,{method:'PUT',headers,body:JSON.stringify({branch,sha:old.sha,message:'AppCore: approve '+value.operation+' operation',content:btoa(JSON.stringify(value,null,2)+'\n')})},'write_request');
 if(!/^[0-9a-f]{40}$/.test(result.commit?.sha??''))throw new UpstreamError('write_request_contract',200);
 return {status:'requested',commit:result.commit.sha};
}
export async function ownerDispatch(request,env,authorize,dispatch=dispatchOperation,idle=ownerOperationsIdle){
 const origin=request.headers.get('Origin');
 const allowed=['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com','https://appcore-2026--gateway-poc-ill315eo.web.app'].includes(origin);
 const headers={'Cache-Control':'no-store','Vary':'Origin',...(allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, Idempotency-Key'}:{})};
 const respond=(body,status)=>Response.json(body,{status,headers});
 if(!allowed)return respond({error:'Forbidden origin'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='POST')return respond({error:'Method not allowed'},405);
 const auth=await authorize(request,'exmore');
 if(!auth.ok)return respond({error:'Owner authorization required'},auth.status===401?401:403);
 await auth.body?.cancel();
 if(env.APPCORE_OPERATION_BRIDGE!=='true'||!env.APPCORE_OPERATION_TOKEN)return respond({error:'Operation bridge not activated'},503);
 if(!/^application\/json(?:;|$)/i.test(request.headers.get('Content-Type')??''))return respond({error:'JSON required'},415);
 let value;
 try{const raw=await request.text();if(raw.length>1024)throw Error();const key=request.headers.get('Idempotency-Key');if(key!==null&&!uuid.test(key))throw Error();value=operationRequest(JSON.parse(raw),key??crypto.randomUUID());}catch{return respond({error:'Invalid operation'},400)}
 if(!await idle(env.APPCORE_GITHUB_READ_TOKEN))return respond({error:'Owner operation busy or status unavailable',stage:'operation_busy_or_unavailable',upstreamStatus:null},409);
 try{return respond(await dispatch(value,{token:env.APPCORE_OPERATION_TOKEN,readToken:env.APPCORE_GITHUB_READ_TOKEN,invocation:value.invocation}),202)}
 catch(error){const stage=error instanceof UpstreamError?error.stage:'unknown',upstreamStatus=error instanceof UpstreamError?error.upstreamStatus:null;return respond({error:'Request not confirmed; inspect job status before retry',stage,upstreamStatus},upstreamStatus===409||upstreamStatus===422?409:502)}
}
// A scheduled cycle never intentionally replaces an active owner job. Fail closed on unavailable status.
export async function ownerOperationsIdle(token,fetchImpl=(...args)=>globalThis.fetch(...args)){
 if(!token)return false;
 try{
  const url=repo+'/actions/workflows/appcore-operations.yml/runs?branch='+encodeURIComponent(branch)+'&per_page=10';
  const data=await githubRequest(fetchImpl,url,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'AppCore-cycle'}},'cycle_status');
  return Array.isArray(data.workflow_runs)&&data.workflow_runs.length>0&&data.workflow_runs.every(r=>r.head_branch===branch&&r.status==='completed');
 }catch{return false}
}
export async function scheduledOperations(controller,env,dispatch=dispatchOperation,idle=ownerOperationsIdle){
 if(env.APPCORE_OPERATION_BRIDGE!=='true'||env.APPCORE_AUTO_CYCLE!=='true'||!env.APPCORE_OPERATION_TOKEN)return null;
 const t=controller?.scheduledTime;
 if(!Number.isFinite(t)||new Date(t).getUTCHours()!==3||new Date(t).getUTCMinutes()!==0)return null;
 // Daily aggregate imports; existing 30-minute service probes remain unchanged.
 if(!await idle(env.APPCORE_GITHUB_READ_TOKEN))return null;
 const invocation='cycle-'+Math.floor(t/86400000);
 return dispatch({operation:'cycle',confirm:true},{token:env.APPCORE_OPERATION_TOKEN,readToken:env.APPCORE_GITHUB_READ_TOKEN,invocation});
}

// Owner-only exact commit receipt, independent of the latest 10 integration cards.
export async function ownerOperationStatus(request,env,authorize,fetchImpl=(...args)=>globalThis.fetch(...args)){
 const origin=request.headers.get('Origin');
 const allowed=['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com','https://appcore-2026--gateway-poc-ill315eo.web.app'].includes(origin);
 const headers={'Cache-Control':'no-store','Vary':'Origin',...(allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Authorization'}:{})};
 const respond=(body,status=200)=>Response.json(body,{status,headers});
 if(!allowed)return respond({error:'Forbidden origin'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='GET')return respond({error:'Method not allowed'},405);
 const auth=await authorize(request,'exmore');
 if(!auth.ok)return respond({error:'Owner authorization required'},auth.status===401?401:403);
 await auth.body?.cancel();
 const commit=new URL(request.url).searchParams.get('commit');
 if(!/^[a-f0-9]{40}$/.test(commit??''))return respond({error:'Invalid commit'},400);
 if(!env.APPCORE_GITHUB_READ_TOKEN)return respond({error:'Integration not configured'},503);
 try{
  return respond(await latestRequestRun(commit,env.APPCORE_GITHUB_READ_TOKEN,fetchImpl,true));
 }catch(e){return respond({error:'Status unavailable',upstreamStatus:e instanceof UpstreamError?e.upstreamStatus:null},502)}
}

const receiptSha=/^[a-f0-9]{40}$/;
const verificationId=/^(exmore|altabloh|sona3|hatchtracker|cashtracker)_[a-f0-9]{64}$/;
const operationTitle=/^AppCore: approve (notify|webnotify|sonanotify|health|analytics|diagnostics|cycle|verifyapk|broadcast) operation$/;
const safeStatus=new Set(['queued','in_progress','completed','requested','waiting','pending']);
const safeConclusion=new Set(['success','failure','cancelled','timed_out','action_required','skipped','neutral','stale','startup_failure']);
const validDate=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?Date.parse(v):null;
function readHeaders(token){return {Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'AppCore-receipt-history'}}
async function requestHistory(token,fetchImpl){
 const url=repo+'/commits?sha='+encodeURIComponent(branch)+'&path='+encodeURIComponent(path)+'&per_page=20';
 const rows=await githubRequest(fetchImpl,url,{headers:readHeaders(token)},'request_history');
 if(!Array.isArray(rows)||rows.length>20)throw Error('Invalid request history');
 return rows.flatMap(x=>{const match=operationTitle.exec(x.commit?.message||''),requestedAt=validDate(x.commit?.committer?.date);
  return match&&receiptSha.test(x.sha||'')&&requestedAt!==null?[{operation:match[1],commit:x.sha,requestedAt}]:[]});
}
function safeRun(run){
 if(!Number.isSafeInteger(run.id)||run.id<1||!receiptSha.test(run.head_sha||'')||run.head_branch!==branch||!safeStatus.has(run.status))return null;
 return {commit:run.head_sha,status:run.status,conclusion:run.status==='completed'&&safeConclusion.has(run.conclusion)?run.conclusion:null,url:'https://github.com/drkarimelshenawy/AppCore/actions/runs/'+run.id};
}
async function latestRequestRun(commit,token,fetchImpl,details=false){
 const url=repo+'/actions/workflows/appcore-operations.yml/runs?branch='+encodeURIComponent(branch)+'&head_sha='+commit+'&per_page=10';
 const result=await githubRequest(fetchImpl,url,{headers:readHeaders(token)},'operation_status');
 if(!Array.isArray(result.workflow_runs)||result.workflow_runs.length>10)throw Error('Invalid runs');
 const row=result.workflow_runs.filter(x=>x.head_sha===commit&&x.head_branch===branch&&x.event==='push').sort((a,b)=>(b.run_attempt??0)-(a.run_attempt??0)||b.id-a.id)[0];
 if(!row)return {commit,status:'not-observed',conclusion:null};
 const view=safeRun(row);if(!view)throw Error('Invalid run');
 if(details&&view.status==='completed'&&view.conclusion&&view.conclusion!=='success'){try{const result=await githubRequest(fetchImpl,repo+'/actions/runs/'+row.id+'/jobs?per_page=30',{headers:readHeaders(token)},'failed_step');if(Array.isArray(result.jobs)&&result.jobs.length<=30)view.failureStage=safeFailureStage(result.jobs)}catch{}}
 return view;
}
export function safeFailureStage(jobs){
 const stages={'Validate explicit operation request':'request_validation','Verify owner-approved APK request':'apk_verification','Run approved operation':'operation_execution','Run node --test tests/operations.test.mjs tests/final-operations.test.mjs':'operation_tests','Run sdkmanager "build-tools;35.0.0"':'android_setup'};
 const job=jobs.find(x=>x.conclusion==='failure');if(!job)return null;
 const step=Array.isArray(job.steps)?job.steps.find(x=>x.conclusion==='failure'):null;
 return step&&Object.hasOwn(stages,step.name)?stages[step.name]:job.name==='verify-apk'?'apk_job':job.name==='run'?'operation_job':null;
}
export async function findVerificationReceipt(id,token,fetchImpl){
 if(!verificationId.test(id))throw Error('Invalid verification ID');
 const rows=(await requestHistory(token,fetchImpl)).filter(x=>x.operation==='verifyapk');
 // Bounded, newest first: do not confuse one APK with another or a later request.
 for(const row of rows){
  const old=await githubRequest(fetchImpl,repo+'/contents/'+path+'?ref='+row.commit,{headers:readHeaders(token)},'request_recovery');
  if(old.path!==path||old.encoding!=='base64'||typeof old.content!=='string'||old.content.length>4096)throw Error('Invalid request content');
  const value=JSON.parse(atob(old.content.replace(/\s/g,'')));
  if(value.operation==='verifyapk'&&value.confirm===true&&value.notificationId===id)return {...row,...await latestRequestRun(row.commit,token,fetchImpl,true)};
 }
 return null;
}
export async function recentOwnerRequests(token,fetchImpl){
 const [rows,result]=await Promise.all([requestHistory(token,fetchImpl),githubRequest(fetchImpl,repo+'/actions/workflows/appcore-operations.yml/runs?branch='+encodeURIComponent(branch)+'&per_page=50',{headers:readHeaders(token)},'operation_history')]);
 if(!Array.isArray(result.workflow_runs)||result.workflow_runs.length>50)throw Error('Invalid run history');
 const runs=result.workflow_runs.filter(x=>x.event==='push').sort((a,b)=>(b.run_attempt??0)-(a.run_attempt??0)||b.id-a.id);
 return rows.map(row=>{const match=runs.find(x=>x.head_sha===row.commit&&x.head_branch===branch);return {...row,...(match?safeRun(match)||{status:'status-unavailable'}:{status:'not-observed',conclusion:null})}});
}
export async function ownerOperationHistory(request,env,authorize,fetchImpl=(...args)=>globalThis.fetch(...args)){
 const origin=request.headers.get('Origin'),allowed=['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com','https://appcore-2026--gateway-poc-ill315eo.web.app'].includes(origin);
 const headers={'Cache-Control':'no-store','Vary':'Origin',...(allowed?{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'Authorization'}:{})};
 const respond=(v,status=200)=>Response.json(v,{status,headers});
 if(!allowed)return respond({error:'Forbidden origin'},403);
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(request.method!=='GET')return respond({error:'Method not allowed'},405);
 const auth=await authorize(request,'exmore');if(!auth.ok)return respond({error:'Owner authorization required'},auth.status===401?401:403);await auth.body?.cancel();
 const id=new URL(request.url).searchParams.get('verification');
 if(id!==null&&!verificationId.test(id))return respond({error:'Invalid verification ID'},400);
 if(!env.APPCORE_GITHUB_READ_TOKEN)return respond({error:'Integration not configured'},503);
 try{return respond(id===null?{rows:await recentOwnerRequests(env.APPCORE_GITHUB_READ_TOKEN,fetchImpl),limit:20}:{receipt:await findVerificationReceipt(id,env.APPCORE_GITHUB_READ_TOKEN,fetchImpl),limit:20})}catch{return respond({error:'History unavailable'},502)}
}
