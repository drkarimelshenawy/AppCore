// Trusted runner; never executes the APK. Only approved GitHub release URLs.
import {mkdtempSync,rmSync,statSync,createWriteStream} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {Readable,Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {pathToFileURL} from 'node:url';
import {inspectApk} from './inspect-apk.mjs';
import {releaseSources} from '../../dashboard/release-sources.mjs';
import {apkKey,validAsset,shaPattern,centralAsset,isCentralAsset,hatchtrackerSigner,cashtrackerSigner} from '../../dashboard/apk-trust.mjs';
const root='https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents/';
// Official ExMore original-key CI: run 45530786388, job 138925258654 (2026-11-25).
const fallback={altabloh:{applicationId:'com.altabloh.app',signerSha256:'d37d7e20cddce4324f0f6f5d88b0995773fbacf4f1d898351d06887e3194eda3'},hatchtracker:{applicationId:'com.hatchtracker.app',signerSha256:hatchtrackerSigner},cashtracker:{applicationId:'com.cashtracker.app',signerSha256:cashtrackerSigner},exmore:{applicationId:'com.exmore.app',signerSha256:'aecf41e372d7204dacf6ebb93f02414b265c8d97fd5508023287aa2fc6da6ea9'},sona3:{applicationId:'com.sona3.app',signerSha256:'e5a2449657887a0486dda20edad8884cfb3fc85393e22ecd998ef0509e7a1511'}};
export function validateRequest(id,row,trust){
 if(!row||!['queued','trust-required','retryable'].includes(row.status)||apkKey(row.projectId,row.sha256)!==id||!validAsset(row.projectId,row.url,row.size,row.sha256))throw Error('Invalid verification request');
 if(!trust||trust.applicationId!==releaseSources[row.projectId].package||!shaPattern.test(trust.signerSha256)||trust.enabled===false||row.projectId==='hatchtracker'&&trust.signerSha256!==hatchtrackerSigner||row.projectId==='cashtracker'&&trust.signerSha256!==cashtrackerSigner)throw Error('Official signing identity not approved');
 if(isCentralAsset(row.projectId,row.url,row.sha256)&&(!Number.isSafeInteger(row.releaseId)||row.releaseId<1||!Number.isSafeInteger(row.assetId)||row.assetId<1))throw Error('Missing staged asset identity');
 return trust;
}
export function validateResult(row,result){
 if(result.sha256!==row.sha256||result.size!==row.size||result.versionName.length<1||result.versionName.length>50||result.versionCode>2100000000)throw Error('APK does not match release asset');
 return {...result,projectId:row.projectId,url:row.url};
}
const githubRoot='https://api.github.com/repos/drkarimelshenawy/AppCore';
// This independent public-byte check never sends a token or follows a redirect
// outside GitHub's asset hosts. Use it when the public REST endpoint is stale or limited.
export async function confirmPublicBytes(row, fetcher=fetch){
 if(!isCentralAsset(row.projectId,row.url,row.sha256)||!validAsset(row.projectId,row.url,row.size,row.sha256))throw Error('Invalid public artifact');
 const first=new URL(row.url),assetHosts=new Set(['release-assets.githubusercontent.com','objects.githubusercontent.com']);
 const signal=AbortSignal.timeout(120000);
 let url=first;
 for(let redirects=0;redirects<=4;redirects++){
  const r=await fetcher(url,{redirect:'manual',signal,headers:{'User-Agent':'AppCore-verifier'}});
  if([301,302,303,307,308].includes(r.status)){
   await r.body?.cancel();
   const location=r.headers.get('location');
   if(!location||redirects===4)throw Error('Unconfirmed public asset redirect');
   const target=new URL(location,url);
   if(target.protocol!=='https:'||target.username||target.password||target.port||!assetHosts.has(target.hostname))throw Error('Unexpected public asset host');
   url=target;continue;
  }
  if(r.status!==200||!r.body){await r.body?.cancel();throw Error('Public APK unavailable (HTTP '+r.status+')');}
  const hash=createHash('sha256');let count=0;
  for await(const chunk of r.body){
   count+=chunk.byteLength;
   if(count>row.size)throw Error('Oversized public APK');
   hash.update(chunk);
  }
  if(count!==row.size||hash.digest('hex')!==row.sha256)throw Error('Public APK bytes do not match');
  return;
 }
}

export function checkStagedRelease(row,release){
 const spec=centralAsset(row.projectId,row.sha256),assets=release.assets;
 if(release.id!==row.releaseId||release.tag_name!==spec.tag||!Array.isArray(assets)||assets.length!==1)throw Error('Unexpected staged release');
 const a=assets[0];
 if(a.id!==row.assetId||a.name!==spec.name||a.state!=='uploaded'||a.size!==row.size||a.digest!=='sha256:'+row.sha256)throw Error('Staged asset mismatch');
 return a;
}
async function centralGitHub(row,token){
 if(!token)throw Error('Distribution credential not configured');
 const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28','User-Agent':'AppCore-verifier'};
 const route=githubRoot+'/releases/'+row.releaseId;
 async function json(url,options={}){const r=await fetch(url,{...options,headers:{...headers,...options.headers},redirect:'error',signal:AbortSignal.timeout(20000)});if(!r.ok)throw Error('GitHub HTTP '+r.status);return r.json();}
 async function verifyRelease(){const r=await json(route);checkStagedRelease(row,r);return r;}
 return {
  async download(file){
   await verifyRelease();
   let r=await fetch(githubRoot+'/releases/assets/'+row.assetId,{headers:{...headers,Accept:'application/octet-stream'},redirect:'manual',signal:AbortSignal.timeout(120000)});
   if([301,302,303,307,308].includes(r.status)){
    const target=new URL(r.headers.get('Location'));
    if(target.protocol!=='https:'||target.username||target.password||!['release-assets.githubusercontent.com','objects.githubusercontent.com'].includes(target.hostname))throw Error('Unexpected asset download host');
    await r.body?.cancel();
    r=await fetch(target,{redirect:'error',signal:AbortSignal.timeout(120000)});
   }
   if(!r.ok||!r.body)throw Error('Draft asset unavailable');
   let count=0;
   await pipeline(Readable.fromWeb(r.body),new Transform({transform(chunk,enc,callback){count+=chunk.length;if(count>row.size)callback(Error('Oversized draft'));else callback(null,chunk);}}),createWriteStream(file,{flags:'wx'}));
   if(count!==row.size)throw Error('Incomplete draft');
  },
  async makeAvailable(){
   const r=await verifyRelease();
   if(r.draft){const published=await json(route,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({draft:false,prerelease:false,make_latest:'false'})});if(published.draft!==false)throw Error('Distribution not published');}
   const v=await verifyRelease(),a=checkStagedRelease(row,v);
   if(v.draft!==false||a.browser_download_url!==row.url)throw Error('Public distribution not confirmed');
   // Never assert delivery; only the distribution artifact is ready.
   let publicMeta;
   try{publicMeta=await fetch(githubRoot+'/releases/tags/'+centralAsset(row.projectId,row.sha256).tag,{headers:{Accept:'application/vnd.github+json','User-Agent':'AppCore-verifier','Cache-Control':'no-cache'},redirect:'error',signal:AbortSignal.timeout(15000)});}
   catch{/* A failing public metadata request is not proof the bytes are unavailable. */}
   if(publicMeta?.ok){
    const publicRelease=await publicMeta.json();checkStagedRelease(row,publicRelease);
    if(publicRelease.draft!==false)throw Error('Distribution remains private');
   }else{
    const status=publicMeta?.status;
    await publicMeta?.body?.cancel();
    if(status&&![403,404,429].includes(status)&&status<500)throw Error('Public release metadata unavailable (HTTP '+status+')');
    await confirmPublicBytes(row);
   }
  }
 };
}
const decode=fields=>Object.fromEntries(Object.entries(fields||{}).map(([k,v])=>[k,v.stringValue??(v.integerValue!==undefined?Number(v.integerValue):v.booleanValue)]));
const encode=object=>Object.fromEntries(Object.entries(object).map(([k,v])=>[k,typeof v==='number'?{integerValue:String(v)}:typeof v==='boolean'?{booleanValue:v}:{stringValue:String(v)}]));
async function main(id){
 if(!/^(exmore|altabloh|sona3|hatchtracker|cashtracker)_[a-f0-9]{64}$/.test(id||'')||process.env.OPERATIONS_CONFIRM!=='true'||!process.env.GOOGLE_ACCESS_TOKEN)throw Error('Invalid runner request');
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
 let central=null;
 try{if(isCentralAsset(row.projectId,row.url,row.sha256))central=await centralGitHub(row,process.env.APPCORE_APK_RELEASE_TOKEN);}
 catch(error){await saveStatus('retryable');throw error;}
 const folder=mkdtempSync(join(tmpdir(),'appcore-apk-')),file=join(folder,'release.apk');
 try{
  try{if(central)await central.download(file);else execFileSync('curl',['--fail','--silent','--show-error','--location','--proto','=https','--proto-redir','=https','--max-redirs','5','--max-time','120','--max-filesize',String(row.size),'-o',file,row.url],{timeout:130000,stdio:'ignore'});}
  catch(error){await saveStatus('retryable');throw Error('APK download failed');}
  let result;
  try{
   if(statSync(file).size!==row.size)throw Error('Invalid downloaded size');
   result=validateResult(row,inspectApk(file,{aapt:process.env.APPCORE_AAPT,apksigner:process.env.APPCORE_APKSIGNER,expectedPackage:trust.applicationId,approvedSigner:trust.signerSha256}));
  }catch(error){await saveStatus('rejected');throw error;}
  if(central){try{await central.makeAvailable();}catch(error){await saveStatus('retryable');throw error;}}
  await write(att,result,'currentDocument.exists=false');
 }finally{rmSync(folder,{recursive:true,force:true});}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main(process.argv[2]).catch(e=>{console.error(e.message);process.exitCode=1});
