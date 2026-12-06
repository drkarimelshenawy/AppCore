const modes=Object.freeze({assistant:['hidden','off','beta','final'],drive:['hidden','off','on'],autohome:['hidden','off','on']});
export const fuelFields=Object.freeze([['petrol80','بنزين 80','جنيه/لتر'],['petrol92','بنزين 92','جنيه/لتر'],['petrol95','بنزين 95','جنيه/لتر'],['diesel','سولار','جنيه/لتر'],['cng','غاز طبيعي للسيارات','جنيه/م³']]);
const keys=fuelFields.map(([k])=>k);
export const defaultAlTablohManagement=()=>({schemaVersion:1,revision:0,fuel:null,features:{assistant:'beta',drive:'on',autohome:'on'}});
const shape=(value,expected)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===expected.length&&expected.every(k=>Object.hasOwn(value,k));
export function managementFeatures(value){
 if(!shape(value,Object.keys(modes))||Object.keys(modes).some(k=>!modes[k].includes(value[k])))throw Error('invalid-features');
 return Object.fromEntries(Object.keys(modes).map(k=>[k,value[k]]));
}
export function fuelPricesToCents(prices){
 if(!shape(prices,keys))throw Error('invalid-prices');
 return Object.fromEntries(keys.map(k=>{
  const v=prices[k];if(typeof v!=='number'||!Number.isFinite(v)||v<0.01||v>1000||Number(v.toFixed(2))!==v)throw Error('invalid-prices');
  return [k,Math.round(v*100)];
 }));
}
export function fuelPricesFromCents(prices){
 if(!shape(prices,keys))throw Error('invalid-prices');
 return Object.fromEntries(keys.map(k=>{const v=prices[k];if(!Number.isSafeInteger(v)||v<1||v>100000)throw Error('invalid-prices');return [k,v/100]}));
}
const validJobId=id=>typeof id==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id);
export function fuelNoticeJobId(revision){
 if(!Number.isSafeInteger(revision)||revision<1||revision>2147483647)throw Error('invalid-revision');
 return '6f9f756c-4533-5000-8400-'+revision.toString(16).padStart(12,'0');
}
export const fuelNoticeTitle='تم تحديث أسعار الوقود';
export const fuelNoticeBody='تم تحديث أسعار البنزين والسولار والغاز الطبيعي في ع التابلوه. السجلات السابقة لم تتغير.';
export function publicManagementFromStorage(d,toMillis){
 if(d==null)return defaultAlTablohManagement();
 if(d.schemaVersion!==1||!Number.isSafeInteger(d.revision)||d.revision<1||d.revision>2147483647)throw Error('invalid-revision');
 const features=managementFeatures(d.features);
 if(d.fuel==null)return {schemaVersion:1,revision:d.revision,fuel:null,features};
 const {fuel}=d,at=toMillis(fuel.publishedAt);
 if(!Number.isSafeInteger(fuel.revision)||fuel.revision<1||fuel.revision>d.revision||!Number.isSafeInteger(at)||at<1||!validJobId(fuel.notificationId)||fuel.notificationId!==fuelNoticeJobId(fuel.revision))throw Error('invalid-fuel');
 return {schemaVersion:1,revision:d.revision,features,fuel:{revision:fuel.revision,publishedAt:at,effectiveAt:at,prices:fuelPricesFromCents(fuel.prices)}};
}
export function alTablohManagementStore({db,doc,getDoc,runTransaction,serverTimestamp,assertOwner,dispatch,publicOrigin}){
 const r=doc(db,'alTablohManagement','production'),jobRef=id=>doc(db,'simpleBroadcastJobs',id),app=doc(db,'apps','3al-tabloh');
 const view=d=>publicManagementFromStorage(d,t=>Math.floor(t.toMillis()));
 async function noticeStatus(d){
  const id=d?.fuel?.notificationId;
  if(!id)return null;
  const snapshot=await getDoc(jobRef(id));
  return snapshot.exists()?{id,status:snapshot.data().status}:{id,status:'unconfirmed'};
 }
 return async (action,input={})=>{
  const check=assertOwner();
  if(action==='read'){
   const snapshot=await getDoc(r),d=snapshot.data();check();
   const notice=await noticeStatus(d);check();return {management:view(d),notice};
  }
  if(input.confirm!==true||!publicOrigin())throw Error('not-confirmed');
  if(action==='dispatchPending'){
   const d=(await getDoc(r)).data(),notice=await noticeStatus(d);check();
   if(notice?.status!=='queued')throw Error('notice-not-queued');
   try{await dispatch('broadcast',notice.id);return {status:'requested'}}catch{return {status:'unconfirmed'}}
  }
  if(!['features','publishFuel'].includes(action))throw Error('invalid-action');
  if(!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)throw Error('invalid-revision');
  const prices=action==='publishFuel'?fuelPricesToCents(input.prices):null;
  const features=action==='features'?managementFeatures(input.features):null;
  const result=await runTransaction(db,async tx=>{
   const snapshot=await tx.get(r),prev=snapshot.data(),previous=view(prev);check();
   if(previous.revision!==input.expectedRevision)throw Error('edit-conflict');
   if(action==='features'){
    if(Object.keys(features).every(k=>features[k]===previous.features[k]))return {status:'unchanged'};
    tx.set(r,{schemaVersion:1,revision:previous.revision+1,features,fuel:prev?.fuel??null,updatedAt:serverTimestamp()});return {status:'saved'};
   }
   if(prev?.fuel&&keys.every(k=>prices[k]===prev.fuel.prices[k]))return {status:'unchanged'};
   const next=(previous.fuel?.revision||0)+1,id=fuelNoticeJobId(next),j=jobRef(id);
   const [application,existing]=await Promise.all([tx.get(app),tx.get(j)]);check();
   if(existing.exists())throw Error('notice-id-conflict');
   if(!application.data()?.modules?.includes('notifications'))throw Error('notifications-disabled');
   tx.set(r,{schemaVersion:1,revision:previous.revision+1,features:previous.features,fuel:{revision:next,publishedAt:serverTimestamp(),prices,notificationId:id},updatedAt:serverTimestamp()});
   tx.set(j,{projectId:'altabloh',platform:'android',audience:'all',versionCode:0,title:fuelNoticeTitle,body:fuelNoticeBody,status:'queued',createdAt:serverTimestamp(),fuelRevision:next});
   return {status:'published',next,id};
  });
  if(result.status!=='published')return result;
  check();
  try{await dispatch('broadcast',result.id);return {...result,notice:'requested'}}catch{return {...result,notice:'unconfirmed'}}
 };
}
