import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
const root='projects/appcore-2026',releaseName=root+'/releases/cloud.firestore';
const base='https://firebaserules.googleapis.com/v1/';
const token=process.env.GOOGLE_ACCESS_TOKEN;
const dir=process.env.RUNNER_TEMP+'/rules-backup';
const normalize=s=>s.replace(/\r\n/g,'\n').trim();
const hash=s=>createHash('sha256').update(normalize(s)).digest('hex');
const candidate=await fs.readFile('firestore.rules','utf8');
const approved=await fs.readFile(process.env.RUNNER_TEMP+'/reviewed-baseline.rules','utf8');
if(!token)throw Error('No Google authorization');
async function api(path,method='GET',body){
 if(!path.startsWith(root+'/'))throw Error('Unexpected project');
 const r=await fetch(base+path,{method,redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)});
 if(!r.ok){const error=await r.json().catch(()=>({}));throw Error(method+' '+path+' HTTP '+r.status+' '+(error.error?.status||''));}
 return r.json();
}
async function active(){const r=await api(releaseName);if(!r.rulesetName?.startsWith(root+'/rulesets/'))throw Error('Unexpected active ruleset');return r;}
const targets=['exmore/android','altabloh/android','altabloh/web'];
const gateway='https://appcore-poc.dr-karimelshenawy.workers.dev/api/v1/';
async function status(url){
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(12000)});
 await r.body?.cancel();return r.status;
}
async function existing(){return Object.fromEntries(await Promise.all(targets.map(async p=>[p,await status(gateway+'apps/'+p+'/config')])));}
async function pilot(){
 const result={};for(const p of ['web','android']){
  result[p]=await status('https://firestore.googleapis.com/v1/'+root+'/databases/(default)/documents/pilotConfigs/sona3_'+p);
 }
 return result;
}
async function activate(name){return api(releaseName,'PATCH',{release:{name:releaseName,rulesetName:name},updateMask:'rulesetName'});}
if(process.argv[2]==='prepare'){
 const r=await active(),old=await api(r.rulesetName);
 const files=old.source?.files;
 if(files?.length!==1||typeof files[0].content!=='string')throw Error('Unrecognized deployed source; no deployment');
 console.log('Live ruleset:',r.rulesetName,'SHA256:',hash(files[0].content));
 if(hash(files[0].content)!==hash(approved)){
  if(hash(files[0].content)===hash(candidate))console.log('Candidate already deployed; no change required');
  else throw Error('Live rules differ from reviewed baseline; no deployment');
 }
 const before=await existing();console.log('Existing gateways:',JSON.stringify(before));
 if(Object.values(before).some(v=>v!==200))throw Error('Existing services not healthy; no deployment');
 await fs.writeFile(dir+'/previous.rules',files[0].content);
 await fs.writeFile(dir+'/rollback.json',JSON.stringify({release:releaseName,ruleset:r.rulesetName,oldHash:hash(files[0].content),candidateHash:hash(candidate),before},null,2));
 console.log('Saved exact active rules source and immutable ruleset ID');
}else if(process.argv[2]==='publish'){
 const backup=JSON.parse(await fs.readFile(dir+'/rollback.json','utf8'));
 if(backup.release!==releaseName||backup.candidateHash!==hash(candidate))throw Error('Backup/candidate mismatch');
 const current=await active();
 if(current.rulesetName!==backup.ruleset)throw Error('Concurrent release change; no deployment');
 let changed=false,next=backup.ruleset;
 try{
  if(backup.oldHash!==hash(candidate)){
   const created=await api(root+'/rulesets','POST',{source:{files:[{name:'firestore.rules',content:candidate}]}});
   next=created.name;
   if(!next?.startsWith(root+'/rulesets/'))throw Error('Unexpected new ruleset');
   if((await active()).rulesetName!==backup.ruleset)throw Error('Concurrent release change; no deployment');
   await activate(next);
   changed=true;
  }
  if((await active()).rulesetName!==next)throw Error('Active ruleset not confirmed');
  console.log('Active ruleset:',next);
  let ok=false;
  for(let i=0;i<8;i++){
   try{
    const before=await existing(),p=await pilot();
    console.log('Verification',JSON.stringify({existing:before,sona3Pilot:p}));
    // A 404 is an allowed read of an unpublished document, not a successful config.
    ok=Object.values(before).every(v=>v===200)&&Object.values(p).every(v=>v===200||v===404);
    if(ok)break;
   }catch(e){console.log('Probe retry:',e.name);}
   if(i<7)await sleep(15000);
  }
  if(!ok)throw Error('Post-deployment verification failed');
  for(const p of ['web','android'])console.log('Sona3 gateway '+p+': '+await status(gateway+'pilot/apps/sona3/'+p+'/config'));
  await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'Firestore active ruleset: '+next+'\nPrevious ruleset: '+backup.ruleset+'\nExisting gateways verified HTTP 200. Pilot rules allow reading existing/missing Sona3 documents.\n');
 }catch(e){
  if(next!==backup.ruleset){
   const now=await active();
   if(now.rulesetName===next){await activate(backup.ruleset);if((await active()).rulesetName!==backup.ruleset)throw Error('Rollback not confirmed');console.log('Rollback confirmed:',backup.ruleset);}
   else if(changed&&now.rulesetName!==backup.ruleset)console.log('Concurrent release detected; not overwriting');
  }
  throw e;
 }
}else throw Error('Invalid operation');
