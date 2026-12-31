import {LICENSE_API} from './licensing-config.mjs';
import {alTablohManagementStore} from './altabloh-management.mjs';
import {broadcastStore} from './broadcast-store.mjs?v=cashtracker-notice-presentation-1';
import {resolveApkOperationState,receiptForApk,storeApkReceipt} from './apk-operation-state.mjs?v=operation-timeline-4';
import {summarizeInstallations} from './installation-contract.mjs';
import {apkKey,validAsset,candidateFromRecord,centralAsset,uploadLimit} from './apk-trust.mjs';
import {centralReleaseStore} from './central-release.mjs?v=post-update-notice-exmore-2';
import {identityMetadata,canonicalProjectId} from './identity.mjs';
import {normalizeConfig,configId} from './config-contract.mjs';
import {createGatewayClient} from './gateway-client.mjs';
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
const app = initializeApp({apiKey:"AIzaSyBWiaz4dP6aaJFlFxD7mj3J3CPaFaYJyM0",authDomain:"appcore-2026.web.app",projectId:"appcore-2026",storageBucket:"appcore-2026.firebasestorage.app",messagingSenderId:"316863421809",appId:"1:316863421809:web:a57802628c500a9a4f2ad0"});
import { getFirestore, collection, getDoc, getDocFromServer, getDocs, getDocsFromServer, writeBatch, doc, setDoc, serverTimestamp, runTransaction, query, where, orderBy, limit, documentId, startAfter, deleteDoc } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import {getFunctions,httpsCallable} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js";
const functions=getFunctions(app);
window.appcoreCall=async(name,data)=>appcoreOperations(name,data);
const auth = getAuth(app);
const db = getFirestore(app);
const owner = "bnPCGBPKIcT0zbMlOcd6Z6ttGr22";
let generation = 0;
let ready = false;
const allowedModules = new Set(['releases','notifications','analytics','crashes','remote','alerts','web','content','database']);
const exmoreSimpleModules=new Set(['releases','notifications','remote','content']);
window.appcoreCreateApp = async (id,name) => {
 if (!ready || auth.currentUser?.uid !== owner) throw new Error('Unauthorized');
 if (!/^[a-z0-9][a-z0-9-]{1,49}$/.test(id) || typeof name !== 'string' || !name.trim() || name.length>100) throw new Error('Invalid app');
 if (canonicalProjectId(id)!==id || ['exmore','altabloh','appcore'].includes(id)) throw new Error('Reserved project identity');
 const ticket=generation;
 await runTransaction(db,async tx=>{const ref=doc(db,'apps',id);if((await tx.get(ref)).exists()) throw new Error('App already exists');tx.set(ref,{...identityMetadata(id),name:name.trim(),connected:false,modules:[],createdAt:serverTimestamp()});});
 if(ticket===generation) await connect(auth.currentUser,ticket);
};
window.appcoreSaveModules = async (id, modules) => {
 if (!ready || auth.currentUser?.uid !== owner) throw new Error('Unauthorized');
 if (!/^[a-z0-9][a-z0-9-]{1,49}$/.test(id) || !Array.isArray(modules) || modules.some(m=>!allowedModules.has(m)||id==='exmore'&&!exmoreSimpleModules.has(m)||id==='cashtracker'&&!['releases','notifications'].includes(m))) throw new Error('Invalid configuration');
 const ticket = generation;
 await runTransaction(db,async tx=>{const ref=doc(db,'apps',id);if(!(await tx.get(ref)).exists())throw new Error('App missing');tx.update(ref,{modules:[...new Set(modules)],updatedAt:serverTimestamp()});});
 if(ticket===generation) await connect(auth.currentUser,ticket);
};
async function connect(user, ticket) {
 if (!user || user.uid !== owner) return;
 const ref = collection(db,"apps");
 let snapshot = await getDocs(ref);
 if (ticket !== generation) return;
 const missing=[["exmore","ExMore"],["3al-tabloh","ع التابلوه"]].filter(([id])=>!snapshot.docs.some(d=>d.id===id));
 for(const [id,name] of missing){
  if(ticket!==generation)return;
  await runTransaction(db,async tx=>{const target=doc(ref,id);if(!(await tx.get(target)).exists())tx.set(target,{...identityMetadata(id),name,connected:false,createdAt:serverTimestamp()});});
 }
 if(missing.length)snapshot=await getDocs(ref);
 for(const d of snapshot.docs){
  if(ticket!==generation)return;
  const meta=identityMetadata(d.id);
  if(Object.entries(meta).some(([k,v])=>JSON.stringify(d.data()[k])!==JSON.stringify(v))){
   await runTransaction(db,async tx=>{const current=await tx.get(d.ref);if(ticket!==generation||auth.currentUser?.uid!==owner||!current.exists())throw Error('Session or app unavailable');tx.update(d.ref,meta);});
  }
 }
 snapshot=await getDocs(ref);
 if(ticket !== generation) return;
 ready = true;
 document.querySelector("#notice").textContent = "متصل بقاعدة البيانات — حالة العمليات والإشعارات تُتحقق من أدواتها، ولا تعني حالة الاتصال نجاح الإرسال.";
 status.textContent = "تم التحقق من صلاحيات الإدارة والاتصال بقاعدة البيانات.";
 window.dispatchEvent(new CustomEvent("appcore-data",{detail:{connected:true,apps:snapshot.docs.map(d=>({...d.data(),...identityMetadata(d.id),id:d.id}))}}));
}

const button = document.querySelector("#login"), status = document.querySelector("#auth-status");
const report = (stage, e) => { console.error("AppCore auth", stage, e); status.textContent = "تعذر تسجيل الدخول (" + stage + "): " + (e.code || e.message || "unknown"); };
onAuthStateChanged(auth, user => {
 ready = false;
 const ticket = ++generation;
 window.dispatchEvent(new CustomEvent("appcore-data",{detail:{connected:false,apps:[]}}));
 document.querySelector("#notice").textContent = "غير متصل بقاعدة البيانات — الإرسال والنشر غير مفعّلين.";
 button.disabled = false;
 button.textContent = user ? "تسجيل الخروج" : "الدخول بحساب Google";
 status.textContent = user ? (user.uid === owner ? "جارٍ التحقق من قاعدة البيانات..." : "هذا الحساب غير مصرح له بالإدارة.") : "سجل الدخول لبدء إعداد حساب الإدارة.";
 if(user?.uid === owner) connect(user,ticket).catch(e=>{if(ticket===generation) report("Firestore",e);});
 button.onclick = async () => { try { if(user) await signOut(auth); else await signInWithPopup(auth,new GoogleAuthProvider()); } catch(e){report("Google", e); } };
}, e => report("initialization", e));

window.appcoreDrafts = async (id,kind,data,draftId) => {
 if(!ready || auth.currentUser?.uid!==owner) throw new Error("Unauthorized");
 const types={releases:"releaseDrafts",notifications:"notificationDrafts"};
 if(!Object.hasOwn(types,kind)||!/^[a-z0-9][a-z0-9-]{1,49}$/.test(id)) throw new Error("Invalid request");
 if(draftId!==undefined && !/^[A-Za-z0-9]{20}$/.test(draftId)) throw new Error("Invalid draft ID");
 if(data===null){await runTransaction(db,async tx=>{const ref=doc(db,types[kind],draftId);const old=await tx.get(ref);if(!old.exists()||old.data().appId!==id||old.data().status!=="draft")throw new Error("Draft unavailable");tx.delete(ref);});return;}
 const snap=await getDocs(collection(db,types[kind]));
 if(data===undefined) return snap.docs.filter(d=>d.data().appId===id).map(d=>({id:d.id,...d.data()}));
 const a=await getDocs(collection(db,"apps"));
 const app=a.docs.find(d=>d.id===id);
 const defaults=["releases","notifications","analytics","crashes","remote","alerts"];
 if(!app || !(app.data().modules ?? (["exmore","3al-tabloh"].includes(id)?defaults:[])).includes(kind)) throw new Error("Module disabled");
 let payload;
 if(kind==="releases"){
 const version=String(data.version||"").trim(),code=Number(data.code),url=new URL(data.url);
 if(!version||version.length>50||!Number.isSafeInteger(code)||code<1||code>2100000000||url.protocol!=="https:"||url.username||url.password) throw new Error("Invalid release");
 if(id==='sona3'&&!/^[a-f0-9]{64}$/.test(data.sha256??''))throw Error("SHA-256 مطلوب");
 payload={version,code,url:url.href,...(id==='sona3'?{sha256:data.sha256}:{}),notes:String(data.notes||"").slice(0,4000),mandatory:data.mandatory===true};
 }else{
 const title=String(data.title||"").trim(),body=String(data.body||"").trim();
 if(!title||title.length>100||!body||body.length>1000) throw new Error("Invalid notification");
 payload={title,body,audience:"test"};
 }
 if(!ready||auth.currentUser?.uid!==owner) throw new Error("Unauthorized");
 if(draftId){await runTransaction(db,async tx=>{const ref=doc(db,types[kind],draftId);const old=await tx.get(ref);if(!old.exists()||old.data().appId!==id||old.data().status!=="draft")throw new Error("Draft unavailable");tx.update(ref,{...payload,updatedAt:serverTimestamp()});});}else {const ref=doc(collection(db,types[kind]));await setDoc(ref,{...payload,appId:id,status:"draft",createdAt:serverTimestamp()});return ref.id;}
};

 // Explicit diagnostic: never marks an application connected merely because its document exists.
