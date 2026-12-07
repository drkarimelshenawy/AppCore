import {broadcastTarget,supportsBroadcast,broadcastPlatforms,updateNotice,matchesPublishedUpdate,updateNoticeId,validUpdateNoticeJobId} from './broadcast-contract.mjs?v=update-notice-auto-2';
const uuidPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function broadcastStore({db,doc,collection,query,orderBy,limit,getDocs,getDoc,getFreshDoc=getDoc,runTransaction,serverTimestamp,assertOwner,dispatch,publicOrigin,uuid=()=>crypto.randomUUID()}){
 return async (action,input)=>{
  const check=assertOwner(),project=input.projectId;
  broadcastPlatforms(project,'all');
  const app=project==='altabloh'?'3al-tabloh':project;
  if(action==='capabilities'){
   const platforms=broadcastPlatforms(project,'all'),records=await Promise.all(platforms.map(p=>getDoc(doc(db,'simpleTrustedCapabilities',project+'_'+p))));
   check();return Object.fromEntries(platforms.map((p,i)=>[p,{all:supportsBroadcast(records[i].data(),'all'),version:supportsBroadcast(records[i].data(),'version')}]));
  }
  if(action==='list'){
   // Limit applies before local filtering; no global audience estimates.
   const r=await getDocs(query(collection(db,'simpleBroadcastJobs'),orderBy('createdAt','desc'),limit(50)));check();
   return r.docs.map(d=>({id:d.id,...d.data()})).filter(d=>d.projectId===project);
  }
  if(action==='read'){
   if(!uuidPattern.test(input.id||''))throw Error('Invalid request');
   const d=(await getFreshDoc(doc(db,'simpleBroadcastJobs',input.id))).data();check();
   if(!d||d.projectId!==project)throw Error('Broadcast not available');
   return {id:input.id,...d};
  }
  if(action==='readUpdate'){
   const id=input.id||await updateNoticeId(project,input.versionCode);
   if(!await validUpdateNoticeJobId(id,project,input.versionCode))throw Error('Invalid notification ID');
   const [a,job]=await Promise.all([getDoc(doc(db,'apps',app)),getDoc(doc(db,'simpleBroadcastJobs',id))]);check();
   const modules=a.data()?.modules,missing=['notifications','releases'].filter(m=>!Array.isArray(modules)||!modules.includes(m)),d=job.data();
   if(d&&(d.projectId!==project||d.audience!=='update'||d.versionCode!==input.versionCode))throw Error('Unexpected existing job');
   return {id,status:d?.status||'not-requested',missing};
  }
  if(!publicOrigin()||input.confirm!==true)throw Error('Explicit production approval required');
  if(action==='enableUpdate'){
   // Only add the two required modules, with explicit owner approval; never dispatch here.
   return runTransaction(db,async tx=>{
    const ref=doc(db,'apps',app),a=await tx.get(ref);check();
    if(!a.exists())throw Error('App missing');
    const modules=a.data()?.modules;
    if(modules!==undefined&&!Array.isArray(modules))throw Error('Invalid module configuration');
    const next=[...new Set([...(modules||[]),'notifications','releases'])];
    if(next.length!==(modules||[]).length)tx.update(ref,{modules:next,updatedAt:serverTimestamp()});
    return {status:'enabled'};
   });
  }
  if(action==='queueUpdate'){
   const notice=updateNotice(project,input.versionCode),id=await updateNoticeId(project,input.versionCode),ref=doc(db,'simpleBroadcastJobs',id);
   if(input.resend!==undefined&&typeof input.resend!=='boolean')throw Error('Invalid resend approval');
   const resend=input.resend===true,manualId=resend?uuid():id;
   if(!await validUpdateNoticeJobId(manualId,project,input.versionCode))throw Error('Invalid notification ID');
   const manualRef=doc(db,'simpleBroadcastJobs',manualId);
   return runTransaction(db,async tx=>{
    const [a,live,prior]=await Promise.all([tx.get(doc(db,'apps',app)),tx.get(doc(db,'simpleReleases',project+'_android_production')),tx.get(ref)]);check();
    if(!a.data()?.modules?.includes('notifications')||!a.data()?.modules?.includes('releases'))throw Error('Update notifications disabled');
    if(!matchesPublishedUpdate(live.data(),project,input.versionCode))throw Error('No eligible published Android update');
    if(prior.exists()){
     const d=prior.data();if(d.projectId!==project||d.audience!=='update'||d.versionCode!==input.versionCode)throw Error('Unexpected existing job');
     if(!resend||['queued','sending'].includes(d.status))return {id,status:d.status,existing:true};
     if(!['accepted_by_fcm','unknown_or_failed','cancelled','no_eligible_recipients'].includes(d.status))throw Error('Previous notice state not confirmed');
     const duplicate=await tx.get(manualRef);check();
     if(duplicate.exists())return {id:manualId,status:duplicate.data().status,existing:true};
     tx.set(manualRef,{...notice,status:'queued',createdAt:serverTimestamp()});return {id:manualId,status:'queued',existing:false};
    }
    tx.set(ref,{...notice,status:'queued',createdAt:serverTimestamp()});return {id,status:'queued',existing:false};
   });
  }
  if(action==='queue'){
   const target=broadcastTarget(project,input.platform,input.audience,input.versionCode);
   if(input.audience==='update')throw Error('Use dedicated update approval');
   const title=input.title?.trim(),body=input.body?.trim();
   if(!title||title.length>80||!body||body.length>400)throw Error('Invalid notification');
   const id=input.requestId??uuid();if(!uuidPattern.test(id))throw Error('Invalid request ID');
   const ref=doc(db,'simpleBroadcastJobs',id);
   return runTransaction(db,async tx=>{
    const [a,prior]=await Promise.all([tx.get(doc(db,'apps',app)),tx.get(ref)]);check();
    if(!a.data()?.modules?.includes('notifications'))throw Error('Notifications disabled');
    if(prior.exists()){
     const d=prior.data();
     if(d.fuelRevision||d.title!==title||d.body!==body||Object.entries(target.job).some(([k,v])=>v!==d[k]))throw Error('Request ID already belongs to another approval');
     return {id,status:d.status,existing:true};
    }
    tx.set(ref,{...target.job,title,body,status:'queued',createdAt:serverTimestamp()});return {id,status:'queued',existing:false};
   });
  }
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(input.id||''))throw Error('Invalid request');
  const ref=doc(db,'simpleBroadcastJobs',input.id);
  if(action==='cancel')return runTransaction(db,async tx=>{const d=(await tx.get(ref)).data();check();if(d?.projectId!==project||d.status!=='queued')throw Error('Not cancellable');tx.update(ref,{status:'cancelled'});return {status:'cancelled'}});
  if(action==='send'){
   const d=(await getDoc(ref)).data();check();if(d?.projectId!==project||d.status!=='queued')throw Error('Not queued');
   // Provider runner uses the document revision to claim exactly once, even if a duplicate request reaches Actions.
   try{return {status:'requested',commit:await dispatch('broadcast',input.id)}}catch{return {status:'unconfirmed'}}
  }
  throw Error('Unsupported action');
 };
}
