// Trusted runner; never executes the APK. Only approved GitHub release URLs.
import {mkdtempSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {inspectApk} from './inspect-apk.mjs';
import {releaseSources} from '../../dashboard/release-sources.mjs';
import {apkKey,validAsset,shaPattern} from '../../dashboard/apk-trust.mjs';
const root='https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents/';
const fallback={sona3:{applicationId:'com.sona3.app',signerSha256:'e5a2449657887a0486dda20edad8884cfb3fc85393e22ecd998ef0509e7a1511'}};
export function validateRequest(id,row,trust){
 if(!row||!['queued','trust-required','retryable'].includes(row.status)||apkKey(row.projectId,row.sha256)!==id||!validAsset(row.projectId,row.url,row.size,row.sha256))throw Error('Invalid verification request');
 if(!trust||trust.applicationId!==releaseSources[row.projectId].package||!shaPattern.test(trust.signerSha256)||trust.enabled===false)throw Error('Official signing identity not approved');
 return trust;
}
export function validateResult(row,result){
 if(result.sha256!==row.sha256||result.size!==row.size||result.versionName.length<1||result.versionName.length>50||result.versionCode>2100000000)throw Error('APK does not match release asset');
 return {...result,projectId:row.projectId,url:row.url};
}
const decode=fields=>Object.fromEntries(Object.entries(fields||{}).map(([k,v])=>[k,v.stringValue??(v.integerValue!==undefined?Number(v.integerValue):v.booleanValue)]));
const encode=object=>Object.fromEntries(Object.entries(object).map(([k,v])=>[k,typeof v==='number'?{integerValue:String(v)}:typeof v==='boolean'?{booleanValue:v}:{stringValue:String(v)}]));
async function main(id){
 if(!/^(exmore|altabloh|sona3)_[a-f0-9]{64}$/.test(id||'')||process.env.OPERATIONS_CONFIRM!=='true'||!process.env.GOOGLE_ACCESS_TOKEN)throw Error('Invalid runner request');
 const headers={Authorization:'Bearer '+process.env.GOOGLE_ACCESS_TOKEN,'Content-Type':'application/json'};
 async function get(path,optional=false){const r=await fetch(root+path,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});if(optional&&r.status===404)return null;if(!r.ok)throw Error('Firestore HTTP '+r.status);return r.json();}
 async function write(path,value,precondition){const r=await fetch(root+path+'?'+precondition,{method:'PATCH',headers,body:JSON.stringify({fields:encode(value)}),redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Firestore write HTTP '+r.status);}
 const path='simpleApkRequests/'+id,att='simpleApkAttestations/'+id;
 const existing=await get(att,true);if(existing)return;
 const request=await get(path),row=decode(request.fields);
 if(!row||apkKey(row.projectId,row.sha256)!==id||!validAsset(row.projectId,row.url,row.size,row.sha256))throw Error('Invalid verification request');
 const saveStatus=async status=>write(path,{status},'updateMask.fieldPaths=status&currentDocument.updateTime='+encodeURIComponent(request.updateTime));
 const trustDoc=await get('simpleApkTrust/'+row.projectId,true);
 let trust;
 try{trust=validateRequest(id,row,trustDoc?decode(trustDoc.fields):fallback[row.projectId]);}
 catch(error){await saveStatus('trust-required');throw error;}
 const folder=mkdtempSync(join(tmpdir(),'appcore-apk-')),file=join(folder,'release.apk');
 try{
  try{execFileSync('curl',['--fail','--silent','--show-error','--location','--proto','=https','--proto-redir','=https','--max-redirs','5','--max-time','120','--max-filesize',String(row.size),'-o',file,row.url],{timeout:130000,stdio:'ignore'});}
  catch(error){await saveStatus('retryable');throw Error('APK download failed');}
  let result;
  try{
   if(statSync(file).size!==row.size)throw Error('Invalid downloaded size');
   result=validateResult(row,inspectApk(file,{aapt:process.env.APPCORE_AAPT,apksigner:process.env.APPCORE_APKSIGNER,expectedPackage:trust.applicationId,approvedSigner:trust.signerSha256}));
  }catch(error){await saveStatus('rejected');throw error;}
  await write(att,result,'currentDocument.exists=false');
 }finally{rmSync(folder,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main(process.argv[2]).catch(e=>{console.error(e.message);process.exitCode=1});