window.appcoreCheckGateway=async(id)=>{
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner)throw new Error("Unauthorized");
 const client=createGatewayClient({baseUrl:"https://appcore-poc.dr-karimelshenawy.workers.dev",getToken:async()=>{const token=await user.getIdToken();if(ticket!==generation||auth.currentUser!==user)throw new Error("Session changed");return token;}});
 await client.readApp(id);
 if(ticket!==generation||auth.currentUser!==user)throw new Error("Session changed");
 return {ok:true,appId:id};
};

window.appcoreConfigDraft=async(id,platform,input,revision,scope='production')=>{
 if(!['pilot','production'].includes(scope))throw Error('Invalid scope');
 if(!ready||auth.currentUser?.uid!==owner)throw Error('Unauthorized');
 const ticket=generation,ref=doc(db,scope==='pilot'?'pilotConfigDrafts':'configDrafts',configId(id,platform));
 if(input===undefined){return runTransaction(db,async tx=>{const d=await tx.get(ref);return d.exists()?d.data():{revision:0,config:normalizeConfig({})};});}
 const config=normalizeConfig(id==='exmore'?{...input,flags:{}}:input);
 return runTransaction(db,async tx=>{const app=await tx.get(doc(db,'apps',id)),old=await tx.get(ref);if(ticket!==generation||!ready||auth.currentUser?.uid!==owner||!app.exists())throw Error('Session or app unavailable');const current=old.exists()?old.data().revision:0;if(current!==revision)throw Error('Revision conflict');tx.set(ref,{appId:id,platform,revision:current+1,config,updatedAt:serverTimestamp()});return {revision:current+1,config};});
};

