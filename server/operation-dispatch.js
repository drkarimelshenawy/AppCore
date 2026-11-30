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
 if(verify&&!/^(exmore|altabloh|sona3)_[a-f0-9]{64}$/.test(input.notificationId??''))throw Error('Invalid verification ID');
 if(!notify&&!verify&&input.notificationId)throw Error('Unexpected job ID');
 return {operation:input.operation,notificationId:notify||verify?input.notificationId:'',confirm:true,invocation};
}
// Reconcile the last exact path-changing commit, not just the latest workflow list.
// This closes the gap between a GitHub write and the workflow appearing in Actions.
export async function previousOperationReceipt(blobSha,readToken,fetchImpl){
 if(!readToken)throw new UpstreamError('operation_busy_or_unavailable',409);
 const headers={Authorization:'Bearer '+readToken,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'AppCore-operation-lock'};
 try{
  const commits=await githubRequest(fetchImpl,repo+'/commits?sha='+encodeURIComponent(branch)+'&path='+encodeURIComponent(path)+'&per_page=1',{headers},'last_operation');
  const commit=commits?.[0]?.sha;
  if(!Array.isArray(commits)||!/^[a-f0-9]{40}$/.test(commit??''))throw Error('Missing receipt');
  const file=await githubRequest(fetchImpl,repo+'/contents/'+path+'?ref='+commit,{headers},'last_operation_blob');
  if(file.sha!==blobSha||file.path!==path)throw Error('Concurrent operation');
  const data=await githubRequest(fetchImpl,repo+'/actions/workflows/appcore-operations.yml/runs?branch='+encodeURIComponent(branch)+'&head_sha='+commit+'&per_page=10',{headers},'last_operation_run');
  if(!Array.isArray(data.workflow_runs))throw Error('Missing runs');
  const runs=data.workflow_runs.filter(r=>r.head_sha===commit&&r.head_branch===branch);
  return {commit,completed:runs.length>0&&runs.every(r=>r.status==='completed')};
 }catch{throw new UpstreamError('operation_busy_or_unavailable',409);}
}
export async function dispatchOperation(input,{token,readToken,fetchImpl=(...a)=>fetch(...a),invocation}={}){
 const value=operationRequest(input,invocation);
 if(typeof token!=='string'||!token.trim())throw Error('Operation bridge not activated');
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'AppCore-operations','Content-Type':'application/json'};
 const url=repo+'/contents/'+path;
 const old=await githubRequest(fetchImpl,url+'?ref='+encodeURIComponent(branch),{headers},'read_request');
 if(old.path!==path||!/^[0-9a-f]{40}$/.test(old.sha??''))throw new UpstreamError('read_request_contract',200);
 let previous;
 if(typeof old.content==='string'&&old.encoding==='base64'){
  try{previous=JSON.parse(atob(old.content.replace(/\s/g,'')))}catch{}
 }
 if(readToken){
  const receipt=await previousOperationReceipt(old.sha,readToken,fetchImpl);
  if(previous?.invocation===value.invocation){
   if(previous.operation!==value.operation||previous.notificationId!==value.notificationId)throw new UpstreamError('invocation_conflict',409);
   return {status:'requested',commit:receipt.commit};
  }
  if(!receipt.completed)throw new UpstreamError('operation_busy_or_unavailable',409);
 }else if(previous?.invocation===value.invocation)return {status:'already_requested'};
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
  const url=repo+'/actions/workflows/appcore-operations.yml/runs?branch='+encodeURIComponent(branch)+'&head_sha='+commit+'&per_page=10';
  const data=await githubRequest(fetchImpl,url,{headers:{Authorization:'Bearer '+env.APPCORE_GITHUB_READ_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'AppCore-receipt'}},'operation_status');
  if(!Array.isArray(data.workflow_runs)||data.workflow_runs.length>10)throw Error('Invalid runs');
  const runs=data.workflow_runs.filter(r=>r.head_branch===branch&&r.head_sha===commit);
  if(!runs.length)return respond({commit,status:'not-observed',conclusion:null});
  const run=runs.sort((a,b)=>(b.run_attempt??0)-(a.run_attempt??0)||b.id-a.id)[0];
  if(!Number.isSafeInteger(run.id)||run.id<1||!['queued','in_progress','completed','requested','waiting','pending'].includes(run.status))throw Error('Invalid run');
  const conclusion=run.status==='completed'&&['success','failure','cancelled','timed_out','action_required','skipped','neutral','stale','startup_failure'].includes(run.conclusion)?run.conclusion:null;
  return respond({commit,status:run.status,conclusion,url:'https://github.com/drkarimelshenawy/AppCore/actions/runs/'+run.id});
 }catch(e){return respond({error:'Status unavailable',upstreamStatus:e instanceof UpstreamError?e.upstreamStatus:null},502)}
}
