// UI-only receipt and status interpretation. Never treats a workflow result as an APK attestation.
const sha=/^[a-f0-9]{40}$/,id=/^(exmore|altabloh|sona3|hatchtracker)_[a-f0-9]{64}$/;
const prefix='appcore:apk-receipt:';
const terminalFailure=new Set(['failure','cancelled','timed_out','startup_failure','stale','skipped','action_required']);
function validReceipt(v){return !!v&&Number.isFinite(v.requestedAt)&&v.requestedAt>0&&(sha.test(v.commit||'')||v.uncertain===true||v.safeToRetry===true)}
export function receiptForApk(key,memory,storage){if(!id.test(key))return null;let value;try{value=JSON.parse(storage.getItem(prefix+key))}catch{}if(validReceipt(value)){memory.set(key,value);return value}value=memory.get(key);return validReceipt(value)?value:null}
export function storeApkReceipt(key,value,memory,storage){if(!id.test(key)||!validReceipt(value))throw Error('Invalid verification receipt');memory.set(key,value);try{storage.setItem(prefix+key,JSON.stringify(value))}catch{}}
export function resolveApkOperationState({row=null,receipt=null,execution=null,unavailable=false,now=Date.now()}={}){
 const saved=row?.status||'not-requested';
 const createdAt=receipt?.requestedAt??row?.createdAt?.toMillis?.();
 const elapsed=Number.isFinite(createdAt)?Math.max(0,Math.floor((now-createdAt)/1000)):null;
 const output=(status,canRequest=false)=>({status,canRequest,elapsed,commit:receipt?.commit||null,runUrl:typeof execution?.url==='string'&&/^https:\/\/github\.com\/drkarimelshenawy\/AppCore\/actions\/runs\/[0-9]+$/.test(execution.url)?execution.url:null,conclusion:execution?.conclusion||null});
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
