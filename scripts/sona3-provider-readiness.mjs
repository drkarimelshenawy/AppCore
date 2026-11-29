import {createOperations} from './appcore-operations.mjs';
const token=process.env.GOOGLE_ACCESS_TOKEN;
if(!token)throw Error('Missing credentials');
const headers={Authorization:'Bearer '+token};
const status={crashlyticsHttp:0,performanceHttp:0,analyticsMappingHttp:0,androidAnalytics:'not-verified',webAnalytics:'not-verified',androidDays:0,webDays:0};
async function probe(label,url,project){
 try{const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok){await r.body?.cancel();console.log(label,'HTTP',r.status);return r.status;}
 const value=await r.json();console.log(label,'HTTP',r.status,JSON.stringify(project(value)));return r.status;
 }catch(e){console.log(label,'network-or-invalid-response');return 0;}
}
for(const [dataset,kind,key] of [['firebase_crashlytics','Crashlytics','crashlyticsHttp'],['firebase_performance','Performance','performanceHttp']])status[key]=await probe(kind+' Sona3 Android table','https://bigquery.googleapis.com/bigquery/v2/projects/appcore-2026/datasets/'+dataset+'/tables/com_sona3_app_ANDROID',v=>({tablePresent:v.tableReference?.tableId==='com_sona3_app_ANDROID',location:v.location??null}));
await probe('Firebase Analytics association','https://firebase.googleapis.com/v1beta1/projects/appcore-2026/analyticsDetails',v=>({propertyLinked:Boolean(v.analyticsProperty?.id),sona3AndroidMapped:(v.streamMappings??[]).some(m=>m.app?.endsWith('/1:316863421809:android:b61b97bc7e38ab5c4f2ad0')),sona3WebMapped:(v.streamMappings??[]).some(m=>m.app?.endsWith('/1:316863421809:web:d8b866e0aae3068f4f2ad0'))}));
console.log('Provider metadata only; no event collection or user record read. Missing table/permissions does not prove zero events.');

const property=process.env.SONA3_GA_PROPERTY??'565755286';
if(!/^\d{1,20}$/.test(property))throw Error('Invalid property');
const streamIds=[];
status.analyticsMappingHttp=await probe('GA4 Sona3 stream mapping','https://analyticsadmin.googleapis.com/v1beta/properties/'+property+'/dataStreams?pageSize=200',v=>{
 const rows=v.dataStreams??[];
 const a=rows.filter(x=>x.androidAppStreamData?.firebaseAppId==='1:316863421809:android:b61b97bc7e38ab5c4f2ad0'&&x.androidAppStreamData?.packageName==='com.sona3.app');
 const w=rows.filter(x=>x.webStreamData?.measurementId==='G-8J28H5S9ZS');
 for(const [platform,items] of [['android',a],['web',w]])if(items.length===1){const id=items[0].name?.split('/').at(-1);if(/^\d{1,20}$/.test(id??''))streamIds.push({platform,id});}
 return {property,matched:streamIds,hasMore:Boolean(v.nextPageToken)};
});
for(const {platform,id} of streamIds){
 try{
 const r=await fetch('https://analyticsdata.googleapis.com/v1beta/properties/'+property+':runReport',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({dateRanges:[{startDate:'7daysAgo',endDate:'today'}],metrics:[{name:'eventCount'}],dimensionFilter:{filter:{fieldName:'streamId',stringFilter:{matchType:'EXACT',value:id}}},limit:'1'}),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok){await r.body?.cancel();console.log('GA4 Sona3 '+platform+' HTTP '+r.status);continue;}
 const v=await r.json();const value=v.rows?.[0]?.metricValues?.[0]?.value;
 console.log('GA4 Sona3 '+platform+' HTTP 200',JSON.stringify({hasReportedEvents:/^\d+$/.test(value??'')&&Number(value)>0,eventCount:value??null}));
 }catch{console.log('GA4 Sona3 '+platform+' network-or-invalid-response');}
}

// Import only independently matched Sona3 streams, never another app's rows.
if(streamIds.length===2&&new Set(streamIds.map(x=>x.id)).size===2){
 const api=createOperations({token});
 for(const {platform,id} of streamIds){const v=await api.analytics('sona3-'+platform,property,id);status[platform+'Analytics']=v.status;status[platform+'Days']=v.rows;console.log('Sona3 daily aggregate import',JSON.stringify(v));}
}else console.log('Sona3 daily aggregate import skipped: both exact stream identities not confirmed');

const name='projects/appcore-2026/databases/(default)/documents/analyticsDaily/sona3-provider-status/days/latest';
const fields=Object.fromEntries(Object.entries(status).map(([key,value])=>[key,typeof value==='number'?{integerValue:String(value)}:{stringValue:value}]));
const saved=await fetch('https://firestore.googleapis.com/v1/projects/appcore-2026/databases/(default)/documents:commit',{method:'POST',headers:{...headers,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(15000),body:JSON.stringify({writes:[{update:{name,fields},updateTransforms:[{fieldPath:'checkedAt',setToServerValue:'REQUEST_TIME'}]}]})});
if(!saved.ok)throw Error('Provider status snapshot HTTP '+saved.status);
const receipt=await saved.json();
if(!receipt.commitTime)throw Error('Provider status commit not confirmed');
console.log('PASS owner-only Sona3 provider status snapshot',JSON.stringify(status));