async function appcoreOperations(name,data){
 const user=auth.currentUser,ticket=generation,id=data?.appId;
 if(!ready||user?.uid!==owner||!/^[a-z0-9][a-z0-9-]{1,49}$/.test(id))throw Error('Unauthorized or invalid app');
 const app=await runTransaction(db,tx=>tx.get(doc(db,'apps',id)));
 if(!app.exists()||ticket!==generation)throw Error('App unavailable');
 const defaults=['releases','notifications','analytics','crashes','remote','alerts',...(id==='3al-tabloh'?['web','content','database']:[])];
 const modules=(app.data().modules??defaults).filter(m=>id!=='exmore'||exmoreSimpleModules.has(m));
 if(name==='publishRelease'){
  if(data.confirm!==true||!/^[A-Za-z0-9]{20}$/.test(data.draftId)||!(app.data().modules??defaults).includes('releases'))throw Error('Invalid publication');
  return runTransaction(db,async tx=>{const draft=await tx.get(doc(db,'releaseDrafts',data.draftId)),latest=await tx.get(doc(db,'publishedReleases',id));if(ticket!==generation||!draft.exists())throw Error('Unavailable');const d=draft.data();if(d.appId!==id||d.status!=='draft'||d.mandatory===true||!Number.isSafeInteger(d.code)||d.code<1||d.code>2100000000||typeof d.version!=='string'||!d.version.trim()||d.version.length>50||(latest.exists()&&latest.data().code>=d.code))throw Error('Invalid or stale release');const url=new URL(d.url);if(id==='sona3'&&(!/^https:\/\/github\.com\/drkarimelshenawy\/Sona3\/releases\/download\/[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+\.apk$/.test(url.href)||!/^[a-f0-9]{64}$/.test(d.sha256??'')))throw Error('Invalid Sona3 signed release');if(url.protocol!=='https:'||url.username||url.password)throw Error('Invalid URL');tx.set(doc(db,'publishedReleases',id),{appId:id,version:d.version,code:d.code,url:url.href,notes:String(d.notes||'').slice(0,4000),...(id==='sona3'?{sha256:d.sha256}:{}),mandatory:false,publishedAt:serverTimestamp()});
tx.set(doc(collection(db,'controlAudit')),{
  appId:id,
  action:'release.publish',
  createdAt:serverTimestamp()
});
return {published:true,code:d.code};});
 }
 const kind=({getAnalyticsSummary:'analytics',getCrashSummary:'crashes',getAdminAlerts:'alerts',acknowledgeAdminAlert:'alerts',checkWebsite:'web',listManagedDrafts:data.kind,saveManagedDraft:data.kind})[name];
 if(name!=='getAuditLog'&&(!kind||!modules.includes(kind)))throw Error('Service disabled or not deployed');
 const rows=async q=>(await getDocs(q)).docs.map(d=>({id:d.id,...d.data()}));
 let result;
 if(name==='getAnalyticsSummary'){const end=new Date(),start=new Date(end.getTime()-29*86400000);const items=await rows(query(collection(db,'analyticsDaily',id,'days'),where(documentId(),'>=',start.toISOString().slice(0,10)),where(documentId(),'<=',end.toISOString().slice(0,10)),orderBy(documentId()),limit(30)));result={status:items.length?'available':'no-data',rows:items,platform:'android'};if(id==='3al-tabloh'){const web=await rows(query(collection(db,'analyticsDaily','3al-tabloh-web','days'),where(documentId(),'>=',start.toISOString().slice(0,10)),where(documentId(),'<=',end.toISOString().slice(0,10)),orderBy(documentId()),limit(30)));result.web={status:web.length?'available':'no-data-or-not-configured',rows:web};}}
 else if(name==='getCrashSummary'){const items=await rows(query(collection(db,'crashSummaries',id,'issues'),orderBy('lastSeen','desc'),limit(100)));result={status:items.length?'available':'no-data',issues:items};}
 else if(name==='getAuditLog')result={entries:await rows(query(collection(db,'auditLogs'),where('appId','==',id),limit(100)))};
 else if(name==='getAdminAlerts')result={alerts:await rows(query(collection(db,'adminAlerts',id,'items'),orderBy('createdAt','desc'),limit(100)))};
 else if(name==='acknowledgeAdminAlert'){if(!/^[A-Za-z0-9_-]{1,100}$/.test(data.alertId))throw Error('Invalid alert');await runTransaction(db,async tx=>{const ref=doc(db,'adminAlerts',id,'items',data.alertId),old=await tx.get(ref);if(!old.exists()||ticket!==generation)throw Error('Unavailable');if(!old.data().acknowledged)tx.update(ref,{acknowledged:true,acknowledgedAt:serverTimestamp()});});result={acknowledged:true};}
 else if(name==='checkWebsite'){if(id!=='3al-tabloh')throw Error('Website not configured');const token=await user.getIdToken();if(ticket!==generation)throw Error('Session changed');const response=await fetch('https://appcore-poc.dr-karimelshenawy.workers.dev/api/apps/altabloh/website',{headers:{Authorization:'Bearer '+token},redirect:'error',cache:'no-store'});if(!response.ok)throw Error('Gateway HTTP '+response.status);result=await response.json();}
 else if(['listManagedDrafts','saveManagedDraft'].includes(name)){if(id!=='3al-tabloh'||!['content','database'].includes(data.kind))throw Error('Unsupported service');const col=collection(db,'managedDrafts',id,data.kind);if(name==='listManagedDrafts')result={items:await rows(query(col,orderBy('updatedAt','desc'),limit(100)))};else{const {id:key,title,body,expectedRevision}=data;if(!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(key)||typeof title!=='string'||!title.trim()||title.length>200||typeof body!=='string'||body.length>30000||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)throw Error('Invalid draft');if(data.kind==='database'){const c=JSON.parse(body);if(!c||!['vehicle','maintenance'].includes(c.type)||typeof c.source!=='string'||!c.source.trim()||!['verified','estimated','unverified'].includes(c.verification))throw Error('Invalid catalog');}result=await runTransaction(db,async tx=>{const ref=doc(col,key),old=await tx.get(ref);if(ticket!==generation||(old.exists()?old.data().revision:0)!==expectedRevision)throw Error('Revision conflict');tx.set(ref,{title:title.trim(),body,revision:expectedRevision+1,status:'draft',updatedAt:serverTimestamp()});return {revision:expectedRevision+1,status:'draft'};});}}
 else throw Error('Operation not deployed');
 if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');return result;
}

// Explicit owner publication; local functionality is never gated by this record.
window.appcoreRemoteState=async(id,platform,scope)=>{
 if(!ready||auth.currentUser?.uid!==owner||!['pilot','production'].includes(scope))throw Error('Unauthorized or invalid scope');
 const ticket=generation,{targetFor,publicConfig,persistentConfig}=await import('./integration-v1.mjs'),target=targetFor(id,platform);
 const draft=await window.appcoreConfigDraft(id,platform,undefined,undefined,scope);
 const published=await getDoc(doc(db,scope==='pilot'?'pilotConfigs':'publicConfigs',target.projectId+'_'+platform));
 let allowed=true;if(id==='sona3'&&scope==='production'){const cap=await getDoc(doc(db,'simpleTrustedCapabilities','sona3_'+platform));allowed=cap.data()?.state==='verified'&&cap.data()?.remoteConfigV2===true;}
 if(ticket!==generation||!ready||auth.currentUser?.uid!==owner)throw Error('Session changed');
 let value=null;try{if(published.exists())value=scope==='production'?persistentConfig(published.data(),target):publicConfig(published.data(),target)}catch{}
 return {draft,allowed,config:value?{maintenance:value.maintenance,flags:value.flags}:{maintenance:false,flags:{}},published:!!value,expiresAt:value?.expiresAt??null};
};
window.appcorePublishConfig=async(id,platform,expectedRevision,confirm,scope='production')=>{
 if(!['pilot','production'].includes(scope))throw Error('Invalid scope');
 if(!ready||auth.currentUser?.uid!==owner||confirm!==true)throw Error('Unauthorized or unconfirmed');
 const {targetFor,publicConfig,persistentConfig}=await import('./integration-v1.mjs');
 const target=targetFor(id,platform),ticket=generation;
 return runTransaction(db,async tx=>{
  const app=await tx.get(doc(db,'apps',id));
  const draft=await tx.get(doc(db,scope==='pilot'?'pilotConfigDrafts':'configDrafts',configId(id,platform)));
  const ref=doc(db,scope==='pilot'?'pilotConfigs':'publicConfigs',target.projectId+'_'+platform),old=await tx.get(ref);
  if(ticket!==generation||auth.currentUser?.uid!==owner||!app.exists()||!(app.data().modules??['remote']).includes('remote')||!draft.exists()||draft.data().revision!==expectedRevision)throw Error('Draft changed');
  if(id==='sona3'&&scope==='production'){const cap=await tx.get(doc(db,'simpleTrustedCapabilities','sona3_'+platform));if(cap.data()?.state!=='verified'||cap.data()?.remoteConfigV2!==true)throw Error('Production remote control not verified for this platform');}
  const config=normalizeConfig(id==='exmore'?{...draft.data().config,flags:{}}:draft.data().config);
  const value=(scope==='production'?persistentConfig:publicConfig)({schemaVersion:1,...target,revision:(old.exists()?old.data().revision:0)+1,expiresAt:scope==='production'?0:Date.now()+23*3600000,maintenance:config.maintenance,flags:config.flags},target);

tx.set(ref,value);
tx.set(doc(collection(db,'controlAudit')),{
  appId:id,
  action:scope==='pilot'?'pilot.config.publish':'config.publish',
  createdAt:serverTimestamp()
});
return value;

 });
};


// APPCORE_DEVICE_REGISTRY_V1
window.appcoreDevices = async (id, action, input = {}) => {
  const user = auth.currentUser;
  const ticket = generation;

  if (!ready || user?.uid !== owner)
    throw Error('Unauthorized');

  const projectId = canonicalProjectId(id);

  if (!['exmore','altabloh','sona3'].includes(projectId))
    throw Error('Unsupported application');

  const col = collection(
    db,'deviceRegistry',projectId,'devices'
  );

  function verifySession() {
    if (!ready || generation !== ticket ||
        auth.currentUser !== user)
      throw Error('Session changed');
  }

  if (action === 'list') {
    const snap = await getDocs(
      query(col,orderBy('lastSeen','desc'),limit(100))
    );

    verifySession();

    return snap.docs.map(d => ({
      id:d.id,
      ...d.data()
    }));
  }

  if (action === 'register') {
    const platform = input.platform;
    const versionCode = Number(input.versionCode);

    if (!['android','web'].includes(platform) ||
        (projectId === 'exmore' && platform !== 'android') ||
        !Number.isSafeInteger(versionCode) ||
        versionCode < 1 || versionCode > 2100000000)
      throw Error('Invalid device');

    const deviceId = crypto.randomUUID();

    verifySession();

    await setDoc(doc(col,deviceId),{
      projectId,
      platform,
      versionCode,
      source:'manual-test',
      lastSeen:serverTimestamp()
    });

    return {deviceId};
  }

  if (!/^[a-f0-9-]{36}$/.test(input.id || ''))
    throw Error('Invalid device ID');

  if (!['touch','delete'].includes(action))
    throw Error('Unsupported operation');

  return runTransaction(db,async tx => {
    const ref = doc(col,input.id);
    const old = await tx.get(ref);

    verifySession();

    if (!old.exists())
      throw Error('Device not found');

    if (action === 'touch') {
      tx.update(ref,{
        lastSeen:serverTimestamp()
      });
    } else {
      tx.delete(ref);
    }
  });
};


// APPCORE_CONTROL_V2

window.appcoreBulletin = async (id, action, input={}) => {
  const user=auth.currentUser;
  const ticket=generation;

  if(!ready || user?.uid!==owner ||
     !['exmore','3al-tabloh','sona3','cashtracker'].includes(id))
    throw Error('Unauthorized');

  const scope=input.scope??'production';if(!['pilot','production'].includes(scope)||(id==='cashtracker'&&scope!=='production'))throw Error('Invalid scope');
  const ref=doc(db,scope==='pilot'?'pilotBulletins':'publicBulletins',id);

  return runTransaction(db,async tx=>{
    const old=await tx.get(ref);
    const application=await tx.get(doc(db,'apps',id));

    if(ticket!==generation ||
       auth.currentUser!==user ||
       !application.exists())
      throw Error('Session or app unavailable');

    const previous=old.exists()?old.data():null;

    if(action==='read')return previous;

    if(input.confirm!==true)
      throw Error('Confirmation required');

    if(!['publish','revoke'].includes(action))
      throw Error('Invalid action');

    const modules=application.data().modules;

    if(action==='publish' &&
       ((id==='cashtracker'&&!Array.isArray(modules))||Array.isArray(modules)&&!modules.includes('notifications')))
      throw Error('Notifications disabled');

    if(action==='revoke' && !previous)
      throw Error('No bulletin');

    if(input.revision!==(previous?.revision||0))
      throw Error('Revision conflict');

    const title=action==='publish'
      ?String(input.title||'').trim()
      :previous.title;

    const body=action==='publish'
      ?String(input.body||'').trim()
      :previous.body;

    if(!title || title.length>100 ||
       !body || body.length>1000)
      throw Error('Invalid bulletin');

    const value={
      appId:id,
      title,
      body,
      active:action==='publish',
      revision:(previous?.revision||0)+1,
      updatedAt:serverTimestamp()
    };

    tx.set(ref,value);

    tx.set(doc(collection(db,'controlAudit')),{
      appId:id,
      action:(scope==='pilot'?'pilot.':'')+'bulletin.'+action,
      createdAt:serverTimestamp()
    });

    return {revision:value.revision,active:value.active};
  });
};

window.appcoreControlAudit=async(id)=>{
  const user=auth.currentUser;
  const ticket=generation;

  if(!ready || user?.uid!==owner)
    throw Error('Unauthorized');

  const snap=await getDocs(query(
    collection(db,'controlAudit'),
    orderBy('createdAt','desc'),
    limit(100)
  ));

  if(ticket!==generation || auth.currentUser!==user)
    throw Error('Session changed');

  return snap.docs.map(d=>d.data())
    .filter(d=>d.appId===id);
};

window.appcoreHealthRuns=async(action,report)=>{
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner)throw Error('Unauthorized');
 if(action==='save'){
  const {validateHealth}=await import('./health-contract.mjs');
  const results=validateHealth(report);
  if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
  await setDoc(doc(collection(db,'healthRuns')),{
   createdAt:serverTimestamp(),results,failed:results.filter(r=>!r.ok).length
  });
  return;
 }
 if(action!=='list')throw Error('Invalid action');
 const snap=await getDocs(query(collection(db,'healthRuns'),orderBy('createdAt','desc'),limit(30)));
 if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
 return snap.docs.map(d=>d.data());
};

