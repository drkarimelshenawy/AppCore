import {identityFor} from '../../dashboard/identity.mjs';
const repositories={exmore:'todo-shift-android',altabloh:'3al-Tabloh',sona3:'Sona3'};
export async function releaseCandidates(project,{token,fetchImpl=fetch}={}){
 const identity=identityFor(project),repo=repositories[identity?.projectId];if(!repo)throw Error('Unsupported project');
 const r=await fetchImpl('https://api.github.com/repos/drkarimelshenawy/'+repo+'/releases?per_page=20',{headers:{Accept:'application/vnd.github+json',...(token?{Authorization:'Bearer '+token}:{})},redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Error('GitHub release discovery HTTP '+r.status);const data=await r.json();if(!Array.isArray(data))throw Error('Invalid GitHub response');
 return data.filter(v=>!v.draft&&!v.prerelease).flatMap(v=>(v.assets||[]).filter(a=>/^[A-Za-z0-9._-]+\.apk$/.test(a.name)&&a.state==='uploaded').map(a=>{
 const url=new URL(a.browser_download_url);if(url.origin!=='https://github.com'||!url.pathname.startsWith('/drkarimelshenawy/'+repo+'/releases/download/'))throw Error('Untrusted release asset');
 return {projectId:identity.projectId,repository:'drkarimelshenawy/'+repo,tag:v.tag_name,assetId:a.id,name:a.name,size:a.size,url:url.href,publishedAt:v.published_at,status:'awaiting-apk-verification'};
 }));
}
