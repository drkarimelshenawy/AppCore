import fs from 'node:fs/promises';
const token=process.env.GOOGLE_ACCESS_TOKEN;
if(!token)throw Error('Missing authorization');
const root='projects/appcore-2026/databases/(default)/documents',base='https://firestore.googleapis.com/v1/'+root;
const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'};
async function read(path,auth=true){const r=await fetch(base+'/'+path,{headers:auth?headers:{},redirect:'error',signal:AbortSignal.timeout(15000)});if(r.status===404){await r.body?.cancel();return null;}if(!r.ok){await r.body?.cancel();throw Error('Read '+path+' HTTP '+r.status);}return r.json();}
async function commit(writes){const r=await fetch(base+':commit',{method:'POST',headers,body:JSON.stringify({writes}),redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok){await r.body?.cancel();throw Error('Commit HTTP '+r.status);}return r.json();}
const s=v=>({stringValue:v}),n=v=>({integerValue:String(v)}),b=v=>({booleanValue:v});
const bp='pilotBulletins/sona3',rp='pilotReleases/sona3';
const bulletin=await read(bp),release=await read(rp);
// Never overwrite active owner content or any existing release fixture.
if(bulletin?.fields?.active?.booleanValue!==true&&!release){
 const revision=Number(bulletin?.fields?.revision?.integerValue??0)+1;
 if(!Number.isSafeInteger(revision)||revision<1)throw Error('Invalid revision');
 const fields={appId:s('sona3'),title:s('اختبار AppCore'),body:s('إعلان اختبار مؤقت — لا يحتوي على بيانات حالات'),active:b(true),revision:n(revision)};
 const releaseFields={appId:s('sona3'),version:s('PILOT-ONLY'),code:n(2100000000),url:s('https://appcore-2026.web.app/'),notes:s('Synthetic fixture; not an APK or real release'),mandatory:b(false)};
 let written=false;
 try{
  await commit([{update:{name:root+'/'+bp,fields},currentDocument:bulletin?{updateTime:bulletin.updateTime}:{exists:false},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]},{update:{name:root+'/'+rp,fields:releaseFields},currentDocument:{exists:false},updateTransforms:[{fieldPath:'publishedAt',setToServerValue:'REQUEST_TIME'}]}]);written=true;
  const [br,rr]=await Promise.all([read(bp,false),read(rp,false)]);
  if(br?.fields?.active?.booleanValue!==true||Number(br.fields.revision.integerValue)!==revision||rr?.fields?.version?.stringValue!=='PILOT-ONLY'||rr.fields.mandatory.booleanValue!==false)throw Error('Pilot public read mismatch');
  console.log('PASS live isolated bulletin and noninstallable synthetic release public reads');
 }finally{
  if(written){
   const [br,rr]=await Promise.all([read(bp),read(rp)]);
   if(Number(br?.fields?.revision?.integerValue)!==revision||rr?.fields?.version?.stringValue!=='PILOT-ONLY'||rr.fields.notes.stringValue!==releaseFields.notes.stringValue)throw Error('Concurrent change; do not overwrite');
   const restore=bulletin?{...bulletin.fields,revision:n(revision+1),active:b(false)}:{...fields,revision:n(revision+1),active:b(false)};
   delete restore.updatedAt;
   // Only remove the synthetic record created by this run; never delete existing data.
   await commit([{update:{name:root+'/'+bp,fields:restore},currentDocument:{updateTime:br.updateTime},updateTransforms:[{fieldPath:'updatedAt',setToServerValue:'REQUEST_TIME'}]},{delete:root+'/'+rp,currentDocument:{updateTime:rr.updateTime}}]);
   const [closed,removed]=await Promise.all([read(bp,false),read(rp,false)]);
   if(closed?.fields?.active?.booleanValue!==false||removed!==null)throw Error('Fixture cleanup not verified');
   console.log('PASS pilot bulletin deactivated and run-created synthetic update fixture removed');
  }
 }
}else console.log('Existing owner pilot content/release retained; fixture test skipped');
const prod=await read('publishedReleases/sona3');
console.log('Production signed release record present:',Boolean(prod));
await fs.appendFile(process.env.GITHUB_STEP_SUMMARY,'Isolated content/update checks finished. A synthetic update is not an installable APK.\n');