window.appcorePairPilot=async(id,action,input={})=>{
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner)throw Error('Unauthorized');
 const project=canonicalProjectId(id);
 if(!['exmore','altabloh','sona3'].includes(project))throw Error('Invalid app');
 const col=collection(db,'pairedDevices',project,'items');
 if(action==='list'){
  const snap=await getDocs(query(col,orderBy('lastSeen','desc'),limit(100)));
  if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
  return snap.docs.map(d=>({token:d.id,...d.data()}));
 }
 if(action==='create'){
  if(input.confirm!==true||!['android','web'].includes(input.platform)||(project==='exmore'&&input.platform!=='android'))throw Error('Invalid pairing');
  const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
  await setDoc(doc(col,token),{platform:input.platform,versionCode:0,lastSeen:serverTimestamp()});return token;
 }
 if(action==='revoke'&&input.confirm===true&&/^[a-f0-9]{64}$/.test(input.token))return runTransaction(db,async tx=>{if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');tx.delete(doc(col,input.token))});
 throw Error('Invalid action');
};

window.appcoreCatalogPublish=async(kind,key,active,confirmed,scope='pilot')=>{
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner||confirmed!==true||!['content','database'].includes(kind)||!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(key)||typeof active!=='boolean')throw Error('Invalid publication');
 return runTransaction(db,async tx=>{
  const draft=await tx.get(doc(db,'managedDrafts','3al-tabloh',kind,key));
  if(!['pilot','production'].includes(scope))throw Error('Invalid publication scope');
  const ref=doc(db,scope==='pilot'?'pilotCatalog':'publicCatalog',kind,'items',key),old=await tx.get(ref);
  const index=doc(db,'catalogIndexes',scope+'_'+kind),existingIndex=await tx.get(index);
  if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
  if(active&&!draft.exists()||!active&&!old.exists())throw Error('Missing record');
  const d=active?draft.data():old.data();
  if(active&&kind==='database'){const v=JSON.parse(d.body);if(!['vehicle','maintenance'].includes(v.type)||typeof v.source!=='string'||!v.source.trim()||!['verified','estimated','unverified'].includes(v.verification))throw Error('Invalid catalog')}
  const existing=existingIndex.exists()?existingIndex.data():{keys:[],revision:0};
  if(!Array.isArray(existing.keys)||existing.keys.some(k=>typeof k!=='string'||!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(k))||!Number.isSafeInteger(existing.revision))throw Error('Invalid catalog index');
  const keys=[...new Set(existing.keys.filter(k=>k!==key).concat(active?[key]:[]))].sort();
  if(keys.length>200)throw Error('Catalog index limit reached (200)');
  tx.set(ref,{title:active?d.title:'',body:active?d.body:'',active,revision:(old.exists()?old.data().revision:0)+1,updatedAt:serverTimestamp()});
  tx.set(index,{keys,revision:existing.revision+1,updatedAt:serverTimestamp()});
 });
};

window.appcoreOmegaRenew=async(id,platform)=>{
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner)throw Error('Unauthorized');
 const {targetFor,publicConfig,persistentConfig}=await import('./integration-v1.mjs');
 const target=targetFor(id,platform);
 return runTransaction(db,async tx=>{
  const app=await tx.get(doc(db,'apps',id));
  const ref=doc(db,'publicConfigs',target.projectId+'_'+platform),old=await tx.get(ref);
  if(ticket!==generation||auth.currentUser!==user||!app.exists()||!old.exists()||!(app.data().modules??['remote']).includes('remote'))throw Error('Unavailable');
  const d=old.data();
  const value=persistentConfig({schemaVersion:1,...target,revision:d.revision+1,expiresAt:0,maintenance:d.maintenance,flags:d.flags},target);
  tx.set(ref,value);tx.set(doc(collection(db,'controlAudit')),{appId:id,action:'config.publish',createdAt:serverTimestamp()});return value.revision;
 });
};

