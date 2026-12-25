// UI-only receipt and status interpretation. Never treats a workflow result as an APK attestation.
const sha=/^[a-f0-9]{40}$/,id=/^(exmore|altabloh|sona3|hatchtracker|cashtracker)_[a-f0-9]{64}$/;
const prefix='appcore:apk-receipt:';
const terminalFailure=new Set(['failure','cancelled','timed_out','startup_failure','stale','skipped','action_required']);
function validReceipt(v){return !!v&&Number.isFinite(v.requestedAt)&&v.requestedAt>0&&(sha.test(v.commit||'')||v.uncertain===true||v.safeToRetry===true)}
export function receiptForApk(key,memory,storage){if(!id.test(key))return null;let value;try{value=JSON.parse(storage.getItem(prefix+key))}catch{}if(validReceipt(value)){memory.set(key,value);return value}value=memory.get(key);return validReceipt(value)?value:null}
export function storeApkReceipt(key,value,memory,storage){if(!id.test(key)||!validReceipt(value))throw Error('Invalid verification receipt');memory.set(key,value);try{storage.setItem(prefix+key,JSON.stringify(value))}catch{}}
export function resolveApkOperationState({row=null,receipt=null,execution=null,unavailable=false,now=Date.now()}={}){
 const saved=row?.status||'not-requested';
 const createdAt=receipt?.requestedAt??row?.createdAt?.toMillis?.();
 const elapsed=Number.isFinite(createdAt)?Math.max(0,Math.floor((now-createdAt)/1000)):null;
 const output=(status,canRequest=false)=>({status,canRequest,elapsed,reason:status==='retryable'?'تعذر تنزيل الملف أو إتاحته':status==='trust-required'?'لم تُعتمد هوية التوقيع أو بيانات الطلب':status==='rejected'?'لم يجتز الملف فحوص الهوية أو التوقيع أو البصمة':status==='workflow-failed'?(({request_validation:'فشل التحقق من الطلب',apk_verification:'فشلت خطوة فحص APK المعتمد',operation_execution:'فشلت خطوة تنفيذ العملية',operation_tests:'فشلت اختبارات محرك العمليات',android_setup:'فشل تجهيز أدوات Android',apk_job:'فشلت مهمة فحص APK',operation_job:'فشلت مهمة تشغيل الطلب'})[execution?.failureStage]||'انتهى تشغيل GitHub دون نجاح؛ التفاصيل في سجل التشغيل'):null,commit:receipt?.commit||null,runUrl:typeof execution?.url==='string'&&/^https:\/\/github\.com\/drkarimelshenawy\/AppCore\/actions\/runs\/[0-9]+$/.test(execution.url)?execution.url:null,conclusion:execution?.conclusion||null});
 if(saved==='not-requested')return output('not-requested',!receipt);
 if(saved==='rejected')return output('rejected');
 if(receipt?.commit){
  if(unavailable)return output('status-unavailable');
  if(!execution||execution.status==='not-observed')return output(elapsed!==null&&elapsed>=120?'dispatch-delayed':'dispatch-pending');
  if(['requested','queued','waiting','pending'].includes(execution.status))return output('workflow-queued');
  if(execution.status==='in_progress')return output('workflow-running');
  if(execution.status==='completed'){
   if(execution.conclusion==='success')return output('attestation-pending');
   if(terminalFailure.has(execution.conclusion)){if(saved==='trust-required')return output('trust-required',true);if(saved==='retryable')return output('retryable',true);return output('workflow-failed',saved==='queued');}
  }
  return output('status-unavailable');
 }
 if(receipt?.safeToRetry)return output('busy',true);
 if(receipt?.uncertain)return output(elapsed!==null&&elapsed>=120?'dispatch-delayed':'unconfirmed');
 if(saved==='retryable'||saved==='trust-required')return output(saved,true);
 return output('receipt-missing');
}

export function verificationStages(status,hasCandidate,verified,reviewed,evidence={}){
 const submitted=['queued','queued-or-processed','dispatch-pending','dispatch-delayed','workflow-queued','workflow-running','workflow-failed','attestation-pending','receipt-missing','status-unavailable','retryable','trust-required','rejected','busy'].includes(status);
 const started=['workflow-running','workflow-failed','attestation-pending'].includes(status);
 const failure=['workflow-failed','retryable','trust-required','rejected'].includes(status);
 return [
  hasCandidate||verified?'done':'pending',
  submitted||evidence.requestSaved?'done':verified?'prior':status==='requested'||status==='unconfirmed'?'unknown':'pending',
  started||evidence.runnerStarted?'done':verified?'prior':status==='workflow-queued'||status==='dispatch-pending'?'active':status==='dispatch-delayed'||status==='receipt-missing'||status==='status-unavailable'?'unknown':failure?'unknown':'pending',
  verified?'done':failure?'failed':status==='workflow-running'?'active':status==='attestation-pending'?'unknown':'pending',
  reviewed&&verified?'done':'pending'
 ];
}
// One bounded read-only loop per selected APK. No writes, dispatch, interval overlap or hidden-page reads.
export function createVerificationFollower({read,eligible,onResult,onPause=()=>{},schedule=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id),now=()=>Date.now(),maxReads=12,maxMs=5*60*1000}){
 let timer=null,epoch=0,reads=0,started=0,active=false,inFlight=false;
 function stop(){epoch++;active=false;if(timer!==null)cancel(timer);timer=null}
 function pause(reason){stop();onPause(reason)}
 function next(e){if(!active||e!==epoch)return;if(!eligible()){pause('inactive');return}if(reads>=maxReads||now()-started>=maxMs){pause('limit');return}timer=schedule(()=>{timer=null;void tick(e)},Math.min(30000,10000+reads*2500))}
 async function tick(e){if(!active||e!==epoch)return;if(!eligible()){pause('inactive');return}if(reads>=maxReads||now()-started>=maxMs){pause('limit');return}if(inFlight){next(e);return}inFlight=true;reads++;try{const value=await read();if(active&&e===epoch&&eligible())onResult(value)}catch{if(active&&e===epoch&&eligible())pause('read-error')}finally{inFlight=false}if(active&&e===epoch)next(e)}
 return {start(){if(active)return;started=now();reads=0;active=true;next(++epoch)},stop,isActive:()=>active};
}
