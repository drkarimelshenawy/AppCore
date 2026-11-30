import {centralAsset,uploadLimit,shaPattern} from '../dashboard/apk-trust.mjs';
const api='https://api.github.com/repos/drkarimelshenawy/AppCore';
const upload='https://uploads.github.com/repos/drkarimelshenawy/AppCore/releases/';
const origins=new Set(['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com']);
const projects=new Set(['exmore','altabloh','sona3']);
const idOK=x=>Number.isSafeInteger(x)&&x>0;
export async function ownerApkUpload(request,env,authorize,{fetchImpl=(...args)=>fetch(...args),stream=(length)=>new FixedLengthStream(length)}={}){
 const origin=request.headers.get('Origin'),headers={'Cache-Control':'no-store','Vary':'Origin'};
 const reply=(body,status=200)=>Response.json(body,{status,headers});
 if(!origins.has(origin))return reply({code:'invalid_origin'},403);
 Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type, X-AppCore-Confirm'});
 if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(!['GET','POST'].includes(request.method))return reply({code:'method_not_allowed'},405);
 const p=new URL(request.url).searchParams,project=p.get('project'),sha=p.get('sha'),size=Number(p.get('size'));
 if(!projects.has(project)||!shaPattern.test(sha||'')||!Number.isSafeInteger(size)||size<1||size>uploadLimit)return reply({code:'invalid_file'},400);
 const auth=await authorize(request,project);if(!auth.ok){await auth.body?.cancel();return reply({code:'owner_required'},auth.status===401?401:403);}await auth.body?.cancel();
 if(env.APPCORE_APK_UPLOAD_ENABLED!=='true'||!env.APPCORE_OPERATION_TOKEN)return reply({code:'upload_not_configured'},503);
 const spec=centralAsset(project,sha),ghHeaders={Authorization:'Bearer '+env.APPCORE_OPERATION_TOKEN,Accept:'application/vnd.github+json','User-Agent':'AppCore-release-upload','X-GitHub-Api-Version':'2022-11-28'};
 async function json(url,options={}){
  const r=await fetchImpl(url,{...options,headers:{...ghHeaders,...options.headers},redirect:'error',signal:AbortSignal.timeout(120000)});
  if(!r.ok){await r.body?.cancel();throw Error('github_'+r.status);}
  const value=await r.json();return value;
 }
 function receipt(r){
  if(r.tag_name!==spec.tag||!idOK(r.id))throw Error('unexpected_release');
  const assets=r.assets||[];
  if(assets.length===0)return null;
  if(assets.length!==1)throw Error('unexpected_assets');
  const a=assets[0];
  if(!idOK(a.id)||a.name!==spec.name||a.state!=='uploaded'||a.size!==size||a.digest!=='sha256:'+sha)throw Error('asset_mismatch');
  return {releaseId:r.id,assetId:a.id,sha256:sha,size,url:spec.url,draft:r.draft===true};
 }
 try{
  // Bounded lookup recovers a lost upload response. Never change an existing public release.
  const releases=await json(api+'/releases?per_page=100');
  if(!Array.isArray(releases))throw Error('unexpected_list');
  const found=releases.filter(r=>r.tag_name===spec.tag);
  if(found.length>1)throw Error('ambiguous_release');
  let release=found[0];
  if(release){const saved=receipt(release);if(saved)return reply(saved);}
  if(request.method==='GET')return reply({code:'not_staged'},404);
  if(request.headers.get('X-AppCore-Confirm')!=='stage-and-verify'||request.headers.get('Content-Type')!=='application/octet-stream'||!request.body)return reply({code:'confirmation_required'},400);
  if(request.headers.has('Content-Length')&&Number(request.headers.get('Content-Length'))!==size)return reply({code:'invalid_size'},400);
  if(!release)release=await json(api+'/releases',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tag_name:spec.tag,target_commitish:'feat/appcore-command-center',name:'AppCore distribution '+project,body:'Owner-staged APK; verified distribution only.',draft:true,prerelease:false,make_latest:'false'})});
  if(release.draft!==true||release.tag_name!==spec.tag||!idOK(release.id)||release.assets?.length)throw Error('unexpected_draft');
  const pipe=stream(size),copy=request.body.pipeTo(pipe.writable);
  // Catch both promises; a failed or truncated stream is not accepted as an uploaded APK.
  const [asset]=await Promise.all([json(upload+release.id+'/assets?name=signed.apk',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:pipe.readable}),copy]);
  const result=receipt({...release,assets:[asset]});
  if(!result)throw Error('missing_asset');
  return reply(result,201);
 }catch(error){return reply({code:'upload_unconfirmed',detail:String(error.message).slice(0,80)},502);}
}