window.appcoreTitanSummary=async()=>{const user=auth.currentUser,ticket=generation;if(!ready||user?.uid!==owner)throw Error('Unauthorized');const out=[];for(const id of ['exmore','altabloh']){const snap=await getDocs(query(collection(db,'pairedDevices',id,'items'),orderBy('lastSeen','desc'),limit(100)));if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');const rows=snap.docs.map(d=>d.data());out.push({id,sampled:rows.length,active:rows.filter(d=>d.versionCode>0&&Date.now()-d.lastSeen.toMillis()<86400000).length,pending:rows.filter(d=>d.versionCode===0).length});}return out;};

// Owner-only immutable test queue. Dispatch requires separate GitHub confirmation.
window.appcoreOperationalQueue=async(id,action,input={})=>{
 const user=auth.currentUser,ticket=generation,project=canonicalProjectId(id);
 if(!ready||user?.uid!==owner||!['exmore','altabloh'].includes(project))throw Error('Unauthorized');
 const col=collection(db,'operationsNotifications');
 if(action==='list'){
  const snap=await getDocs(query(col,where('appId','==',project),limit(100)));
  if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
  return snap.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>(b.createdAt?.toMillis?.()??0)-(a.createdAt?.toMillis?.()??0));
 }
 if(action==='cancel'){
  if(input.confirm!==true||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(input.id??''))throw Error('Invalid request');
  await runTransaction(db,async tx=>{const ref=doc(col,input.id),d=await tx.get(ref);if(ticket!==generation||auth.currentUser!==user||!d.exists()||d.data().appId!==project||d.data().status!=='queued')throw Error('Request no longer queued');tx.update(ref,{status:'cancelled'})});return;
 }
 if(action!=='queue'||input.confirm!==true||typeof input.title!=='string'||!input.title.trim()||input.title.length>100||typeof input.body!=='string'||!input.body.trim()||input.body.length>1000)throw Error('Invalid request');
 const key=crypto.randomUUID();
 await runTransaction(db,async tx=>{
  const app=await tx.get(doc(db,'apps',id));
  if(ticket!==generation||auth.currentUser!==user||!app.exists()||!(app.data().modules??['notifications']).includes('notifications'))throw Error('Notifications disabled');
  tx.set(doc(col,key),{appId:project,title:input.title.trim(),body:input.body.trim(),audience:'test',status:'queued',createdAt:serverTimestamp()});
 });return key;
};

window.appcoreRegisteredDevices=async(id)=>{
 const user=auth.currentUser,ticket=generation,project=canonicalProjectId(id);
 if(!ready||user?.uid!==owner||!['exmore','altabloh'].includes(project))throw Error('Unauthorized');
 const snap=await getDocs(query(collection(db,'registeredDevices',project,'items'),orderBy('lastSeen','desc'),limit(100)));
 if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
 const rows=snap.docs.map(d=>d.data());
 return {sampled:rows.length,active24h:rows.filter(r=>r.lastSeen?.toMillis?.()>Date.now()-86400000).length,rows:rows.map(r=>({platform:r.platform,versionCode:r.versionCode,lastSeen:r.lastSeen}))};
};

window.appcoreWebPush=async(action,input={})=>{
 const user=auth.currentUser,ticket=generation;if(!ready||user?.uid!==owner)throw Error('Unauthorized');
 if(action==='list'){const snap=await getDocs(query(collection(db,'webPushSubscriptions'),orderBy('updatedAt','desc'),limit(30)));if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');return snap.docs.map(d=>({id:d.id,updatedAt:d.data().updatedAt}));}
 if(action==='jobs'){const snap=await getDocs(query(collection(db,'webPushJobs'),orderBy('createdAt','desc'),limit(30)));if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');return snap.docs.map(d=>({id:d.id,status:d.data().status}));}
 if(action==='cancel'){if(input.confirm!==true||! /^[a-f0-9-]{36}$/.test(input.id))throw Error('Invalid job');return runTransaction(db,async tx=>{const ref=doc(db,'webPushJobs',input.id),d=await tx.get(ref);if(ticket!==generation||auth.currentUser!==user||!d.exists()||d.data().status!=='queued')throw Error('Unavailable');tx.update(ref,{status:'cancelled'})});}
 if(action!=='queue'||input.confirm!==true||! /^[A-Za-z0-9_-]{1,128}$/.test(input.uid)||typeof input.title!=='string'||!input.title.trim()||input.title.length>100||typeof input.body!=='string'||!input.body.trim()||input.body.length>1000)throw Error('Invalid request');
 const id=crypto.randomUUID();await runTransaction(db,async tx=>{const app=await tx.get(doc(db,'apps','3al-tabloh')),sub=await tx.get(doc(db,'webPushSubscriptions',input.uid));if(ticket!==generation||auth.currentUser!==user||!app.exists()||!sub.exists()||!(app.data().modules??['notifications']).includes('notifications'))throw Error('Unavailable');tx.set(doc(db,'webPushJobs',id),{uid:input.uid,title:input.title.trim(),body:input.body.trim(),status:'queued',createdAt:serverTimestamp()})});return id;
};
window.appcoreSona3DailyAnalytics=async()=>{
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner)throw Error('Unauthorized');
 const end=new Date(),last=new Date(end.getTime()-86400000).toISOString().slice(0,10),first=new Date(end.getTime()-7*86400000).toISOString().slice(0,10);
 const result={};
 for(const [platform,path] of [['android','sona3'],['web','sona3-web']]){
  const snap=await getDocs(query(collection(db,'analyticsDaily',path,'days'),where(documentId(),'>=',first),where(documentId(),'<=',last),orderBy(documentId()),limit(7)));
  if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
  result[platform]=snap.docs.map(d=>{const v=d.data();return {day:d.id,activeUsers:v.activeUsers,sessions:v.sessions,eventCount:v.eventCount}}).filter(v=>[v.activeUsers,v.sessions,v.eventCount].every(n=>Number.isSafeInteger(n)&&n>=0));
 }
 return result;
};
window.appcoreSona3ProviderStatus=async()=>{
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner)throw Error('Unauthorized');
 const snapshot=await getDocs(query(collection(db,'analyticsDaily','sona3-provider-status','days'),where(documentId(),'==','latest'),limit(1)));
 if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
 return snapshot.empty?null:snapshot.docs[0].data();
};
window.appcoreDiagnosticSnapshot=async(id)=>{const user=auth.currentUser,ticket=generation,project=canonicalProjectId(id);if(!ready||user?.uid!==owner||!['exmore','altabloh'].includes(project))throw Error('Unauthorized');const snap=await getDocs(query(collection(db,'diagnosticSnapshots'),where(documentId(),'==',project),limit(1)));if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');return snap.empty?null:snap.docs[0].data()};

window.appcoreDispatchOperation=async(operation,notificationId='')=>{
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner)throw Error('Unauthorized');
 const token=await user.getIdToken();if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
 const key='appcore:operation:'+operation+':'+notificationId;let invocation=sessionStorage.getItem(key);if(!invocation){invocation=crypto.randomUUID();sessionStorage.setItem(key,invocation)}
 const r=await fetch('https://appcore-poc.dr-karimelshenawy.workers.dev/api/admin/operations',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Idempotency-Key':invocation},body:JSON.stringify({operation,notificationId,confirm:true}),credentials:'omit',redirect:'error',cache:'no-store'});
 if(!r.ok){let failure={};try{failure=await r.json()}catch{}const e=Error('Gateway HTTP '+r.status+' — '+(failure.stage||'unknown')+' / '+(failure.upstreamStatus||'no upstream status')+'؛ لم يتم تأكيد الطلب');e.safeToRetry=r.status===409&&['operation_busy_or_unavailable','prior_request_pending','prior_request_changed','prior_request_unavailable'].includes(failure.stage);throw e}
 const v=await r.json();
 if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
 if(v.status==='already_requested')throw Error('الطلب مسجل مسبقًا؛ راجع GitHub Actions قبل إنشاء طلب جديد');
 if(v.status!=='requested'||!/^[0-9a-f]{40}$/.test(v.commit??''))throw Error('No request receipt');
 sessionStorage.removeItem(key);window.dispatchEvent(new CustomEvent('appcore-operation-receipt',{detail:{operation,commit:v.commit}}));return v.commit;
};

window.appcoreOperationStatus=async(commit)=>{
 const user=auth.currentUser,ticket=generation;if(!ready||user?.uid!==owner||!/^[a-f0-9]{40}$/.test(commit??''))throw Error('Unauthorized or invalid receipt');
 const token=await user.getIdToken();if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
 const r=await fetch('https://appcore-poc.dr-karimelshenawy.workers.dev/api/admin/operation-status?commit='+encodeURIComponent(commit),{headers:{Authorization:'Bearer '+token},credentials:'omit',redirect:'error',cache:'no-store'});
 if(!r.ok)throw Error('Gateway HTTP '+r.status);
 const v=await r.json();if(ticket!==generation||auth.currentUser!==user||v.commit!==commit)throw Error('Session changed or invalid receipt');window.dispatchEvent(new CustomEvent('appcore-operation-state',{detail:{commit,status:v.status,conclusion:v.conclusion,url:v.url,failureStage:v.failureStage}}));return v;
};
window.appcoreOperationHistory=async(verificationId=null)=>{
 const user=auth.currentUser,ticket=generation;if(!ready||user?.uid!==owner)throw Error('Unauthorized');
 const token=await user.getIdToken();if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
 const r=await fetch('https://appcore-poc.dr-karimelshenawy.workers.dev/api/admin/operation-history'+(verificationId?'?verification='+encodeURIComponent(verificationId):''),{headers:{Authorization:'Bearer '+token},credentials:'omit',redirect:'error',cache:'no-store'});
 if(!r.ok)throw Error('History unavailable');
 const v=await r.json();if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');return v;
};
window.appcoreExternalStatus=async()=>{
 const user=auth.currentUser,ticket=generation;if(!ready||user?.uid!==owner)throw Error('Unauthorized');
 const token=await user.getIdToken();if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
 const r=await fetch('https://appcore-poc.dr-karimelshenawy.workers.dev/api/admin/integrations',{headers:{Authorization:'Bearer '+token},credentials:'omit',redirect:'error',cache:'no-store'});
 if(!r.ok)throw Error('Gateway HTTP '+r.status);
 const result=await r.json();if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');return result;
};

window.appcorePilotReleaseFixture=async(id,active,confirmed)=>{
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner||confirmed!==true||!['exmore','3al-tabloh','sona3'].includes(id)||typeof active!=='boolean')throw Error('Unauthorized or invalid fixture');
 return runTransaction(db,async tx=>{
  const app=await tx.get(doc(db,'apps',id));
  if(!app.exists()||ticket!==generation||auth.currentUser!==user)throw Error('Session changed or app unavailable');
  const ref=doc(db,'pilotReleases',id);
  if(active)tx.set(ref,{appId:id,version:'PILOT-ONLY',code:2100000000,url:'https://appcore-2026.web.app/',notes:'Synthetic fixture; not an APK or real release',mandatory:false,publishedAt:serverTimestamp()});
  else tx.delete(ref);
 });
};

window.appcoreKeepAlive = async (control, health=false) => {
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner)throw Error('owner_required');
 const token=await user.getIdToken();
 if(ticket!==generation||auth.currentUser!==user)throw Error('session_changed');
 const response=await fetch('https://appcore-poc.dr-karimelshenawy.workers.dev/api/admin/keepalive/sona3'+(health?'/health':''),{
  method:control?'POST':'GET',credentials:'omit',redirect:'error',cache:'no-store',
  headers:{Authorization:'Bearer '+token,...(control?{'Content-Type':'application/json'}:{})},
  body:control?JSON.stringify(control):undefined,signal:AbortSignal.timeout(45000)
 });
 const result=await response.json();
 if(!response.ok)throw Error(result.code||'operation_unavailable');
 return result;
};

window.registerSona3Pilot = async () => {
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner)throw Error('owner_required');
 return runTransaction(db,async tx=>{
  const ref=doc(db,'apps','sona3');
  const record=await tx.get(ref);
  if(ticket!==generation||auth.currentUser!==user)throw Error('session_changed');
  if(record.exists())return {status:'already_registered'};
  tx.set(ref,{...identityMetadata('sona3'),name:'صُنّاع الحياة',englishName:'Sona3',
   versionName:'6.2.1-dev',versionCode:62001,channel:'development',state:'pilot',
   website:'https://sona3.pages.dev',modules:['remote','notifications','releases'],createdAt:serverTimestamp()});
  return {status:'registered'};
 });
};

window.appcoreSonaPush=async(pairing,confirmed,notice=null)=>{
 if(!ready||auth.currentUser?.uid!==owner||confirmed!==true||!/^[a-f0-9]{64}$/.test(pairing))throw Error('Invalid request');
 const message=notice===null?{}:{title:notice.title?.trim(),body:notice.body?.trim()};
 if(notice!==null&&(typeof message.title!=='string'||!message.title||message.title.length>80||typeof message.body!=='string'||!message.body||message.body.length>400))throw Error('عنوان أو رسالة غير صالحة');
 const id=crypto.randomUUID();
 await setDoc(doc(db,'webPushJobs',id),{appId:'sona3',pairing,...message,status:'queued',createdAt:serverTimestamp()});
 return id;
};

