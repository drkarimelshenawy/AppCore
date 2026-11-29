const token=process.env.GOOGLE_ACCESS_TOKEN;
if(!token)throw Error('Missing credentials');
const headers={Authorization:'Bearer '+token};
async function probe(label,url,project){
 try{const r=await fetch(url,{headers,redirect:'error',signal:AbortSignal.timeout(15000)});if(!r.ok){await r.body?.cancel();console.log(label,'HTTP',r.status);return;}
 const value=await r.json();console.log(label,'HTTP',r.status,JSON.stringify(project(value)));
 }catch(e){console.log(label,'network-or-invalid-response');}
}
for(const [dataset,kind] of [['firebase_crashlytics','Crashlytics'],['firebase_performance','Performance']])await probe(kind+' Sona3 Android table','https://bigquery.googleapis.com/bigquery/v2/projects/appcore-2026/datasets/'+dataset+'/tables/com_sona3_app_ANDROID',v=>({tablePresent:v.tableReference?.tableId==='com_sona3_app_ANDROID',location:v.location??null}));
await probe('Firebase Analytics association','https://firebase.googleapis.com/v1beta1/projects/appcore-2026/analyticsDetails',v=>({propertyLinked:Boolean(v.analyticsProperty?.id),sona3AndroidMapped:(v.streamMappings??[]).some(m=>m.app?.endsWith('/1:316863421809:android:b61b97bc7e38ab5c4f2ad0')),sona3WebMapped:(v.streamMappings??[]).some(m=>m.app?.endsWith('/1:316863421809:web:d8b866e0aae3068f4f2ad0'))}));
console.log('Provider metadata only; no event collection or user record read. Missing table/permissions does not prove zero events.');