// ExMore signed build 84+: only owner-visible linked push subscriptions.
window.appcoreExmorePushDevices=async()=>{
 const check=requireSimpleOwner();
 const snap=await getDocs(query(collection(db,'exmorePushSubscriptions'),orderBy('updatedAt','desc'),limit(100)));
 const rows=await Promise.all(snap.docs.map(async d=>{
  const [row,alias]=await Promise.all([getDoc(doc(db,'registeredDevices','exmore','items',d.id)),getDoc(doc(db,'universalDeviceAliases','exmore_android','items',d.id))]);
  const v=row.data();return row.exists()&&v.platform==='android'&&Number.isSafeInteger(v.versionCode)&&v.versionCode>=84?{id:d.id,name:alias.data()?.name||'',platform:v.platform,versionCode:v.versionCode,lastSeen:v.lastSeen}:null;
 }));
 check();return rows.filter(Boolean);
};
window.appcoreExmoreInstallationPush=async(installation,notice,confirmed)=>{
 const check=requireSimpleOwner(),title=notice?.title?.trim(),body=notice?.body?.trim();
 if(confirmed!==true||!/^[A-Za-z0-9_-]{1,128}$/.test(installation)||!title||title.length>80||!body||body.length>400)throw Error('Invalid ExMore notice');
 const id=crypto.randomUUID();
 await runTransaction(db,async tx=>{
  const [app,reg,sub]=await Promise.all([tx.get(doc(db,'apps','exmore')),tx.get(doc(db,'registeredDevices','exmore','items',installation)),tx.get(doc(db,'exmorePushSubscriptions',installation))]);
  check();if(!app.data()?.modules?.includes('notifications')||!reg.exists()||reg.data().platform!=='android'||reg.data().versionCode<84||!sub.exists())throw Error('Target unavailable');
  tx.set(doc(db,'webPushJobs',id),{appId:'exmore',installation,title,body,status:'queued',createdAt:serverTimestamp()});
 });return id;
};
window.appcoreExmorePushStatus=async(id)=>{
 const check=requireSimpleOwner();if(!/^[a-f0-9-]{36}$/.test(id))throw Error('Invalid request');
 const v=(await getDoc(doc(db,'webPushJobs',id))).data();check();if(v?.appId!=='exmore')throw Error('Unknown ExMore job');return v.status;
};
window.appcoreHatchtrackerPushDevices=async()=>{
 const check=requireSimpleOwner(),snap=await getDocs(query(collection(db,'hatchtrackerPushSubscriptions'),orderBy('updatedAt','desc'),limit(100)));
 const rows=await Promise.all(snap.docs.map(async d=>{
  const row=await getDoc(doc(db,'registeredDevices','hatchtracker','items',d.id)),v=row.data(),sub=d.data();
  return row.exists()&&v.platform==='android'&&Number.isSafeInteger(v.versionCode)&&v.versionCode>0&&sub.platform==='android'&&sub.versionCode===v.versionCode?{id:d.id,platform:'android',versionCode:v.versionCode,lastSeen:v.lastSeen}:null;
 }));check();return rows.filter(Boolean);
};
window.appcoreHatchtrackerInstallationPush=async(installation,notice,confirmed)=>{
 const check=requireSimpleOwner(),title=notice?.title?.trim(),body=notice?.body?.trim();
 if(confirmed!==true||!/^[A-Za-z0-9_-]{1,128}$/.test(installation)||!title||title.length>80||!body||body.length>400)throw Error('Invalid HatchTracker notice');
 const id=crypto.randomUUID();
 await runTransaction(db,async tx=>{
  const [app,reg,sub]=await Promise.all([tx.get(doc(db,'apps','hatchtracker')),tx.get(doc(db,'registeredDevices','hatchtracker','items',installation)),tx.get(doc(db,'hatchtrackerPushSubscriptions',installation))]);
  check();const r=reg.data(),s=sub.data();
  if(!app.data()?.modules?.includes('notifications')||!r||!s||r.platform!=='android'||s.platform!=='android'||!Number.isSafeInteger(r.versionCode)||r.versionCode<1||s.versionCode!==r.versionCode)throw Error('Target unavailable');
  tx.set(doc(db,'webPushJobs',id),{appId:'hatchtracker',installation,title,body,status:'queued',createdAt:serverTimestamp()});
 });return id;
};
window.appcoreHatchtrackerPushStatus=async(id)=>{
 const check=requireSimpleOwner();if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id))throw Error('Invalid request');
 const v=(await getDoc(doc(db,'webPushJobs',id))).data();check();if(v?.appId!=='hatchtracker')throw Error('Unknown HatchTracker job');return v.status;
};

window.appcoreCashtrackerPushDevices=async()=>{
 const check=requireSimpleOwner(),snap=await getDocs(query(collection(db,'cashtrackerPushSubscriptions'),orderBy('updatedAt','desc'),limit(100)));
 const rows=await Promise.all(snap.docs.map(async d=>{
  const row=await getDoc(doc(db,'registeredDevices','cashtracker','items',d.id)),v=row.data(),sub=d.data();
  return row.exists()&&v.platform==='android'&&Number.isSafeInteger(v.versionCode)&&v.versionCode>0&&sub.platform==='android'&&sub.versionCode===v.versionCode?{id:d.id,platform:'android',versionCode:v.versionCode,lastSeen:v.lastSeen}:null;
 }));check();return rows.filter(Boolean);
};
window.appcoreCashtrackerInstallationPush=async(installation,notice,confirmed)=>{
 const check=requireSimpleOwner(),title=notice?.title?.trim(),body=notice?.body?.trim();
 if(confirmed!==true||!/^[A-Za-z0-9_-]{1,128}$/.test(installation)||!title||title.length>80||!body||body.length>400)throw Error('Invalid CashTracker notice');
 const id=crypto.randomUUID();
 await runTransaction(db,async tx=>{
  const [app,reg,sub]=await Promise.all([tx.get(doc(db,'apps','cashtracker')),tx.get(doc(db,'registeredDevices','cashtracker','items',installation)),tx.get(doc(db,'cashtrackerPushSubscriptions',installation))]);
  check();const r=reg.data(),s=sub.data();
  if(!app.data()?.modules?.includes('notifications')||!r||!s||r.platform!=='android'||s.platform!=='android'||!Number.isSafeInteger(r.versionCode)||r.versionCode<1||s.versionCode!==r.versionCode)throw Error('Target unavailable');
  tx.set(doc(db,'webPushJobs',id),{appId:'cashtracker',installation,title,body,status:'queued',createdAt:serverTimestamp()});
 });return id;
};
window.appcoreCashtrackerPushStatus=async(id)=>{
 const check=requireSimpleOwner();if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id))throw Error('Invalid request');
 const v=(await getDoc(doc(db,'webPushJobs',id))).data();check();if(v?.appId!=='cashtracker')throw Error('Unknown CashTracker job');return v.status;
};

window.appcoreCashtrackerRead=async()=>{
 const check=requireSimpleOwner();
 const [app,devices]=await Promise.all([getDoc(doc(db,'apps','cashtracker')),getDocs(query(collection(db,'registeredDevices','cashtracker','items'),orderBy('lastSeen','desc'),limit(50)))]);
 check();return {registered:app.exists(),devices:devices.docs.map(d=>({id:d.id,platform:d.data().platform,versionCode:d.data().versionCode,lastSeen:d.data().lastSeen}))};
};
window.appcoreSonaInstallations=async()=>{
 const user=auth.currentUser,ticket=generation;
 if(!ready||user?.uid!==owner)throw Error('Unauthorized');
 const rows=await getDocs(query(collection(db,'sona3Installations'),orderBy('lastSeen','desc'),limit(100)));
 if(ticket!==generation||auth.currentUser!==user)throw Error('Session changed');
 return rows.docs.map(d=>{const v=d.data();return {id:d.id,platform:v.platform,versionCode:v.versionCode,lastSeen:v.lastSeen}}).filter(v=>['web','android'].includes(v.platform)&&Number.isSafeInteger(v.versionCode)&&v.versionCode>=62007);
};
window.appcoreSonaInstallationPush=async(installation,notice,confirmed)=>{
 if(!ready||auth.currentUser?.uid!==owner||confirmed!==true||!/^[A-Za-z0-9_-]{1,128}$/.test(installation))throw Error('Invalid request');
 const title=notice?.title?.trim(),body=notice?.body?.trim();
 if(typeof title!=='string'||!title||title.length>80||typeof body!=='string'||!body||body.length>400)throw Error('Invalid notice');
 const probe=notice?.probeVersion;if(probe!==undefined&&(!Number.isSafeInteger(probe)||probe<62011||probe>2100000000))throw Error('Invalid V2 probe build');
 const id=crypto.randomUUID();await setDoc(doc(db,'webPushJobs',id),{appId:'sona3',installation,title,body,status:'queued',createdAt:serverTimestamp(),...(probe===undefined?{}:{probeVersion:probe})});
 return id;
};

window.appcoreSonaGroupProbe=async(action,input={})=>{
 const check=requireSimpleOwner();
 if(action==='read'){
  if(!/^[a-f0-9-]{36}$/.test(input.id??''))throw Error('Invalid probe ID');
  const snap=await getDoc(doc(db,'webPushJobs',input.id));check();const v=snap.data();
  if(!v||v.appId!=='sona3'||!Array.isArray(v.probeInstallations))throw Error('Unknown group test');
  return {status:v.status,accepted:v.probeAccepted??null,skipped:v.probeSkipped??null,uncertain:v.probeUncertain??null};
 }
 if(!['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com'].includes(location.origin)||action!=='queue'||input.confirm!==true)throw Error('Explicit test approval required');
 const {ids,audience,versionCode,platform}=input,title=input.title?.trim(),body=input.body?.trim();
 if(!Array.isArray(ids)||ids.length<1||ids.length>5||new Set(ids).size!==ids.length||ids.some(x=>typeof x!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(x))||!['android','web','all'].includes(platform)||!['all','version'].includes(audience)||!Number.isSafeInteger(versionCode)||versionCode>2100000000||(audience==='all'?versionCode!==0:versionCode<62011)||!title||title.length>80||!body||body.length>400)throw Error('Invalid group test');
 const id=crypto.randomUUID();check();await setDoc(doc(db,'webPushJobs',id),{appId:'sona3',probeInstallations:ids,probeAudience:audience,probeGroupVersion:versionCode,probePlatform:platform,title,body,status:'queued',createdAt:serverTimestamp()});return id;
};

function requireSimpleOwner(){
 const user=auth.currentUser,ticket=generation;
 const check=()=>{if(!ready||user?.uid!==owner||ticket!==generation||auth.currentUser!==user)throw Error('Session changed or unauthorized')};
 check();
 return check;
}
window.appcoreSimpleRelease=centralReleaseStore({db,doc,getDoc,runTransaction,serverTimestamp,assertOwner:requireSimpleOwner,archivePublications:true,readArchive:async key=>{const snapshot=await getDocsFromServer(query(collection(db,'simpleReleaseArchive',key,'revisions'),orderBy('revision','desc'),limit(30)));return snapshot.docs.map(d=>d.data())},
 publicOrigin:()=>['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com'].includes(location.origin)});
const apkOperationReceipts=new Map(),apkDispatching=new Set(),apkRecoveryAttempts=new Map();
window.appcoreApkVerification=async(action,app,candidate)=>{
 const check=requireSimpleOwner(),project=canonicalProjectId(app),sha=candidate.sha256||String(candidate.digest||'').replace(/^sha256:/,'');
 const key=apkKey(project,sha),ref=doc(db,'simpleApkRequests',key),att=doc(db,'simpleApkAttestations',key);
 const trusted=await getDocFromServer(att);check();
 if(trusted.exists())return {record:candidateFromRecord(project,sha,trusted.data()),status:'verified',requestSaved:!!receiptForApk(key,apkOperationReceipts,localStorage)?.commit};
 const request=await getDocFromServer(ref);check();
 const row=request.exists()?request.data():null;
 let receipt=receiptForApk(key,apkOperationReceipts,localStorage);
 let execution=null,unavailable=false;
 // A saved request may originate on another browser. Search only recent fixed-path requests, at most once per minute.
 if(row&&!receipt?.commit&&!receipt?.safeToRetry&&Date.now()-(apkRecoveryAttempts.get(key)||0)>=60000){
  apkRecoveryAttempts.set(key,Date.now());try{const recovered=(await window.appcoreOperationHistory(key)).receipt;check();if(recovered&&/^[a-f0-9]{40}$/.test(recovered.commit)&&Number.isFinite(recovered.requestedAt)){receipt={commit:recovered.commit,requestedAt:recovered.requestedAt};storeApkReceipt(key,receipt,apkOperationReceipts,localStorage);execution=recovered}}catch{}check();
 }
 if(receipt?.commit&&row&&!execution){try{execution=await window.appcoreOperationStatus(receipt.commit)}catch{unavailable=true}check();}
 // A just-completed verifier may have written its attestation after the initial read.
 if(execution?.status==='completed'&&execution.conclusion==='success'){const fresh=await getDocFromServer(att);check();if(fresh.exists())return {record:candidateFromRecord(project,sha,fresh.data()),status:'verified',requestSaved:true,runnerStarted:true}}
 const state=resolveApkOperationState({row,receipt,execution,unavailable,now:Date.now()});
 if(action==='read')return state;
 if(action!=='request'||candidate.confirm!==true||!validAsset(project,candidate.url,candidate.size,sha))throw Error('Invalid APK request');
 if(!state.canRequest||apkDispatching.has(key))return state;
 apkDispatching.add(key);
 try{
  const created=await runTransaction(db,async tx=>{
   const prior=await tx.get(ref);check();
   if(prior.exists()){
    const data=prior.data();
    // A new queue record from another tab is not permission to dispatch it again.
    return row!==null&&data.status===row.status&&data.url===candidate.url&&data.sha256===sha&&data.size===candidate.size&&state.canRequest&&['queued','retryable','trust-required'].includes(data.status);
   }
   if(row!==null)return false;
   tx.set(ref,{projectId:project,url:candidate.url,size:candidate.size,sha256:sha,status:'queued',createdAt:serverTimestamp(),...(candidate.releaseId&&candidate.assetId?{releaseId:candidate.releaseId,assetId:candidate.assetId}:{})});return true;
  });check();
  if(!created)return {status:'queued-or-processed',canRequest:false};
  const requestedAt=Date.now();
  storeApkReceipt(key,{requestedAt,uncertain:true},apkOperationReceipts,localStorage);
  try{const commit=await window.appcoreDispatchOperation('verifyapk',key);check();const saved={commit,requestedAt};storeApkReceipt(key,saved,apkOperationReceipts,localStorage);return resolveApkOperationState({row:{status:'queued'},receipt:saved,now:Date.now()});}
  catch(error){check();const saved={requestedAt,uncertain:!error.safeToRetry,safeToRetry:error.safeToRetry===true};storeApkReceipt(key,saved,apkOperationReceipts,localStorage);return resolveApkOperationState({row:{status:'queued'},receipt:saved,now:Date.now()});}
 }finally{apkDispatching.delete(key)}
};
window.appcoreApkRequests=async(app)=>{
 const check=requireSimpleOwner(),project=canonicalProjectId(app);
 if(!['exmore','altabloh','sona3','hatchtracker','cashtracker'].includes(project))throw Error('Unsupported application');
 const result=await getDocs(query(collection(db,'simpleApkRequests'),where('projectId','==',project),limit(50)));
 check();
 return result.docs.map(d=>d.data()).sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
};
window.appcoreStageApk=async(app,file,confirm)=>{
 const check=requireSimpleOwner(),project=canonicalProjectId(app),user=auth.currentUser;
 if(confirm!==true||!file||!/\.apk$/i.test(file.name)||file.size<1||file.size>uploadLimit)throw Error('Invalid APK size or approval');
 const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),b=>b.toString(16).padStart(2,'0')).join('');
 const spec=centralAsset(project,sha),token=await user.getIdToken();check();
 const url='https://appcore-poc.dr-karimelshenawy.workers.dev/api/admin/apk-upload?'+new URLSearchParams({project,sha,size:String(file.size)});
 const headers={Authorization:'Bearer '+token};
 let r=await fetch(url,{headers,cache:'no-store',credentials:'omit',redirect:'error'});
 if(r.status===404)r=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/octet-stream','X-AppCore-Confirm':'stage-and-verify'},body:file,credentials:'omit',redirect:'error',signal:AbortSignal.timeout(180000)});
 if(!r.ok)throw Error(r.status===503?'APK upload not configured':'APK upload unconfirmed; select the same file to recover');
 const staged=await r.json();check();
 if(staged.sha256!==sha||staged.size!==file.size||staged.url!==spec.url||!Number.isSafeInteger(staged.releaseId)||!Number.isSafeInteger(staged.assetId))throw Error('Invalid upload receipt');
 return {...staged,confirm:true};
};

window.appcoreAlTablohManagement=alTablohManagementStore({db,doc,getDoc:getDocFromServer,runTransaction,serverTimestamp,assertOwner:requireSimpleOwner,dispatch:(...args)=>window.appcoreDispatchOperation(...args),publicOrigin:()=>['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com'].includes(location.origin)});
window.appcoreBroadcastV2=broadcastStore({db,doc,collection,query,orderBy,limit,getDocs,getDoc,runTransaction,serverTimestamp,assertOwner:requireSimpleOwner,dispatch:(...args)=>window.appcoreDispatchOperation(...args),publicOrigin:()=>['https://appcore-2026.web.app','https://appcore-2026.firebaseapp.com'].includes(location.origin)});
window.appcoreUniversalInstallations=async(app,platform)=>{
 const check=requireSimpleOwner(),project=canonicalProjectId(app),target=project+'_'+platform;
 if(!['exmore_android','altabloh_android','altabloh_web','sona3_android','sona3_web'].includes(target))throw Error('Unsupported target');
 const snap=await getDocs(query(collection(db,'universalInstallations',target,'items'),orderBy('lastSeen','desc'),limit(100)));check();
 const rows=snap.docs.map(d=>({id:d.id,...d.data()}));
 const aliasSnap=await getDocs(query(collection(db,'universalDeviceAliases',target,'items'),limit(100)));check();const aliases=new Map(aliasSnap.docs.map(d=>[d.id,d.data().name]));
 return {summary:summarizeInstallations(rows),rows:rows.map(d=>({id:d.id,name:aliases.get(d.id)||'',versionCode:d.versionCode,pushEnabled:d.pushEnabled,lastSeen:d.lastSeen,features:d.features}))};
};
window.appcoreUniversalAlias=async(app,platform,uid,name)=>{
 const check=requireSimpleOwner(),target=canonicalProjectId(app)+'_'+platform;
 if(!['exmore_android','altabloh_android','altabloh_web','sona3_android','sona3_web'].includes(target)||! /^(?:[A-Za-z0-9_-]{1,128})$/.test(uid)||typeof name!=='string'||!name.trim()||name.length>60||/[\u0000-\u001f<>]/.test(name))throw Error('Invalid alias');
 check();await setDoc(doc(db,'universalDeviceAliases',target,'items',uid),{name:name.trim(),updatedAt:serverTimestamp()});
};

/** Owner-only account directory. No tokens, device joins or data exports. */
// Current deployed registry scope. Extend only with the approved secure account cutover.
const accountProjects=new Set(['hatchtracker','exmore','altabloh','cashtracker']);
function requireAccountOwner(project){if(!ready||auth.currentUser?.uid!==owner||!accountProjects.has(project))throw Error('Unauthorized');}
window.appcoreAccountRegistryAvailable=project=>ready&&auth.currentUser?.uid===owner&&accountProjects.has(project);
window.appcoreAccountSetting=async(project)=>{
 requireAccountOwner(project);const ticket=generation;
 const [snap,approval]=await Promise.all([getDocFromServer(doc(db,'registeredAccountSettings',project)),getDocFromServer(doc(db,'registeredAccountApprovals',project))]);
 requireAccountOwner(project);if(ticket!==generation)throw Error('Session ended');
 const trusted=approval.exists()?approval.data():null;
 return {enabled:snap.exists()&&snap.data().enabled===true,configured:snap.exists(),integrationApproved:project!=='sona3'&&trusted?.mode==='attested-gateway'&&trusted?.approved===true&&typeof trusted?.gatewayUid==='string'};
};
window.appcoreSetAccountSetting=async(project,enabled)=>{
 requireAccountOwner(project);if(typeof enabled!=='boolean'||(project==='sona3'&&enabled))throw Error('Invalid setting');const ticket=generation;
 await setDoc(doc(db,'registeredAccountSettings',project),{enabled,updatedAt:serverTimestamp()});
 requireAccountOwner(project);if(ticket!==generation)throw Error('Session ended; verify setting');
 return window.appcoreAccountSetting(project);
};
window.appcoreRegisteredAccounts=async(project,cursor=null)=>{
 if(!ready||auth.currentUser?.uid!==owner||!accountProjects.has(project))throw Error('Unauthorized');
 if(cursor!==null&&(typeof cursor!=='string'||! /^[A-Za-z0-9_-]{1,128}$/.test(cursor)))throw Error('Invalid cursor');
 const ticket=generation,ref=collection(db,'registeredAccounts',project,'items');
 const constraints=[orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(50)];
 const snap=await getDocsFromServer(query(ref,...constraints));
 if(ticket!==generation||!ready||auth.currentUser?.uid!==owner)throw Error('Session ended');
 return {rows:snap.docs.map(d=>{const r=d.data();return {id:d.id,email:r.email,displayName:r.displayName,platform:r.platform,versionCode:r.versionCode,firstSeen:r.firstSeen,lastSeen:r.lastSeen}}),next:snap.size===50?snap.docs.at(-1).id:null};
};
window.appcoreDeleteRegisteredAccount=async(project,uid,confirmed)=>{
 if(!ready||auth.currentUser?.uid!==owner||!accountProjects.has(project)||confirmed!==true||! /^[A-Za-z0-9_-]{1,128}$/.test(uid))throw Error('Unauthorized');
 const ticket=generation;
 const ref=doc(db,'registeredAccounts',project,'items',uid);
 const marker=doc(db,'registeredAccountDeletionMarkers',project,'items',uid);
 const batch=writeBatch(db);batch.set(marker,{deletedAt:serverTimestamp()});batch.delete(ref);await batch.commit();
 const [remaining,blocked]=await Promise.all([getDocFromServer(ref),getDocFromServer(marker)]);
 if(ticket!==generation||!ready||auth.currentUser?.uid!==owner||remaining.exists()||!blocked.exists())throw Error('Deletion not confirmed');
};

window.appcoreHatchtrackerPilot=async(action,input={})=>{
 if(!ready||auth.currentUser?.uid!==owner)throw Error('Unauthorized');
 const ticket=generation,check=()=>{if(ticket!==generation||!ready||auth.currentUser?.uid!==owner)throw Error('Session ended')};
 const app=doc(db,'apps','hatchtracker'),config=doc(db,'pilotConfigs','hatchtracker_android'),bulletin=doc(db,'pilotBulletins','hatchtracker'),release=doc(db,'simpleReleases','hatchtracker_android_production');
 if(action==='read'){const [x,c,b,r,d]=await Promise.all([getDoc(app),getDoc(config),getDoc(bulletin),getDoc(release),getDocs(query(collection(db,'registeredDevices','hatchtracker','items'),orderBy('lastSeen','desc'),limit(50)))]);check();return {registered:x.exists(),maintenance:c.data()||null,bulletin:b.data()||null,release:r.exists()?{versionName:r.data().versionName,stopped:r.data().stopped,revision:r.data().revision}:null,devices:d.docs.map(x=>({platform:x.data().platform,versionCode:x.data().versionCode,lastSeen:x.data().lastSeen}))};}
 if(input.confirm!==true)throw Error('Confirmation required');
 if(action==='register'){await runTransaction(db,async tx=>{const old=await tx.get(app);check();if(!old.exists())tx.set(app,{...identityMetadata('hatchtracker'),name:'HatchTracker',modules:['releases','notifications','remote','content'],channel:'development',state:'pilot',connected:false,createdAt:serverTimestamp()})});check();return}
 const target=action==='maintenance'?config:action==='bulletin'?bulletin:action==='stop'?release:null;if(!target)throw Error('Invalid operation');
 await runTransaction(db,async tx=>{const old=await tx.get(target);check();const revision=old.data()?.revision||0;if(revision!==input.revision)throw Error('Revision changed');
 if(action==='maintenance'){if(typeof input.active!=='boolean')throw Error('Invalid maintenance');tx.set(target,{schemaVersion:1,projectId:'hatchtracker',platform:'android',revision:revision+1,expiresAt:Date.now()+21600000,maintenance:input.active,flags:{}})}
 else if(action==='bulletin'){if(typeof input.active!=='boolean'||typeof input.title!=='string'||!input.title.trim()||input.title.length>100||typeof input.body!=='string'||!input.body.trim()||input.body.length>1000)throw Error('Invalid announcement');tx.set(target,{appId:'hatchtracker',title:input.title.trim(),body:input.body.trim(),active:input.active,revision:revision+1,updatedAt:serverTimestamp()})}
 else{if(!old.exists())throw Error('No release');tx.update(target,{stopped:true,revision:revision+1,updatedAt:serverTimestamp()})}});check();
};


// Uses the existing admin session; never send credentials to an arbitrary URL.
window.appcoreLicensing=async(action,data,app="cashtracker")=>{
  if(!["cashtracker","exmore"].includes(app))throw Error("invalid_app");
  const user=auth.currentUser,ticket=generation;
  if(!ready||user?.uid!==owner||!LICENSE_API||!/^https:\/\/appcore-licensing\.dr-karimelshenawy\.workers\.dev$/.test(LICENSE_API))throw Error('licensing_unavailable');
  if(!/^[a-z-]+$/.test(action))throw Error('invalid_action');
  const token=await user.getIdToken();if(ticket!==generation||auth.currentUser!==user)throw Error('session_changed');
  const r=await fetch(LICENSE_API+'/v1/admin/apps/'+app+'/'+action,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(data),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(35000)});
  const d=await r.json();if(ticket!==generation||auth.currentUser!==user)throw Error('session_changed');
  if(!r.ok)throw Error(d.error||'licensing_unavailable');return d;
};
